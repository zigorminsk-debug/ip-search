// Rebuild the user-selected icon using the project's existing Playwright dependency.
// First install Chromium: npx playwright install chromium
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('@playwright/test');
async function main(){
 const root=path.join(__dirname,'..','public');
 const svg=await fs.readFile(path.join(root,'icon-options','02-gold-shield.svg'),'utf8');
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
 try{
  const page=await browser.newPage({deviceScaleFactor:1});
  const frames=[];
  for(const size of [16,24,32,48,64,128,256]){
   await page.setViewportSize({width:size,height:size});
   await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
   const png=await page.screenshot({type:'png',omitBackground:true});frames.push({size,png});
  }
  const header=Buffer.alloc(6+16*frames.length);header.writeUInt16LE(1,2);header.writeUInt16LE(frames.length,4);
  let offset=header.length;
  frames.forEach(({size,png},index)=>{const pos=6+16*index;header[pos]=header[pos+1]=size===256?0:size;header.writeUInt16LE(1,pos+4);header.writeUInt16LE(32,pos+6);header.writeUInt32LE(png.length,pos+8);header.writeUInt32LE(offset,pos+12);offset+=png.length;});
  await fs.writeFile(path.join(root,'icon.svg'),svg);
  await fs.writeFile(path.join(root,'icon.png'),frames.at(-1).png);
  await fs.writeFile(path.join(root,'icon.ico'),Buffer.concat([header,...frames.map(f=>f.png)]));
  console.log('Applied icon 02: Gold shield. SVG, 256px PNG and multi-resolution Windows ICO (16–256px).');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
