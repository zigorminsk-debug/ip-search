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
test('ten numbered, local SVG proposals are shipped for preview',()=>{
 assert.equal(options.length,10);assert.equal(new Set(options.map(i=>i.file)).size,10);
 for(const [index,item] of options.entries()){
  assert.equal(item.id,String(index+1).padStart(2,'0'));assert.match(item.file,/^\d{2}-[a-z-]+\.svg$/);
  const svg=fs.readFileSync(path.join(__dirname,'../public/icon-options',item.file),'utf8');assert.match(svg,/<svg/);assert.doesNotMatch(svg,/<script|(?:href|src)=["\']https?:|onload=|<image/);
 }
 assert.equal(pkg.build.win.icon,'public/icon.ico');
});

test('selected gold shield is used by SVG, Electron PNG and multi-resolution Windows ICO',()=>{
 const read=name=>fs.readFileSync(path.join(__dirname,'../public',name));
 assert.deepEqual(read('icon.svg'),read('icon-options/02-gold-shield.svg'));
 const png=read('icon.png'),ico=read('icon.ico');
 assert.equal(ico.readUInt16LE(0),0);assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),7);
 const sizes=[16,24,32,48,64,128,256];let end=6+16*sizes.length;
 sizes.forEach((size,index)=>{
  const pos=6+16*index;assert.equal(ico[pos]||256,size);assert.equal(ico[pos+1]||256,size);assert.equal(ico.readUInt16LE(pos+6),32);
  const length=ico.readUInt32LE(pos+8),offset=ico.readUInt32LE(pos+12);assert.equal(offset,end);end+=length;
  const frame=ico.subarray(offset,end);assert.equal(frame.subarray(1,4).toString(),'PNG');assert.equal(frame.readUInt32BE(16),size);assert.equal(frame.readUInt32BE(20),size);if(size===256)assert.deepEqual(frame,png);
 });
 assert.equal(end,ico.length);assert.equal(pkg.build.nsis.installerIcon,'public/icon.ico');assert.equal(pkg.build.nsis.uninstallerIcon,'public/icon.ico');
});
