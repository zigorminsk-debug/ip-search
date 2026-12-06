'use strict';
const $ = selector => document.querySelector(selector);
const icons = {
 search:'<circle cx="10.7" cy="10.7" r="6.7"/><path d="m16 16 4.5 4.5"/>',
 history:'<path d="M3 10a9 9 0 1 1 1.5 7M3 4v6h6m3-4v6l4 2"/>',
 star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>',
 settings:'<path d="m9 3-.6 2.2-2 .9-2.1-.6-2 3.5 1.6 1.6v2.8L2.3 15l2 3.5 2.1-.6 2 .9L9 21h6l.6-2.2 2-.9 2.1.6 2-3.5-1.6-1.6v-2.8L21.7 9l-2-3.5-2.1.6-2-.9L15 3Z"/><circle cx="12" cy="12" r="3"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 6.5h14M5 17.5h14"/>',
 radar:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/><path d="m12 12 8-8M12 1v2M12 21v2M1 12h2M21 12h2"/>',
 locate:'<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
 shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
 download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
 copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v13h5"/>',
 building:'<path d="M3 21h18M5 21V5h9v16m0-12h5v12M8 8h3m-3 4h3m-3 4h3m5-3h1m-1 4h1"/>',
 pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 network:'<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M5 16v-4h14v4"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>'
};
function icon(name) { return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.globe}</svg>`; }
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
const demo = {ip:'8.8.8.8',type:'IPv4',country:'United States',countryCode:'US',continent:'North America',region:'California',city:'Mountain View',postal:'94035',latitude:37.386,longitude:-122.0838,isp:'Google LLC',organization:'Google LLC',asn:15169,domain:'google.com',timezone:'America/Los_Angeles',utc:'-08:00',callingCode:'1',capital:'Washington D.C.',source:'ipwho.is',fetchedAt:null};
function load(key, fallback) { try { const v=JSON.parse(localStorage.getItem('ipatlas.'+key)); return v === null ? fallback : v; } catch { return fallback; } }
function validRecord(r) { return r && typeof r.ip === 'string' && r.ip.length <= 64 && typeof r.country === 'string' && (r.fetchedAt === null || typeof r.fetchedAt === 'string'); }
let history = load('history', []); if (!Array.isArray(history)) history=[]; history=history.filter(validRecord).slice(0,50);
let favorites = load('favorites', []); if (!Array.isArray(favorites)) favorites=[]; favorites=favorites.filter(validRecord).slice(0,100);
let saveHistory = load('saveHistory', true) !== false;
let current = demo, isDemo = true, busy = false, toastTimer, generation = 0;
function persist(key,value) { try { localStorage.setItem('ipatlas.'+key,JSON.stringify(value)); } catch { toast('Не удалось сохранить данные: хранилище недоступно или заполнено.'); } }
function toast(message) { clearTimeout(toastTimer); $('#toast').textContent=message; $('#toast').hidden=false; toastTimer=setTimeout(() => { $('#toast').hidden=true; },4000); }
const text = (selector,value) => { $(selector).textContent = value === null || value === undefined || value === '' ? '—' : String(value); };
function date(value) { const d=new Date(value); return value && !Number.isNaN(d.getTime()) ? d.toLocaleString('ru-RU',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : 'Нет даты'; }
function coordinates(d) { return Number.isFinite(d.latitude) && Number.isFinite(d.longitude) ? `${Math.abs(d.latitude).toFixed(4)}° ${d.latitude>=0?'N':'S'}, ${Math.abs(d.longitude).toFixed(4)}° ${d.longitude>=0?'E':'W'}` : '—'; }
function updateCounts() { text('#history-count',history.length); text('#favorite-count',favorites.length); }
function render() {
  const d=current;
  text('#result-ip',d.ip); $('#result-ip').classList.toggle('long-ip',d.ip.length>16);
  text('#ip-type',d.type); text('#result-country',d.country); text('#country-flag',d.countryCode);
  $('#country-flag').title=d.country || '';
  text('#result-location',[d.city,d.region].filter(Boolean).join(', '));
  text('#result-isp',d.isp); text('#result-org',d.organization); text('#result-asn',d.asn ? `AS${d.asn}` : '—');
  text('#map-location',[d.region,d.country].filter(Boolean).join(', ')); text('#map-coordinates',coordinates(d));
  const marker=$('#map-marker');
  marker.hidden=!(Number.isFinite(d.longitude) && Number.isFinite(d.latitude));
  if (!marker.hidden) { marker.style.left=`${(d.longitude+180)/360*100}%`; marker.style.top=`${(90-d.latitude)/180*100}%`; text('#map-label',d.city || d.country); }
  const details=[['globe','Континент',d.continent],['clock','Часовой пояс',d.timezone],['pin','Координаты',coordinates(d)],['network','Домен организации',d.domain],['mail','Почтовый индекс',d.postal],['clock','Смещение UTC',d.utc ? `UTC ${d.utc}` : '—']];
  const grid=$('#detail-grid'); grid.replaceChildren();
  details.forEach(([symbol,label,value]) => {
    const card=document.createElement('div'); card.className='detail-card';
    const image=document.createElement('span'); image.className='detail-icon'; image.innerHTML=icon(symbol);
    const content=document.createElement('div'), title=document.createElement('div'), val=document.createElement('div');
    title.className='detail-label';title.textContent=label;val.className='detail-value';val.textContent=value || '—';
    content.append(title,val);card.append(image,content);grid.append(card);
  });
  $('#demo-notice').hidden=!isDemo;
  text('#result-state',isDemo?'Демо-пример':'Готово');
  text('#updated-at',isDemo?'Демонстрационный пример':`Обновлено: ${date(d.fetchedAt)}`);
  const saved=favorites.some(r=>r.ip===d.ip);
  text('#favorite-label',saved?'В избранном':'В избранное');
  $('#favorite-button').setAttribute('aria-pressed',String(saved));
  updateCounts();
}
function setBusy(value) {
  busy=value; document.body.classList.toggle('loading',value);
  $('#result-content').setAttribute('aria-busy',String(value));
  document.querySelectorAll('#search-form button').forEach(b=>{b.disabled=value;});
  $('#favorite-button').disabled=value;$('#export-button').disabled=value;$('#copy-ip').disabled=value;
  $('#search-button').replaceChildren(document.createTextNode(value?'Ищем информацию…':'Найти информацию '));
  if (!value) { const arrow=document.createElement('span');arrow.textContent='↗';$('#search-button').append(arrow); }
  if (value) text('#result-state','Поиск…');
}
async function search(ip) {
  if (busy) return;
  $('#search-error').hidden=true;
  setBusy(true);
  const requestGeneration = generation;
  try {
    let result;
    if (window.atlas) result=await window.atlas.lookup(ip);
    else { const response=await fetch(`/api/lookup?ip=${encodeURIComponent(ip)}`,{signal:AbortSignal.timeout(16000)}); result=await response.json(); }
    if (requestGeneration !== generation) return;
    if (result.error) throw new Error(result.error);
    if (!validRecord(result.data)) throw new Error('Сервис вернул некорректный ответ. Повторите запрос.');
    current=result.data;isDemo=false;$('#ip-input').value=current.ip;
    if (saveHistory) { history=[current,...history.filter(r=>r.ip!==current.ip)].slice(0,50);persist('history',history); }
    render();
  } catch (e) { if (requestGeneration !== generation) return; $('#search-error').textContent=e.name==='TimeoutError'?'Сервис не ответил вовремя. Повторите запрос.':(e.message || 'Не удалось выполнить запрос.');$('#search-error').hidden=false; }
  finally { setBusy(false);text('#result-state',isDemo?'Демо-пример':'Готово'); }
}
$('#search-form').addEventListener('submit',e=>{e.preventDefault();const ip=$('#ip-input').value.trim();if(!ip){$('#search-error').textContent='Введите IP-адрес или нажмите «Мой IP».';$('#search-error').hidden=false;$('#ip-input').focus();return;}search(ip);});
$('#own-ip').addEventListener('click',()=>search(''));
$('#clear-input').addEventListener('click',()=>{$('#ip-input').value='';$('#ip-input').focus();$('#search-error').hidden=true;});
document.querySelectorAll('[data-ip]').forEach(b=>b.addEventListener('click',()=>{$('#ip-input').value=b.dataset.ip;search(b.dataset.ip);}));
$('#copy-ip').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(current.ip);toast('IP-адрес скопирован');}catch{toast('Копирование недоступно. Выделите IP-адрес вручную.');}});
$('#favorite-button').addEventListener('click',()=>{
  if(isDemo){toast('Сначала выполните поиск: демо-пример нельзя сохранить.');return;}
  const exists=favorites.some(r=>r.ip===current.ip);
  if(!exists && favorites.length>=100){toast('В избранном уже 100 адресов. Удалите ненужные.');return;}
  favorites=exists?favorites.filter(r=>r.ip!==current.ip):[current,...favorites];persist('favorites',favorites);render();toast(exists?'Адрес удалён из избранного':'Адрес добавлен в избранное');
});
$('#export-button').addEventListener('click',()=>{
  if(isDemo){toast('Сначала выполните поиск, чтобы экспортировать актуальные данные.');return;}
  const blob=new Blob([JSON.stringify(current,null,2)],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`black-hat-analysis-${current.ip.replaceAll(':','-')}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Результат экспортирован в JSON');
});
const viewNames={about:'О программе',traffic:'Анализ атак',search:'Поиск IP',history:'История запросов',favorites:'Избранное',settings:'Настройки'};
function switchView(name) {
  if(!viewNames[name]) name='search';
  document.querySelectorAll('.view').forEach(v=>{v.hidden=v.id!==`view-${name}`;});
  document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===name);if(b.dataset.view===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  text('#breadcrumb-title',viewNames[name]);if(name==='history'||name==='favorites')renderList(name);
}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{location.hash=b.dataset.view;}));
window.addEventListener('hashchange',()=>switchView(location.hash.slice(1)));
function renderList(name) {
  const container=$(`#${name}-list`),records=name==='history'?history:favorites;container.replaceChildren();
  if(!records.length){
    const empty=document.createElement('div');empty.className='empty-state';empty.innerHTML=icon(name==='history'?'history':'star');
    const h=document.createElement('h2');h.textContent=name==='history'?'Здесь начнётся ваша история':'Важные адреса — в одном месте';
    const p=document.createElement('p');p.textContent=name==='history'?'Выполните первый поиск, и результат появится здесь.':'Нажмите «В избранное» после поиска, чтобы сохранить адрес.';
    const b=document.createElement('button');b.className='button primary';b.textContent='Перейти к поиску';b.addEventListener('click',()=>{location.hash='search';});empty.append(h,p,b);container.append(empty);return;
  }
  records.forEach(record=>{
    const row=document.createElement('div');row.className='saved-row';
    const badge=document.createElement('span');badge.className='country-flag';badge.textContent=record.countryCode||'IP';
    const info=document.createElement('div');info.className='saved-info';const ip=document.createElement('strong');ip.textContent=record.ip;const p=document.createElement('p');p.textContent=[record.country,record.isp].filter(Boolean).join(' · ');info.append(ip,p);
    const time=document.createElement('span');time.className='saved-date';time.textContent=date(record.fetchedAt);
    const open=document.createElement('button');open.className='button secondary';open.textContent='Открыть';open.addEventListener('click',()=>{if(busy){toast('Дождитесь завершения текущего запроса.');return;}current=record;isDemo=false;$('#ip-input').value=record.ip;$('#search-error').hidden=true;render();location.hash='search';toast('Сохранённый результат. Для обновления нажмите «Найти информацию».');});
    const remove=document.createElement('button');remove.className='icon-button';remove.innerHTML=icon('trash');remove.setAttribute('aria-label',`Удалить ${record.ip}`);remove.addEventListener('click',()=>{if(name==='history'){history=history.filter(r=>r.ip!==record.ip);persist('history',history);}else{favorites=favorites.filter(r=>r.ip!==record.ip);persist('favorites',favorites);}renderList(name);render();});
    row.append(badge,info,time,open,remove);container.append(row);
  });
}
let pendingConfirm=null;
function confirmAction(title,callback){text('#confirm-title',title);pendingConfirm=callback;$('#confirm-dialog').showModal();}
$('#confirm-cancel').addEventListener('click',()=>{$('#confirm-dialog').close();pendingConfirm=null;});
$('#confirm-ok').addEventListener('click',()=>{$('#confirm-dialog').close();if(pendingConfirm)pendingConfirm();pendingConfirm=null;});
$('#confirm-dialog').addEventListener('cancel',()=>{pendingConfirm=null;});
$('#clear-history').addEventListener('click',()=>{if(!history.length){toast('История уже пуста');return;}confirmAction('Очистить историю запросов?',()=>{history=[];persist('history',history);renderList('history');updateCounts();toast('История очищена');});});
$('#save-history').checked=saveHistory;
$('#save-history').addEventListener('change',e=>{saveHistory=e.target.checked;persist('saveHistory',saveHistory);toast(saveHistory?'История включена':'Новые запросы не будут сохраняться');});
$('#delete-data').addEventListener('click',()=>confirmAction('Удалить историю, избранное и текущий анализ?',()=>{window.dispatchEvent(new Event('atlas:clear-sensitive'));generation++;history=[];favorites=[];persist('history',history);persist('favorites',favorites);current=demo;isDemo=true;$('#ip-input').value='';render();toast('Локальные данные удалены');}));
if(window.atlas?.desktop) text('#mode-badge','WINDOWS APP');
else {
  const own=$('#own-ip');own.replaceChildren();const mark=document.createElement('span');mark.innerHTML=icon('locate');own.append(mark,document.createTextNode('IP сервера'));
  own.title='В веб-предпросмотре определяется IP сервера. В Windows-приложении — ваш внешний IP.';
  $('#mode-badge').title='Веб-предпросмотр. Внешний API может быть недоступен из этой среды.';
}
render();switchView(location.hash.slice(1));

if(window.atlas?.onNavigate)window.atlas.onNavigate(view=>{if(viewNames[view])location.hash=view;});
