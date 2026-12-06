const path=require('node:path');
const fs=require('node:fs');
const PRODUCT_NAME='Black Hat analysis';
// Keep the old installer ID and localStorage keys. Reuse an existing profile in place.
function resolveProfilePath(appData,exists=fs.existsSync){
 const current=path.join(appData,PRODUCT_NAME);
 if(exists(current))return current;
 const legacy=['IP Atlas','ip-atlas-desktop'].map(name=>path.join(appData,name));
 return legacy.find(p=>exists(path.join(p,'Local Storage')))||legacy.find(p=>exists(p))||current;
}
module.exports={PRODUCT_NAME,resolveProfilePath};
