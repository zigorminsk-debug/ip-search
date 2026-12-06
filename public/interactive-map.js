/* Dependency-free pan/zoom. Map images, nodes, labels and paths share one SVG viewBox. */
(function(){
  'use strict';
  const svg=document.querySelector('#traffic-map-svg'),badge=document.querySelector('#traffic-map-zoom');
  let zoom=1,x=0,y=0,drag=null;
  function update(){const w=1000/zoom,h=500/zoom;x=Math.max(0,Math.min(1000-w,x));y=Math.max(0,Math.min(500-h,y));svg.setAttribute('viewBox',`${x} ${y} ${w} ${h}`);badge.textContent=`${Math.round(zoom*100)}%`;document.querySelector('#traffic-map-zoom-in').disabled=zoom>=8;document.querySelector('#traffic-map-zoom-out').disabled=zoom<=1;}
  function setZoom(next,fx=.5,fy=.5){const before=zoom;zoom=Math.max(1,Math.min(8,next));x+=fx*(1000/before-1000/zoom);y+=fy*(500/before-500/zoom);update();}
  document.querySelector('#traffic-map-zoom-in').addEventListener('click',()=>setZoom(zoom*1.5));
  document.querySelector('#traffic-map-zoom-out').addEventListener('click',()=>setZoom(zoom/1.5));
  document.querySelector('#traffic-map-reset').addEventListener('click',()=>{zoom=1;x=0;y=0;update();});
  svg.addEventListener('wheel',event=>{if(!event.ctrlKey)return;event.preventDefault();const r=svg.getBoundingClientRect();setZoom(zoom*(event.deltaY<0?1.2:1/1.2),(event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height);},{passive:false});
  svg.addEventListener('pointerdown',event=>{if(event.button!==0||event.target.closest('a'))return;const r=svg.getBoundingClientRect();drag={id:event.pointerId,mx:event.clientX,my:event.clientY,x,y,w:r.width,h:r.height};svg.setPointerCapture(event.pointerId);svg.classList.add('is-dragging');});
  svg.addEventListener('pointermove',event=>{if(!drag||drag.id!==event.pointerId)return;x=drag.x-(event.clientX-drag.mx)*1000/zoom/drag.w;y=drag.y-(event.clientY-drag.my)*500/zoom/drag.h;update();});
  function release(){drag=null;svg.classList.remove('is-dragging');}
  svg.addEventListener('pointerup',release);svg.addEventListener('pointercancel',release);svg.addEventListener('lostpointercapture',release);
  svg.addEventListener('keydown',event=>{if(event.target!==svg)return;const step=60/zoom;if(event.key==='+'||event.key==='=')setZoom(zoom*1.5);else if(event.key==='-')setZoom(zoom/1.5);else if(event.key==='0'){zoom=1;x=0;y=0;update();}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){if(event.key==='ArrowLeft')x-=step;if(event.key==='ArrowRight')x+=step;if(event.key==='ArrowUp')y-=step;if(event.key==='ArrowDown')y+=step;update();}else return;event.preventDefault();});
  window.addEventListener('atlas:reset-map',()=>{zoom=1;x=0;y=0;update();});
  const image=document.createElementNS('http://www.w3.org/2000/svg','image');image.id='traffic-map-base';image.setAttribute('href',window.AtlasWorld.image);image.setAttribute('width','1000');image.setAttribute('height','500');svg.append(image);update();
})();
