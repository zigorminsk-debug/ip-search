const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../public/traffic-core.js');
const failures=(n,ip='8.8.8.8')=>Array.from({length:n},(_,i)=>`2026-12-06T12:00:${String(i).padStart(2,'0')}Z sshd: Failed password for root from ${ip} port 50000 ssh2`).join('\n');
test('canonicalizes IPv4/IPv6 and ports without accepting domains, URLs or zones',()=>{
  assert.equal(C.canonicalIP('[2001:4860:0:0::8888]:22'),'2001:4860::8888');assert.equal(C.canonicalIP('::ffff:8.8.8.8'),'8.8.8.8');assert.equal(C.canonicalIP('8.8.8.8:22'),'8.8.8.8');
  for(const ip of ['8.8.8.999','01.2.3.4','hello','https://8.8.8.8','1.2.3.4:70000','[::1]:70000','fe80::1%eth0','0x7f000001'])assert.equal(C.canonicalIP(ip),null,ip);
});
test('plain repeated IPs are not classified as brute force',()=>{
  const r=C.analyze('8.8.8.8\r\n'.repeat(6));assert.equal(r.summary.unique,1);assert.equal(r.rows[0].count,6);assert.equal(r.rows[0].signal,'repeated');assert.equal(r.rows[0].suspected,false);assert.equal(r.rows[0].failed,0);
});
test('SSH failures with timestamps produce a threshold-based burst',()=>{
  const r=C.analyze(failures(5));assert.equal(r.rows[0].signal,'burst');assert.equal(r.rows[0].peak,5);assert.equal(r.summary.suspected,1);assert.equal(r.summary.timed,5);
});
test('sliding window is sorted and does not count an entire day as one burst',()=>{
  const lines=[0,1,2,3,4].map(i=>`2026-12-06T${String(i+10).padStart(2,'0')}:00:00Z Failed password for root from 8.8.8.8`).reverse().join('\n');
  const r=C.analyze(lines);assert.equal(r.rows[0].signal,'failures');assert.equal(r.rows[0].peak,1);
});
test('missing timezone avoids an invented time window',()=>{
  const r=C.analyze(Array(5).fill('Dec 6 12:00:00 sshd: Failed password for root from 8.8.8.8').join('\n'));assert.equal(r.rows[0].signal,'failures');assert.equal(r.rows[0].timedFailures,0);
});
test('HTTP 401/403 and fail2ban notices are not labelled confirmed authentication failures',()=>{
  const lines=Array(5).fill('8.8.8.8 - - [06/Dec/2026:12:00:00 +0000] "POST /login HTTP/1.1" 401 10').join('\n');
  const r=C.analyze(lines);assert.equal(r.rows[0].rejected,5);assert.equal(r.rows[0].failed,0);assert.equal(r.rows[0].signal,'repeated');assert.equal(r.summary.timed,5);
  assert.equal(C.analyze('fail2ban.filter INFO [sshd] Found 8.8.8.8').rows[0].failed,0);
});
test('explicit source selection excludes target and ignores ambiguous unlabelled pairs',()=>{
  const r=C.analyze('src=8.8.8.8 dst=1.1.1.1\n8.8.8.8 1.1.1.1\n1.1.1.1',{target:'1.1.1.1'});assert.equal(r.summary.events,1);assert.equal(r.summary.ambiguous,1);assert.equal(r.summary.excluded,1);assert.equal(r.targetExcluded,'1.1.1.1');
});
test('Windows event 4625 text/XML supports source fields and resets context at 4624',()=>{
  const r=C.analyze('<Event>\n<EventID>4625</EventID>\n<TimeCreated SystemTime="2026-12-06T12:00:00Z"/>\n<Data Name="IpAddress">8.8.8.8</Data>\n</Event>\n<Event>\n<EventID>4624</EventID>\n<Data Name="IpAddress">1.1.1.1</Data>\n</Event>');
  assert.equal(r.rows.find(r=>r.ip==='8.8.8.8').failed,1);assert.equal(r.rows.find(r=>r.ip==='8.8.8.8').timedFailures,1);assert.equal(r.rows.find(r=>r.ip==='1.1.1.1').failed,0);
  assert.equal(C.analyze('Код события: 4625\nАдрес сети источника: 8.8.8.8').rows[0].failed,1);
});
test('IPv4-mapped IPv6 is deduplicated and private addresses are marked',()=>{
  const r=C.analyze('::ffff:8.8.8.8\n8.8.8.8\n[::1]:22\n192.168.1.1\n2001:4860:4860:0:0:0:0:8888\n2001:4860:4860::8888');assert.equal(r.summary.unique,4);assert.equal(r.summary.local,2);assert.equal(r.rows.find(r=>r.ip==='8.8.8.8').count,2);assert.equal(r.rows.find(r=>r.ip==='2001:4860:4860::8888').count,2);
});
test('accepted logins never count as failed attempts',()=>{
  const r=C.analyze(Array(6).fill('2026-12-06T12:00:00Z sshd: Accepted password for admin from 8.8.8.8').join('\n'));assert.equal(r.rows[0].failed,0);assert.equal(r.summary.suspected,0);
});
test('bounded input and valid settings are enforced',()=>{
  assert.throws(()=>C.analyze('x'.repeat(C.MAX_TEXT+1)));assert.throws(()=>C.analyze('8.8.8.8',{threshold:0}));assert.throws(()=>C.analyze('8.8.8.8',{windowMinutes:Infinity}));assert.throws(()=>C.analyze('\n'.repeat(50001)));assert.throws(()=>C.analyze(Array.from({length:2001},(_,i)=>`8.${Math.floor(i/256)}.${i%256}.1`).join('\n')));
});
test('schematic arcs cross the date line by the short path',()=>{
  const paths=C.arcPaths({latitude:0,longitude:179},{latitude:1,longitude:-179});assert.equal(paths.length,3);assert.match(paths[1],/^M 997/);assert.match(paths[1],/1002\./);assert.deepEqual(C.arcPaths({latitude:null,longitude:0},{latitude:0,longitude:0}),[]);
});
test('HTTP URI and user-agent cannot spoof the remote IP or authentication failure',()=>{
  const r=C.analyze('9.9.9.9 - - [06/Dec/2026:12:00:00 +0000] "GET /?src=8.8.8.8 HTTP/1.1" 200 10 "-" "Failed password from 1.1.1.1"');assert.equal(r.rows[0].ip,'9.9.9.9');assert.equal(r.rows[0].failed,0);assert.equal(r.rows[0].rejected,0);
});
test('oversized lines are skipped and reported without parsing',()=>{
  const r=C.analyze('x'.repeat(16385)+' 8.8.8.8\n1.1.1.1');assert.equal(r.summary.oversized,1);assert.equal(r.summary.events,1);assert.equal(r.rows[0].ip,'1.1.1.1');
});
test('each single unique address in blocked mode is blocked without a frequency threshold',()=>{
  const r=C.analyze('8.8.8.8\n1.1.1.1\n2001:4860:4860::8888',{mode:'blocked',threshold:NaN,windowMinutes:0});assert.equal(r.mode,'blocked');assert.equal(r.provenance,'user-provided-blocklist');assert.equal(r.summary.blocked,3);assert.equal(r.threshold,null);assert.ok(r.rows.every(row=>row.blocked&&row.signal==='blocked'&&!row.suspected));
  assert.ok(r.rows.every(row=>row.failed===null&&row.firstSeen===null&&row.peak===null));
});
test('blocklist duplicate canonical addresses count only once and never imply attack volume',()=>{
  const r=C.analyze('8.8.8.8\n::ffff:8.8.8.8\n1.1.1.1\n1.1.1.1',{mode:'blocked'});assert.equal(r.summary.blocked,2);assert.equal(r.summary.duplicates,2);assert.equal(r.summary.failed,null);assert.equal(r.rows[0].count,2);
});
test('blocklist rejects logs, networks and arbitrary text instead of guessing blocked hosts',()=>{
  const r=C.analyze('# comment\n8.8.8.8/24\nsrc=1.1.1.1\nFailed password from 9.9.9.9\n8.8.8.8 # blocked export',{mode:'blocked'});assert.equal(r.summary.blocked,1);assert.equal(r.summary.skipped,3);assert.equal(r.rows[0].ip,'8.8.8.8');
});
test('blocklist excludes server and retains private addresses without geolocating them',()=>{
  const r=C.analyze('::ffff:8.8.8.8\n192.168.1.1\n::1',{mode:'blocked',target:'8.8.8.8'});assert.equal(r.summary.excluded,1);assert.equal(r.summary.blocked,2);assert.equal(r.summary.local,2);
});
test('geography distributions count unique IPs, not duplicated entries or unknown countries',()=>{
  const rows=[{ip:'8.8.8.8',count:100},{ip:'1.1.1.1',count:1},{ip:'9.9.9.9',count:1},{ip:'8.8.8.8',count:100}];const g=C.geographySummary(rows,new Map([['8.8.8.8',{country:'US',isp:'A'}],['1.1.1.1',{country:'AU',isp:'A'}]]));assert.equal(g.total,3);assert.equal(g.resolved,2);assert.equal(g.unknownCountry,1);assert.equal(g.providers[0].count,2);assert.equal(g.countries[0].count,1);assert.equal(g.countries[0].percent,33.3);
});
test('extracts the exact RouterOS address field from a MikroTik blocked row',()=>{
  const row='0 D list=bruteforce_blacklist address=81.43.77.44 creation-time=2026-12-06 00:57:00 timeout=17h19m28s dynamic=yes';
  const r=C.analyze(row,{mode:'blocked'});assert.equal(r.summary.blocked,1);assert.equal(r.rows[0].ip,'81.43.77.44');assert.equal(r.rows[0].blocked,true);assert.equal(r.rows[0].firstSeen,null);assert.equal(r.rows[0].failed,null);
});
test('RouterOS token parser ignores IPs and address= text inside quoted comments and other fields',()=>{
  assert.equal(C.blockAddress('8.8.8.8 # address=9.9.9.9'),'8.8.8.8');
  assert.equal(C.blockAddress('8.8.8.0/24 # address=9.9.9.9'),null);
  assert.equal(C.blockAddress('0 D comment="address=9.9.9.9 server 1.1.1.1" list=x address="8.8.8.8" dynamic=yes'),'8.8.8.8');
  assert.equal(C.blockAddress('add list="a b" comment="quoted \\"address=9.9.9.9\\"" address=8.8.8.8'),'8.8.8.8');
  for(const row of ['comment="address=9.9.9.9"','src-address=1.1.1.1','address=invalid comment="1.1.1.1"','address=8.8.8.8 address=1.1.1.1','address="8.8.8.8','address=8.8.8.8 comment="unterminated'])assert.equal(C.blockAddress(row),null,row);
});
test('RouterOS and plain entries deduplicate, exclude the target, and support IPv6',()=>{
  const r=C.analyze('0 D address=8.8.8.8 list=x\n8.8.8.8\nadd list=x address=2001:4860:4860:0:0:0:0:8888\n1 D address=::ffff:1.1.1.1 list=x',{mode:'blocked',target:'1.1.1.1'});assert.equal(r.summary.blocked,2);assert.equal(r.summary.duplicates,1);assert.equal(r.summary.excluded,1);assert.ok(r.rows.some(row=>row.ip==='2001:4860:4860::8888'));
});
test('RouterOS networks, ranges, invalid IPs and headers are skipped, never truncated to a host',()=>{
  const r=C.analyze('Flags: D - dynamic\n# LIST ADDRESS CREATION-TIME\n0 address=8.8.8.0/24\n1 address=8.8.8.8-8.8.8.9\n2 address=999.1.1.1\n3 address=2001:db8::/64',{mode:'blocked'});assert.equal(r.summary.blocked,0);assert.equal(r.summary.skipped,5);
});
