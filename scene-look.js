/* Read-only scene windows. Game actions still use the existing character sheet;
 * the parent projects only the player's own current records. */
(function(){
 const $=id=>document.getElementById(id),panel=$('scene-look-panel'),body=$('scene-look-content'),title=$('scene-look-title');
 if(!panel||!body||!title)return;
 const buttons=Array.from(document.querySelectorAll('.actionbar button[data-action]')).filter(b=>b.dataset.action!=='character');
 const names={inventory:'Инвентарь',spells:'Книга заклинаний',favorites:'Избранные заклинания',attack:'Атака',social:'Общение',quests:'Журнал заданий'};
 const schools={destr:'Разрушение',restor:'Восстановление',alter:'Изменение',illus:'Иллюзия',conj:'Колдовство'};
 const schoolIcons={destr:'flame',restor:'heart',alter:'shield',illus:'moon',conj:'fang'};
 let active=null,data=null,live=false,signature='',tabIndex=0,search='',sort='name',descending=false,selected=null,requestId=null,statusText='',attackChoice=null,attackTarget=null,powerChoice=false,enhancedChoice=false;
 const spellTargets=new Map();let handDraft=null;
 const chatDrafts=new Map();let peerChoice='',pendingSocial=null,socialRefresh=null,heroReferencePending=false;
 const tradeDrafts=new Map();let tradePeerChoice='',pendingTrade=null;
 const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!=null)a.textContent=text;return a;};
 const money=n=>n==null?'—':Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2});
 function icon(name,art=''){const im=el('img','look-icon');im.src=/^img\/(items(?:\/gear)?|spells)\/[a-z0-9-]+\.webp(?:\?v=icons-1030)?$/.test(art)?art:'img/ui/'+name+'.webp?v=icons-1030';im.alt='';return im;}
 function section(name,desc){const a=el('section','look-section');a.append(el('h3','',name));if(desc)a.append(el('p','muted',desc));return a;}
 function empty(c,msg='Ничего не найдено.'){c.append(el('p','look-empty',msg));}
 function actionButton(label,fn,disabled=false){const b=el('button','look-action',label);b.type='button';b.disabled=disabled||!!requestId;b.onclick=fn;return b;}
 function submit(action,extra={}){
  if(!live||!data?.context||requestId)return false;
  requestId='scene-sheet-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);statusText='Проверяем действие…';
  for(const b of body.querySelectorAll('.look-action'))b.disabled=true;
  const notice=$('scene-look-status');if(notice)notice.textContent=statusText;
  parent.postMessage({type:'mare-scene-sheet',requestId,request:{action,context:data.context,...extra}},'*');return true;
 }
 function navigate(destination){submit('navigate',{destination});}
 window.addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==new URL(location.href).origin||e.data?.requestId!==requestId||!['mare-scene-sheet-result','mare-scene-result'].includes(e.data?.type))return;
  requestId=null;if(heroReferencePending){heroReferencePending=false;const heroStatus=$('scene-hero-nav-status');if(heroStatus)heroStatus.textContent=e.data.ok?'':e.data.error||'Действие отклонено.';}if(pendingSocial){if(e.data.ok&&chatDrafts.get(pendingSocial.key)===pendingSocial.message)chatDrafts.delete(pendingSocial.key);pendingSocial=null;}if(pendingTrade){if(e.data.ok&&tradeDrafts.get(pendingTrade.key)?.id===pendingTrade.id)tradeDrafts.delete(pendingTrade.key);pendingTrade=null;}if(e.data.closed){close(false);return;}statusText=e.data.ok?e.data.text||'Готово.':e.data.error||'Действие отклонено.';
  if(active)draw();
 });
 function targetSelect(options,value,onChange,label){const sel=el('select','look-target');sel.setAttribute('aria-label',label);
  for(const o of options||[]){const opt=el('option','',o.label);opt.value=o.value;sel.append(opt);}
  if(options?.some(o=>o.value===value))sel.value=value;sel.onchange=()=>onChange(sel.value);return sel;
 }
 function targetKey(){return active==='attack'&&attackTarget?GridCore.tokenKey('e',attackTarget):null;}
 function highlight(){const key=targetKey();for(const n of document.querySelectorAll('#scene-others [data-token-key]'))n.classList.toggle('picked-target',!!key&&n.dataset.tokenKey===key);}
 function pickTarget(tokenKey){
  if(!live||data?.combat?.result&&data.combat.result.phase!=='done')return false;
  const target=data?.combat?.targets.find(t=>GridCore.tokenKey('e',t.value)===tokenKey);if(!target)return false;
  if(active!=='attack')show('attack');
  attackTarget=target.value;draw();return true;
 }
 function prepareAttack(action=null){active='attack';attackChoice=action||data?.combat?.active||'melee';attackTarget=data?.combat?.target||null;powerChoice=false;enhancedChoice=false;const p=$('scene-power-choice');if(p)p.checked=false;draw();for(const b of buttons)b.setAttribute('aria-expanded',String(b.dataset.action==='attack'));}
 function actionsFor(item,kind){
  const a=el('div','look-actions');if(!live)return a;const reason=t=>{if(t){const note=el('p','look-action-reason',t);note.setAttribute('role','status');a.append(note);}};
  if(kind==='item'&&item.itemId){
   const req={itemId:item.itemId,name:item.name,pouch:!!item.pouch};
   const labels={food:'Поесть',potion:'Использовать зелье',book:'Прочитать книгу',pouchDrink:'Выпить из подсумка'};
   if(item.itemAction&&labels[item.itemAction]){reason(data?.combat?.itemReason);a.append(actionButton(labels[item.itemAction],()=>submit('item',{...req,itemAction:item.itemAction}),!data?.combat?.canUse));}
   a.append(actionButton(item.pouch?'Открыть подсумок в листе':'Открыть предмет в листе',()=>submit('itemSheet',req)));
   if(item.equipment){
    const g=item.equipment,stamp=data.hands?.stamp;
    if(!g.worn&&g.previous)a.append(el('small','muted','Сейчас в слоте: '+g.previous));
    if(!g.allowed)reason(g.reason);a.append(actionButton(g.worn?'Снять снаряжение':'Надеть · '+g.label,()=>submit('equipment',{...req,slot:g.slot,worn:g.worn,stamp}),!g.allowed));
   }
   if(!item.pouch)a.append(actionButton('Снаряжение в листе',()=>navigate('equipment')));

  }else if(kind==='spell'&&item.mode){
   const req={spellId:item.key,name:item.name};reason(item.reason);
   if(item.direct&&item.targets?.length){
    const sel=targetSelect(item.targets,spellTargets.get(item.key),v=>spellTargets.set(item.key,v),'Цель заклинания');spellTargets.set(item.key,sel.value);a.append(sel);
    a.append(actionButton('Каст',()=>submit('cast',{...req,target:sel.value,enhanced:false}),!item.canAct));
    if(item.enhanced)a.append(actionButton('Усиленный каст',()=>submit('cast',{...req,target:sel.value,enhanced:true}),!item.canAct));
    else if(item.enhancedReason&&!item.enhancedReason.includes('нет усиленной версии'))reason(item.enhancedReason);
   }else if(item.direct&&!item.targets?.length)reason('Сейчас нет подходящей цели для этого заклинания.');
   else if(item.attackAction)a.append(actionButton('Выбрать противника',()=>prepareAttack(item.attackAction)));
   if(!item.direct&&!item.attackAction)reason('Это заклинание требует дополнительного выбора в исходном листе.');
   a.append(actionButton('Открыть заклинание в листе',()=>submit('spellSheet',req)));
  }else if(kind==='quest'){
    if(live&&(item.apprenticeship||item.paidWork||item.story)&&item.status==='active')a.append(actionButton(item.story?'Отправить мастеру сюжетное поручение':item.paidWork?'Отправить мастеру завершение смены':'Отправить мастеру завершение ученичества',()=>submit('workQuestClaim',{questId:item.key})));
    a.append(actionButton('Открыть журнал',()=>navigate('quests')));
  }
  return a;
 }
 function details(item,tail,kind){const a=el('article','look-detail');if(kind==='spell'){a.classList.add('look-spell-detail');a.dataset.school=item.school||'other';const head=el('div','look-spell-heading'),meta=el('div','look-spell-heading-text');head.append(icon(item.icon||schoolIcons[item.school]||'moon',item.art),meta);meta.append(el('small','',schools[item.school]||'Особый путь'),el('h4','',item.name));a.append(head);if(item.cost!=null||item.base!=null){const costs=el('div','look-spell-costs');for(const [label,value] of [['Базовая мана',item.base],['Текущая мана',item.cost]])if(value!=null){const cell=el('div','look-spell-cost');cell.append(el('span','',label),el('b','',money(value)+' МП'));costs.append(cell);}a.append(costs);}}else if(kind==='item'){a.classList.add('look-item-detail');const display=el('div','look-item-art');display.append(icon(item.icon||'satchel',item.art));a.append(display,el('h4','',item.name));}else a.append(el('h4','',item.name));if(item.category)a.append(el('p','look-detail-kicker',item.category));if(kind==='item'){const stats=el('dl','look-item-stats');for(const [label,value] of [['Количество',item.count==null?null:money(item.count)],['Вес',item.weight==null?null:money(item.weight)],['Ценность',item.price==null?null:money(item.price)+' зол.']])if(value!=null){const cell=el('div','look-item-stat');cell.append(el('dt','',label),el('dd','',value));stats.append(cell);}if(stats.children.length)a.append(stats);}else if(tail&&kind!=='spell')a.append(el('p','look-detail-kicker',tail));
   if(item.desc)a.append(el('p','look-detail-text',item.desc));if(item.why)a.append(el('p','look-detail-text muted',item.why));
   if(item.requirement)a.append(el('p','look-detail-text','Условие: '+item.requirement));if(item.reward)a.append(el('p','look-detail-text','Награда: '+item.reward));
   if(item.story)a.append(el('p','look-detail-text muted','Сюжетное поручение · подтверждает мастер'));
   if(item.apprenticeship||item.paidWork)a.append(el('p','look-detail-text muted',(item.paidWork?'Подработка · '+item.workWage+' зол. (сюжетная выплата мастером)':'Ученичество')+' · '+(item.workMinutes?item.workMinutes+' игровых мин.':'длительность определяет мастер')+' · подтверждает мастер'));
   if(!item.desc&&!item.why&&!item.requirement&&!item.reward)a.append(el('p','muted','Дополнительного описания в листе нет.'));
   a.dataset.detailKind=kind;a.append(actionsFor(item,kind));return a;}
 function makeList(root,items,{kind='item',ic=()=> 'book',subtitle=()=>'',tail=()=>'',emptyText}={}){
   const list=el('div','look-list'),detail=el('div','look-selected');root.append(list,detail);
   if(!items.length){empty(list,emptyText);return;}
   function activate(item,row){selected=item.key;for(const b of list.querySelectorAll('[data-look-key]'))b.setAttribute('aria-pressed',String(b===row));detail.replaceChildren(details(item,tail(item),kind));if(matchMedia('(max-width:760px)').matches)row.after(detail);else root.append(detail);}
   let first=null;
   for(const item of items){const row=el('button','look-row'),mid=el('span','look-row-body');row.type='button';row.dataset.lookKey=item.key;if(kind==='spell'){row.classList.add('look-spell-row');row.dataset.school=item.school||'other';}
      mid.append(el('strong','',item.name),el('small','',subtitle(item)));const value=el('b','look-tail',tail(item));if(kind==='spell'&&item.cost!=null){value.replaceChildren(el('span','look-mana-current','МП '+money(item.cost)));if(item.base!=null&&item.base!==item.cost)value.append(el('small','look-mana-base','База '+money(item.base)));}row.append(icon(ic(item),item.art),mid,value);list.append(row);
      row.onclick=()=>activate(item,row);if(!first)first=[item,row];if(item.key===selected)first=[item,row];
   }activate(...first);
 }
 function tabs(parent,labels,render){const head=el('div','look-tabs'),content=el('div','look-tab-body');parent.append(head,content);
  tabIndex=Math.min(tabIndex,labels.length-1);
  function open(i){tabIndex=i;for(let j=0;j<head.children.length;j++)head.children[j].setAttribute('aria-pressed',String(i===j));content.replaceChildren();render(i,content);}
  labels.forEach((label,i)=>{const b=el('button','',label);b.type='button';b.onclick=()=>{selected=null;search='';if(!requestId){statusText='';const notice=$('scene-look-status');if(notice)notice.textContent='';}open(i);};head.append(b);});open(tabIndex);
 }
 const demoSpells=[['flame','Пламя','destr'],['heart','Лечение','restor'],['shield','Дубовая плоть','alter'],['moon','Приглушение шагов','illus'],['fang','Призыв фамильяра','conj']].map(([icon,name,school],i)=>({key:'s'+i,icon,name,school,desc:'Демонстрационная карточка; реальная стоимость и описание берутся из листа.',favorite:i<2}));
 const demoItems=[['sword','Железный меч','Оружие'],['shield','Деревянный щит','Снаряжение'],['bread','Хлеб','Провизия'],['gem','Камни душ','Материалы']].map(([icon,name,category],i)=>({key:'i'+i,icon,name,category,desc:'Пример оформления предмета.'}));
 const demoPouch=[['potion','Зелье'],['flame','Факел'],['scroll','Свиток']].map(([icon,name],i)=>({key:'p'+i,icon,name,category:'Расходуемое',desc:'Пример оформления.'}));
 function queryControls(c,refresh,withSort=false){
   const bar=el('div','look-controls'),input=el('input','look-search');input.type='search';input.placeholder='Поиск…';input.value=search;input.setAttribute('aria-label','Поиск');input.addEventListener('input',()=>{search=input.value;refresh();});bar.append(input);
   if(withSort){const sel=el('select','look-sort');sel.setAttribute('aria-label','Сортировать по');for(const [v,t] of [['name','Название'],['count','Количество'],['weight','Вес'],['price','Цена']]){const opt=el('option','',t);opt.value=v;sel.append(opt);}sel.value=sort;sel.onchange=()=>{sort=sel.value;refresh();};const dir=el('button','look-sort-dir',descending?'↓':'↑');dir.type='button';dir.setAttribute('aria-label','Изменить направление сортировки');dir.onclick=()=>{descending=!descending;dir.textContent=descending?'↓':'↑';refresh();};bar.append(sel,dir);}
   c.append(bar);
 }
 function filtered(items){const q=search.toLocaleLowerCase('ru').trim();return items.filter(i=>!q||(i.name+' '+(i.category||'')).toLocaleLowerCase('ru').includes(q));}
 function book(root,favorites=false){const a=section(favorites?'Избранное':'Гримуар',live?'Выбери заклинание, чтобы увидеть эффект и текущий расчёт маны.':'Демонстрация книги; здесь нет игровых действий.');a.classList.add('look-book');
  if(live&&!favorites){const actions=el('div','look-actions');actions.append(actionButton('Особые способности',()=>navigate('powers')),actionButton('Ветви судьбы · управление',()=>navigate('fate')));a.append(actions);}
  const all=live?(data?.spells||[]):demoSpells,labels=favorites?['Избранное']:['Все',...Object.values(schools),'Ветви судьбы'];
  tabs(a,labels,(i,c)=>{
    const selectedSpells=favorites?all.filter(s=>s.favorite):i===0?all:i===labels.length-1?(live?data?.fate||[]:[]):all.filter(s=>s.school===Object.keys(schools)[i-1]);
    const results=el('div','look-results'),refresh=()=>{results.replaceChildren();makeList(results,filtered(selectedSpells),{kind:'spell',ic:s=>s.icon||schoolIcons[s.school]||'moon',subtitle:s=>(schools[s.school]||'Особый путь')+(s.favorite?' · ★':''),tail:s=>s.cost!=null?'МП '+money(s.cost)+(s.base!=null&&s.base!==s.cost?' / '+money(s.base):''):s.base!=null?'База '+money(s.base):'',emptyText:i===labels.length-1?'Открытых ветвей и описаний нет.':'Нет заклинаний в этом разделе.'});};
    queryControls(c,refresh);c.append(results);refresh();
  });root.append(a);
 }
 function handsPanel(c){
  const h=data?.hands;if(!live||!h){empty(c,'Доступно в игровой сессии.');return;}
  c.append(el('h3','','В руках'),el('p','look-note',h.label+' · свободных рук: '+h.free));
  c.append(el('p','muted',h.inCombat?'Ножны: одно бонусное действие за ход. Рюкзак: одно основное действие.':'Вне боя действия с оружием свободны.'));
  if(h.locked)c.append(el('p','look-note','Дождись хода или завершения боевого результата.'));
  const sheath=section('Ножны','Каждое движение выполняется отдельно, освобождая или занимая соответствующую руку.');
  if(!h.moves.length)empty(sheath,'Нет доступных действий с ножнами.');
  for(const m of h.moves){const row=el('div','look-hand-move');row.append(actionButton(m.label,()=>submit('hands',{...m,stamp:h.stamp}),h.locked||!!m.reason));if(m.reason)row.append(el('small','muted',m.reason));sheath.append(row);}
  c.append(sheath);
  const pack=section('Смена через рюкзак','Выбери обе руки и подтверди одну смену.');
  if(!handDraft||handDraft.stamp!==h.stamp)handDraft={stamp:h.stamp,main:h.mainId,left:h.leftId};
  const emptyOpt={value:'',label:'— пусто —'};
  const main=targetSelect([emptyOpt,...h.main],handDraft.main,v=>{handDraft.main=v;refresh();},'Правая рука');
  const left=targetSelect([emptyOpt,...h.left],handDraft.left,v=>{handDraft.left=v;refresh();},'Левая рука');
  const labelMain=el('label','look-hand-select','Правая рука / обе руки');labelMain.append(main);
  const labelLeft=el('label','look-hand-select','Левая рука');labelLeft.append(left);
  const reason=el('p','muted');
  const accept=actionButton('Подтвердить смену',()=>submit('hands',{kind:'backpack',main:main.value,left:left.value,stamp:h.stamp}));
  function refresh(){
   const m=h.main.find(o=>o.value===main.value);
   const two=!!m?.twoHanded;if(two&&left.value){left.value='';handDraft.left='';}
   left.disabled=two;
   const duplicate=main.value&&main.value===left.value&&Number(m?.copies)<2;
   const same=main.value===h.mainId&&left.value===h.leftId&&(!!main.value||!h.mainOccupied)&&(!!left.value||!h.leftOccupied);
   const note=h.locked?'Сейчас действие недоступно.':h.swap|| (duplicate?'Нет двух экземпляров этого оружия.':same?'Выбери другое снаряжение.':two?'Оружие занимает обе руки.':'');
   reason.textContent=note;accept.disabled=!!requestId||h.locked||!!h.swap||!!duplicate||same;
  }
  pack.append(labelMain,labelLeft,reason,accept);refresh();c.append(pack);
  c.append(actionButton('Настроить ножны в листе',()=>navigate('equipment')));
 }
 function tradePanel(c){
  const t=data?.trade;if(!live||!t){empty(c,'Доступно в игровой сессии.');return;}
  c.append(el('h3','','Обмен с героем'),el('p','muted','Подойдите друг к другу на 5 футов в прямой видимости. Предметы и золото отправителя сохраняются в залоге до ответа получателя.'));
  const peer=targetSelect([{value:'',label:'Выбери получателя'},...t.peers.map(p=>({...p,label:p.label+(p.available?'':' · подойди ближе')}))],tradePeerChoice,v=>{tradePeerChoice=v;draw();},'Получатель');
  tradePeerChoice=peer.value;c.append(peer);
  const draftKey=[data.context?.sessionKey,tradePeerChoice].join('|');
  let draft=tradeDrafts.get(draftKey);
  if(!draft){draft={id:'t-scene-'+Date.now()+'-'+Math.random().toString(36).slice(2,10),items:[],gold:'0',want:'0',note:''};tradeDrafts.set(draftKey,draft);}
  const chosen=t.peers.find(p=>p.value===peer.value);
  const picker=targetSelect([{value:'',label:'Выбери предмет'},...t.items.map(i=>({value:i.itemId,label:i.name+' × '+i.count}))],'',()=>{},'Предмет в обмен');
  const qty=el('input','look-trade-input');qty.type='number';qty.min='1';qty.value='1';qty.setAttribute('aria-label','Количество');
  const rows=el('div','scene-trade-lines');
  const line=el('div','scene-trade-add');line.append(picker,qty,actionButton('Добавить предмет',()=>{
   const it=t.items.find(i=>i.itemId===picker.value),n=Number(qty.value),current=draft.items.find(i=>i.itemId===picker.value);
   if(!it||!Number.isSafeInteger(n)||n<1||(current?.qty||0)+n>it.count||(!current&&draft.items.length>=40)){statusText='Проверь количество в инвентаре.';$('scene-look-status').textContent=statusText;return;}
   if(current)current.qty+=n;else draft.items.push({itemId:it.itemId,name:it.name,qty:n});
   draw();
  },!t.items.length));c.append(line);
  if(!draft.items.length)empty(rows,'Пока нет выбранных предметов.');
  for(const i of draft.items){const row=el('div','scene-trade-row');row.append(el('span','',i.name+' × '+i.qty),actionButton('Убрать',()=>{draft.items=draft.items.filter(x=>x.itemId!==i.itemId);draw();}));rows.append(row);}
  c.append(rows);
  const field=(label,value,type,onChange)=>{const a=el('label','scene-trade-field',label),input=el('input','look-trade-input');input.type=type;if(type==='number'){input.min='0';input.max='100000000';}else input.maxLength=200;input.value=value;input.setAttribute('aria-label',label);input.oninput=()=>{onChange(input.value);refreshSend();};a.append(input);return a;};
  const fields=el('div','scene-trade-fields');fields.append(field('Отдаю золото',draft.gold,'number',v=>draft.gold=v),field('Прошу золото',draft.want,'number',v=>draft.want=v),field('Условие (необязательно)',draft.note,'text',v=>draft.note=v));c.append(fields);
  const notice=el('p','muted');
  const send=actionButton('Отправить предложение',()=>{
   if(submit('sceneTradeSend',{offerId:draft.id,toUid:tradePeerChoice,items:draft.items,gold:Number(draft.gold||0),want:Number(draft.want||0),note:draft.note}))pendingTrade={key:draftKey,id:draft.id};
  });
  function refreshSend(){
   const gold=Number(draft.gold||0),want=Number(draft.want||0);
   const amounts=Number.isSafeInteger(gold)&&gold>=0&&gold<=t.gold&&Number.isSafeInteger(want)&&want>=0&&want<=100000000;
   const itemsValid=draft.items.every(i=>t.items.some(it=>it.itemId===i.itemId&&it.count>=i.qty));
   const reason=!chosen?'Выбери героя рядом.':!chosen.available?chosen.reason:!amounts?'Проверь сумму и доступное золото.':!itemsValid?'Состав инвентаря изменился.':!draft.items.length&&!gold?'Добавь предмет или золото.':'';
   notice.textContent=reason||'Доступно: '+money(t.gold)+' золота.';
   send.disabled=!!requestId||!!reason;
  }
  c.append(notice,send);refreshSend();
  for(const [incoming,title] of [[true,'Входящие предложения'],[false,'Мои предложения']]){
   const sectionBox=section(title);
   const offers=t.offers.filter(o=>o.incoming===incoming);
   if(!offers.length)empty(sectionBox,'Нет предложений.');
   for(const o of offers){
    const row=el('div','scene-trade-offer');row.append(el('strong','',o.peer),el('p','', (incoming?'Отдаёт: ':'Отдаю: ')+o.items.map(i=>i.name+' × '+i.count).concat(o.gold?[money(o.gold)+' зол.']:[]).join(', ')),el('p','muted',(incoming?'Просит: ':'Прошу: ')+[o.want?money(o.want)+' зол.':'',o.note].filter(Boolean).join(' · ').replace(/^$/,'ничего')));
    if(o.status==='pending'){
     if(incoming){if(!o.canAccept)row.append(el('small','muted',o.reason||'Не хватает золота.'));row.append(actionButton('Принять',()=>submit('sceneTradeRespond',{offerId:o.id,decision:'accepted'}),!o.canAccept),actionButton('Отклонить',()=>submit('sceneTradeRespond',{offerId:o.id,decision:'declined'})));}
     else row.append(actionButton('Отменить предложение',()=>submit('sceneTradeRespond',{offerId:o.id,decision:'cancelled'})));
    }else row.append(el('small','muted',({accepted:'Принято',declined:'Отклонено',cancelled:'Отменено'})[o.status]||o.status));
    sectionBox.append(row);
   }
   c.append(sectionBox);
  }
  c.append(actionButton('Все предложения обмена',()=>navigate('trade')));
 }
 function inventory(root){const a=section('Сумка путника',live?'Золото: '+money(data?.gold)+' · Вес: '+money(data?.weight):'Демонстрационные предметы; не реальная выдача.');a.classList.add('look-inventory');
  tabs(a,['Инвентарь','Подсумок',...(live?['В руках','Обмен']:[])],(i,c)=>{if(i===2){handsPanel(c);return;}if(i===3){tradePanel(c);return;}const items=live?(i?data?.pouch:data?.inventory)||[]:i?demoPouch:demoItems,results=el('div','look-results');
    const refresh=()=>{results.replaceChildren();const rows=filtered(items).slice().sort((a,b)=>{let cmp=sort==='name'?a.name.localeCompare(b.name,'ru'):(a[sort]??-1)-(b[sort]??-1);return descending?-cmp:cmp;});makeList(results,rows,{kind:'item',ic:x=>x.icon||'satchel',subtitle:x=>[x.category,x.equipped?'Экипировано':'',x.weight!=null?'Вес '+money(x.weight):'',x.price!=null?money(x.price)+' зол.':''].filter(Boolean).join(' · '),tail:x=>x.count!=null?'×'+money(x.count):'—',emptyText:'Здесь пока нет предметов.'});};
    queryControls(c,refresh,true);c.append(results);refresh();});root.append(a);
 }
 function roomChat(c,channel){
  const cfg={
   group:['Общий чат','Сообщения вне игры видят все участники и мастер.'],
   log:['Боевой журнал','Пиши действие или пояснение для всей группы. Запись сама по себе не наносит урон.'],
   gm:['Шёпот мастеру','Исходный канал шёпота. В интерфейсе записи видны адресату и отправителю, но хранятся в общем документе сессии.'],
   peer:['Шёпот игроку','Исходный канал шёпота. В интерфейсе записи видны адресату и отправителю, но хранятся в общем документе сессии.']
  }[channel];
  c.append(el('h3','',cfg[0]),el('p','muted',cfg[1]));
  if(!live||!data?.social){empty(c,'Доступно в игровой сессии.');return;}
  const peers=data.social.peers||[];
  const to=channel==='peer'?targetSelect([{value:'',label:'Выбери собеседника'},...peers],peerChoice,v=>{peerChoice=v;input.value=chatDrafts.get(draftKey())||'';refresh();},'Собеседник'):null;
  if(to){peerChoice=to.value;c.append(to);}
  const history=el('div','scene-chat-history');history.setAttribute('role','log');history.setAttribute('aria-label',cfg[0]);c.append(history);
  const input=el('textarea','look-chat-input');input.maxLength=500;input.rows=2;input.placeholder='Напиши сообщение…';input.setAttribute('aria-label','Текст сообщения');
  const draftKey=()=>[data?.context?.sessionKey,channel,to?.value||''].join('|');
  input.value=chatDrafts.get(draftKey())||'';
  const compose=el('div','scene-chat-compose'),count=el('small','muted');
  const button=actionButton('Отправить',sendMessage);
  function sendMessage(){
   const message=input.value,key=draftKey();
   if(requestId||!message.trim()||!data.social?.enabled||channel==='peer'&&!data.social.peers.some(x=>x.value===to.value))return;
   chatDrafts.set(key,message);
   if(submit('socialSend',{channel,message,toUid:to?.value||null}))pendingSocial={key,message};
  }
  input.addEventListener('input',()=>{chatDrafts.set(draftKey(),input.value);refreshButton();});
  input.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();sendMessage();}});
  compose.append(input,count,button);c.append(compose);
  if(channel==='gm'||channel==='peer')c.append(actionButton('Отметить прочитанным',()=>submit('socialSeen',{channel}),!data.social.enabled));
  let first=true,lastSignature='';
  function refreshButton(){
   count.textContent=input.value.length+' / 500';
   button.disabled=!!requestId||!data.social?.enabled||!input.value.trim()||channel==='peer'&&!data.social.peers.some(p=>p.value===to.value);
  }
  function refresh(){
   const messages=(data.social?.[channel]||[]).filter(m=>channel!=='peer'||!to.value||m.peerId===to.value);
   const key=JSON.stringify(messages);
   if(first||lastSignature!==key){
    const wasBottom=first||history.scrollHeight-history.scrollTop-history.clientHeight<35,scroll=history.scrollTop;
    lastSignature=key;first=false;history.replaceChildren();
    if(!messages.length)empty(history,'Пока нет сообщений.');
    for(const m of messages){
     const row=el('div','scene-chat-message'),head=el('div','scene-chat-meta');
     head.append(el('strong','',m.author),el('time','',m.ts?new Date(m.ts).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):''));
     row.append(head,el('p','',m.text));history.append(row);
    }
    history.scrollTop=wasBottom?history.scrollHeight:scroll;
   }
   refreshButton();
  }
  socialRefresh=refresh;refresh();
 }
 function social(root){
  const a=section('Связь с группой','Календарь, сообщения партии и личные каналы.');
  tabs(a,['Календарь','Группа','Журнал','Мастеру','Игроку','Помощь'],(i,c)=>{
   if(i===0){socialRefresh=null;c.append(el('p','look-note',(data?.personalTime?'Личное время: ':'Общее время: ')+(data?.clockLabel||$('scene-clock')?.textContent||'День')),el('p','look-detail-text',live&&data?.calendar||'Календарь будет доступен из текущего листа.'));if(live){c.append(actionButton('Открыть календарь',()=>navigate('calendar')));const r=data?.rest;if(r){c.append(el('h4','','Короткий отдых'+(r.minutes?' · '+r.minutes+' мин.':'')),el('p','look-note','Использовано: '+r.used+' / '+r.max+'. Восстанавливает ману, но не здоровье. Пища: половина оставшегося времени. Эффекты зелий и ингредиентов прекращаются.'));if(r.reason)c.append(el('p','look-note',r.reason));c.append(actionButton('Короткий отдых',()=>submit('shortRest'),!!r.reason));}}}
   else if(i===5){socialRefresh=null;c.append(el('p','look-note','Подойди к союзнику на 5 футов и помоги: +1 к его следующему броску.'));const peers=data?.social?.help||[];if(!peers.length){empty(c,'Поблизости нет видимых союзников.');return;}for(const p of peers){const row=el('div','look-detail');row.append(el('b','',p.label));if(p.reason)row.append(el('p','look-note',p.reason));const button=actionButton('Помочь',()=>submit('helpAlly',{toUid:p.value}),!p.available);button.dataset.helpAlly=p.value;row.append(button);c.append(row);}}
   else roomChat(c,['','group','log','gm','peer'][i]);
  });root.append(a);
 }
 function attack(root){const a=section('Атака','Исходная система бросков, сопротивлений и урона. Никаких новых правил.');
   const c=data?.combat;if(!live||!c){empty(a,'Доступно в игровой сессии.');root.append(a);return;}
   const result=c.result;
   if(result&&result.phase!=='done'){
      const block=el('section','look-combat-result');block.append(el('h3','','Результат хода'));
      if(result.text)block.append(el('p','look-combat-text',result.text));if(result.damage)block.append(el('p','look-combat-text',result.damage));if(result.preview)block.append(el('p','look-combat-text look-preview',result.preview));if(result.message)block.append(el('p','look-note',result.message));
      if(result.phase==='step')block.append(actionButton(result.stepButton||'Продолжить',()=>submit('combatStep')));
      if(result.phase==='damage'){block.append(actionButton('Предпросмотр урона',()=>submit('combatPreview')),actionButton('Применить урон к цели',()=>submit('combatApply'),!c.canAct));}
      if(['external','stale'].includes(result.phase))block.append(actionButton('Открыть исходный результат',()=>submit('combatContinue')));
      if(result.phase==='submitted')block.append(el('p','muted','Не требуется повторное нажатие.'),actionButton('Проверить исходный результат',()=>submit('combatContinue')));
      a.append(block);root.append(a);return;
   }
   if(result?.phase==='done')a.append(el('p','look-note',result.text));
   const act=targetSelect(c.actions,attackChoice||c.active,v=>{attackChoice=v;enhancedChoice=false;draw();},'Боевое действие');attackChoice=act.value;
   const target=targetSelect(c.targets,attackTarget||c.target,v=>{attackTarget=v;highlight();draw();},'Противник');attackTarget=target.value;
   a.append(el('p','muted','Действие'),act,el('p','muted','Видимый противник'),target);
   if(attackChoice==='melee'){const label=el('label','look-power','Силовая атака '),input=el('input');input.type='checkbox';input.checked=powerChoice;input.onchange=()=>{powerChoice=input.checked;const p=$('scene-power-choice');if(p)p.checked=powerChoice;};label.append(input);a.append(label);}
   const chosen=c.actions.find(o=>o.value===attackChoice);
   if(chosen?.enhanced){const label=el('label','look-power','Усиленный каст '),input=el('input');input.type='checkbox';input.checked=enhancedChoice;input.onchange=()=>{enhancedChoice=input.checked;};label.append(input);a.append(label);}
   const blocked=/^(spell|control):/.test(attackChoice)?c.castReason:c.attackReason;
   if(!c.canAct)empty(a,blocked||c.attackReason||'Ожидай своего боевого хода.');else if(!c.targets.length)empty(a,'Нет видимых живых противников.');else if(blocked)a.append(el('p','look-action-reason',blocked));
   const req=()=>({combatAction:act.value,actionLabel:chosen?.label,target:target.value,power:powerChoice,enhanced:!!chosen?.enhanced&&enhancedChoice});
   const disabled=!c.canAct||!act.value||!target.value;
   if(chosen?.direct)a.append(actionButton('Бросить кубы',()=>submit('combatRoll',req()),disabled));
   a.append(actionButton('Перейти к броску',()=>submit('combatSheet',req()),disabled));if(data?.theftTargets?.includes(target.value))a.append(actionButton('Карманная кража',()=>submit('enemyTheft',{enemyId:target.value}),!c.canUse));root.append(a);
 }
 function quests(root){const a=section('Журнал приключений',live?'Твои задания и их текущие статусы.':'Демонстрационная книга заданий.');
   const q=live?data?.quests||[]:[{key:'demo',name:'Задание мастера',desc:'Образец записи; не реальное задание.',status:'active'}];
   if(live)a.append(actionButton('Полный журнал и гильдии',()=>navigate('quests')));
   if(live&&q.some(q=>q.worldOrder&&q.status==='active'))a.append(actionButton('Проверить поставки в этом городе',()=>submit('refreshWorldQuests')));
   tabs(a,['Активные','Заказы жителей','Завершённые','Отменённые'],(i,c)=>{const choices=i===0?q.filter(q=>!['done','abandoned'].includes(q.status)):i===2?q.filter(q=>q.status==='done'):i===3?q.filter(q=>q.status==='abandoned'):live?data?.orders||[]:[];
      makeList(c,choices,{kind:'quest',ic:()=> 'scroll',subtitle:q=>q.guild||'Задание',tail:q=>q.status==='done'?'Готово':q.status==='abandoned'?'Отменено':'',emptyText:i===1?'Заказов пока нет.':'Заданий нет.'});if(live&&i===1)c.append(actionButton('Открыть заказы',()=>navigate('orders')));});root.append(a);
 }
 function draw(){if(!active)return;panel.dataset.window=active;socialRefresh=null;const y=body.scrollTop;title.textContent=names[active];const kicker=panel.querySelector('.look-header .eyebrow');if(kicker)kicker.textContent=active==='attack'?'Боевой журнал':'Личная книга путника';body.replaceChildren();
   if(active==='spells'||active==='favorites')book(body,active==='favorites');else if(active==='inventory')inventory(body);else if(active==='social')social(body);else if(active==='attack')attack(body);else quests(body);
   highlight();body.scrollTop=y;const footer=panel.querySelector('footer');footer.textContent=live?'Данные твоего листа · действия используют исходные игровые правила.':'Тестовый режим · данные являются образцом оформления.';const notice=$('scene-look-status');if(notice)notice.textContent=statusText;
 }
 function show(id){if(!names[id])return;if(active===id){close();return;}const char=$('scene-character');if(char&&!char.hidden){char.hidden=true;$('scene-character-btn').setAttribute('aria-expanded','false');}active=id;tabIndex=0;search='';selected=null;statusText='';if(id==='attack'){attackChoice=data?.combat?.active||'melee';attackTarget=data?.combat?.target||null;}draw();
   panel.hidden=false;for(const b of buttons)b.setAttribute('aria-expanded',String(b.dataset.action===id));$('scene-look-close').focus({preventScroll:true});
   if(id==='quests'&&live&&data?.quests?.some(q=>q.worldOrder&&q.status==='active'))submit('refreshWorldQuests');
 }
 function close(focus=true){const id=active;active=null;highlight();panel.hidden=true;for(const b of buttons)b.setAttribute('aria-expanded','false');if(focus)buttons.find(b=>b.dataset.action===id)?.focus({preventScroll:true});}
 function update(next,isLive){const key=JSON.stringify([!!isLive,next||null]);if(signature===key)return;signature=key;live=!!isLive;data=next||null;const power=$('scene-power-choice');if(power)power.disabled=!live||!data?.combat?.canAct;
   // Do not steal focus while a player is typing into the live search.
   if(active==='social'&&document.activeElement?.matches('.look-chat-input')&&socialRefresh){socialRefresh();return;}
   if(active&&!document.activeElement?.matches('.look-search,.look-trade-input'))draw();
   else if(active){const field=document.activeElement;if(!field.dataset.refreshQueued){field.dataset.refreshQueued='1';field.addEventListener('blur',()=>{delete field.dataset.refreshQueued;setTimeout(()=>{if(active&&!requestId&&!document.activeElement?.matches('.look-search,.look-trade-input'))draw();},75);},{once:true});}}
 }
 for(const b of buttons){b.disabled=false;b.title='Открыть панель';b.setAttribute('aria-controls','scene-look-panel');b.addEventListener('click',()=>show(b.dataset.action));}
 $('scene-look-close').addEventListener('click',()=>close());
 const power=$('scene-power-choice');if(power)power.onchange=()=>{powerChoice=power.checked;if(active==='attack')draw();};
 window.MareSceneLook={openReference:destination=>{if(submit('navigate',{destination})){heroReferencePending=true;const heroStatus=$('scene-hero-nav-status');if(heroStatus)heroStatus.textContent='Открываем раздел…';}},openTrade:uid=>{if(active!=='inventory')show('inventory');tradePeerChoice=uid||'';tabIndex=3;draw();},openHands:()=>{if(active!=='inventory')show('inventory');tabIndex=2;draw();},close,isOpen:()=>!panel.hidden,update,pickTarget,targetKey};
})();
