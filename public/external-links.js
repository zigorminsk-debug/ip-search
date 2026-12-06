(function(){
  'use strict';
  document.addEventListener('click',async event=>{
    const link=event.target.closest?.('a[data-external]');if(!link)return;
    const url=link.getAttribute('href');
    if(!window.AtlasLinks.allowedExternal(url)){event.preventDefault();toast('Эта внешняя ссылка не разрешена.');return;}
    if(window.atlas?.desktop){event.preventDefault();try{const result=await window.atlas.openExternal(url);if(result.error)toast(result.error);}catch{toast('Не удалось открыть внешнюю ссылку.');}}
  });
})();
