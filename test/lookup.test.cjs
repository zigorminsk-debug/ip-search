const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateIP, isLocal, normalize, lookup } = require('../lib/lookup.cjs');
const fixture = { success:true, ip:'8.8.8.8',country:'United States',country_code:'US',continent:'North America',city:'Mountain View',latitude:37.386,longitude:-122.0838,connection:{isp:'Google LLC',org:'Google LLC',asn:15169,domain:'google.com'},timezone:{id:'America/Los_Angeles',utc:'-08:00'} };
test('accepts IPv4, IPv6, whitespace, and own-IP request',()=>{
  for(const ip of ['8.8.8.8','2001:4860:4860::8888','::ffff:8.8.8.8',''])assert.equal(validateIP(` ${ip} `),ip);
});
test('rejects URLs, hostnames, zones and malformed values',()=>{
  for(const ip of ['8.8.8.999','localhost','https://8.8.8.8','8.8.8.8/24','8.8.8.8?x=1','01.2.3.4','fe80::1%eth0',null,{},'x'.repeat(100)])assert.throws(()=>validateIP(ip));
  assert.throws(()=>validateIP('',false));
});
test('recognizes local, private, carrier-grade and special addresses',()=>{
  for(const ip of ['127.0.0.1','10.0.0.1','192.168.1.1','172.16.0.1','172.31.255.255','169.254.1.1','100.64.0.1','224.0.0.1','255.255.255.255','::','::1','0:0:0:0:0:0:0:1','fc00::1','fd00::1','fe80::1','ff02::1','::ffff:192.168.1.1','::ffff:127.0.0.1','::ffff:c0a8:101'])assert.equal(isLocal(ip),true,ip);
  for(const ip of ['8.8.8.8','1.1.1.1','172.15.0.1','172.32.0.1','2001:4860:4860::8888','::ffff:8.8.8.8'])assert.equal(isLocal(ip),false,ip);
});
test('normalizes API fields and marks missing fields instead of inventing values',()=>{
  const d=normalize(fixture);assert.equal(d.isp,'Google LLC');assert.equal(d.asn,15169);assert.equal(d.type,'IPv4');assert.equal(d.region,'');assert.equal(d.source,'ipwho.is');assert.ok(Date.parse(d.fetchedAt));
  const empty=normalize({ip:'1.1.1.1',latitude:999,longitude:'1',connection:{asn:'123'}});assert.equal(empty.latitude,null);assert.equal(empty.longitude,null);assert.equal(empty.asn,null);
});
test('rejects API failure and invalid API address',()=>{
  assert.throws(()=>normalize({success:false}));assert.throws(()=>normalize({ip:'<script>'}));assert.throws(()=>normalize(null));
});
test('requests only the fixed HTTPS provider with validated address',async()=>{
  let called=false;const d=await lookup('8.8.8.8',async(url,options)=>{called=true;assert.equal(url,'https://ipwho.is/8.8.8.8');assert.ok(options.signal);return {ok:true,json:async()=>fixture};});assert.ok(called);assert.equal(d.ip,'8.8.8.8');
});
test('own IP uses empty provider path',async()=>{
  await lookup('',async url=>{assert.equal(url,'https://ipwho.is/');return {ok:true,json:async()=>fixture};});
});
test('local and invalid addresses never invoke network',async()=>{
  for(const ip of ['10.0.0.1','::1','https://example.com'])await assert.rejects(lookup(ip,()=>{assert.fail('must not fetch');}));
});
test('handles provider rate limit, failure, timeout and invalid JSON',async()=>{
  await assert.rejects(lookup('8.8.8.8',async()=>({ok:false,status:429})),e=>e.status===429);
  await assert.rejects(lookup('8.8.8.8',async()=>({ok:false,status:503})),e=>e.status===502);
  await assert.rejects(lookup('8.8.8.8',async()=>{throw new Error('network');}),e=>e.status===502);
  await assert.rejects(lookup('8.8.8.8',async()=>({ok:true,json:async()=>{throw new Error('JSON');}})),e=>e.status===502);
});
