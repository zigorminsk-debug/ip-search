(function () {
  'use strict';
  const C = window.TrafficCore, q = s => document.querySelector(s), svgNS = 'http://www.w3.org/2000/svg';
  let report = null, destination = null, geo = new Map(), errors = new Map(), running = false, runId = 0, page = 0, fileReadId = 0;
  const pageSize = 50;
  const signals = {burst:'Частые отказы',failures:'Повторные отказы',repeated:'Повторы IP',low:'Мало данных'};
  function el(tag, cls, text) { const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node; }
  function sv(tag, attrs = {}, title) { const node=document.createElementNS(svgNS,tag);Object.entries(attrs).forEach(([k,v])=>node.setAttribute(k,String(v)));if(title){const t=document.createElementNS(svgNS,'title');t.textContent=title;node.append(t);}return node; }
  function problem(message) { q('#traffic-error').textContent=message || '';q('#traffic-error').hidden=!message; }
  function progress(message) { q('#traffic-progress').textContent=message; }
  function options() { return {threshold:Number(q('#traffic-threshold').value),windowMinutes:Number(q('#traffic-window').value),target:q('#traffic-target').value.trim()}; }
  function setRunning(value) {
    running=value;
    ['#traffic-text','#traffic-file','#traffic-demo','#traffic-threshold','#traffic-window','#traffic-analyze','#traffic-target','#traffic-lat','#traffic-lon','#traffic-geolocate'].forEach(s=>{q(s).disabled=value;});
    q('#traffic-cancel').hidden=!value;q('#traffic-export').disabled=value;
  }
  function cancel() { runId++;setRunning(false);progress('Остановлено. Текущий запрос может завершиться, новые не отправляются. Полученные ранее результаты сохранены.'); }
  function reset() {
    cancel();fileReadId++;errors.clear();report=null;destination=null;geo.clear();errors.clear();page=0;
    q('#traffic-text').value='';q('#traffic-file').value='';q('#traffic-file-info').textContent='Данные очищены. Файл не выбран.';
    q('#traffic-target').value='';q('#traffic-lat').value='';q('#traffic-lon').value='';q('#traffic-filter').value='';q('#traffic-only-suspected').checked=false;
    q('#traffic-results').hidden=true;q('#traffic-stats').replaceChildren();q('#traffic-table-body').replaceChildren();clearMap();problem('');
  }
  function clearMap() { const svg=q('#traffic-map-svg');svg.querySelectorAll('defs,g').forEach(n=>n.remove());q('#traffic-map-empty').hidden=false;q('#traffic-map-empty').textContent='Укажите сервер и определите страны — появятся направления.';q('#traffic-map-count').textContent='Нет геоданных'; }
  function analyze() {
    if(running)return false;
    problem('');
    try {
      const text=q('#traffic-text').value;
      if(!text.trim())throw new Error('Загрузите файл или вставьте список IP / журнал событий.');
      if(q('#traffic-target').value.trim() && !C.canonicalIP(q('#traffic-target').value.trim()))throw new Error('Некорректный IP сервера. Укажите IPv4 / IPv6 или оставьте IP пустым и задайте координаты.');
      report=C.analyze(text,options());page=0;destination=null;
      q('#traffic-results').hidden=false;renderStats();renderTable();clearMap();
      progress('Анализ выполнен локально. Для карты укажите сервер и нажмите «Определить страны и направления».');
      if(!report.rows.length)progress('IP-источники не найдены. Проверьте формат; неоднозначные строки с несколькими IP не учитываются.');
      return true;
    } catch(e) {report=null;destination=null;q('#traffic-results').hidden=true;clearMap();problem(e.message);return false;}
  }
  function renderStats() {
    if(!report)return;
    const s=report.summary,container=q('#traffic-stats');container.replaceChildren();
    [['Строки-события',s.events],['Уникальные IP',s.unique],['Повторные отказы: IP',s.suspected],['Отказы входа',s.failed]].forEach(([label,value])=>{const card=el('div','traffic-stat');card.append(el('span','',label),el('strong','',String(value)));container.append(card);});
    q('#traffic-summary').textContent=`Непустых строк: ${s.lines}. Без IP: ${s.skipped}; неоднозначных: ${s.ambiguous}; длиннее 16 КБ: ${s.oversized}; исключено строк сервера: ${s.excluded}. Локальных / служебных источников: ${s.local}. С датой и часовым поясом: ${s.timed} из ${s.events}. Порог: ${report.threshold}; окно: ${report.windowMinutes} мин. Оценка относится только к импортированному фрагменту, не ко всему трафику сервера.`;
  }
  function formatTime(time) {return time===null?'Нет даты':new Date(time).toLocaleString('ru-RU');}
  function filteredRows() {
    const filter=q('#traffic-filter').value.toLowerCase().trim(),only=q('#traffic-only-suspected').checked;
    return (report?.rows||[]).filter(r=>(!only||r.suspected)&&(!filter||[r.ip,geo.get(r.ip)?.country,geo.get(r.ip)?.isp].filter(Boolean).join(' ').toLowerCase().includes(filter)));
  }
  function renderTable() {
    const rows=filteredRows(), pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.min(page,pages-1);
    const body=q('#traffic-table-body');body.replaceChildren();
    if(!rows.length){const tr=el('tr'),td=el('td','','Нет подходящих источников.');td.colSpan=5;tr.append(td);body.append(tr);}
    rows.slice(page*pageSize,(page+1)*pageSize).forEach(row=>{
      const tr=el('tr');tr.dataset.ip=row.ip;
      const ipCell=el('td');ipCell.append(el('strong','traffic-ip',row.ip),el('small','',row.local?'Локальный / служебный':'Публичный источник'));
      const counts=el('td');counts.append(el('strong','',`${row.count} / ${row.failed}`),el('small','',`HTTP 401/403: ${row.rejected}; без признака отказа: ${row.unknown}`));
      const assessment=el('td');assessment.append(el('span',`traffic-signal ${row.suspected?'high':row.signal==='repeated'?'medium':'low'}`,signals[row.signal]));
      assessment.append(el('small','',row.signal==='burst'?`Пик: ${row.peak} отказов за ${report.windowMinutes} мин.`:row.signal==='failures'?`По всему фрагменту; пик с датами: ${row.peak}`:'Брутфорс по этим данным не подтверждён'));
      const country=el('td'),data=geo.get(row.ip);
      country.append(el('strong','',data?.country||'—'),el('small','',data?.isp||(row.local?'Геолокация недоступна':errors.get(row.ip)||'Ещё не определено')));
      if(data && !located(data))country.append(el('small','','Нет координат в API — не показан на карте'));
      const time=el('td');time.append(el('span','',formatTime(row.firstSeen)));if(row.lastSeen!==row.firstSeen)time.append(el('small','',`до ${formatTime(row.lastSeen)}`));
      tr.append(ipCell,counts,assessment,country,time);body.append(tr);
    });
    q('#traffic-page').textContent=`${rows.length? page*pageSize+1:0}–${Math.min((page+1)*pageSize,rows.length)} из ${rows.length} · страница ${page+1}/${pages}`;
    q('#traffic-prev').disabled=page===0;q('#traffic-next').disabled=page>=pages-1;
  }
  function located(data) {return data && Number.isFinite(data.latitude) && Number.isFinite(data.longitude) && Math.abs(data.latitude)<=90 && Math.abs(data.longitude)<=180;}
  function renderMap() {
    clearMap();if(!report)return;
    const svg=q('#traffic-map-svg'),defs=sv('defs'),group=sv('g');
    const colors={high:'#df6271',medium:'#d3a04c',low:'#73a99f'};
    Object.entries(colors).forEach(([key,color])=>{const marker=sv('marker',{id:`traffic-arrow-${key}`,viewBox:'0 0 10 10',refX:16,refY:5,markerWidth:10,markerHeight:10,orient:'auto',markerUnits:'userSpaceOnUse'});marker.append(sv('path',{d:'M 0 0 L 10 5 L 0 10 z',fill:color}));defs.append(marker);});
    svg.append(defs,group);
    const available=filteredRows().filter(r=>located(geo.get(r.ip)) && r.ip!==destination?.ip);
    const mapped=available.slice(0,200);
    if(destination){
      const tx=(destination.longitude+180)/360*1000,ty=(90-destination.latitude)/180*500;
      mapped.forEach(row=>{
        const data=geo.get(row.ip),key=row.suspected?'high':row.signal==='repeated'?'medium':'low';
        C.arcPaths(data,destination).forEach(d=>group.append(sv('path',{d,fill:'none',stroke:colors[key],'stroke-width':Math.min(4,1+Math.log2(row.count+1)*.4),opacity:.65,'marker-end':`url(#traffic-arrow-${key})`},`${row.ip} → ${destination.ip || 'сервер'} · ${row.count} строк · ${signals[row.signal]}`)));
      });
      group.append(sv('circle',{cx:tx,cy:ty,r:12,fill:'#5265e9',opacity:.15}),sv('circle',{cx:tx,cy:ty,r:5,fill:'#5265e9',stroke:'#fff','stroke-width':2},`Ваш сервер: ${destination.ip || 'координаты вручную'}`));
      const label=sv('text',{x:Math.max(55,Math.min(940,tx)),y:Math.max(16,ty-18),'text-anchor':'middle',fill:'#5265e9','font-size':13,'font-weight':600});label.textContent='Ваш сервер';group.append(label);
    }
    mapped.forEach(row=>{const d=geo.get(row.ip),key=row.suspected?'high':row.signal==='repeated'?'medium':'low';group.append(sv('circle',{cx:(d.longitude+180)/360*1000,cy:(90-d.latitude)/180*500,r:3.5,fill:colors[key],stroke:'#fff','stroke-width':1,tabindex:0},`${row.ip} · ${d.country||'страна неизвестна'} · ${row.count} строк, ${row.failed} отказов · ${signals[row.signal]}`));});
    q('#traffic-map-empty').hidden=Boolean(destination || mapped.length);
    q('#traffic-map-count').textContent=`Источников на карте: ${mapped.length} / ${available.length} с координатами${destination?' · → сервер':' · без назначения'}`;
  }
  async function fetchGeo(ip) {
    let result;
    if(window.atlas)result=await window.atlas.lookup(ip);
    else {const response=await fetch(`/api/lookup?ip=${encodeURIComponent(ip)}`,{signal:AbortSignal.timeout(16000)});result=await response.json();}
    if(result.error){const e=new Error(result.error);e.status=result.status;throw e;}
    if(!result.data || C.canonicalIP(result.data.ip)!==C.canonicalIP(ip))throw new Error('Сервис вернул ответ для другого или некорректного IP.');
    return result.data;
  }
  let lastRequestAt=0, inflight=Promise.resolve();
  async function throttledGeo(ip,id) {
    // A cancelled Electron IPC request cannot be aborted, so the next run waits before querying again.
    await inflight.catch(()=>{});
    const wait=Math.max(0,1300-(Date.now()-lastRequestAt));if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
    if(id!==runId)throw new Error('Остановлено');
    lastRequestAt=Date.now();inflight=fetchGeo(ip);return inflight;
  }
  async function geolocate() {
    if(running)return;
    const target=C.canonicalIP(q('#traffic-target').value.trim());
    const latText=q('#traffic-lat').value.trim(),lonText=q('#traffic-lon').value.trim(),hasManual=latText!==''||lonText!=='';
    const latitude=Number(latText),longitude=Number(lonText);
    if(hasManual && (latText===''||lonText===''||!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)){problem('Введите обе координаты сервера: широта −90…90, долгота −180…180.');return;}
    if(!target && !hasManual){problem('Для направлений укажите корректный IP сервера или его координаты вручную.');return;}
    if(!hasManual && C.local(target)){problem('У локального IP нет публичной геолокации. Укажите координаты сервера вручную.');return;}
    if(!analyze())return;
    const id=++runId;setRunning(true);problem('');
    const publicRows=report.rows.filter(r=>!r.local && r.ip!==target);
    const pending=publicRows.filter(r=>!geo.has(r.ip));
    const selected=[...pending.filter(r=>!errors.has(r.ip)),...pending.filter(r=>errors.has(r.ip))].slice(0,50);
    let completed=0,failed=0,stoppedByLimit=false;
    try {
      if(hasManual)destination={ip:target||'',latitude,longitude,manual:true};
      else {progress('Определяем местоположение сервера…');const data=geo.get(target)||await throttledGeo(target,id);if(id!==runId)return;if(!located(data))throw new Error('У сервера нет координат в API. Укажите их вручную.');geo.set(target,data);destination={...data,manual:false};}
      renderMap();
      for(const row of selected){
        if(id!==runId)return;
        progress(`Геолокация ${completed+1}/${selected.length}: ${row.ip}. Ошибок: ${failed}. Можно остановить.`);
        if(!geo.has(row.ip)){
          try{const data=await throttledGeo(row.ip,id);if(id!==runId)return;geo.set(row.ip,data);errors.delete(row.ip);}
          catch(e){if(id!==runId)return;failed++;errors.set(row.ip,e.message);if(e.status===429||/ограничил запросы/i.test(e.message)){stoppedByLimit=true;completed++;break;}}
        }
        completed++;renderTable();renderMap();
      }
      if(id!==runId)return;
      const found=report.rows.filter(r=>located(geo.get(r.ip))).length;const remaining=publicRows.filter(r=>!geo.has(r.ip)).length;
      renderTable();renderMap();progress(`${stoppedByLimit?'Остановлено: лимит API. Подождите минуту.':'Готово.'} Обработано ${completed}/${selected.length}; с координатами ${found}; ошибок ${failed}. Не определено публичных IP: ${remaining}. Повторное нажатие обрабатывает следующие 50, не повторяя успешные запросы. Локальные IP не отправляются.`);
    }catch(e){if(id===runId){problem(e.message);progress('Геолокация не завершена. Локальный анализ сохранён.');}}
    finally{if(id===runId)setRunning(false);}
  }
  async function readFile(file) {
    if(running||!file)return;
    const id=++fileReadId;problem('');
    try{
      if(!/\.(txt|log)$/i.test(file.name))throw new Error('Выберите текстовый файл .txt или .log.');
      if(file.size>C.MAX_TEXT)throw new Error('Файл больше 2 МБ. Разделите его на части в Блокноте.');
      const bytes=new Uint8Array(await file.arrayBuffer());let content,encoding;
      if(bytes[0]===0xff&&bytes[1]===0xfe){encoding='UTF-16LE';content=new TextDecoder('utf-16le').decode(bytes);}
      else if(bytes[0]===0xfe&&bytes[1]===0xff){encoding='UTF-16BE';content=new TextDecoder('utf-16be').decode(bytes);}
      else{try{content=new TextDecoder('utf-8',{fatal:true}).decode(bytes);encoding='UTF-8';}catch{content=new TextDecoder('windows-1251').decode(bytes);encoding='Windows-1251';}}
      if(id!==fileReadId)return;
      if(content.includes('\0'))throw new Error('Файл содержит бинарные данные. Сохраните его в Блокноте как UTF-8.');
      q('#traffic-text').value=content;q('#traffic-file-info').textContent=`${file.name} · ${file.size.toLocaleString('ru-RU')} байт · ${encoding}`;geo.clear();errors.clear();analyze();
    }catch(e){if(id===fileReadId)problem(e.message);}
    finally{q('#traffic-file').value='';}
  }
  q('#traffic-file').addEventListener('change',e=>readFile(e.target.files[0]));
  const drop=q('#traffic-drop');['dragenter','dragover'].forEach(name=>drop.addEventListener(name,e=>{e.preventDefault();drop.classList.add('drag-over');}));['dragleave','drop'].forEach(name=>drop.addEventListener(name,e=>{e.preventDefault();drop.classList.remove('drag-over');if(name==='drop')readFile(e.dataTransfer.files[0]);}));
  q('#traffic-analyze').addEventListener('click',analyze);q('#traffic-clear').addEventListener('click',reset);q('#traffic-geolocate').addEventListener('click',geolocate);q('#traffic-cancel').addEventListener('click',cancel);
  q('#traffic-filter').addEventListener('input',()=>{page=0;renderTable();renderMap();});q('#traffic-only-suspected').addEventListener('change',()=>{page=0;renderTable();renderMap();});
  q('#traffic-prev').addEventListener('click',()=>{page--;renderTable();});q('#traffic-next').addEventListener('click',()=>{page++;renderTable();});
  ['#traffic-text','#traffic-threshold','#traffic-window'].forEach(selector=>q(selector).addEventListener('input',()=>{fileReadId++;errors.clear();report=null;destination=null;q('#traffic-results').hidden=true;clearMap();}));
  ['#traffic-target','#traffic-lat','#traffic-lon'].forEach(selector=>q(selector).addEventListener('input',()=>{destination=null;clearMap();progress('Параметры сервера изменены. Нажмите «Определить страны и направления», чтобы пересчитать отчёт и карту.');}));
  q('#traffic-demo').addEventListener('click',()=>{
    const lines=[];for(let i=0;i<8;i++)lines.push(`2026-12-06T12:00:${String(i*5).padStart(2,'0')}Z sshd[100]: Failed password for root from 8.8.8.8 port ${50000+i} ssh2`);
    for(let i=0;i<6;i++)lines.push('1.1.1.1');lines.push('2001:4860:4860::8888','192.168.1.8','2026-12-06T12:01:00Z sshd: Accepted publickey for admin from 9.9.9.9 port 50001 ssh2');
    geo.clear();q('#traffic-text').value=lines.join('\n');q('#traffic-file-info').textContent='УЧЕБНЫЙ ПРИМЕР: публичные DNS-адреса используются только для демонстрации. Это не реальные атакующие.';analyze();
  });
  q('#traffic-export').addEventListener('click',()=>{
    if(!report||running)return;
    const data={application:'IP Atlas 1.1.0',generatedAt:new Date().toISOString(),disclaimer:'Эвристическая оценка строк журнала, не доказательство атаки. Геолокация приблизительная. Реальные маршруты не определяются.',threshold:report.threshold,windowMinutes:report.windowMinutes,excludedTarget:report.targetExcluded||null,destination,summary:report.summary,sources:report.rows.map(r=>({...r,geo:geo.get(r.ip)||null,geoError:errors.get(r.ip)||null}))};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'})),a=el('a');a.href=url;a.download=`ip-atlas-analysis-${new Date().toISOString().slice(0,10)}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Отчёт сохранён в JSON. Исходный текст журнала в него не включён.');
  });
  window.addEventListener('atlas:clear-sensitive',reset);
})();
