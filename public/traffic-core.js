/* Shared, dependency-free local log analysis. Raw log text never leaves the renderer. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TrafficCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX_TEXT = 2 * 1024 * 1024, MAX_LINES = 50000, MAX_IPS = 2000;
  function canonicalIP(input) {
    if (typeof input !== 'string' || input.length > 100) return null;
    let value = input.trim();
    const bracket = value.match(/^\[([^\]]+)\](?::(\d{1,5}))?$/);
    if (bracket) { if (bracket[2] && +bracket[2] > 65535) return null; value = bracket[1]; }
    const port = value.match(/^(\d+\.\d+\.\d+\.\d+):(\d{1,5})$/);
    if (port) { if (+port[2] > 65535) return null; value = port[1]; }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(value)) {
      return value.split('.').every(p => /^(0|[1-9]\d{0,2})$/.test(p) && +p <= 255) ? value : null;
    }
    if (!value.includes(':') || !/^[a-f\d:.]+$/i.test(value)) return null;
    // URL validates and compresses IPv6, including embedded IPv4.
    try {
      let normalized = new URL(`http://[${value}]/`).hostname.slice(1, -1).toLowerCase();
      if (normalized.startsWith('::ffff:')) {
        const parts = normalized.slice(7).split(':');
        if (parts.length === 2) { const n = parseInt(parts[0],16) * 65536 + parseInt(parts[1],16); normalized = [24,16,8,0].map(s => (n >>> s) & 255).join('.'); }
      }
      return normalized;
    } catch { return null; }
  }
  function addresses(line) {
    const result = [];
    for (const token of line.match(/[A-Za-z\d_.:%[\]-]+/g) || []) {
      const ip = canonicalIP(token.replace(/\.$/, ''));
      if (ip && !result.includes(ip)) result.push(ip);
    }
    return result;
  }
  function local(ip) {
    if (ip.includes(':')) return ip === '::' || ip === '::1' || /^(f[cd]|fe[89ab]|ff)/i.test(ip);
    const [a,b] = ip.split('.').map(Number);
    return a===0 || a===10 || a===127 || a>=224 || (a===169&&b===254) || (a===172&&b>=16&&b<=31) || (a===192&&b===168) || (a===100&&b>=64&&b<=127) || (a===198&&[18,19].includes(b));
  }
  function timestamp(line) {
    const iso = line.match(/\b\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)\b/i);
    if (iso) { const n = Date.parse(iso[0]); if (Number.isFinite(n)) return n; }
    const web = line.match(/\[(\d\d)\/([A-Za-z]{3})\/(\d{4}):(\d\d:\d\d:\d\d) ([+-]\d{4})\]/);
    if (web) { const n = Date.parse(`${web[1]} ${web[2]} ${web[3]} ${web[4]} ${web[5]}`); if (Number.isFinite(n)) return n; }
    return null;
  }
  function blockAddress(line) {
    // RouterOS prints key=value tokens. Quoted comments may themselves contain
    // address= text, so scan whole tokens rather than searching arbitrary IPs.
    const tokens=[];let token='',quote=null,escaped=false;
    for(const char of line){
      if(escaped){token+=char;escaped=false;continue;}
      if(char==='\\'){escaped=true;continue;}
      if(!quote&&char==='#'&&!token)break;
      if(quote){if(char===quote)quote=null;else token+=char;continue;}
      if(char==='"'||char==="'"){quote=char;continue;}
      if(/\s/.test(char)){if(token){tokens.push(token);token='';}}else token+=char;
    }
    if(quote||escaped)return null;
    if(token)tokens.push(token);
    const values=tokens.filter(t=>/^address=/i.test(t));
    if(values.length)return values.length===1?canonicalIP(values[0].slice(values[0].indexOf('=')+1)):null;
    // Keep strict host-only parsing for plain lists (do not turn CIDRs into hosts).
    return canonicalIP(line.split('#')[0].trim());
  }
  function analyzeBlocked(text, options) {
    const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);
    if(lines.length>MAX_LINES)throw new Error('Максимум 50 000 строк за один анализ.');
    const rows=new Map(),target=canonicalIP(options.target||'');
    let skipped=0,excluded=0,oversized=0,events=0;
    for(const original of lines){
      const line=original.trim();if(!line||line.startsWith('#'))continue;
      if(line.length>16384){oversized++;continue;}
      // Accept plain hosts or RouterOS address= fields, never arbitrary log mentions.
      const ip=blockAddress(line);
      if(!ip){skipped++;continue;}if(ip===target){excluded++;continue;}
      if(!rows.has(ip)){
        if(rows.size>=MAX_IPS)throw new Error('Найдено больше 2000 уникальных IP. Разделите файл на части.');
        rows.set(ip,{ip,count:0,blocked:true,signal:'blocked',suspected:false,local:local(ip),failed:null,rejected:null,unknown:null,firstSeen:null,lastSeen:null,timedFailures:null,peak:null});
      }
      rows.get(ip).count++;events++;
    }
    const result=[...rows.values()].sort((a,b)=>a.ip.localeCompare(b.ip));
    return {mode:'blocked',provenance:'user-provided-blocklist',rows:result,targetExcluded:target,threshold:null,windowMinutes:null,summary:{lines:lines.filter(l=>l.trim()).length,events,unique:result.length,blocked:result.length,duplicates:events-result.length,suspected:0,failed:null,timed:0,skipped,ambiguous:0,excluded,oversized,local:result.filter(r=>r.local).length}};
  }
  function geographySummary(rows, geo) {
    const countries=new Map(),providers=new Map();let resolved=0,knownCountries=0,knownProviders=0;
    const unique=[...new Map(rows.map(r=>[r.ip,r])).values()];
    for(const row of unique){const data=geo.get(row.ip);if(!data)continue;resolved++;
      if(data.country){knownCountries++;countries.set(data.country,(countries.get(data.country)||0)+1);}
      if(data.isp){knownProviders++;providers.set(data.isp,(providers.get(data.isp)||0)+1);}
    }
    const rank=map=>[...map].map(([name,count])=>({name,count,percent:unique.length?Math.round(count/unique.length*1000)/10:0})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
    return {total:unique.length,resolved,unresolved:unique.length-resolved,unknownCountry:unique.length-knownCountries,unknownProvider:unique.length-knownProviders,countries:rank(countries),providers:rank(providers)};
  }
  function analyze(text, options = {}) {
    if (typeof text !== 'string' || text.length > MAX_TEXT) throw new Error('Максимальный размер текста — 2 МБ. Разделите файл на части.');
    if(options.mode && !['blocked','logs'].includes(options.mode))throw new Error('Неизвестный режим анализа.');
    if(options.mode==='blocked')return analyzeBlocked(text,options);
    const threshold = Number(options.threshold ?? 5), windowMinutes = Number(options.windowMinutes ?? 5);
    if (!Number.isInteger(threshold) || threshold<2 || threshold>10000 || !Number.isFinite(windowMinutes) || windowMinutes<1 || windowMinutes>1440) throw new Error('Порог: 2–10000 событий; окно: 1–1440 минут.');
    const lines = text.replace(/^\uFEFF/,'').split(/\r?\n/);
    if (lines.length > MAX_LINES) throw new Error('Максимум 50 000 строк за один анализ.');
    const rows = new Map();
    let skipped = 0, ambiguous = 0, excluded = 0, events = 0, timed = 0, oversized = 0;
    const target = canonicalIP(options.target || '');
    let windowsFailure = false, windowsTime = null, contextLines = 0;
    for (const original of lines) {
      const line = original.trim(); if (!line) continue;
      if (line.length > 16384) { oversized++;continue; }
      // Only explicit Windows event markers carry failure context across lines.
      if (/<Event\b|^Event\[|^Событие\[|(?:Event\s*ID|Код события)\s*:/i.test(line)) { windowsFailure=false; windowsTime=null; contextLines=0; }
      if (/(?:<EventID>\s*4625\s*<|(?:Event\s*ID|Код события)\s*:\s*4625\b)/i.test(line)) { windowsFailure=true;contextLines=0; }
      if (++contextLines > 100) { windowsFailure=false;windowsTime=null; }
      const time = timestamp(line);
      if (time !== null && /SystemTime|Date:|Дата:/i.test(line)) windowsTime=time;
      const source = line.match(/(?:\bfrom\s+|\brhost\s*=\s*|\b(?:src|src_ip|source_ip|remote_addr)\s*[=:]\s*|Source Network Address\s*:\s*|Адрес (?:сети источника|источника)\s*:\s*|<Data\s+Name=['"]IpAddress['"]\s*>)([^<\s,;]+)/i);
      // In access logs, the first field wins over anything supplied in URI or user-agent.
      const leading = line.match(/^(\S+)\s+[^\r\n]{0,200}\[[^\]]{1,60}\]\s+"[A-Z]+\s/);
      const candidates = leading ? addresses(leading[1]) : source ? addresses(source[1]) : addresses(line);
      if (!candidates.length) { skipped++; continue; }
      if (candidates.length !== 1) { ambiguous++; continue; }
      const ip=candidates[0]; if (ip===target) { excluded++;continue; }
      const explicitFailure = /\bFailed (?:password|publickey|keyboard-interactive)\b|\bAuthentication fail(?:ure|ed)\b|\bauthentication failure\b|\bInvalid user\b|\bFailed login\b|\blogin failed\b|\blogon failure\b|\bfailed logon\b|ошибка (?:входа|аутентификации)|неудачн\S* (?:вход|попытк)|не удалось выполнить вход/i.test(line);
      const failed=!leading && (explicitFailure || (windowsFailure && /Source Network Address|Адрес (?:сети источника|источника)|Name=['"]IpAddress['"]/i.test(line)));
      const status=leading ? line.match(/^[^"]*"[^"]*"\s+(\d{3})\b/)?.[1] : null;
      const rejected=!failed && (status==='401'||status==='403');
      // Fail2ban "Found" and "Ban" may refer to the very same failed login: count as a mention, not a new failure.
      const eventTime=time ?? (failed ? windowsTime : null);
      let row=rows.get(ip);
      if (!row) {
        if (rows.size>=MAX_IPS) throw new Error('Найдено больше 2000 уникальных IP. Разделите файл на части.');
        row={ip,count:0,failed:0,rejected:0,unknown:0,local:local(ip),firstSeen:null,lastSeen:null,failureTimes:[]};rows.set(ip,row);
      }
      row.count++;events++;
      if(failed)row.failed++;else if(rejected)row.rejected++;else row.unknown++;
      if(eventTime!==null) { timed++;row.firstSeen=row.firstSeen===null?eventTime:Math.min(row.firstSeen,eventTime);row.lastSeen=row.lastSeen===null?eventTime:Math.max(row.lastSeen,eventTime);if(failed)row.failureTimes.push(eventTime); }
    }
    const result=[...rows.values()].map(row=>{
      row.failureTimes.sort((a,b)=>a-b);let peak=0,left=0;
      for(let right=0;right<row.failureTimes.length;right++){while(row.failureTimes[right]-row.failureTimes[left]>windowMinutes*60000)left++;peak=Math.max(peak,right-left+1);}
      const timedFailures=row.failureTimes.length;delete row.failureTimes;
      const signal=peak>=threshold?'burst':row.failed>=threshold?'failures':row.count>=threshold?'repeated':'low';
      return {...row,timedFailures,peak,signal,suspected:signal==='burst'||signal==='failures'};
    }).sort((a,b)=>Number(b.suspected)-Number(a.suspected)||b.failed-a.failed||b.count-a.count||a.ip.localeCompare(b.ip));
    return {mode:'logs',provenance:'log-heuristic',rows:result,targetExcluded:target,summary:{lines:lines.filter(l=>l.trim()).length,events,unique:result.length,suspected:result.filter(r=>r.suspected).length,failed:result.reduce((n,r)=>n+r.failed,0),timed,skipped,ambiguous,excluded,oversized,local:result.filter(r=>r.local).length},threshold,windowMinutes};
  }
  // Equirectangular schematic arcs; wrap around the antimeridian rather than across the whole map.
  function arcPaths(source, target) {
    if(![source?.latitude,source?.longitude,target?.latitude,target?.longitude].every(Number.isFinite))return [];
    const x=(source.longitude+180)/360*1000,y=(90-source.latitude)/180*500;
    let tx=(target.longitude+180)/360*1000;const ty=(90-target.latitude)/180*500;
    if(tx-x>500)tx-=1000;else if(x-tx>500)tx+=1000;
    const bend=Math.min(100,Math.hypot(tx-x,ty-y)*.25);
    return [-1000,0,1000].map(shift=>`M ${x+shift} ${y} Q ${(x+tx)/2+shift} ${(y+ty)/2-bend} ${tx+shift} ${ty}`);
  }
  return {canonicalIP,addresses,timestamp,local,blockAddress,analyze,geographySummary,arcPaths,MAX_TEXT};
});
