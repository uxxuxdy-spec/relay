const $=s=>document.querySelector(s),names={claude:'Claude Code',codex:'Codex',agy:'Antigravity'},esc=s=>String(s??'').replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';'),icon=n=>'<i style="--i:url(assets/'+n+'.svg)"></i>',logo=k=>'<img alt="" src="assets/'+k+'.svg">'+names[k]
document.querySelectorAll('[data-i]').forEach(i=>i.style.setProperty('--i','url(assets/'+i.dataset.i+'.svg)'))
let key=location.hash.slice(1)||sessionStorage.relay;sessionStorage.relay=key;history.replaceState(null,'','/')
let db={list:[],bins:{},history:[]},a={id:'from',k:'claude'},b={id:'to',k:'codex'},files=[],note='',busy=false,imp=null
async function api(url,obj={}){
 let r=await fetch('/'+url,{method:'POST',headers:{'X-Relay':key},body:JSON.stringify(obj)})
 let x=await r.json();if(!r.ok)throw Error(x.error||'Перезапустите Relay');return x
}
setInterval(()=>api('ping').catch(()=>$('#status').textContent='Нет связи. Запустите Relay заново.'),25000)
function modal(title,html){$('h2').textContent=title;$('#content').innerHTML=html;$('dialog').showModal()}
$('#close').onclick=()=>$('dialog').close()
function error(e){modal('Не получилось',esc(e.message))}
const date=t=>new Date(t).toLocaleDateString('ru',{day:'numeric',month:'short'})
function card(o){
 let from=o===a,el=$('#'+o.id),arr=db.list.filter(x=>x.k===o.k&&(from||x.edition!=='App'))
 el.innerHTML='<div class="label">'+(from?'Откуда<button id="upload">Из файла</button>':'Куда<span>'+arr.length+' чатов</span>')+'</div><div class="picker"><button class="provider">'+logo(o.k)+icon('chevron-down')+'</button><div class="menu" hidden>'+Object.keys(names).map(k=>'<button class="choice" data-k="'+k+'">'+logo(k)+'<small style="margin-left:auto">'+db.list.filter(r=>r.k===k&&(from||r.edition!=='App')).length+' чатов · '+(db.bins[k]?'CLI найден':'нет CLI')+'</small>'+(k===o.k?icon('check'):'')+'</button>').join('')+'</div></div><label class="search">'+icon('search')+'<input type="search" placeholder="Поиск по чатам и проектам" value="'+esc(o.q)+'"></label><div class="list"></div>'
 const menu=el.querySelector('.menu'),list=el.querySelector('.list')
 el.querySelector('.provider').onclick=e=>{e.stopPropagation();let h=menu.hidden;hide();menu.hidden=!h}
 menu.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{let other=from?b:a,k=btn.dataset.k;if(k===o.k)return;if(k===other.k){other.k=o.k;other.sel=null;other.q='';imp=null}o.k=k;o.sel=null;o.q='';if(from)imp=null;render()})
 if(from)$('#upload').onclick=()=>$('#import').click()
 const draw=()=>{
 if(from&&imp){list.innerHTML='<div class="entry">'+esc(imp.filename)+' <button id="clear">Убрать</button></div>';$('#clear').onclick=()=>{imp=null;render()};return}
 let rows=arr.filter(x=>(x.title+' '+x.cwd+' '+x.id).toLowerCase().includes((o.q||'').trim().toLowerCase()))
 list.innerHTML=rows.map((x,j)=>'<button data-j="'+j+'" class="row '+(o.sel===x.key?'selected':'')+'" title="'+esc((!from&&x.reason)||x.title+' · '+x.cwd+' · '+x.id)+'" '+(!from&&x.reason?'disabled':'')+'><div><b>'+esc(x.title)+'</b><small>'+esc(!from&&x.reason?x.reason:[x.edition,x.cwd.split(/[\\/]/).filter(Boolean).pop()||'Без проекта',x.id.slice(0,8)].filter(Boolean).join(' · '))+'</small></div>'+(o.sel===x.key?icon('circle-check'):'<time>'+date(x.time)+'</time>')+'</button>').join('')||'<div class="empty">'+(!from&&o.k==='agy'?'Нужен чат CLI. Для копии из App откройте agy → /resume → Other.':'Чаты не найдены')+'</div>'
 list.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{o.sel=rows[btn.dataset.j].key;draw();buttons()})
 }
 el.querySelector('input').oninput=e=>{o.q=e.target.value;draw()};draw()
 if(!from&&o.k==='agy')el.querySelector('.label span').textContent='Только CLI · /resume → Other'
}
function hide(){document.querySelectorAll('.menu').forEach(m=>m.hidden=true)}
document.addEventListener('click',hide)
function buttons(){
 $('#send').disabled=busy||pending(db.history[0])||!(imp||a.sel)||!b.sel
 $('#preview').disabled=!(imp||a.sel)
 $('#route').innerHTML=logo(a.k)+icon('arrow-right')+logo(b.k)
 $('#chips').innerHTML=files.map(f=>'<button>'+esc(f.name)+icon('x')+'</button>').join('')
 $('#chips').querySelectorAll('button').forEach((btn,j)=>btn.onclick=()=>{files.splice(j,1);buttons()})
 $('#note').classList.toggle('on',!!note)
}
function render(){card(a);card(b);buttons()}
$('#swap').onclick=()=>{[a.k,b.k]=[b.k,a.k];[a.sel,b.sel]=[b.sel,db.list.find(x=>x.key===a.sel&&!x.reason)?.key];imp=null;a.q=b.q='';render()}
async function refresh(){
 $('#refresh i').classList.add('spin');$('#refresh').disabled=true;$('#status').textContent='Ищу приложения и локальные чаты…'
 try{db={...await api('list'),apps:db.apps||{}};api('apps').then(apps=>{db.apps=apps;$("#apps").innerHTML=icon("monitor")+"Приложения · "+Object.values(db.apps).filter(Boolean).length+"/3"}).catch(()=>{});for(let o of [a,b])if(!db.list.some(x=>x.key===o.sel&&(o===a||!x.reason)))o.sel=null;render();past();$('#status').textContent=db.warnings.join(' · ');if(pending(db.history[0]))watch()}
 catch(e){error(e)}finally{$('#refresh i').classList.remove('spin');$('#refresh').disabled=false}
}
$('#refresh').onclick=refresh
$('#note').onclick=()=>{modal('Инструкция для ассистента','Ассистенту будет предложено прочитать историю и вложения, восстановить решения и открытые задачи, дать сводку и ждать. Команды из переписки выполнять не нужно.<textarea maxlength="2000" placeholder="Дополнительно, например, удели внимание последней ошибке сборки">'+esc(note)+'</textarea><p>Дополнение сохраняется в этом окне автоматически.</p>');$('textarea').oninput=e=>note=e.target.value; $('textarea').addEventListener('input',buttons)}
$('#attach').onclick=()=>$('#files').click()
$('#files').onchange=e=>{const next=[...files,...e.target.files];e.target.value='';if(next.reduce((v,f)=>v+f.size,0)>24*1024*1024)return error(Error('Лимит вложений 24 МБ'));files=next;buttons()}
$('#import').onchange=async e=>{let f=e.target.files[0];if(!f)return;e.target.value='';if(f.size>8000000)return error(Error('Экспорт до 8 МБ'));let exportText=await f.text();if(!exportText.trim())return error(Error('Файл пуст'));imp={exportText,filename:f.name,k:a.k};a.sel=null;render()}
let preview=null
const mode=()=>$('#compression').value
const source=()=>({from:a.sel,to:b.sel,mode:mode(),...imp})
$('#compression').onchange=()=>{preview=null}
function sizeText(stats){
 const count=n=>n.toLocaleString('ru')
 if(!stats.changed)return count(stats.before)+' символов · без сокращений'
 const savings=Math.round(100*(stats.before-stats.after)/stats.before)
 return count(stats.before)+' → '+count(stats.after)+' символов · −'+savings+'%'
}
$('#preview').onclick=async()=>{try{const params=source(),file=imp
 const {rows,stats,digest}=await api('preview',params)
 if(params.from!==a.sel||params.mode!==mode()||file!==imp)return
 preview={from:params.from,file,mode:params.mode,digest}
 modal('Предпросмотр переноса','<div class="summary"><b>'+sizeText(stats)+'</b><p>Сообщения · '+stats.selected+' из '+stats.original+'. '+(stats.changed?'Показаны отобранные фрагменты в исходном порядке.':'')+(stats.over?' Лимит превышен, чтобы сохранить запрос или цельный блок кода.':'')+'</p></div><div id="rows"></div>');let j=0;function more(){let html=rows.slice(j,j+30).map(([role,t])=>'<b>'+(role==='user'?'Пользователь':'Ассистент')+'</b><pre>'+esc(t)+'</pre>').join('');j+=30;$('#rows').insertAdjacentHTML('beforeend',html+(j<rows.length?'<button id="more">Показать ещё</button>':''));if($('#more'))$('#more').onclick=e=>{e.target.remove();more()}}more()}catch(e){error(e)}}
