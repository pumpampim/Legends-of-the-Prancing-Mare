/* Dedicated same-origin local adventure shell. Master and player use
 * different virtual identities and isolated storage, never the real account.
 * Only one host may operate a given save at a time (Web Locks).
 */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),realLocal=window.localStorage,realSession=window.sessionStorage,currentKey='mare-solo-current-v1',listKey='mare-solo-saves-v1',player=$('solo-player'),master=$('solo-master'),status=$('solo-status'),playStatus=$('solo-play-status');
 let active=null,busy=false,release=null,loop=null,director=null,turnBusy=false;
 for(const a of MareSoloAdventures){const o=document.createElement('option');o.value=a.id;o.textContent=a.title+' · '+a.recommended;$('solo-adventure-select').append(o);}
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const setStatus=t=>status.textContent=t;
 const valid=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{16,80}$/.test(id);
 function saved(){try{const id=realLocal.getItem(currentKey);return valid(id)?id:null;}catch{return null;}}
 function saves(){
  let rows=[];try{const raw=JSON.parse(realLocal.getItem(listKey)||'[]');if(Array.isArray(raw))rows=raw.filter(x=>valid(x?.id)&&Number.isSafeInteger(x?.created));}catch{}
  const old=saved();if(old&&!rows.some(x=>x.id===old))rows.push({id:old,created:0});
  return rows;
 }
 function saveLabel(row,i){
  const date=row.created?' · '+new Date(row.created).toLocaleString('ru-RU'):'';
  try{const store=MareLocalAdventureStore.create(realLocal,'mare-solo:'+row.id+':documents'),session=store.query('sessions',[['gmUid','==','solo-master'],['status','==','active']])[0]?.[1],s=session?.soloAdventure,hero=store.get('characters/solo-player').doc?.name||'Герой не создан',a=MareSoloAdventures.find(x=>x.id===s?.id),phase=({intro:'Вступление',check:'Проверка навыка',combat:'В бою',victory:'Обыск',recovered:'Припасы найдены',completed:'Выполнено',defeat:'Поражение',retreated:'Отступление'})[s?.phase]||'Подготовка';const done=new Set((session?.soloHistory||[]).filter(r=>r.phase==='completed').map(r=>r.id)).size;return (a?.title||'Приключение '+(i+1))+' · '+hero+' · '+phase+' · поручений завершено: '+done+date;}catch{return 'Сохранение '+(i+1)+' · требует проверки'+date;}
 }
 function menu(){ $('solo-menu').hidden=false;$('solo-play').hidden=true;const rows=saves(),select=$('solo-save-select');select.replaceChildren();for(const [i,row] of rows.entries()){const o=document.createElement('option');o.value=row.id;o.textContent=saveLabel(row,i);select.append(o);}if(saved())select.value=saved();$('solo-save-label').hidden=!rows.length;$('solo-resume').hidden=!rows.length;$('solo-new').disabled=false;$('solo-resume').disabled=false;}
 function close(){
  clearInterval(loop);loop=null;
  active=null;director=null;turnBusy=false;player.inert=false;for(const id of ['solo-start-story','solo-begin','solo-approach-label','solo-city','solo-travel-label','solo-travel','solo-wait-label','solo-wait','solo-roll-check','solo-end-turn','solo-retreat','solo-corpse','solo-finish','solo-next-label','solo-next-story','solo-story'])$(id).hidden=true;$('solo-approach').dataset.adventure='';player.removeAttribute('src');master.removeAttribute('src');
  if(release){release();release=null;}
  busy=false;$('solo-back').disabled=false;menu();
 }
 function scopedStorage(c,storage,prefix){
  const base=MareLocalAdventureStore.namespace(storage,prefix),stage=new Map();
  c.uiCaches.push({flush(){for(const [k,v] of stage){try{if(v===null)base.removeItem(k);else base.setItem(k,v);}catch{}}stage.clear();},discard(){stage.clear();}});
  const keys=()=>{const out=new Set(Array.from({length:base.length},(_,i)=>base.key(i)));for(const [k,v] of stage){if(v===null)out.delete(k);else out.add(k);}return [...out];};
  return {get length(){return keys().length;},key:i=>keys()[i]??null,getItem:k=>stage.has(String(k))?stage.get(String(k)):base.getItem(k),setItem(k,v){if(turnBusy)stage.set(String(k),String(v));else base.setItem(k,v);},removeItem(k){if(turnBusy)stage.set(String(k),null);else base.removeItem(k);},clear(){for(const k of keys())this.removeItem(k);}};
 }
 function claim(source,role,nonce){
  const c=active;if(!c||nonce!==c.nonce||source!==(role==='master'?master.contentWindow:role==='player'?player.contentWindow:null))return null;
  const kind=role==='master'?'master':'player';
  // A role's normal local/session keys can never enumerate or clear the ordinary site.
  const prefix='mare-solo:'+c.id+':'+kind+':';
  return {store:c.store,uid:'solo-'+kind,name:kind==='master'?'Автомастер':'Путник',localStorage:scopedStorage(c,realLocal,prefix+'local:'),sessionStorage:scopedStorage(c,realSession,prefix+'session:')};
 }
 window.MareSoloHost=Object.freeze({claim});
 async function waitFor(fn,seconds=25){
  const end=Date.now()+seconds*1000;while(active&&Date.now()<end){try{const v=fn();if(v)return v;}catch{}await sleep(100);}throw Error('Не удалось запустить локальный режим; сохранение остаётся на устройстве.');
 }
 async function start(id,isNew){
  if(busy||active)return;busy=true;$('solo-new').disabled=true;$('solo-resume').disabled=true;
  if(!navigator.locks?.request){setStatus('Браузер не поддерживает безопасную блокировку локального сохранения. Откройте режим в актуальном браузере.');busy=false;menu();return;}
  if(!valid(id)){setStatus('Некорректное локальное сохранение.');busy=false;menu();return;}
  try{
   const acquired=await new Promise((resolve,reject)=>navigator.locks.request('mare-solo-'+id,{ifAvailable:true},async lock=>{
     if(!lock){resolve(false);return;}await new Promise(done=>{release=done;resolve(true);});
   }).catch(reject));
   if(!acquired)throw Error('Это приключение уже открыто в другой вкладке.');
   const nonce=crypto.randomUUID(),store=MareLocalAdventureStore.create(realLocal,'mare-solo:'+id+':documents');
   active={id,nonce,store,joined:false,joining:false,uiCaches:[]};
   if(isNew){realLocal.setItem(listKey,JSON.stringify([...saves(),{id,created:Date.now()}]));}
   realLocal.setItem(currentKey,id);
   const target=(file,role)=>file+'?mareSoloRole='+role+'&mareSoloNonce='+encodeURIComponent(nonce);
   master.src=target('gm.html','master');player.src=target('index.html','player');
   $('solo-menu').hidden=true;$('solo-play').hidden=false;playStatus.textContent='Подключение локального мастера…';
   const g=await waitFor(()=>master.contentWindow.MareSoloActive&&master.contentWindow.GmBridge&&master.contentWindow.createSession&&master.contentWindow.firebase.auth().currentUser&&master.contentWindow);
   let code=g.GmBridge.code();
   if(!code){
    // If auth is restoring an existing save, let it finish before creating.
    const exists=store.query('sessions',[['gmUid','==','solo-master'],['status','==','active']]);
    if(exists.length)code=await waitFor(()=>g.GmBridge.code());
    else {g.document.getElementById('gm-world-mode').value='individual';g.createSession();code=await waitFor(()=>g.GmBridge.code());}
   }
   const p=await waitFor(()=>player.contentWindow.MareSoloActive&&player.contentWindow.CloudSync?.isDataReady()&&player.contentWindow);
   const renderStory=()=>{
    if(!director)return;
    const s=director.inspect(),panel=$('solo-story');$('solo-start-story').hidden=!!s;const next=$('solo-next-select'),remaining=s?.available||[];const hasNext=!!s&&remaining.length>0&&['completed','retreated'].includes(s.phase);$('solo-next-label').hidden=!hasNext;$('solo-next-story').hidden=!hasNext;const nextKey=remaining.map(x=>x.id).join('|');if(next.dataset.key!==nextKey){next.replaceChildren();for(const x of remaining){const o=document.createElement('option');o.value=x.id;o.textContent=x.title+' · '+x.recommended;next.append(o);}next.dataset.key=nextKey;}
    const city=s?.city,dest=$('solo-city-destination');$('solo-wait-label').hidden=!city?.open;$('solo-wait').hidden=!city?.open;$('solo-city').hidden=!city;$('solo-city').textContent=city?'Город · '+city.name:'Город';$('solo-travel-label').hidden=!city?.atGate||!city.destinations.length;$('solo-travel').hidden=$('solo-travel-label').hidden;
    const destKey=JSON.stringify(city?.destinations||[]);if(dest.dataset.key!==destKey){const old=dest.value;dest.replaceChildren(new Option('Выбери город',''));for(const d of city?.destinations||[]){dest.append(new Option(d.name+' · '+Math.floor(d.minutes/60)+' ч '+d.minutes%60+' мин',d.id));}if([...dest.options].some(o=>o.value===old))dest.value=old;dest.dataset.key=destKey;}
    if(!turnBusy){$('solo-travel').disabled=!dest.value;$('solo-begin').disabled=!!city?.open&&!city.atGate;}
    $('solo-begin').hidden=s?.phase!=='intro';$('solo-begin').textContent=s?.adventure.entryLabel||'Начать';const a=$('solo-approach');$('solo-approach-label').hidden=s?.phase!=='intro'||!s.adventure.approaches?.length;if(s?.phase==='intro'&&s.adventure.approaches?.length&&a.dataset.adventure!==s.id+':'+s.arrivalMinute){const old=a.value,same=a.dataset.adventure?.startsWith(s.id+':');a.replaceChildren();for(const q of s.adventure.approaches){const o=document.createElement('option');o.value=q.id;const time=(s.arrivalMinute+q.minutes)%1440,hh=String(Math.floor(time/60)).padStart(2,'0'),mm=String(time%60).padStart(2,'0');o.textContent=q.label+' · '+hh+':'+mm;a.append(o);}if(same&&[...a.options].some(o=>o.value===old))a.value=old;a.dataset.adventure=s.id+':'+s.arrivalMinute;}$('solo-roll-check').hidden=s?.phase!=='check';$('solo-roll-check').textContent=s?.phase==='check'?'Бросить к20 · '+(s.adventure.approaches.find(q=>q.id===s.approach)?.check?.skill||'Проверка'):'Бросить к20';$('solo-end-turn').hidden=!['combat','victory','recovered'].includes(s?.phase);$('solo-end-turn').textContent=s?.phase==='combat'?'Завершить ход':'Следующий ход';$('solo-corpse').hidden=!director.corpseAvailable();$('solo-finish').hidden=s?.phase!=='recovered';$('solo-retreat').hidden=!s||!['intro','check','combat'].includes(s.phase);panel.hidden=!s;if(!s)panel.dataset.key='';
    if(s){const key=JSON.stringify([s.id,s.phase,s.log.at(-1),s.history,s.route?.minutes,s.adventure.objective,s.checkResult,city?.name,city?.open,city?.atGate]);if(panel.dataset.key===key)return;panel.dataset.key=key;const expanded=panel.querySelector('details')?.open;panel.replaceChildren();const title=document.createElement('strong');title.textContent=s.adventure.title;const text=document.createElement('p');text.textContent=s.phase==='intro'?s.adventure.intro:s.log.at(-1)||s.adventure.objective;panel.append(title,text);if(city?.open&&!city.atGate){const note=document.createElement('small');note.textContent='Для пешего перехода или выхода к поручению подойди к городским воротам на 5 футов.';panel.append(note);}if(s.phase==='intro'&&s.route?.minutes){const r=document.createElement('small');r.textContent='Путь '+s.route.from+' → '+s.route.to+': '+Math.floor(s.route.minutes/60)+' ч '+s.route.minutes%60+' мин пешком. На время перехода отдых не начисляется.';panel.append(r);}if(['completed','retreated','defeat'].includes(s.phase)){const hist=document.createElement('small');hist.textContent='Пройдено: '+s.history.filter(h=>h.phase==='completed').length+' из '+MareSoloAdventures.length+' · '+(hasNext?'Выбери другое поручение.':s.phase==='defeat'?'Герой пал, эта история закончена.':'Доступных новых поручений нет.');panel.append(hist);if(s.history.length){const details=document.createElement('details'),summary=document.createElement('summary'),list=document.createElement('ul'),labels={completed:'Выполнено',retreated:'Отступление',defeat:'Поражение'};summary.textContent='История поручений';details.open=!!expanded;details.append(summary,list);for(const h of s.history){const li=document.createElement('li');li.textContent=(MareSoloAdventures.find(x=>x.id===h.id)?.title||h.id)+ ' · '+labels[h.phase]+(h.checkResult?' · '+h.checkResult.skill+' '+h.checkResult.total+'/'+h.checkResult.dc+' ('+(h.checkResult.passed?'успех':'неудача')+')':'');list.append(li);}panel.append(details);}}if(s.checkResult){const roll=document.createElement('small'),r=s.checkResult;roll.textContent=r.skill+': к20 '+r.roll+(r.mod>=0?'+':'')+r.mod+' = '+r.total+' (порог '+r.dc+') · '+(r.passed?'Успех':'Неудача');panel.append(roll);}if(s.phase==='check'){const q=s.adventure.approaches.find(q=>q.id===s.approach)?.check;if(q){const msg=document.createElement('small');msg.textContent=q.skill+' · порог '+q.dc+' · учитываются модификаторы текущего героя';panel.append(msg);}}if(s.phase==='combat'){const goal=document.createElement('small');goal.textContent=s.adventure.objective;panel.append(goal);}}
   };
   director=MareSoloDirector.create(store,g,p,code,{onChange:renderStory,
    onBusy(value,label){turnBusy=value;player.inert=value;for(const id of ['solo-begin','solo-city','solo-travel','solo-wait','solo-roll-check','solo-end-turn','solo-back','solo-retreat','solo-next-story'])$(id).disabled=value;if(value)playStatus.textContent=label||'Ход противника…';else for(const cache of active?.uiCaches||[])cache.discard();},
    onCommit(){for(const cache of active?.uiCaches||[])cache.flush();},
    onAbort(error){for(const cache of active?.uiCaches||[])cache.discard();const old=active?.id;setTimeout(()=>{if(active?.id===old){close();setStatus('Ход прерван; полностью сохранённый предыдущий ход восстановлен. '+error.message);}},0);}
   });
   // Both the sheet's normal group-check button and the adventure ribbon
   // use the actual sheet calculation, with an exclusive local transaction.
   const realRoll=p.rollGroupCheckResponse.bind(p);
   p.CloudSync.submitGroupCheckResult=(...args)=>director.submitCheckResult(...args);
   p.rollGroupCheckResponse=()=>director.rollCheck(realRoll).catch(e=>{playStatus.textContent=e.message;});
   $('solo-roll-check').onclick=p.rollGroupCheckResponse;
   // Existing turn buttons route to the same solo director, never skip it.
   const advance=p.CloudSync.advanceSessionTurn.bind(p.CloudSync);
   p.CloudSync.advanceSessionTurn=(kind,name)=>director.inspect()?.phase==='combat'||turnBusy?director.endTurn().then(()=>({skipped:false})):['victory','recovered'].includes(director.inspect()?.phase)?advance(kind,name):Promise.resolve({skipped:true});
   $('solo-end-turn').onclick=()=>{const fn=director.inspect()?.phase==='combat'?director.endTurn():advance('round',p.document.getElementById('char-name').value);Promise.resolve(fn).catch(e=>{playStatus.textContent=e.message;});};
   $('solo-corpse').onclick=()=>{p.playerLootCorpse(director.corpseAvailable());};
   $('solo-finish').onclick=()=>action(()=>director.complete());
   const action=(fn)=>{try{Promise.resolve(fn()).catch(e=>{playStatus.textContent=e.message;});}catch(e){playStatus.textContent=e.message;}};
   $('solo-start-story').onclick=()=>action(()=>director.choose($('solo-adventure-select').value));$('solo-next-story').onclick=()=>action(()=>director.choose($('solo-next-select').value));
   $('solo-begin').onclick=()=>action(()=>director.begin($('solo-approach').value));
   $('solo-city').onclick=()=>action(()=>director.openCity());
   $('solo-city-destination').onchange=()=>{$('solo-travel').disabled=turnBusy||!$('solo-city-destination').value;};
   $('solo-travel').onclick=()=>action(()=>director.openCity($('solo-city-destination').value));
   $('solo-wait').onclick=()=>action(()=>director.waitInCity(Number($('solo-wait-duration').value)));
   $('solo-retreat').onclick=()=>action(()=>director.retreat());
   const connect=()=>{
    if(!active||active.joining)return;
    const c=active,joined=p.CloudSync.getSessionData()?.status==='active'&&p.stGetSessionCode()===code;
    if(joined){c.joined=true;if(!turnBusy){playStatus.textContent='Локальное сохранение · персонаж подключён';director?.observe();renderStory();director?.processServices().catch(e=>{playStatus.textContent=e.message;});}return;}
    if(p.creationActive?.()){playStatus.textContent='Создай героя, затем вход произойдёт автоматически.';return;}
    if(!p.CloudSync.isDataReady())return;
    c.joining=true;
    try{p.document.getElementById('session-code-input').value=code;p.joinSession();playStatus.textContent='Вход в локальное приключение…';}catch{playStatus.textContent='Локальный вход не выполнен.';}
    setTimeout(()=>{if(active===c)c.joining=false;},1500);
   };
   connect();loop=setInterval(connect,400);
  }catch(e){close();setStatus(e.message);}
 }
 $('solo-new').onclick=()=>{if(saved()&&!confirm('Создать нового героя? Предыдущая кампания останется сохранённой на устройстве.'))return;start(crypto.randomUUID(),true);};
 $('solo-resume').onclick=()=>{const id=$('solo-save-select').value;if(id)start(id,false);};
 $('solo-back').onclick=close;
 window.addEventListener('pagehide',()=>{clearInterval(loop);if(release)release();});
 menu();setStatus('Локальные данные отделены от обычной игры.');
})();
