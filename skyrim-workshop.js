/* Immersive, presentation-only menus for a real station/NPC visit.
 * Borrow the live controls from the sheet, never duplicate business logic.
 * Every moved element has an anchor and is returned on leaving the scene. */
(function () {
 'use strict';
 let state=null;
 const $=id=>document.getElementById(id);
 function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
 function title(text){return node('h3','workshop-section-title',text);}
 function add(parent,tag,cls,text){const n=node(tag,cls,text);parent.append(n);return n;}
 function owned(parent,tag,cls,text){const n=add(parent,tag,cls,text);state.generated.push(n);return n;}
 function move(n,parent){if(!n||!parent||n===parent)return;const anchor=document.createComment('workshop: '+(n.id||n.tagName));n.before(anchor);state.moves.push({n,anchor});parent.append(n);}
 function moveMany(nodes,parent){for(const n of nodes)move(n,parent);}
 function on(el,event,cb){el?.addEventListener(event,cb,{signal:state.abort.signal});}
 function watch(el,cb,options={childList:true}){if(!el)return;let scheduled=false;const own=state;const obs=new MutationObserver(()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;if(state===own)cb();});});obs.observe(el,options);state.observers.push(obs);}
 function layout(host){const grid=owned(host,'div','workshop-grid'),left=add(grid,'aside','workshop-nav'),main=add(grid,'section','workshop-list'),right=add(grid,'aside','workshop-inspector');return{grid,left,main,right};}
 function pickLabel(sel){return sel?.selectedOptions?.[0]?.textContent?.trim()||'';}
 function safeArt(it,fallback='img/items/misc.webp'){let src='';if(it)try{src=window.itemArtUrl?.(it,typeof classifyItemBroad==='function'?classifyItemBroad(it):undefined)||'';}catch{}return /^img\/items(?:\/gear)?\/[a-z0-9-]+\.webp(?:\?v=[a-z0-9-]+)?$/.test(src)?src:fallback;}
 function originalItem(n){return (window.allItems||[]).find(i=>i.name===n)||{name:n};}
 function inventoryItem(id){return typeof playerInventory!=='undefined'?playerInventory.find(i=>String(i.itemId)===String(id))||playerInventory.find(i=>i.name===id):null;}
 function recipeItem(r){
  if(!r)return null;
  // Recipe slots are the source table's Russian labels. Normalize only the
  // presentation object to the existing inventory conventions, never r itself.
  const source=originalItem(r.name),item={...source,...r};
  if(typeof r.resistance==='number'){item.slot=SMITHING_SLOT_MAP[r.slot]||source.slot;item.category=r.armorType||source.category||'Броня';item.armorValue=r.resistance;}
  if(typeof r.damage==='number'){item.weaponDmg=r.damage;const type=window.SMITH_SUBCAT_TO_WEAPON_TYPE?.[r.subcat]||source.weaponType||'onehand';item.weaponType=type;item.category=r.isAmmo?'Боеприпасы':r.thrown?'Метательное':'Оружие';item.slot=r.isAmmo||r.thrown?undefined:type.startsWith('ranged')?'ranged':'melee';}
  if(r.sheathKind){item.slot='sheath';item.category='Ножны и колчаны';}
  else if(r.slot==='jewelry'){item.slot=source.slot||(r.name.toLowerCase().includes('кольцо')?'ring':'amulet');item.category='Ювелирные изделия';}
  return item;
 }
 function preview(parent){const card=add(parent,'section','workshop-preview'),art=add(card,'div','workshop-art'),img=add(art,'img','workshop-art-image'),caption=add(card,'div','workshop-caption'),kind=add(caption,'small','workshop-kicker'),name=add(caption,'h3','workshop-name'),stats=add(caption,'dl','workshop-stats'),detail=add(caption,'p','workshop-detail');img.alt='';return {card,img,kind,name,stats,detail};}
 function stat(list,k,v){if(v===undefined||v===null||v==='')return;const el=add(list,'div','workshop-stat');add(el,'dt','',k);add(el,'dd','',String(v));}
 function draw(p,{it,label,category,quantity,quantityLabel='В наличии',price,art,desc,materials,empty=false}={}){
  const n=label||it?.name||'Ничего не выбрано',cat=category||it?.category||'Осмотр';
  const lines=[];if(it){
   if(it.weight!==undefined)lines.push(['Вес',it.weight]);
   const dmg=it.weaponDmg??it.dmg??it.damage,arm=it.armorValue??it.armor??it.resistance;
   if(typeof dmg==='number')lines.push(['Урон',window.StBonuses?.shownWeaponDmg?.(dmg,it)??dmg]);
   if(typeof arm==='number')lines.push(['Броня',window.StBonuses?.shownArmor?.(arm,it)??arm]);
   if(price!==undefined)lines.push(['Цена',price+' септ.']);else if(it.price!==undefined&&it.price!==null)lines.push(['Ценность',it.price+' септ.']);
  }
  if(quantity!==undefined)lines.push([quantityLabel,quantity]);
  if(materials)lines.push(...materials);
  const effect=desc??(it?.effect?(window.StBonuses?.shownEffect?.(it)||it.effect):'');
  const src=art||safeArt(it);const sig=JSON.stringify([n,cat,src,lines,effect,empty]);if(p.signature===sig)return;p.signature=sig;
  p.name.textContent=n;p.kind.textContent=cat+(it&&!art&&!src.includes('/gear/')?' · условная иконка':'');p.img.src=src;p.img.hidden=empty;p.card.classList.toggle('workshop-empty',empty);p.stats.replaceChildren();
  for(const [k,v] of lines)stat(p.stats,k,v);
  p.detail.textContent=effect||'';p.detail.hidden=!effect;
 }
 function rows(list,selector,read,p,emptyArt,emptyLabel){
  const get=()=>Array.from(list.querySelectorAll(selector)).filter(el=>!el.closest('[data-scene-dock-hide]')&&el.getClientRects().length);
  let selectedKey=null,selected=null;
  function show(row){if(!row)return;const data=read(row);if(!data)return;selectedKey=data.id;selected=row;for(const e of get()){e.classList.toggle('workshop-selected',e===row);e.tabIndex=0;e.setAttribute('aria-current',e===row?'true':'false');}draw(p,data);}
  function sync(){
   const rr=get();let found=rr.find(r=>read(r)?.id===selectedKey)||rr[0];
   if(found){show(found);return;}selected=null;draw(p,{label:emptyLabel||'Нет доступных позиций',category:'Осмотр',art:emptyArt,desc:'',empty:!emptyArt});
  }
  on(list,'click',e=>{const r=e.target.closest(selector);if(r&&list.contains(r))show(r);});
  on(list,'focusin',e=>{const r=e.target.closest(selector);if(r)show(r);});
  on(list,'keydown',e=>{if(e.target.matches('button,input,select,textarea')||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;const rr=get();if(!rr.length)return;const i=rr.indexOf(selected);const j=e.key==='Home'?0:e.key==='End'?rr.length-1:e.key==='ArrowDown'?Math.min(rr.length-1,i+1):Math.max(0,i-1);e.preventDefault();rr[j].focus();rr[j].scrollIntoView({block:'nearest'});show(rr[j]);});
  watch(list,sync,{childList:true,subtree:true});sync();return sync;
 }
 function categories(parent,select,caption='Категории'){
  if(!select)return;const nav=add(parent,'div','workshop-category-nav');nav.setAttribute('role','group');nav.setAttribute('aria-label',caption);
  let sig='';const render=()=>{const options=Array.from(select.options),next=JSON.stringify(options.map(o=>[o.value,o.textContent,o.disabled]));
   if(sig!==next){sig=next;nav.replaceChildren();for(const option of options){const b=add(nav,'button','workshop-category',option.textContent.replace('Свитки/книги/посохи/камни душ','Магия и книги').replace('Ингредиенты (алхимия/кухня)','Ингредиенты'));b.type='button';b.dataset.value=option.value;b.disabled=option.disabled;}}
   for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.value===select.value));
  };
  on(nav,'click',e=>{const b=e.target.closest('button[data-value]');if(!b)return;select.value=b.dataset.value;select.dispatchEvent(new Event('change',{bubbles:true}));render();});on(select,'change',render);watch(select,render,{childList:true,subtree:true});render();
 }
 function market(dock) {
  const panelData=[];
  for(const mode of ['buy','sell']){
   const list=$(mode+'-items-list'),panel=list?.closest('.panel');if(!panel)continue;
   const originals=Array.from(panel.children),cart=$(mode+'-cart'),filter=$(mode+'-category-filter');
   const {grid,left,main,right}=layout(panel);grid.classList.add('workshop-market-grid');
   left.append(title('Категории'));categories(left,filter);const options=add(left,'div','workshop-market-controls');
   for(const n of originals){if(n!==list&&n!==cart)move(n,options);}
   // Keep the native filter visible for accessibility and the legacy automation.
   if(filter){let label=filter.previousElementSibling;if(label?.tagName==='LABEL')label.classList.add('workshop-native-filter-label');filter.classList.add('workshop-native-filter');state.classes.push([filter,'workshop-native-filter']);if(label?.tagName==='LABEL')state.classes.push([label,'workshop-native-filter-label']);}
   main.append(title(mode==='buy'?'Ассортимент':'Рюкзак героя'));move(list,main);
   right.append(title('Предмет'));const p=preview(right);
   const cartHolder=add(right,'section','workshop-cart-area');move(cart,cartHolder);
   const sync=rows(list,'[data-workshop-'+mode+']',row=>{
    const raw=row.getAttribute('data-workshop-'+mode),stock=window.CloudSync?.getSessionData?.()?.merchantStocks?.[$('buy-merchant-type')?.value];
    const it=mode==='buy'?stock?.items?.[Number(raw)]:inventoryItem(raw);
    if(!it)return null;
    const id=mode==='buy'?(window.MareMerchantCart?.identity?.(it,'qty')||it.name):raw,quantity=mode==='buy'?(it.qty||1):it.count;
    return{id,it,quantity,price:row.dataset.workshopPrice,desc:it.stolen&&row.dataset.workshopPrice===undefined?'Краденое — этот торговец его не купит, нужен скупщик.':undefined};
   },p,'img/items/gold.webp','Нет товаров в этой категории');
   panelData.push({mode,sync});
  }
  const syncTabs=()=>panelData.forEach(({mode,sync})=>{if(dock.dataset.market===mode)sync();});
  watch(dock,syncTabs,{attributes:true,attributeFilter:['data-market']});syncTabs();
 }
 const stationLabel={forge:'Ковка',anvil:'Ковка',smelter:'Переплавка',tanning:'Выделка кожи',grindstone:'Заточка',workbench:'Улучшение',alchemy:'Алхимия',enchanter:'Зачарование',hearth:'Кулинария','cooking-pot':'Кулинария'};
 function stationArt(s){return 'img/scenes/objects/'+s.type+'.webp';}
 function stationStart(left,s,help){left.append(title(stationLabel[s.type]||s.label));add(left,'p','workshop-help',help);}
 function materialRows(r){return (r?.ingredients||[]).map(g=>['Материал',g.name+' · '+countInInventory(g.name)+' / '+g.qty]);}
 function stationMenu(station){
  const body=$('prof-body-'+station.profession);if(!body)return;const originals=Array.from(body.children).filter(n=>!n.hasAttribute('data-scene-dock-hide'));const {grid,left,main,right}=layout(body);grid.classList.add('workshop-station-grid');
  function help(n){move(n,left);}
  if(['forge','anvil'].includes(station.type)){
   stationStart(left,station,'Выбери материал или тип изделия. Доступны только изученные рецепты.');
   for(const n of originals){if(n.id==='smithing-list')move(n,main);else if(n.id==='smithing-count')move(n,main);else help(n);}
   // Material categories act on the original select (which remains available).
   categories(left,$('smithing-material-filter'),'Материалы');
   main.prepend(title('Известные рецепты'));right.append(title('Изделие и материалы'));const p=preview(right);
   rows($('smithing-list'),'[data-workshop-forge]',row=>{
    const r=getAllSmithingRecipes().filter(isSmithingRecipeKnown)[Number(row.dataset.workshopForge)];if(!r)return null;return{id:r.name,it:recipeItem(r),category:r.subcat||'Кузнечное дело',quantity:r.yieldCount,quantityLabel:'Выход',materials:materialRows(r),desc:row.querySelector('button')?.disabled?'Недостаточно материалов, рецепт неполон или нужен перк.':'Материалы готовы к работе.'};
   },p,stationArt(station),'Нет подходящих рецептов');
  }else if(['smelter','tanning'].includes(station.type)){
   stationStart(left,station,'Выбери доступный рецепт. Количество сырья проверяется перед каждой операцией.');
   main.append(title('Доступные преобразования'));move($('smelting-box'),main);right.append(title('Изделие и сырьё'));const p=preview(right);
   rows($('smelting-list'),'[data-workshop-smelt]',row=>{const r=window.smeltingRecipes?.[Number(row.dataset.workshopSmelt)];if(!r)return null;return{id:r.name,it:recipeItem(r),quantity:r.yieldCount||1,quantityLabel:'Выход',materials:materialRows(r),desc:row.querySelector('button')?.disabled?'Не хватает сырья.':'Сырьё готово.'};},p,stationArt(station),'В рюкзаке нет сырья');
  }else if(['grindstone','workbench'].includes(station.type)){
   stationStart(left,station,'Выбери вещь. Предварительный расчёт покажет следующий ранг и необходимый материал.');
   const box=$('temper-box');main.append(title('Выбрать экипировку'));move(box,main);
   right.append(title('Предпросмотр'));const p=preview(right),sel=$('temper-item-select'),sync=()=>{const it=inventoryItem(sel?.value);draw(p,it?{it,category:'Экипировка'}:{label:'Нет подходящей экипировки',art:stationArt(station),category:'Улучшение'});};on(sel,'change',sync);watch(sel,sync);move($('temper-info'),right);watch($('temper-info'),sync,{childList:true,subtree:true});sync();
  }else if(station.profession==='cooking'){
   stationStart(left,station,'Составь блюдо из продуктов или открой книгу изученных рецептов.');
   const list=$('kitchen-pot-list'),book=$('kitchen-recipes-box');if(book){move(book,left);}
   main.append(title('Продукты в рюкзаке'));move(list,main);
   right.append(title('Котелок'));const p=preview(right);
   for(const n of originals)if(n!==list&&n!==book&&n.tagName!=='H2'&&n.tagName!=='P')move(n,right);for(const n of originals)if(n.tagName==='H2'||n.tagName==='P')move(n,left);
   const sync=()=>{const selected=Array.from(list.querySelectorAll('[data-workshop-kitchen]')).map(row=>({name:inventoryItem(row.dataset.workshopKitchen)?.name||row.dataset.workshopKitchen,qty:Number(row.querySelector('input')?.value)||0})).filter(x=>x.qty>0);draw(p,{it:{name:'Котелок'},category:'Выбранные продукты',art:'img/scenes/objects/cooking-pot.webp',materials:selected.map(x=>['Продукт',x.name+' ×'+x.qty]),desc:selected.length?'Состав проверится при готовке.':'Добавь продукты или выбери известный рецепт.'});};
   on(list,'change',sync);watch(list,sync,{childList:true,subtree:true});sync();
  }else if(station.profession==='alchemy'){
   stationStart(left,station,'Нажми ингредиент для добавления в первый свободный слот. Повторный выбор убирает его.');
   const filter=$('alch-prop-filter');if(filter){move(filter.previousElementSibling,left);move(filter,left);move($('alch-prop-filter-info'),left);}
   const chooser=add(left,'div','workshop-ingredient-chooser');chooser.setAttribute('aria-label','Ингредиенты для варки');
   main.append(title('Состав зелья'));const first=originals.findIndex(n=>n.id==='alch-ing-0')-2,last=originals.findIndex(n=>n.id==='alch-brew-preview');
   // The original ingredient fields, mode and calculations are still authoritative.
   moveMany(originals.slice(Math.max(0,first),last).filter(n=>!n.closest('.workshop-nav')),main);
   right.append(title('Результат варки'));const p=preview(right);
   move($('alch-brew-preview'),right);const book=$('alch-recipes-box');
   const auxiliary=add(left,'details','workshop-aux');add(auxiliary,'summary','','Свойства и изучение ингредиентов');
   for(const n of originals.slice(last+1)){if(n===book)move(n,left);else if(n.id==='alch-rules-note'||n.id==='alch-known-search'||n.id==='alch-known-group'||n.id==='alch-known-list'||n.tagName==='H3'){move(n,auxiliary);}else move(n,right);}
   const eatNodes=originals.filter(n=>n!==filter&&!n.closest('.workshop-grid')&&!n.hasAttribute('data-scene-dock-hide'));moveMany(eatNodes,auxiliary);
   const slots=[0,1,2].map(i=>$('alch-ing-'+i)),mode=$('alch-brew-mode');
   let sig='',inspect='';function update(){
    const choices=Array.from(slots[0]?.options||[]).filter(o=>o.value),next=JSON.stringify(choices.map(o=>[o.value,o.textContent]));
    if(next!==sig){
     sig=next;const previousScroll=chooser.scrollTop;
     // Keep the original ingredient stacks and knowledge as the authority.
     // Do not expose unknown effects or rely on splitting a localized option label.
     const stacks=new Map(getAlchemyIngredientsInInventory().map(i=>[i.itemId,i]));chooser.replaceChildren();
     for(const option of choices){
      const stack=stacks.get(option.value),known=getKnownPropNames(option.value),name=stack?.name||option.value;
      const b=add(chooser,'button','workshop-ingredient');b.type='button';b.dataset.id=option.value;
      b.title=option.textContent;b.setAttribute('aria-label',option.textContent);
      const img=add(b,'img','');img.alt='';img.src=safeArt(originalItem(option.value));
      const copy=add(b,'span','workshop-ingredient-copy'),head=add(copy,'span','workshop-ingredient-head');
      add(head,'span','workshop-ingredient-name',name);
      if(stack)add(head,'span','workshop-ingredient-count','×'+stack.count);
      if(known.length)add(copy,'span','workshop-ingredient-effects',known.join(' · '));
     }
     chooser.scrollTop=previousScroll;
    }
    const selected=slots.map(s=>s.value).filter(Boolean);for(const b of chooser.children)b.setAttribute('aria-pressed',String(selected.includes(b.dataset.id)));
    if(inspect&&!choices.some(o=>o.value===inspect))inspect='';const it=inspect?originalItem(inspect):null;
    const known=it&&typeof getKnownPropNames==='function'?getKnownPropNames(inspect):[];
    draw(p,it?{it:{...it,effect:''},category:'Свойства ингредиента',desc:known.length?known.join(' · '):'Свойства пока неизвестны.'}:{label:mode?.value==='poison'?'Яд':'Зелье',category:'Результат',art:mode?.value==='poison'?'img/items/poison.webp':'img/items/potion.webp',desc:'Эффекты известного рецепта показаны ниже.'});
   }
   on(chooser,'click',e=>{const b=e.target.closest('button[data-id]');if(!b)return;const id=b.dataset.id;inspect=id;const sel=slots.find(s=>s.value===id)||slots.find(s=>!s.value);if(sel){sel.value=sel.value===id?'':id;sel.dispatchEvent(new Event('change',{bubbles:true}));}update();});
   for(const sel of slots){on(sel,'change',()=>{inspect=sel.value;update();});watch(sel,update);}on(mode,'change',update);watch($('alch-brew-preview'),update,{childList:true,subtree:true});update();
  }else if(station.profession==='enchanting'){
   stationStart(left,station,'Выбери работу с душами: зачарование, распыление, создание или подзарядка посохов.');
   const sections=[];let current=null;for(const n of originals){if(!current||/H[23]/.test(n.tagName)){current=add(main,'section','workshop-enchant-section');sections.push({el:current,label:n.textContent.replace(/^[^\p{L}]+/u,'').trim()});}move(n,current);}
   const nav=add(left,'div','workshop-category-nav');const p=preview(right);right.prepend(title('Предмет и камень души'));
   const fields=['enchant-item-select','disenchant-item-select','staff-effect','magic-staff-spell-select','weapon-charge-select'];
   let active=0;const sync=()=>{const sel=$(fields[active]);const it=inventoryItem(sel?.value),label=sections[active]?.label||station.label;draw(p,it?{it,category:label}:{label:pickLabel(sel)||label,category:label,art:active===2||active===3?'img/items/staff.webp':'img/items/soulgem.webp',desc:'Точный расчёт силы и расхода показан в рабочих полях.'});};
   function select(i){active=i;sections.forEach(({el},j)=>{el.hidden=j!==i;nav.children[j]?.setAttribute('aria-pressed',String(j===i));});sync();}
   sections.forEach(({label},i)=>{const b=add(nav,'button','workshop-category',label);b.type='button';on(b,'click',()=>select(i));});for(const id of fields){on($(id),'change',sync);watch($(id),sync);}select(0);
  }
  // Focus the existing skill indicator; the value comes from current sheet.
  const skills={smithing:'Кузнечное дело',alchemy:'Алхимия',enchanting:'Зачарование',cooking:'Кулинария'};
  const skill=skills[station.profession],idx=skillNames.indexOf(skill),indicator=owned(left,'div','workshop-skill'),skillText=add(indicator,'div',''),bar=add(indicator,'progress','workshop-progress'),progressText=add(indicator,'small','');bar.setAttribute('aria-label','Прогресс '+skill);
  function refresh(){const v=getEffectiveSkillValue(skill),needed=getSuccessesNeededForSkill(getOwnSkillValue(skill)),current=skillProgress[idx]||0;skillText.textContent=skill+' · навык '+v;bar.max=Math.max(1,needed);bar.value=Math.min(bar.max,current);progressText.textContent='Успехи: '+current+' / '+needed;}
  refresh();watch($('skill-'+idx),refresh,{attributes:true,childList:true,subtree:true});watch($('skill-progress-list'),refresh,{childList:true,subtree:true});
 }
 function unmount(){
  if(!state)return;const old=state;state=null;old.abort.abort();old.observers.forEach(o=>o.disconnect());
  for(const {n,anchor} of old.moves.reverse())if(anchor.parentNode)anchor.replaceWith(n);
  for(const n of old.generated.reverse())n.remove();
  for(const [n,c] of old.classes)n.classList.remove(c);
  delete old.dock.dataset.workshop;
 }
 function mount(dock,kind,station){unmount();if(kind!=='trade'&&kind!=='station')return;state={dock,moves:[],generated:[],classes:[],observers:[],abort:new AbortController()};dock.dataset.workshop=kind;
  try{if(kind==='trade')market(dock);else if(station)stationMenu(station);}
  catch(e){unmount();console.warn('Меню мастерской: сохранён исходный интерфейс.',e);}
 }
 window.MareWorkshopMenu={mount,unmount};
})();
