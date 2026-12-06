const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { lookup } = require('./lib/lookup.cjs');
const assets = { '/': ['index.html','text/html; charset=utf-8'], '/index.html': ['index.html','text/html; charset=utf-8'], '/app.js': ['app.js','text/javascript; charset=utf-8'], '/style.css': ['style.css','text/css; charset=utf-8'], '/world.svg': ['world.svg','image/svg+xml'], '/icon.svg': ['icon.svg','image/svg+xml'] };
assets['/traffic-core.js'] = ['traffic-core.js','text/javascript; charset=utf-8'];
assets['/traffic.js'] = ['traffic.js','text/javascript; charset=utf-8'];
for(const file of ['atlas-links.js','world-map.js','html-report.js','interactive-map.js','external-links.js','icon-options.js','about.js'])assets['/'+file]=[file,'text/javascript; charset=utf-8'];
for(const item of require('./public/icon-options.js'))assets['/icon-options/'+item.file]=['icon-options/'+item.file,'image/svg+xml'];
let active = 0;
const server = http.createServer(async (req,res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  const url = new URL(req.url, 'http://localhost');
  if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
  if (url.pathname === '/api/lookup') {
    res.setHeader('Content-Type','application/json; charset=utf-8'); res.setHeader('Cache-Control','no-store');
    if (active >= 6) { res.writeHead(429); return res.end(JSON.stringify({error:'Слишком много запросов. Повторите позже.'})); }
    active++;
    try { const data = await lookup(url.searchParams.get('ip') || ''); res.end(JSON.stringify({ data })); }
    catch (error) { res.writeHead(error.status || 500); res.end(JSON.stringify({ error: error.message, status: error.status || 500 })); }
    finally { active--; }
    return;
  }
  const asset = assets[url.pathname];
  if (!asset) { res.writeHead(404); return res.end('Not found'); }
  try { res.setHeader('Content-Type',asset[1]); res.end(await fs.readFile(path.join(__dirname,'public',asset[0]))); }
  catch { res.writeHead(500); res.end('Unable to load asset'); }
});
server.listen(Number(process.env.PORT) || 3000,'0.0.0.0', () => console.log('Black Hat analysis: http://0.0.0.0:' + server.address().port));
