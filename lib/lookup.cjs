const net = require('node:net');

class LookupError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
function validateIP(value, allowEmpty = true) {
  if (typeof value !== 'string' || value.length > 64) throw new LookupError('Введите корректный IPv4 или IPv6 адрес.');
  const ip = value.trim();
  if (!ip && allowEmpty) return '';
  if (!net.isIP(ip) || ip.includes('%')) throw new LookupError('Введите корректный IPv4 или IPv6 адрес, например 8.8.8.8.');
  return ip;
}
function isLocal(ip) {
  if (net.isIP(ip) === 4) {
    const [a,b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && [18,19].includes(b));
  }
  if (net.isIP(ip) === 6) {
    const parts = new URL(`http://[${ip}]/`).hostname.slice(1,-1).toLowerCase();
    if (parts.startsWith('::ffff:')) {
      const groups = parts.slice(7).split(':');
      if (groups.length === 2) { const n = parseInt(groups[0],16) * 65536 + parseInt(groups[1],16); return isLocal([24,16,8,0].map(s => (n >>> s) & 255).join('.')); }
    }
    return parts === '::' || parts === '::1' || /^(f[cd]|fe[89ab]|ff)/i.test(parts);
  }
  return false;
}
function normalize(data) {
  if (!data || data.success === false) throw new LookupError('Для этого адреса нет данных. Возможно, он зарезервирован или не маршрутизируется в интернете.', 404);
  const ip = validateIP(data.ip, false);
  const text = v => typeof v === 'string' ? v.slice(0, 300) : '';
  const number = (v,min,max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
  return {
    ip, type: net.isIP(ip) === 6 ? 'IPv6' : 'IPv4',
    country: text(data.country), countryCode: text(data.country_code), continent: text(data.continent),
    region: text(data.region), city: text(data.city), postal: text(data.postal),
    latitude: number(data.latitude,-90,90), longitude: number(data.longitude,-180,180),
    isp: text(data.connection?.isp), organization: text(data.connection?.org),
    asn: number(data.connection?.asn,0,4294967295), domain: text(data.connection?.domain),
    timezone: text(data.timezone?.id), utc: text(data.timezone?.utc),
    callingCode: text(data.calling_code), capital: text(data.capital),
    source: 'ipwho.is', fetchedAt: new Date().toISOString()
  };
}
async function lookup(value = '', fetcher = fetch) {
  const ip = validateIP(value);
  if (ip && isLocal(ip)) throw new LookupError('Это локальный или служебный IP-адрес. У него нет публичной страны и интернет-провайдера. Введите внешний IP.');
  try {
    const response = await fetcher(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(12000), headers: { Accept: 'application/json' } });
    if (response.status === 429) throw new LookupError('Сервис временно ограничил запросы. Подождите минуту и повторите.', 429);
    if (!response.ok) throw new LookupError('Сервис геолокации временно недоступен. Повторите позже.', 502);
    return normalize(await response.json());
  } catch (error) {
    if (error instanceof LookupError) throw error;
    throw new LookupError('Не удалось связаться с сервисом. Проверьте интернет-соединение и повторите запрос.', 502);
  }
}
module.exports = { lookup, validateIP, isLocal, normalize, LookupError };
