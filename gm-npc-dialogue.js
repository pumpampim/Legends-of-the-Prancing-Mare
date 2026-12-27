(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 let current=null,busy=false;
 const status=t=>{$('gg-dialogue-status').textContent=t;};
 function el(tag,text){const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;}
 function field(label,tag,value,max,key){const l=el('label',label+' '),n=el(tag);n.value=value??'';n.dataset.field=key;if(max)n.maxLength=max;l.append(n);return l;}
 function selectField(label,key,value,options){const l=el('label',label+' '),n=el('select');n.dataset.field=key;for(const [v,t] of options){const o=el('option',t);o.value=v;n.append(o);}n.value=value??'';l.append(n);return l;}
 const states=[['','Без условия задания'],['absent','Не принято'],['exists','Уже получено (любой статус)'],['active','Активно'],['review','Ждёт мастера'],['done','Выполнено'],['abandoned','Отменено']];
 function refreshQuestOptions(){
  const root=$('gg-dialogue-choices');if(!root)return;
  const own=(box,key)=>[...box.querySelectorAll('[data-field="'+key+'"]')].find(e=>e.closest('fieldset')===box);
  const choices=[...root.querySelectorAll('fieldset')].map(box=>[box.dataset.optionId,own(box,'title')?.value?.trim()]).filter(([,title])=>title);
  for(const field of root.querySelectorAll('select[data-field="conditionOption"]')){
   const old=field.value||field.dataset.selected||'';field.replaceChildren();const blank=el('option','— Выберите задание этого жителя —');blank.value='';field.append(blank);
   for(const [id,title] of choices){const option=el('option',title);option.value=id;field.append(option);}
   if(old&&!choices.some(([id])=>id===old)){const missing=el('option','Недоступный вариант · '+old);missing.value=old;field.append(missing);}
   field.value=old;delete field.dataset.selected;
  }
 }
 async function loadPartyQuests(){
  const code=GmBridge.code(),p=GmBridge.data(),uid=firebase.auth().currentUser?.uid;
  if(!code||p?.gmUid!==uid){status('Доступно только мастеру активной сессии.');return;}
  status('Загружаем задания участников…');
  try{
   const records=await Promise.all(Object.entries(p.participants||{}).filter(([id])=>!Object.hasOwn(p.kicked||{},id)).map(async([id,participant])=>({name:participant.name||'Игрок',doc:await GmBridge.db().collection('characters').doc(id).get({source:'server'})})));
   if(GmBridge.code()!==code)throw Error('Сессия изменилась.');
   let list=$('gg-dialogue-quest-ids');if(!list){list=el('datalist');list.id='gg-dialogue-quest-ids';$('gg-dialogue-form').append(list);}
   list.replaceChildren();const seen=new Set();for(const {name,doc} of records)for(const q of doc.data()?.playerQuests||[]){if(typeof q.id!=='string'||seen.has(q.id))continue;seen.add(q.id);const o=el('option');o.value=q.id;o.label=(q.title||'Задание')+' · '+name;list.append(o);}
   status('Загружено заданий: '+seen.size+'. Выберите в поле точного ID.');
  }catch(e){status('Не удалось загрузить задания: '+e.message);}
 }
 function conditions(c){
  const details=el('details');details.className='npc-dialogue-conditions';details.open=!!c.when;
  details.append(el('summary','Условия появления ответа'),el('p','Задайте репутацию во владении и/или состояние задания. Опубликованные реплики не являются закрытыми заметками мастера.'));
  for(const [key,label,value] of [['minRep','Репутация от',c.when?.minRep],['maxRep','Репутация до',c.when?.maxRep]]){const f=field(label,'input',value,null,key);f.lastChild.type='number';f.lastChild.step=1;f.lastChild.placeholder='Без границы';details.append(f);}
  details.append(selectField('Состояние задания','conditionState',c.when?.quest?.state,states));
  const option=selectField('Задание этого жителя','conditionOption','',[['','— Выберите задание —']]);if(c.when?.quest?.optionId)option.lastChild.dataset.selected=c.when.quest.optionId;details.append(option);
  const exact=field('Или задание из листа (другой житель/мастер)','input',c.when?.quest?.id,240,'conditionId');exact.lastChild.setAttribute('list','gg-dialogue-quest-ids');details.append(exact);
  const load=el('button','Загрузить задания партии');load.type='button';load.onclick=loadPartyQuests;details.append(load);
  return details;
 }
 function row(c={},depth=0){
  const box=el('fieldset');box.dataset.optionId=c.id||'opt-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
  box.append(field('Вариант игрока','input',c.label,180,'label'),field('Ответ жителя','textarea',c.reply,1600,'reply'));
  const d=field('Изменение репутации (0 — обычный разговор)','input',c.delta||0,null,'delta');d.lastChild.type='number';d.lastChild.step=1;d.lastChild.min=-100;d.lastChild.max=100;box.append(d);
  const q=el('details');q.append(el('summary','Выдать задание при выборе (необязательно)'),field('Название','input',c.quest?.title,180,'title'),field('Описание','textarea',c.quest?.desc,1600,'desc'),field('Условие','textarea',c.quest?.requirement,1000,'requirement'),field('Награда (описание, не выплата)','input',c.quest?.reward,500,'reward'));q.append(selectField('Тип задания','questKind',c.quest?.kind||'',[['','Обычное поручение'],['story','Сюжетное поручение (мастер подтверждает)'],['apprenticeship','Ученичество (мастер подтверждает)'],['paidWork','Оплачиваемая подработка (мастер подтверждает)']]));
  q.append(selectField('Доступность сюжетного поручения','questScope',c.quest?.scope||'personal',[['personal','Личное для каждого героя'],['world','Общее для мира — один исполнитель']]));
  const storyState=el('p');storyState.className='npc-dialogue-story-state';storyState.dataset.storyState=box.dataset.optionId;q.append(storyState);
  const close=el('button','Поручение уже выполнено миром');close.type='button';close.dataset.storyClose=box.dataset.optionId;close.onclick=()=>storyStateChange(box.dataset.optionId,'closed');
  const reopen=el('button','Снова сделать доступным');reopen.type='button';reopen.dataset.storyReopen=box.dataset.optionId;reopen.onclick=()=>storyStateChange(box.dataset.optionId,'available');q.append(close,reopen);
  const duration=field('Длительность работы, игровых минут (0 — решает мастер)','input',c.quest?.workMinutes??'',null,'workMinutes');duration.lastChild.type='number';duration.lastChild.min=0;duration.lastChild.max=43200;duration.lastChild.step=1;q.append(duration);
  const wage=field('Оплата подработки (сюжетная выплата мастером, не из кассы)','input',c.quest?.workWage??'',null,'workWage');wage.lastChild.type='number';wage.lastChild.min=1;wage.lastChild.max=100000;wage.lastChild.step=1;q.append(wage,selectField('Повторяемость подработки','workRepeat',c.quest?.workRepeat||'',[['','— Выберите для оплаты —'],['once','Разовое поручение'],['daily','Раз в игровые сутки, без наложения смен']]));
  box.append(q,conditions(c));
  const teach=el('details');teach.className='npc-dialogue-conditions';teach.open=!!c.teachRecipe||!!c.templateRecipe;teach.append(el('summary','Передать знание рецепта после ученичества'),selectField('Рецепт','teachRecipe',c.teachRecipe||'',[['','Не передавать рецепт'],...(window.recipes||[]).map(r=>[r.name,r.name])]));if(c.templateRecipe)box.dataset.templateRecipe='true';box.append(teach);
  if(depth<2){
   const branch=el('details');branch.className='npc-dialogue-branch';branch.open=!!c.children?.length;
   branch.append(el('summary','Продолжение после этого ответа'));
   const container=el('div');container.className='npc-dialogue-children';
   for(const child of c.children||[])container.append(row(child,depth+1));branch.append(container);
   const add=el('button','Добавить ответ в продолжение');add.type='button';add.dataset.addChild='true';
   add.onclick=()=>{if(container.children.length>=8||$('gg-dialogue-choices').querySelectorAll('fieldset').length>=32){status('До 8 ответов в ветке и 32 во всём диалоге.');return;}container.append(row({},depth+1));branch.open=true;refreshQuestOptions();};
   branch.append(add);box.append(branch);
  }
  const remove=el('button','Убрать вариант');remove.type='button';remove.onclick=()=>{box.remove();refreshQuestOptions();};box.append(remove);return box;
 }
 function selected(){const code=window.GmBridge?.code(),npcId=$('gg-npc-select')?.value;return code&&MareNpcCatalog.get(npcId)?{code,npcId}:null;}
 async function load(){
  if(busy)return;const sel=selected();if(!sel){status('Выберите жителя в открытой сессии.');return;}
  busy=true;$('gg-dialogue-form').hidden=true;
  try{
   const C=MareNpcCatalog,collection=GmBridge.db().collection('sessions').doc(sel.code).collection('npcDialogues'),ids=[sel.npcId,...(C.canonicalId(sel.npcId)===sel.npcId?C.aliasesFor(sel.npcId):[])];
   const snapshots=await Promise.all(ids.map(id=>collection.doc(id).get({source:'server'}))),found=snapshots.findIndex(s=>s.exists),contentId=found>=0?ids[found]:sel.npcId,ref=collection.doc(contentId),snap=found>=0?snapshots[found]:null,doc=MareNpcDialogue.read(snap?.exists?snap.data():null)||MareNpcDialogue.baseline(contentId);
   if(selected()?.code!==sel.code||selected()?.npcId!==sel.npcId)throw Error('Выбор жителя изменился.');
   $('gg-dialogue-quest-ids')?.replaceChildren();current={...sel,contentId,rev:doc?.rev||0,ref};$('gg-dialogue-greeting').value=doc?.greeting||'';$('gg-dialogue-choices').replaceChildren(...(doc?.choices||[]).map(c=>row(c,0)));$('gg-dialogue-form').hidden=false;refreshQuestOptions();renderStoryStates();
   status(MareNpcCatalog.get(sel.npcId).name+(doc?.rev?(contentId!==sel.npcId?' · сохранён прежний диалог':' · опубликован диалог'):doc?' · исходные авторские реплики':' · пока без диалога'));
  }catch(e){current=null;status('Не удалось загрузить: '+e.message);}finally{busy=false;}
 }
 function renderStoryStates(){
  if(!current)return;const party=GmBridge.data(),D=MareNpcDialogue;
  for(const node of $('gg-dialogue-choices').querySelectorAll('[data-story-state]')){
   const id=node.dataset.storyState,box=node.closest('fieldset'),scope=[...box.querySelectorAll('[data-field=questScope]')].find(e=>e.closest('fieldset')===box),kind=[...box.querySelectorAll('[data-field=questKind]')].find(e=>e.closest('fieldset')===box),available=scope?.value==='world'&&kind?.value==='story';
   const r=D.sharedRecord(party,current.contentId||current.npcId,id),community=D.isCommunity(current.contentId||current.npcId,id),state=r?.state||(community?'dormant':'available');
   const helper=r?.finishedByNpcId&&MareNpcCatalog.get(r.finishedByNpcId)?.name;
   node.hidden=!available;node.textContent=({dormant:'Местная просьба: ещё не возникла',available:'В мире: доступно',claimed:'В мире: взял '+(party?.participants?.[r?.uid]?.name||'герой'),done:'В мире: герой выполнил',closed:'В мире: уже решено без героя'+(helper?' · помог(ла) '+helper:'')})[state]||'';
   const close=box.querySelector('[data-story-close="'+id+'"]'),reopen=box.querySelector('[data-story-reopen="'+id+'"]');close.hidden=reopen.hidden=!available;close.disabled=state==='done'||state==='closed';reopen.disabled=state!=='closed'&&state!=='dormant';reopen.textContent=state==='dormant'?'Открыть просьбу сейчас':'Снова сделать доступным';
  }
 }
 async function storyStateChange(optionId,state){
  const ctx=current,sel=selected(),D=MareNpcDialogue;if(!ctx||ctx.code!==sel?.code||ctx.npcId!==sel?.npcId){status('Загрузите опубликованный диалог.');return false;}
  if(state==='closed'&&!confirm('Отметить, что поручение уже решено в мире? Активное поручение героя, если есть, будет закрыто без награды.'))return false;
  try{
   const db=GmBridge.db(),ref=db.collection('sessions').doc(ctx.code),uid=firebase.auth().currentUser?.uid;
   await db.runTransaction(async tx=>{
    const pd=await tx.get(ref),dd=await tx.get(ctx.ref),party=pd.data(),doc=D.read(dd.data())||D.baseline(ctx.contentId||ctx.npcId);
    if(!party||party.status!=='active'||party.gmUid!==uid||GmBridge.code()!==ctx.code||selected()?.npcId!==ctx.npcId)throw Error('Нет прав мастера активной сессии.');
    if(!doc||doc.rev!==ctx.rev||!D.sharedOptions(doc).some(c=>c.id===optionId))throw Error('Сначала опубликуйте общее сюжетное поручение.');
    const key=D.sharedKey(ctx.contentId||ctx.npcId,optionId),old=party.npcStoryState?.[key],records={...(party.npcStoryState||{})};if(!old&&Object.keys(records).length>=1000)throw Error('Лимит общих поручений мира.');
    if(old?.state==='done')throw Error('Герой уже выполнил это поручение. Для нового дела создайте новый вариант.');
    const community=D.isCommunity(ctx.contentId||ctx.npcId,optionId);
    if(state==='available'&&old?.state!=='closed'&&!(community&&!old))throw Error('Поручение не закрыто миром.');
    if(state==='closed'&&old?.state==='claimed'){
      const cref=db.collection('characters').doc(old.uid),cs=await tx.get(cref),sheet=cs.data(),q=sheet?.playerQuests?.find(x=>x.id===old.questId&&x.sharedStory?.key===key);
      if(q&&['active','review'].includes(q.status)){const write={playerQuests:sheet.playerQuests.map(x=>x.id===q.id?{...x,status:'abandoned',resolution:'Поручение уже решено другими жителями мира. Награда не начислена.'}:x),saveBy:'effect:story-world:'+optionId,saveSeq:(Number(sheet.saveSeq)||0)+1,saveBase:sheet.saveBy?(Number(sheet.saveSeq)||0)+':'+sheet.saveBy:null,saveHash:null};tx.update(cref,write);}
    }
    const now=GameClock.now(party);
    records[key]={state,npcId:ctx.contentId||ctx.npcId,optionId,...(community&&state==='available'&&Number.isSafeInteger(now)?{openedMinute:now}:{})};
    const patch={npcStoryState:records};
    if(state==='closed'&&old?.state==='claimed')patch.questClaims=(party.questClaims||[]).filter(c=>!(c.uid===old.uid&&c.questId===old.questId));
    tx.update(ref,patch);
   });
   status(state==='closed'?'Поручение закрыто миром.':'Поручение снова доступно.');renderStoryStates();return true;
  }catch(e){status(e.message);return false;}
 }
 window.MareNpcStoryManager={change:storyStateChange,render:renderStoryStates};
 async function publish(remove=false){
  if(busy||!current)return;const ctx=current,sel=selected();
  if(sel?.code!==ctx.code||sel?.npcId!==ctx.npcId){status('Выбран другой житель. Загрузите его диалог.');return;}
  busy=true;
  try{
   function collect(parent){return [...parent.children].map(box=>{
    const val=k=>[...box.querySelectorAll('[data-field="'+k+'"]')].find(e=>e.closest('fieldset')===box).value;
    const sub=[...box.children].find(e=>e.classList.contains('npc-dialogue-branch'))?.querySelector(':scope > .npc-dialogue-children');
    const children=sub?collect(sub):[];
    const when={},min=val('minRep').trim(),max=val('maxRep').trim(),state=val('conditionState'),optionId=val('conditionOption'),id=val('conditionId').trim();
    if(min)when.minRep=Number(min);if(max)when.maxRep=Number(max);
    if(state){if(!!optionId===!!id)throw Error('Для условия выберите задание этого жителя или укажите точный ID другого.');when.quest={state,...(optionId?{optionId}:{id})};}
    else if(optionId||id)throw Error('Выберите состояние указанного задания.');
    const kind=val('questKind'),scope=val('questScope'),duration=val('workMinutes').trim(),teachRecipe=val('teachRecipe'),wage=val('workWage').trim(),repeat=val('workRepeat');
    if(box.dataset.templateRecipe&&!teachRecipe)throw Error('Выберите рецепт, который получит ученик.');
    if((kind||duration||wage||repeat)&&!val('title').trim())throw Error('Укажите название работы.');if(duration&&!MareNpcDialogue.workKind(kind))throw Error('Длительность задаётся только для работы.');
    if(kind==='paidWork'&&(!wage||!repeat))throw Error('Укажите сумму оплаты и повторяемость подработки.');if(kind!=='paidWork'&&(wage||repeat))throw Error('Оплата и повторяемость задаются для оплачиваемой подработки.');
    return {id:box.dataset.optionId,label:val('label'),reply:val('reply'),delta:Number(val('delta')),quest:val('title').trim()?{title:val('title'),desc:val('desc'),requirement:val('requirement'),reward:val('reward'),...(kind?{kind,...(kind==='story'&&scope==='world'?{scope:'world'}:{}),...(MareNpcDialogue.workKind(kind)?{workMinutes:duration?Number(duration):0}:{}),...(kind==='paidWork'?{workWage:Number(wage),workRepeat:repeat}:{})}:{})}:null,...(teachRecipe?{teachRecipe}:{}),...(Object.keys(when).length?{when}:{}),...(children.length?{children}:{})};
   });}
   const choices=collect($('gg-dialogue-choices'));
   const content=remove?null:MareNpcDialogue.sanitize({version:1,rev:ctx.rev+1,greeting:$('gg-dialogue-greeting').value,choices});
   const db=GmBridge.db(),session=db.collection('sessions').doc(ctx.code),uid=firebase.auth().currentUser?.uid;
   await db.runTransaction(async tx=>{
    const party=await tx.get(session),snap=await tx.get(ctx.ref);
    if(!party.exists||party.data().gmUid!==uid||party.data().status!=='active'||selected()?.code!==ctx.code||selected()?.npcId!==ctx.npcId)throw Error('Нет прав мастера активной сессии.');
    if((snap.exists?snap.data().rev:0)!==ctx.rev)throw Error('Диалог уже изменён. Загрузите заново.');
    const claimed=Object.values(party.data().npcStoryState||{}).filter(r=>r.npcId===(ctx.contentId||ctx.npcId)&&r.state==='claimed'),kept=new Set(MareNpcDialogue.sharedOptions(content||MareNpcDialogue.baseline(ctx.contentId||ctx.npcId)).map(c=>c.id));if(claimed.some(r=>!kept.has(r.optionId)))throw Error('Сначала завершите или закройте активное общее поручение; у героя оно ещё в журнале.');
    if(remove)tx.delete(ctx.ref);else tx.set(ctx.ref,content);
   });
   if(remove){current=null;$('gg-dialogue-form').hidden=true;status('Версия мастера снята; возвращены исходные реплики, если они есть.');}
   else{ctx.rev=content.rev;status('Диалог опубликован.');renderStoryStates();}
  }catch(e){status('Не удалось сохранить: '+e.message);}finally{busy=false;}
 }
 $('gg-dialogue-load')?.addEventListener('click',load);
 $('gg-dialogue-add')?.addEventListener('click',()=>{if($('gg-dialogue-choices').children.length<8&&$('gg-dialogue-choices').querySelectorAll('fieldset').length<32){$('gg-dialogue-choices').append(row());refreshQuestOptions();}else status('До восьми ответов на уровень и 32 во всём диалоге.');});
 $('gg-dialogue-apprentice')?.addEventListener('click',()=>{
  const root=$('gg-dialogue-choices');if(root.children.length>6||root.querySelectorAll('fieldset').length>30){status('Для шаблона нужны два свободных варианта в корневой ветке.');return;}
  const id='opt-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
  root.append(row({id,label:'Можно поработать на кухне и научиться готовить?',reply:'Помоги с работой на кухне. Когда мастер подтвердит, поделюсь рецептом.',quest:{title:'Ученичество на кухне',desc:'Помощь жителю без оплаты в обмен на знание рецепта.',requirement:'Выполнить работу по условиям мастера.',reward:'Знание выбранного рецепта после подтверждения мастером.',kind:'apprenticeship',workMinutes:0},when:{quest:{optionId:id,state:'absent'}}}));
  root.append(row({label:'Работа на кухне закончена. Научишь меня рецепту?',reply:'Хорошо, запомни этот рецепт.',templateRecipe:true,when:{quest:{optionId:id,state:'done'}}}));refreshQuestOptions();status('Шаблон добавлен. Уточните длительность и условия, выберите рецепт в последней реплике, затем опубликуйте.');
 });
 $('gg-dialogue-paid-work')?.addEventListener('click',()=>{
  const root=$('gg-dialogue-choices');if(root.children.length>=8||root.querySelectorAll('fieldset').length>=32){status('Для шаблона нужен один свободный вариант.');return;}
  root.append(row({label:'Есть оплачиваемая работа?',reply:'Есть дело. Выполни условия смены, мастер подтвердит результат и оплату.',quest:{title:'Подработка у жителя',desc:'Работа на условиях, согласованных с мастером.',requirement:'Выполнить работу по условиям мастера.',reward:'Сюжетная выплата после подтверждения мастером.',kind:'paidWork',workMinutes:0}}));root.lastElementChild.querySelector('details').open=true;refreshQuestOptions();status('Уточните работу, длительность, сумму и повторяемость. Оплата — сюжетная выплата мастером; не из кассы NPC.');
 });
 $('gg-dialogue-story')?.addEventListener('click',()=>{
  const root=$('gg-dialogue-choices');
  if(root.children.length>3||root.querySelectorAll('fieldset').length>27){
   // Built-in offers are visible/editable; an original unclaimed draft can
   // be replaced explicitly to retain room for the authored five-state
   // template. Never silently remove active reservations or published work.
   const builtins=[...root.children].filter(box=>box.dataset.optionId?.startsWith('opt-story-'));
   const claimed=Object.values(GmBridge.data()?.npcStoryState||{}).filter(r=>r.npcId===current?.npcId&&r.state==='claimed');
   const remaining=[...root.children].filter(box=>!builtins.includes(box));
   if(!current?.rev&&builtins.length&&!claimed.some(r=>builtins.some(box=>[box,...box.querySelectorAll('fieldset')].some(x=>x.dataset.optionId===r.optionId)))&&remaining.length<=3&&remaining.reduce((n,box)=>n+1+box.querySelectorAll('fieldset').length,0)<=27&&confirm('Чтобы освободить место для нового шаблона, убрать из черновика встроенные сюжетные/местные просьбы? Игроки увидят замену только после публикации.'))for(const box of builtins)box.remove();
  }
  if(root.children.length>3||root.querySelectorAll('fieldset').length>27){status('Для сюжетного шаблона нужны пять свободных корневых вариантов.');return;}
  const id='opt-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
  const when=state=>({quest:{optionId:id,state}});
  root.append(row({id,label:'Есть дело, в котором я могу помочь?',reply:'Есть. Расскажу, что нужно сделать.',quest:{title:'Сюжетное поручение',desc:'Уточните историю и цель поручения.',requirement:'',reward:'Определяет мастер.',kind:'story'},when:when('absent')}));
  root.lastElementChild.querySelector('details').open=true;
  root.append(row({label:'Что ещё известно о поручении?',reply:'Обсудим детали и возможные пути решения.',when:when('active')}));
  root.append(row({label:'Я сообщил мастеру о результате.',reply:'Подождём подтверждения результата.',when:when('review')}));
  root.append(row({label:'Мы завершили поручение.',reply:'Благодарю за итог. Я запомню твоё решение.',delta:0,when:when('done')}));
  root.append(row({label:'Я отказался от поручения.',reply:'Понимаю. Пока это дело остаётся нерешённым.',delta:0,when:when('abandoned')}));
  refreshQuestOptions();status('Черновик из пяти реплик. Задайте реальное условие, историю и награду, при необходимости репутацию только в завершённом ответе. Готовый диалог публикует мастер.');
 });
 $('gg-dialogue-choices')?.addEventListener('input',e=>{if(e.target.dataset.field==='title')refreshQuestOptions();});
 $('gg-dialogue-choices')?.addEventListener('change',e=>{const key=e.target.dataset.field;if(['questScope','questKind'].includes(key))renderStoryStates();if(!['conditionOption','conditionId','conditionState'].includes(key))return;const box=e.target.closest('fieldset');const own=k=>[...box.querySelectorAll('[data-field="'+k+'"]')].find(x=>x.closest('fieldset')===box);if(key==='conditionOption'&&e.target.value)own('conditionId').value='';if(key==='conditionId'&&e.target.value)own('conditionOption').value='';if(key==='conditionState'&&!e.target.value){own('conditionId').value='';own('conditionOption').value='';}});
 $('gg-dialogue-save')?.addEventListener('click',()=>publish(false));
 $('gg-dialogue-unpublish')?.addEventListener('click',()=>{if(confirm('Снять этот диалог с публикации?'))publish(true);});
 $('gg-npc-select')?.addEventListener('change',()=>{current=null;$('gg-dialogue-form').hidden=true;status('Загрузите диалог выбранного жителя.');});
})();
