const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {PRODUCT_NAME,resolveProfilePath}=require('../lib/product.cjs');
const options=require('../public/icon-options.js');
const pkg=require('../package.json');
test('product branding and installer identity preserve upgrade compatibility',()=>{
 assert.equal(PRODUCT_NAME,'Black Hat analysis');assert.equal(pkg.build.productName,PRODUCT_NAME);assert.equal(pkg.build.nsis.shortcutName,PRODUCT_NAME);assert.equal(pkg.build.appId,'app.ipatlas.desktop');assert.equal(pkg.build.nsis.deleteAppDataOnUninstall,false);
});
test('profile selection reuses legacy history without copying or deleting data',()=>{
 const base=path.resolve('mock-app-data'),legacy=path.join(base,'IP Atlas'),old=path.join(base,'ip-atlas-desktop'),current=path.join(base,PRODUCT_NAME);
 const resolve=items=>resolveProfilePath(base,p=>items.includes(p));
 assert.equal(resolve([]),current);assert.equal(resolve([legacy]),legacy);assert.equal(resolve([old]),old);
 assert.equal(resolve([legacy,old,path.join(old,'Local Storage')]),old);
 assert.equal(resolve([current,legacy,path.join(legacy,'Local Storage')]),current);
});
test('ten numbered, local SVG proposals are shipped without changing the installed icon',()=>{
 assert.equal(options.length,10);assert.equal(new Set(options.map(i=>i.file)).size,10);
 for(const [index,item] of options.entries()){
  assert.equal(item.id,String(index+1).padStart(2,'0'));assert.match(item.file,/^\d{2}-[a-z-]+\.svg$/);
  const svg=fs.readFileSync(path.join(__dirname,'../public/icon-options',item.file),'utf8');assert.match(svg,/<svg/);assert.doesNotMatch(svg,/<script|(?:href|src)=["\']https?:|onload=|<image/);
 }
 assert.equal(pkg.build.win.icon,'public/icon.ico');
});
