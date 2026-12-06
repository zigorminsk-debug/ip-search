(function () {
  'use strict';
  const C = window.TrafficCore, q = s => document.querySelector(s), svgNS = 'http://www.w3.org/2000/svg';
  let report = null, destination = null, geo = new Map(), errors = new Map(), running = false, runId = 0, page = 0, fileReadId = 0;
  const pageSize = 50;
  let execution={phase:'idle',done:0,total:0,failed:0};
  function setTask(phase,done=execution.done,total=execution.total,failed=execution.failed){
    execution={phase,done,total,failed};const names={idle:'Ожидание',reading:'Чтение файла',ready:'Локальный анализ готов',running:'Геолокация',complete:'Порция завершена',stopped:'Остановлено',limited:'Лимит API',error:'Ошибка'};
    const percent=total?Math.min(100,Math.floor(done/total*100)):phase==='complete'?100:0;
    q('#traffic-progress-label').textContent=`${names[phase]} · ${done}/${total} · ошибок: ${failed}`;q('#traffic-progress-percent').textContent=`${percent}%`;
    const bar=q('#traffic-progress-bar');if(phase==='reading')bar.removeAttribute('value');else bar.value=percent;
    q('#traffic-statusbar').dataset.phase=phase;
  }
  const signals = {blocked:'Заблокирован (по списку)',burst:'Частые отказы',failures:'Повторные отказы',repeated:'Повторы IP',low:'Мало данных'};
  function el(tag, cls, text) { const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node; }
  function sv(tag, attrs = {}, title) { const node=document.createElementNS(svgNS,tag);Object.entries(attrs).forEach(([k,v])=>node.setAttribute(k,String(v)));if(title){const t=document.createElementNS(svgNS,'title');t.textContent=title;node.append(t);}return node; }
  function problem(message) { q('#traffic-error').textContent=message || '';q('#traffic-error').hidden=!message; }
  function progress(message) { q('#traffic-progress').textContent=message; }
  function blocked() {return q('#traffic-mode').value==='blocked';}
  function options() { return {mode:q('#traffic-mode').value,threshold:Number(q('#traffic-threshold').value),windowMinutes:Number(q('#traffic-window').value),target:q('#traffic-target').value.trim()}; }
  function setRunning(value) {
    running=value;
    ['#traffic-mode','#traffic-text','#traffic-file','#traffic-demo','#traffic-threshold','#traffic-window','#traffic-analyze','#traffic-organization','#traffic-target','#traffic-lat','#traffic-lon','#traffic-server-country','#traffic-geolocate'].forEach(s=>{q(s).disabled=value;});
    q('#traffic-cancel').hidden=!value;q('#traffic-export').disabled=value;q('#traffic-export-html').disabled=value||!report;
    q('#traffic-threshold').disabled=value||blocked();q('#traffic-window').disabled=value||blocked();
  }
  function cancel() { runId++;setRunning(false);setTask('stopped');progress('Остановлено. Текущий запрос может завершиться, новые не отправляются. Полученные ранее результаты сохранены.'); }
  function reset() {
    cancel();fileReadId++;errors.clear();report=null;destination=null;geo.clear();errors.clear();page=0;
    q('#traffic-text').value='';q('#traffic-file').value='';q('#traffic-file-info').textContent='Данные очищены. Файл не выбран.';
    q('#traffic-organization').value='';q('#traffic-target').value='';q('#traffic-lat').value='';q('#traffic-lon').value='';q('#traffic-server-country').value='';q('#traffic-filter').value='';q('#traffic-only-suspected').checked=false;
    q('#traffic-results').hidden=true;q('#traffic-countries').replaceChildren();q('#traffic-providers').replaceChildren();q('#traffic-coverage').textContent='';q('#traffic-stats').replaceChildren();q('#traffic-table-body').replaceChildren();clearMap();problem('');q('#traffic-export-html').disabled=true;setTask('idle',0,0,0);window.dispatchEvent(new Event('atlas:reset-map'));
  }
  function clearMap() { q('#traffic-server-summary').replaceChildren();q('#traffic-server-summary').hidden=true; const svg=q('#traffic-map-svg');svg.querySelectorAll('defs,g').forEach(n=>n.remove());q('#traffic-map-empty').hidden=false;q('#traffic-map-empty').textContent='Укажите сервер и определите страны — появятся направления.';q('#traffic-map-count').textContent='Нет геоданных'; }
  function analyze() {
    if(running)return false;
    problem('');
    try {
      const text=q('#traffic-text').value;
      if(!text.trim())throw new Error('Загрузите файл или вставьте список IP / журнал событий.');
      if(q('#traffic-target').value.trim() && !C.canonicalIP(q('#traffic-target').value.trim()))throw new Error('Некорректный IP сервера. Укажите IPv4 / IPv6 или оставьте IP пустым и задайте координаты.');
      report=C.analyze(text,options());page=0;destination=null;
      q('#traffic-results').hidden=false;renderStats();renderTable();clearMap();setTask('ready',report.summary.events,report.summary.events,0);q('#traffic-export-html').disabled=false;window.dispatchEvent(new Event('atlas:reset-map'));
      progress('Анализ выполнен локально. Для карты укажите сервер и нажмите «Определить страны и направления».');
      if(!report.rows.length)progress('IP-источники не найдены. Проверьте формат; неоднозначные строки с несколькими IP не учитываются.');
      return true;
    } catch(e) {report=null;destination=null;q('#traffic-results').hidden=true;clearMap();problem(e.message);setTask('error',0,0,0);q('#traffic-export-html').disabled=true;return false;}
  }
  function renderStats() {
    if(!report)return;
    const s=report.summary,container=q('#traffic-stats');container.replaceChildren();
    const groups=C.geographySummary(report.rows,geo);
    const cards=report.mode==='blocked'?[['Заблокированных IP',s.blocked],['Публичных IP',s.unique-s.local],['Локальных / служебных',s.local],['Стран определено',groups.countries.length]]:[['Строки-события',s.events],['Уникальные IP',s.unique],['Повторные отказы: IP',s.suspected],['Отказы входа',s.failed]];
    cards.forEach(([label,value])=>{const card=el('div','traffic-stat');card.append(el('span','',label),el('strong','',String(value)));container.append(card);});
    q('#traffic-summary').textContent=report.mode==='blocked'?`В списке ${s.blocked} уникальных заблокированных IP. Дублирующих записей объединено: ${s.duplicates}; строк с неверным форматом: ${s.skipped}; длиннее 16 КБ: ${s.oversized}; исключено строк сервера: ${s.excluded}. Статус взят из предоставленного вами списка. Число попыток, время, тип и тяжесть атаки неизвестны — повторения не требуются.`:`Непустых строк: ${s.lines}. Без IP: ${s.skipped}; неоднозначных: ${s.ambiguous}; длиннее 16 КБ: ${s.oversized}; исключено строк сервера: ${s.excluded}. Локальных / служебных источников: ${s.local}. С датой и часовым поясом: ${s.timed} из ${s.events}. Порог: ${report.threshold}; окно: ${report.windowMinutes} мин. Оценка относится только к импортированному фрагменту, не ко всему трафику сервера.`;
    renderGeography(groups);
  }
  function renderGeography(groups) {
    q('#traffic-coverage').textContent=`Определено IP: ${groups.resolved}/${groups.total}. Страна неизвестна: ${groups.unknownCountry}; провайдер: ${groups.unknownProvider}. Доли от всех уникальных IP, не от числа попыток. Топ-10.`;
    for(const [selector,items] of [['#traffic-countries',groups.countries],['#traffic-providers',groups.providers]]){
      const list=q(selector);list.replaceChildren();
      if(!items.length)list.append(el('li','ranking-empty','Геоданных пока нет — нажмите «Определить страны и направления».'));
      items.slice(0,10).forEach(item=>{
        const li=el('li'),line=el('div','ranking-line');line.append(el('span','',item.name),el('strong','',`${item.count} IP · ${item.percent}%`));
        const bar=el('progress');bar.max=100;bar.value=item.percent;bar.setAttribute('aria-label',`${item.name}: ${item.count} уникальных IP`);li.append(line,bar);list.append(li);
      });
    }
  }
  const logExplanation=q('#traffic-method-text').textContent;
  function applyMode() {
    const isBlocked=blocked();
    q('#view-traffic h1').replaceChildren(document.createTextNode(isBlocked?'География заблокированных IP':'Откуда приходят попытки'),el('span','',isBlocked?'.':'?'));
    q('#view-traffic .page-heading p').textContent=isBlocked?'Загрузите адреса, уже заблокированные вашей системой защиты. Повторения не требуются.':'Загрузите журнал входов, чтобы найти повторные отказы и направления на карте.';
    document.querySelectorAll('[data-log-only]').forEach(node=>{node.hidden=isBlocked;});
    q('#traffic-threshold').disabled=running||isBlocked;q('#traffic-window').disabled=running||isBlocked;
    q('#traffic-intro').textContent=isBlocked?'Анализ уже заблокированных источников. Каждый уникальный IP учитывается независимо от повторений. Статус блокировки взят из вашего списка; приложение не пересматривает решение системы защиты и не блокирует подключения.':'Анализ журнала входов. Повторы IP сами по себе не доказывают атаку. Используйте этот режим для поиска повторных отказов, а не для готового списка блокировок.';
    q('#traffic-mode-help').textContent=isBlocked?'Ваш случай: адреса собраны системой предотвращения вторжений и могут встречаться только один раз. Все корректные адреса будут учтены как заблокированные по предоставленному списку. Порог и частота не применяются.':'Для SSH, nginx и Windows 4625. Оценка строится по распознанным отказам; порог и временное окно доступны ниже.';
    q('#traffic-text-label').textContent=isBlocked?'Один IPv4 / IPv6 на строку или строка MikroTik с address=IP. Адрес извлекается автоматически, остальные поля игнорируются. Дубли объединяются; сети CIDR не принимаются.':'По одному IP на строку либо SSH, nginx access log, Windows 4625 (текст / XML)';
    q('#traffic-text').placeholder=isBlocked?'0 D list=bruteforce_blacklist address=8.8.8.8 dynamic=yes\n1.1.1.1\n2001:4860:4860::8888':'2026-12-06T12:00:00Z sshd: Failed password for root from 8.8.8.8 port 50001 ssh2';
    q('#traffic-local-help').textContent=isBlocked?'Список обрабатывается локально и не сохраняется. Только после нажатия «Определить страны и направления» уникальные публичные IP передаются сервису геолокации. Для распределения стран сервер необязателен; для стрелок к серверу укажите его IP или координаты.':'Журнал обрабатывается локально. Геолокация запускается отдельно. Для временного окна нужна дата с часовым поясом. Нераспознанные форматы требуют проверки.';
    q('#traffic-legend-primary').textContent=isBlocked?'Заблокирован по списку':'Повторные отказы';
    q('#traffic-map-heading').textContent=isBlocked?'География заблокированных IP':'Направления к серверу';
    q('#traffic-table-heading').textContent=isBlocked?'Заблокированные источники':'Источники событий';
    q('#traffic-count-heading').textContent=isBlocked?'Записей в списке':'Строки / отказы';
    q('#traffic-status-heading').textContent=isBlocked?'Статус и основание':'Оценка';
    q('#traffic-time-heading').textContent=isBlocked?'Время блокировки':'Время (локальное)';
    q('#traffic-method-title').textContent=isBlocked?'Это анализ готового списка блокировок':'Как читается оценка';
    q('#traffic-method-text').textContent=isBlocked?'Каждый уникальный адрес показан как заблокированный по данным, которые вы загрузили. Даже одна запись достаточна. Дубли не увеличивают число заблокированных источников и не используются как частота атаки. Число попыток, время, тип и тяжесть атаки из списка IP определить нельзя. Страна и провайдер относятся к IP-инфраструктуре, а не обязательно к реальному отправителю. Стрелки — географические связи, не трассировка.':logExplanation;
  }
  function formatTime(time) {return time===null?'Нет даты':new Date(time).toLocaleString('ru-RU');}
  function filteredRows() {
    const filter=q('#traffic-filter').value.toLowerCase().trim(),only=q('#traffic-only-suspected').checked;
    return (report?.rows||[]).filter(r=>(report.mode==='blocked'||!only||r.suspected)&&(!filter||[r.ip,geo.get(r.ip)?.country,geo.get(r.ip)?.isp].filter(Boolean).join(' ').toLowerCase().includes(filter)));
  }
  function renderTable() {
    const rows=filteredRows(), pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.min(page,pages-1);
    const body=q('#traffic-table-body');body.replaceChildren();
    if(!rows.length){const tr=el('tr'),td=el('td','','Нет подходящих источников.');td.colSpan=5;tr.append(td);body.append(tr);}
    rows.slice(page*pageSize,(page+1)*pageSize).forEach(row=>{
      const tr=el('tr');tr.dataset.ip=row.ip;
      const ipCell=el('td');ipCell.append(el('strong','traffic-ip',row.ip),el('small','',row.local?'Локальный / служебный':'Публичный источник'));
      const counts=el('td');if(row.blocked)counts.append(el('strong','',String(row.count)),el('small','','Записей в списке, не попыток входа'));
      else counts.append(el('strong','',`${row.count} / ${row.failed}`),el('small','',`HTTP 401/403: ${row.rejected}; без признака отказа: ${row.unknown}`));
      const assessment=el('td');assessment.append(el('span',`traffic-signal ${row.blocked||row.suspected?'high':row.signal==='repeated'?'medium':'low'}`,signals[row.signal]));
      assessment.append(el('small','',row.blocked?'Источник: загруженный список блокировок':row.signal==='burst'?`Пик: ${row.peak} отказов за ${report.windowMinutes} мин.`:row.signal==='failures'?`По всему фрагменту; пик с датами: ${row.peak}`:'Брутфорс по этим данным не подтверждён'));
      const country=el('td'),data=geo.get(row.ip);
      country.append(el('strong','',data?.country||'—'),el('small','',data?.isp||(row.local?'Геолокация недоступна':errors.get(row.ip)||'Ещё не определено')));
      if(located(data)){const maps=el('a','node-map-link','Google Maps ↗');maps.href=window.AtlasLinks.googleMapsURL(data.latitude,data.longitude);maps.target='_blank';maps.rel='noopener noreferrer';maps.dataset.external='';country.append(maps);}
      if(data && !located(data))country.append(el('small','','Нет координат в API — не показан на карте'));
      const time=el('td');time.append(el('span','',row.blocked?'В списке не указано':formatTime(row.firstSeen)));if(row.lastSeen!==row.firstSeen)time.append(el('small','',`до ${formatTime(row.lastSeen)}`));
      tr.append(ipCell,counts,assessment,country,time);body.append(tr);
    });
    q('#traffic-page').textContent=`${rows.length? page*pageSize+1:0}–${Math.min((page+1)*pageSize,rows.length)} из ${rows.length} · страница ${page+1}/${pages}`;
    q('#traffic-prev').disabled=page===0;q('#traffic-next').disabled=page>=pages-1;
  }
  function located(data) {return data && Number.isFinite(data.latitude) && Number.isFinite(data.longitude) && Math.abs(data.latitude)<=90 && Math.abs(data.longitude)<=180;}
  function renderMap() {
    clearMap();if(!report)return;
    const svg=q('#traffic-map-svg'),defs=sv('defs'),group=sv('g');
    const colors={high:'#cf385b',medium:'#c38018',low:'#208b7c'};
    Object.entries(colors).forEach(([key,color])=>{const marker=sv('marker',{id:`traffic-arrow-${key}`,viewBox:'0 0 10 10',refX:16,refY:5,markerWidth:10,markerHeight:10,orient:'auto',markerUnits:'userSpaceOnUse'});marker.append(sv('path',{d:'M 0 0 L 10 5 L 0 10 z',fill:color}));defs.append(marker);});
    svg.append(defs,group);
    const available=filteredRows().filter(r=>located(geo.get(r.ip)) && r.ip!==destination?.ip),mapped=available.slice(0,200);
    function mapAnchor(data,label){return sv('a',{href:window.AtlasLinks.googleMapsURL(data.latitude,data.longitude),target:'_blank',rel:'noopener noreferrer','data-external':'',tabindex:0,'aria-label':`${label}. Открыть Google Maps`},`${label} · ${data.latitude}, ${data.longitude}. Нажмите для Google Maps`);}
    if(destination){
      const tx=(destination.longitude+180)/360*1000,ty=(90-destination.latitude)/180*500;
      mapped.forEach(row=>{
        const data=geo.get(row.ip),key=row.blocked||row.suspected?'high':row.signal==='repeated'?'medium':'low';
        C.arcPaths(data,destination).forEach(d=>group.append(sv('path',{d,fill:'none',stroke:colors[key],'stroke-width':row.blocked?2:Math.min(4,1+Math.log2(row.count+1)*.4),opacity:.8,'marker-end':`url(#traffic-arrow-${key})`},`${row.ip} → ${destination.ip || 'сервер'} · ${row.blocked?'по списку блокировок':`${row.count} строк`} · ${signals[row.signal]}`)));
      });
      const serverName=window.AtlasReport.serverLabel(destination),serverLink=mapAnchor(destination,`Ваш сервер: ${serverName}`);
      group.append(sv('circle',{cx:tx,cy:ty,r:13,fill:'#3d4fd9',opacity:.18}));serverLink.append(sv('circle',{cx:tx,cy:ty,r:6,fill:'#3d4fd9',stroke:'#fff','stroke-width':2}));group.append(serverLink);
      const labelX=Math.max(190,Math.min(810,tx)),label=sv('text',{x:labelX,y:Math.max(20,ty-48),'text-anchor':'middle',fill:'#263d85','font-size':12,'font-weight':600,'class':'server-map-label'});
      ['Ваш сервер',destination.ip||'IP не указан',destination.country||'Страна не определена'].forEach((value,i)=>{const span=sv('tspan',{x:labelX,dy:i?15:0});span.textContent=value;label.append(span);});group.append(label);
      const summary=q('#traffic-server-summary'),description=el('strong','',`Ваш сервер: ${serverName}`),link=el('a','','Google Maps ↗');link.href=window.AtlasLinks.googleMapsURL(destination.latitude,destination.longitude);link.target='_blank';link.rel='noopener noreferrer';link.dataset.external='';summary.append(description,link);summary.hidden=false;
    }
    mapped.forEach(row=>{const d=geo.get(row.ip),key=row.blocked||row.suspected?'high':row.signal==='repeated'?'medium':'low';const a=mapAnchor(d,`${row.ip} · ${d.country||'страна неизвестна'} · ${d.isp||'провайдер неизвестен'} · ${signals[row.signal]}`);a.dataset.nodeIp=row.ip;a.append(sv('circle',{cx:(d.longitude+180)/360*1000,cy:(90-d.latitude)/180*500,r:4.5,fill:colors[key],stroke:'#fff','stroke-width':1.3}));group.append(a);});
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
    if(!target && !hasManual && !blocked()){problem('Для направлений укажите корректный IP сервера или его координаты вручную.');return;}
    if(target && !hasManual && C.local(target)){problem('У локального IP нет публичной геолокации. Укажите координаты сервера вручную.');return;}
    if(!analyze()||!report.rows.length)return;
    const id=++runId;setRunning(true);problem('');
    const publicRows=report.rows.filter(r=>!r.local && r.ip!==target);
    const pending=publicRows.filter(r=>!geo.has(r.ip));
    const selected=[...pending.filter(r=>!errors.has(r.ip)),...pending.filter(r=>errors.has(r.ip))].slice(0,50);
    let completed=0,failed=0,stoppedByLimit=false;
    const targetPending=Boolean(target&&!hasManual&&!geo.has(target)),total=selected.length+Number(targetPending);let processed=0;setTask('running',0,total,0);
    try {
      if(hasManual)destination={ip:target||'',latitude,longitude,country:q('#traffic-server-country').value.trim()||geo.get(target)?.country||'',manual:true};
      else if(target) {progress('Определяем местоположение сервера…');const data=geo.get(target)||await throttledGeo(target,id);if(id!==runId)return;if(!located(data))throw new Error('У сервера нет координат в API. Укажите их вручную.');geo.set(target,data);destination={...data,manual:false};if(targetPending){processed++;setTask('running',processed,total,failed);}}
      renderMap();
      for(const row of selected){
        if(id!==runId)return;
        progress(`Геолокация ${completed+1}/${selected.length}: ${row.ip}. Ошибок: ${failed}. Можно остановить.`);
        if(!geo.has(row.ip)){
          try{const data=await throttledGeo(row.ip,id);if(id!==runId)return;geo.set(row.ip,data);errors.delete(row.ip);}
          catch(e){if(id!==runId)return;failed++;errors.set(row.ip,e.message);if(e.status===429||/ограничил запросы/i.test(e.message)){stoppedByLimit=true;completed++;processed++;setTask('limited',processed,total,failed);break;}}
        }
        completed++;processed++;setTask('running',processed,total,failed);renderTable();renderMap();renderStats();
      }
      if(id!==runId)return;
      const found=report.rows.filter(r=>located(geo.get(r.ip))).length;const remaining=publicRows.filter(r=>!geo.has(r.ip)).length;
      renderTable();renderMap();renderStats();setTask(stoppedByLimit?'limited':'complete',processed,total,failed);progress(`${stoppedByLimit?'Остановлено: лимит API. Подождите минуту.':'Готово.'} Обработано ${completed}/${selected.length}; с координатами ${found}; ошибок ${failed}. Не определено публичных IP: ${remaining}. Повторное нажатие обрабатывает следующие 50, не повторяя успешные запросы. Локальные IP не отправляются.`);
    }catch(e){if(id===runId){if(targetPending&&processed===0)processed++;setTask('error',processed,total,failed+1);problem(e.message);progress('Геолокация не завершена. Локальный анализ сохранён.');}}
    finally{if(id===runId)setRunning(false);}
  }
  async function readFile(file) {
    if(running||!file)return;
    const id=++fileReadId;problem('');setTask('reading',0,0,0);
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
    }catch(e){if(id===fileReadId){problem(e.message);setTask('error',0,0,0);}}
    finally{q('#traffic-file').value='';}
  }
  q('#traffic-file').addEventListener('change',e=>readFile(e.target.files[0]));
  const drop=q('#traffic-drop');['dragenter','dragover'].forEach(name=>drop.addEventListener(name,e=>{e.preventDefault();drop.classList.add('drag-over');}));['dragleave','drop'].forEach(name=>drop.addEventListener(name,e=>{e.preventDefault();drop.classList.remove('drag-over');if(name==='drop')readFile(e.dataTransfer.files[0]);}));
  q('#traffic-analyze').addEventListener('click',analyze);q('#traffic-clear').addEventListener('click',reset);q('#traffic-geolocate').addEventListener('click',geolocate);q('#traffic-cancel').addEventListener('click',cancel);
  q('#traffic-filter').addEventListener('input',()=>{page=0;renderTable();renderMap();});q('#traffic-only-suspected').addEventListener('change',()=>{page=0;renderTable();renderMap();});
  q('#traffic-prev').addEventListener('click',()=>{page--;renderTable();});q('#traffic-next').addEventListener('click',()=>{page++;renderTable();});
  ['#traffic-text','#traffic-threshold','#traffic-window'].forEach(selector=>q(selector).addEventListener('input',()=>{fileReadId++;errors.clear();report=null;destination=null;q('#traffic-results').hidden=true;clearMap();setTask('idle',0,0,0);q('#traffic-export-html').disabled=true;}));
  ['#traffic-target','#traffic-lat','#traffic-lon','#traffic-server-country'].forEach(selector=>q(selector).addEventListener('input',()=>{destination=null;clearMap();progress('Параметры сервера изменены. Нажмите «Определить страны и направления», чтобы пересчитать отчёт и карту.');}));
  q('#traffic-demo').addEventListener('click',()=>{
    const lines=[];for(let i=0;i<8;i++)lines.push(`2026-12-06T12:00:${String(i*5).padStart(2,'0')}Z sshd[100]: Failed password for root from 8.8.8.8 port ${50000+i} ssh2`);
    for(let i=0;i<6;i++)lines.push('1.1.1.1');lines.push('2001:4860:4860::8888','192.168.1.8','2026-12-06T12:01:00Z sshd: Accepted publickey for admin from 9.9.9.9 port 50001 ssh2');
    geo.clear();q('#traffic-text').value=blocked()?['8.8.8.8','1.1.1.1','2001:4860:4860::8888','192.168.1.8'].join('\n'):lines.join('\n');q('#traffic-file-info').textContent='УЧЕБНЫЙ ПРИМЕР: публичные DNS-адреса используются только для демонстрации. Это не реальные атакующие.';analyze();
  });
  function exportData(){return {application:'Black Hat analysis 1.4.3',organization:q('#traffic-organization').value.trim().slice(0,200),mode:report.mode,provenance:report.provenance,execution:{...execution},geography:C.geographySummary(report.rows,geo),generatedAt:new Date().toISOString(),disclaimer:report.mode==='blocked'?'Статус блокировки указан пользователем в загруженном списке. Число попыток, время и тип атаки не определяются. Геолокация приблизительная.':'Эвристическая оценка строк журнала, не доказательство атаки. Геолокация приблизительная.',threshold:report.threshold,windowMinutes:report.windowMinutes,excludedTarget:report.targetExcluded||null,destination,summary:report.summary,sources:report.rows.map(r=>({...r,geo:geo.get(r.ip)||null,geoError:errors.get(r.ip)||null}))};}
  function downloadReport(content,extension,type){const url=URL.createObjectURL(new Blob([content],{type})),a=el('a');a.href=url;a.download=`black-hat-analysis-${new Date().toISOString().slice(0,10)}.${extension}`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  q('#traffic-export').addEventListener('click',()=>{if(!report||running)return;downloadReport(JSON.stringify(exportData(),null,2),'json','application/json;charset=utf-8');toast('Отчёт JSON сохранён. Исходный текст журнала не включён.');});
  q('#traffic-export-html').addEventListener('click',()=>{if(!report||running)return;downloadReport(window.AtlasReport.buildHTML(exportData()),'html','text/html;charset=utf-8');toast('Кликабельный HTML-отчёт сохранён: все источники, карта, Google Maps и контакты. Файл содержит IP — передавайте его только доверенным получателям.');});
  q('#traffic-mode').addEventListener('change',()=>{fileReadId++;report=null;destination=null;page=0;q('#traffic-only-suspected').checked=false;q('#traffic-results').hidden=true;q('#traffic-table-body').replaceChildren();clearMap();problem('');applyMode();setTask('idle',0,0,0);q('#traffic-export-html').disabled=true;progress('Режим изменён. Повторите анализ данных.');});
  applyMode();setTask('idle',0,0,0);
  window.addEventListener('atlas:clear-sensitive',reset);
})();