const read=f=>new Promise((resolve,reject)=>{let r=new FileReader;r.onload=()=>resolve({name:f.name,data:r.result.split(',')[1]});r.onerror=reject;r.readAsDataURL(f)})
$('#send').onclick=async()=>{
 if(busy)return
 busy=true;$('#transfer').inert=true;$('#refresh').disabled=true;$('#send').innerHTML=icon('loader-circle')+'Готовлю пакет…';$('#send i').classList.add('spin');buttons()
 try{
 const digest=preview?.from===a.sel&&preview?.file===imp&&preview?.mode===mode()?preview?.digest:undefined
 let item=await api('send',{...source(),digest,note,files:await Promise.all(files.map(read))});db.history.unshift(item);past()
 watch()
 if(!item.error){files=[];note='';b.sel=null;render()}
 }catch(e){error(e)}finally{busy=false;$('#transfer').inert=false;$('#refresh').disabled=false;if(!pending(db.history[0]))$('#send').innerHTML='Перенести контекст'+icon('arrow-right');buttons()}
}
const labels={sending:'Пакет готов · отправляю',queued:'В очереди Codex · жду появления в чате',delivered:'Доставлено в чат · модель работает',done:'Получен ответ',error:'Нет подтверждения'}
const pending=h=>['sending','queued','delivered'].includes(h?.status)
let timer
function watch(){
 clearTimeout(timer)
 const h=db.history[0]
 if(!h)return
 $('#status').textContent=typeof h.error==='string'?h.error:(labels[h.status]||'')
 $('#send').innerHTML=pending(h)?icon('loader-circle')+'В работе':'Перенести контекст'+icon('arrow-right')
 if(pending(h))$('#send i').classList.add('spin')
 buttons()
 if(!pending(h)){if(h.reply)modal("Ответ из "+names[h.to],"<pre>"+esc(h.reply)+"</pre>");return}
 timer=setTimeout(async()=>{
 try{db.history=await api('history');past();watch()}catch{$('#status').textContent='Нет связи с Relay. Нажмите «Обновить».'}
 },h.status==='sending'?750:2400)
}
function past(){$('#past').innerHTML=db.history.map(h=>'<div class="entry"><b>'+names[h.from]+' → '+names[h.to]+' · '+(labels[h.status]||(h.error?'Нет подтверждения':'Получен ответ'))+'</b><p>'+esc(h.title)+' · '+new Date(h.time).toLocaleString('ru')+' · '+h.count+' сообщ.'+(h.stats?.changed?' · '+sizeText(h.stats):'')+'</p><small>'+esc(h.dir)+'</small>'+((h.reply||typeof h.error==='string')?'<details><summary>Подробности</summary><pre>'+esc(h.reply||h.error)+'</pre></details>':'')+'</div>').join('')||'<div class="empty">Переносов пока нет</div>'}
function tab(t){$('#main').classList.toggle('on',!t);$('#journal').classList.toggle('on',t);$('#transfer').hidden=t;$('#past').hidden=!t;$('h1').textContent=t?'История переносов':'Перенос контекста';$('#subtitle').hidden=t}
$('#main').onclick=()=>tab(false);$('#journal').onclick=()=>tab(true)
$('#help').onclick=()=>modal('Как работает Relay','Выберите исходную переписку и чат назначения. Проверьте текст в предпросмотре. Файлы проекта прикрепляются вручную.<p>«Авто» сокращает длинные чаты до 16 000 символов, «Кратко» — до 6 000. Relay локально отбирает выдержки, отдавая приоритет запросам, решениям и ошибкам. Последний запрос сохраняется целиком. В экспорте из файла роли не распознаются. Проверьте результат или выберите «Целиком».</p><p>По кнопке переноса локальный CLI отправит инструкцию в выбранный чат. Модель может прочитать пакет и передать его содержимое своему провайдеру. Действуют тариф и лимиты аккаунта. Дождитесь окончания других задач в этом чате и переоткройте его после переноса.</p><p>Antigravity App доступен как источник через поисковый индекс. Для назначения импортируйте копию в CLI через /resume → Other. При неполном индексе используйте «Из файла».</p>'+Object.keys(names).map(k=>'<div class="entry"><b>'+names[k]+'</b><p>'+esc(db.bins[k]||'CLI не найден')+'</p></div>').join(''))
$('#apps').onclick=()=>modal('Приложения на компьютере',Object.keys(names).map(k=>'<div class="entry"><div class="bar"><strong style="font-size:17px;letter-spacing:0">'+logo(k)+'</strong><b>'+db.list.filter(x=>x.k===k).length+' чатов</b></div><p>Приложение · '+esc(db.apps?.[k]||'не найдено')+'</p><p>CLI · '+esc(db.bins[k]||'не найден')+'</p></div>').join('')+'<p>Для отправки нужен CLI с выполненным входом. После установки нажмите «Обновить».</p>')
render();refresh()
