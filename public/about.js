(function(){
 'use strict';
 const gallery=document.querySelector('#icon-options'),dialog=document.querySelector('#icon-preview');
 for(const item of window.IconOptions){
  const card=document.createElement('article');card.className='icon-option';if(item.id==='02'){card.classList.add('selected');card.setAttribute('aria-label','Установленная иконка: 02 — Золотой щит');}
  const button=document.createElement('button');button.type='button';button.className='icon-preview-button';button.setAttribute('aria-label',`Рассмотреть иконку ${item.id}: ${item.title}`);
  const image=document.createElement('img');image.src=`icon-options/${item.file}`;image.alt=`Вариант ${item.id} — ${item.title}`;image.width=112;image.height=112;
  button.append(image);button.addEventListener('click',()=>{document.querySelector('#icon-preview-image').src=image.src;document.querySelector('#icon-preview-image').alt=image.alt;document.querySelector('#icon-preview-title').textContent=`${item.id} · ${item.title}`;document.querySelector('#icon-preview-description').textContent=item.description;dialog.showModal();});
  const title=document.createElement('h3');title.textContent=`${item.id} · ${item.title}${item.id==='02'?' ✓':''}`;
  const download=document.createElement('a');download.href=`icon-options/${item.file}`;download.download=item.file;download.textContent='Скачать SVG';
  card.append(button,title,download);gallery.append(card);
 }
 document.querySelector('#icon-preview-close').addEventListener('click',()=>dialog.close());
 window.addEventListener('keydown',event=>{if(event.key==='F1'){event.preventDefault();location.hash='about';}});
})();
