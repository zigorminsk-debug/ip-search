const {test}=require('node:test');
const assert=require('node:assert/strict');
const Links=require('../public/atlas-links.js');
const {buildHTML}=require('../public/html-report.js');
const data=()=>({application:'Black Hat analysis 1.4.0',mode:'blocked',generatedAt:'2026-12-06T12:00:00Z',execution:{phase:'stopped',done:1,total:2,failed:0},disclaimer:'Данные из списка',summary:{unique:2},geography:{total:2,resolved:1,unknownCountry:1,countries:[{name:'Australia',count:1,percent:50}],providers:[]},destination:{ip:'9.9.9.9',country:'Belarus',latitude:53.9,longitude:27.56},sources:[{ip:'1.1.1.1',blocked:true,signal:'blocked',count:1,geo:{country:'Australia',isp:'Provider',latitude:-27,longitude:153}},{ip:'192.168.1.1',blocked:true,signal:'blocked',count:1,geo:null}]});
test('Google Maps URLs are built only from valid numeric coordinates',()=>{
 assert.equal(Links.googleMapsURL(53.9,27.56),'https://www.google.com/maps/search/?api=1&query=53.9%2C27.56');
 for(const [lat,lon] of [[null,0],['53',0],[NaN,0],[Infinity,0],[91,0],[0,-181]])assert.equal(Links.googleMapsURL(lat,lon),null);
 assert.ok(Links.googleMapsURL(0,0));assert.ok(Links.googleMapsURL(-90,180));
});
test('external application opener allows only generated Maps URLs and verified developer contacts',()=>{
 for(const url of [Links.googleMapsURL(0,0),Links.googleMapsURL(-0.0000001,180),Links.developer.website,Links.developer.contacts,Links.developer.phoneURL,Links.developer.emailURL])assert.equal(Links.allowedExternal(url),true,url);
 for(const url of ['file:///C:/Windows/System32/cmd.exe','javascript:alert(1)','https://evil.test/','https://csl.by.evil.test/','https://csl.by/anything','mailto:other@csl.by','mailto:info@csl.by?body=private','tel:+375291111111','https://www.google.com/maps/search/?api=1&query=91%2C0','https://www.google.com/maps/search/?api=1&query=0%2C0&other=data','https://www.google.com/maps/search/?api=1&query=%2C','https://www.google.com.evil.test/maps/search/?api=1&query=0%2C0',null,{}])assert.equal(Links.allowedExternal(url),false,String(url));
});
test('standalone HTML report has clickable map, server IP and country, contacts, complete table and partial status',()=>{
 const html=buildHTML(data());assert.match(html,/<!doctype html>/);assert.ok(html.includes('9.9.9.9 · Belarus'));assert.ok(html.includes('1.1.1.1'));assert.ok(html.includes('192.168.1.1'));assert.ok(html.includes('Остановлено пользователем'));assert.ok(html.includes('1 / 2'));assert.ok(html.includes('https://www.google.com/maps/search/?api=1&amp;query=-27%2C153'));assert.ok(html.includes('mailto:info@csl.by'));assert.ok(html.includes('tel:+375293371412'));assert.ok(html.includes('data:image/svg+xml;base64,'));assert.ok(!/<script\b|<link\b|<iframe\b|<form\b/i.test(html));assert.ok(html.includes("default-src 'none'"));
});
test('all untrusted report text is escaped, including errors, provider names and server labels',()=>{
 const d=data(),attack='<img src=x onerror=alert(1)><script>alert(1)</script>';d.destination.country=attack;d.sources[0].geo.isp=attack;d.sources[1].geoError=attack;d.geography.countries[0].name=attack;d.disclaimer=attack;const html=buildHTML(d);assert.ok(!html.includes(attack));assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));assert.ok(!/<img\s+src=x|<script>/i.test(html));
});
test('missing or invalid coordinates never become guessed links and country stays unknown',()=>{
 const d=data();d.destination={ip:'10.0.0.1',latitude:5,longitude:6,manual:true};d.sources[0].geo.latitude=99;const html=buildHTML(d);assert.ok(html.includes('10.0.0.1 · Страна не определена'));assert.ok(html.includes('Нет координат'));assert.ok(!html.includes('query=99'));assert.ok(!html.includes('query=null'));assert.ok(!html.includes('query=undefined'));
});
test('HTML report includes all rows beyond map limit and does not use log content',()=>{
 const d=data();d.sources=Array.from({length:205},(_,i)=>({ip:`8.8.${Math.floor(i/255)}.${i%255}`,blocked:true,signal:'blocked',count:1,geo:{latitude:0,longitude:0,country:'Test'}}));const html=buildHTML(d);assert.equal((html.match(/<tr><td><strong>/g)||[]).length,205);assert.ok(html.includes('все 205 источников'));assert.ok(!html.includes('sshd:'));
});
test('blocked report caption and optional organization are escaped; logs keep a distinct caption',()=>{
 const d=data();d.organization='ООО «Тест» <img src=x onerror=alert(1)>';
 const html=buildHTML(d);assert.ok(html.includes('Black Hat analysis · Заблокированные IP адреса в результате попытки вторжения в информационную сеть предприятия.'));assert.ok(html.includes('Организация:</strong> ООО «Тест» &lt;img'));assert.ok(!html.includes('<img src=x'));
 d.organization='  ';assert.ok(!buildHTML(d).includes('class="report-organization"'));d.mode='logs';assert.ok(buildHTML(d).includes('Black Hat analysis · Эвристический анализ журнала входов'));assert.ok(!buildHTML(d).includes('Заблокированные IP адреса в результате'));
});
