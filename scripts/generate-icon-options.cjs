// Original geometric SVG proposals. No external assets or runtime dependencies.
const fs=require('node:fs');
const path=require('node:path');
const hat=(accent='#5fe0e9',ink='#111827')=>`<path d="M73 146 89 79Q106 65 128 75Q151 65 167 79L183 146Q130 126 73 146Z" fill="${ink}"/><path d="M80 122Q129 110 176 122L180 138Q128 126 76 138Z" fill="${accent}"/><path d="M39 151Q74 135 128 145Q182 135 217 151Q227 174 128 177Q30 174 39 151Z" fill="${ink}"/>`;
const designs=[
 ['01-radar-hat','#11253c','#173e55',`<g fill="none" stroke="#4fd1df" opacity=".5"><circle cx="128" cy="128" r="93"/><circle cx="128" cy="128" r="75"/><path d="M128 28v25M28 128h25M203 128h25M128 203v25"/></g>${hat('#58e0e7','#071425')}<circle cx="195" cy="68" r="8" fill="#77f3d8"/>`],
 ['02-gold-shield','#171b26','#333545',`<path d="m128 29 83 30v68q0 62-83 101-83-39-83-101V59Z" fill="#d8ad57"/><path d="m128 42 70 26v59q0 51-70 86-70-35-70-86V68Z" fill="#222839"/><g transform="translate(13 10) scale(.9)">${hat('#e7be68','#090f1b')}</g>`],
 ['03-red-globe','#391c2c','#5b2941',`<g fill="none" stroke="#de8194" stroke-width="4"><circle cx="128" cy="128" r="91"/><ellipse cx="128" cy="128" rx="45" ry="91"/><path d="M37 128h182M51 82h154M51 174h154"/></g><g transform="rotate(-12 128 128)">${hat('#ff667d','#170d1b')}</g>`],
 ['04-cyan-hex','#092d36','#12505a',`<path d="m128 23 91 52v106l-91 52-91-52V75Z" fill="none" stroke="#68d7dc" stroke-width="5"/><path d="M42 78 81 100m134-22-39 22M128 177v48" stroke="#68d7dc" stroke-width="4"/>${hat('#70ebe3','#082027')}<g fill="#a2f7e8"><circle cx="39" cy="76" r="8"/><circle cx="217" cy="76" r="8"/><circle cx="128" cy="229" r="8"/></g>`],
 ['05-forensic','#e9efff','#cedbff',`<circle cx="115" cy="112" r="72" fill="#f9fbff" stroke="#6076ce" stroke-width="12"/><path d="m169 167 47 48" stroke="#334677" stroke-width="22" stroke-linecap="round"/><g transform="translate(14 14) scale(.8)">${hat('#6076ce','#202c4b')}</g>`],
 ['06-watchful-eye','#1c2e24','#294a34',`<path d="M20 145q108-119 216 0-108 103-216 0Z" fill="#a9d384"/><circle cx="128" cy="139" r="48" fill="#294832"/><circle cx="128" cy="139" r="22" fill="#d7eea9"/><g transform="translate(26 -5) scale(.8)">${hat('#bfe692','#111f19')}</g>`],
 ['07-fingerprint','#352348','#533066',`<g fill="none" stroke="#ba93db" stroke-width="5" stroke-linecap="round"><path d="M64 183v-49a64 64 0 0 1 128 0v34q0 30-19 51M82 207v-73a46 46 0 0 1 92 0v40q0 27-17 47M101 221v-87a27 27 0 0 1 54 0v43q0 24-12 45M126 135v87"/></g><g transform="translate(24 -2) scale(.82)">${hat('#e2bcfa','#20132d')}</g>`],
 ['08-bh-monogram','#e7e9ee','#bfc6d2',`<g fill="none" stroke="#152033" stroke-width="12" stroke-linejoin="round"><path d="M68 151h26q35 0 35 21 0 15-17 18 22 3 22 20 0 22-40 22H68Zm0 38h39M157 151v81m43-81v81m-43-40h43"/></g><g transform="translate(27 -26) scale(.8)">${hat('#8b97aa','#142033')}</g>`],
 ['09-server-guard','#4a2b20','#7b4327',`<g fill="#f9d6a3" stroke="#f0ac67" stroke-width="3"><rect x="44" y="151" width="168" height="31" rx="7"/><rect x="44" y="193" width="168" height="31" rx="7"/></g><g fill="#a46036"><circle cx="65" cy="166" r="5"/><circle cx="65" cy="208" r="5"/><path d="M161 163h30v6h-30zm0 42h30v6h-30z"/></g><g transform="translate(9 -18) scale(.94)">${hat('#ffb46d','#261d20')}</g>`],
 ['10-geopin','#232345','#454278',`<path d="M128 234S42 160 42 101a86 86 0 0 1 172 0c0 59-86 133-86 133Z" fill="#aaa6ee"/><circle cx="128" cy="106" r="61" fill="#eeedff"/><g transform="translate(36 20) scale(.72)">${hat('#8a82cd','#252547')}</g>`]
];
for(const [name,top,bottom,content] of designs){
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="256" height="256" rx="56" fill="url(#bg)"/>${content}</svg>\n`;
 fs.writeFileSync(path.join(__dirname,'../public/icon-options',name+'.svg'),svg);
}
console.log('10 SVG icon proposals generated. Existing app icon is unchanged.');
