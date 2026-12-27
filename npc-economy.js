/* Living-world economy: shared game minutes only. Plans are deterministic,
 * write-free; the GM commits one slot transaction including all receipts.
 * No generated gear, player sheet mutations or automatic quest resolution. */
(function(){
 'use strict';
 const DAY=1440,slots=[630,735,1185,1245,1305],MAX=20,RESERVE=2;
 const hash=s=>Array.from(String(s)).reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))>>>0,2166136261);
 const nextSlot=cursor=>{const day=Math.floor(cursor/DAY),m=cursor-day*DAY;return day*DAY+(slots.find(v=>v>m)??DAY+slots[0]);};
 const food=new Set(['Готовые продукты','Сырые продукты','Блюдо (кулинария)','Напитки']);
 const useful=new Set([...food,'Кузнечные ингредиенты','Ингредиенты для алхимии','Бытовые предметы','Походное снаряжение','Шкуры']);
 const norm=v=>String(v||'').toLowerCase().replace(/ё/g,'е');
 const actual=n=>n&&!n.hidden&&!n.defaultHidden&&!n.child&&!n.ghost&&!window.MareNpcCatalog.animal(n);
 const isOpen=n=>actual(n)&&n.available===true&&!['shop','tavern','walk','play'].includes(n.routineKind);
 const raw=new Set(['Сырые продукты','Кузнечные ингредиенты','Ингредиенты для алхимии','Шкуры']);
 function ordinary(item){
  if(!item||item.pet)return false;
  if(!item.playerItem&&!item.sig)return true;
  // Player-supplied basic resources remain genuine fungible goods. Do not
  // consume enchanted/custom gear or stolen property as ordinary stock.
  return raw.has(item.category)&&!item.playerItem?.stolen&&
   (window.allItems||[]).some(i=>i.name===item.name&&i.category===item.category&&i.price===item.price);
 }
 const stockable=(item,kind)=>ordinary(item)&&Number.isFinite(item.price)&&item.price>0&&item.price<=20&&
  (kind==='meal'?food.has(item.category):useful.has(item.category));
 const total=(items,name)=>items.filter(i=>i.name===name&&ordinary(i)).reduce((a,i)=>a+(Number(i.qty)||1),0);
 const state=(n,old={})=>({version:1,npcId:n.id,budget:Number.isSafeInteger(old.budget)&&old.budget>=0?old.budget:35+hash(n.id)%26,
  lastPurchaseDay:Number.isSafeInteger(old.lastPurchaseDay)?old.lastPurchaseDay:-1,lastSupplyDay:Number.isSafeInteger(old.lastSupplyDay)?old.lastSupplyDay:-1,
  pantry:old.pantry&&typeof old.pantry==='object'?{...old.pantry}:{},meals:old.meals||0,unmet:old.unmet||0,earned:old.earned||0,spent:old.spent||0,last:old.last||null});
 // Stable spread across settlements: each gets its first candidate before
 // another gets a second, rotate daily rather than favouring one hold.
 function spread(rows,minute){
  const groups=new Map();
  for(const row of rows.sort((a,b)=>hash(a.npcId+'|'+minute)-hash(b.npcId+'|'+minute))){
   const list=groups.get(row.cityId)||[];list.push(row);groups.set(row.cityId,list);
  }
  const cities=[...groups.keys()].sort((a,b)=>hash(a+'|'+minute)-hash(b+'|'+minute)),out=[];
  while(out.length<MAX&&cities.some(c=>groups.get(c).length))for(const c of cities){if(out.length>=MAX)break;const row=groups.get(c).shift();if(row)out.push(row);}
  return out;
 }
 // Source-backed occupations with incomplete role strings in the atlas.
 // Production is a small tabletop abstraction, not a reconstruction of
 // Bethesda's economy. Delivery between settlements is same-hold wholesale.
 const producers={
  'npc-7a72da15f381':'Полено','npc-bc07f74dace3':'Полено','npc-362834662a74':'Полено',
  'npc-7b37c1ccb4af':'Полено','npc-1983e2d89a62':'Полено','npc-fdd1245d0df3':'Полено',
  'npc-ee9f20b9eb7d':'Полено','npc-a5b0eeab2057':'Железная руда',
  'npc-b266a65dd569':'Корундовая руда','npc-df4352130c22':'Ртутная руда',
  'npc-237b808a29a5':'Железная руда','npc-2d680f56b4ba':'Корень Нирна'
 };
 const sameHold=(a,v)=>window.MareNpcServices.owner({npcId:a.id,hold:v.hold})!=null;
 function commodity(n,root){
  if(producers[n.id])return producers[n.id];
  const role=norm(n.role),place=norm(n.locations?.[0]?.place);
  if(/фермер|работник фермы/.test(role))return ['Капуста','Морковь','Картофель','Лук-порей'][hash(n.id)%4];
  if(/дровосек|лесоруб|работник лесопил|хозяйка лесопил/.test(role))return 'Полено';
  if(/шахтер/.test(role)){
   if(/iron-breaker|left-hand|желез/.test(root+' '+place))return 'Железная руда';
   if(/quicksilver|ртут/.test(root+' '+place))return 'Ртутная руда';
   if(/goldenrock|корунд/.test(root+' '+place))return 'Корундовая руда';
  }
  return null;
 }
 function compatible(item,v,profile){
  return item==='Полено'?['blacksmith2','pawnbrokerLive','grocer'].includes(v.type):
   /руда$/.test(item)?['blacksmith2','pawnbrokerLive'].includes(v.type):
   item==='Корень Нирна'?v.type==='alchemist2':
   ['foodVendor','innkeeper','pawnbrokerLive','grocer'].includes(v.type)&&(!profile.special||['produce','produceFish','foodOnly'].includes(profile.special));
 }
 function plan(party,overrides,minute){
  const C=window.MareNpcCatalog,S=window.MareNpcSchedule,M=window.MareCityMaps;
  const m=minute%DAY,all=C.active.map(n=>S.effective(n,m,overrides)),byId=new Map(all.map(n=>[n.id,n]));
  const shops=Object.values(party.merchantDirectory||{}).map(v=>({v,n:byId.get(v.npcId)}))
   .filter(({v,n})=>!v.dungeonSceneId&&isOpen(n)&&M.get(n.sceneId)?.cityId===v.cityId);
  const candidates=[],used=new Set();
  for(const seller of shops.sort((a,b)=>hash(a.v.npcId+'|'+minute)-hash(b.v.npcId+'|'+minute))){
   const {v,n}=seller,profile=window.MareNpcServices.profile(C.get(n.id));if(!profile||profile.conditional)continue;
   if(m===630){
    // Production is restricted to known occupations and actual city of work.
    // The local merchant buys a single ordinary resource from the worker.
    const options=all.filter(a=>actual(a)&&a.available===true&&a.id!==n.id&&!used.has(a.id)&&M.get(a.sceneId)&&!a.routineKind&&sameHold(a,v))
     .map(a=>({a,item:commodity(a,a.sceneId)})).filter(({item})=>item&&compatible(item,v,profile));
    options.sort((a,b)=>Number(M.get(b.a.sceneId)?.cityId===v.cityId)-Number(M.get(a.a.sceneId)?.cityId===v.cityId)||hash(a.a.id+'|'+minute)-hash(b.a.id+'|'+minute));const selected=options[0];
    if(selected){used.add(selected.a.id);candidates.push({kind:'supply',npcId:selected.a.id,merchantId:n.id,cityId:v.cityId,sceneId:n.sceneId,originSceneId:selected.a.sceneId,originCityId:M.get(selected.a.sceneId).cityId,item:selected.item});}
   }else{
    const options=all.filter(a=>actual(a)&&a.id!==n.id&&!used.has(a.id)&&a.sceneId===n.sceneId&&
     (m===735?a.routineKind==='shop':a.routineKind==='tavern'&&v.type==='innkeeper'));
    options.sort((a,b)=>hash(a.id+'|'+minute)-hash(b.id+'|'+minute));
    const a=options[0];if(a){used.add(a.id);candidates.push({kind:m===735?'shop':'meal',npcId:a.id,merchantId:n.id,cityId:v.cityId,sceneId:n.sceneId});}
   }
  }
  return spread(candidates,minute);
 }
 const homeGoods=/пергамент|бумага|чернил|факел|свеч|полено|игл|нит|мыло|посуда|кувшин|миска|чаш|бутыл|корзин|метл|щетк|нож|ложк|ткан|кож/;
 const commonHerbs=/лаванд|цветок|хлопок|чеснок|чертополох|ягод|горноцвет|пшениц|соль|медов|вереск|снежн|мороз/;
 function preference(n,it,kind){
  if(kind==='meal')return food.has(it.category)?0:99;
  const r=norm(n.role),name=norm(it.name);
  if(food.has(it.category))return 0;
  if(it.category==='Ингредиенты для алхимии')return /алхимик|маги|колдун|жрец|жриц/.test(r)?0:commonHerbs.test(name)?1:99;
  if(it.category==='Кузнечные ингредиенты'||it.category==='Шкуры')return /кузнец|куззнец|ремеслен|охотник|торгов|работник/.test(r)?0: /кож|полено|железный слиток/.test(name)?2:99;
  return homeGoods.test(name)?1:99;
 }
 function purchase(candidate,n,old,stock,minute){
  const s=state(n,old),day=Math.floor(minute/DAY);
  if(s.lastPurchaseDay===day)return null;
  s.lastPurchaseDay=day;
  const common={npcId:n.id,merchantId:candidate.merchantId,cityId:candidate.cityId,sceneId:candidate.sceneId,minute};
  const items=stock?.items||[],options=items.map((it,index)=>({it,index,price:Math.max(1,Math.round(Number(it.price)*1.15))}))
   .filter(({it,price})=>stockable(it,candidate.kind)&&preference(n,it,candidate.kind)<99&&total(items,it.name)>RESERVE&&price<=s.budget&&
    (food.has(it.category)||(s.pantry[it.name]||0)<2)&&
    (food.has(it.category)||Object.keys(s.pantry).length<12||Object.hasOwn(s.pantry,it.name)));
  options.sort((a,b)=>preference(n,a.it,candidate.kind)-preference(n,b.it,candidate.kind)||hash(n.id+'|'+minute+'|'+a.it.name)-hash(n.id+'|'+minute+'|'+b.it.name));
  const choice=options[0];
  if(!choice){s.unmet++;const shortage=items.filter(it=>stockable(it,candidate.kind)&&preference(n,it,candidate.kind)<99&&total(items,it.name)<=RESERVE&&Math.max(1,Math.round(it.price*1.15))<=s.budget).sort((a,b)=>preference(n,a,candidate.kind)-preference(n,b,candidate.kind)||hash(n.id+a.name+minute)-hash(n.id+b.name+minute))[0];
   const event={...common,kind:'need',reason:shortage?'Заканчивается нужный товар':'Нет подходящего товара или бюджета',gold:0,...(shortage?{requestedItem:shortage.name}:{})};s.last=event;return {resident:s,event,stock:null};}
  const {it,index,price}=choice,consumed=food.has(it.category);
  s.budget-=price;s.spent+=price;if(consumed)s.meals++;else s.pantry[it.name]=(s.pantry[it.name]||0)+1;
  const event={...common,kind:'purchase',item:it.name,qty:1,gold:price,consumed};s.last=event;
  const result=items.slice();if((it.qty||1)>1)result[index]={...it,qty:it.qty-1};else result.splice(index,1);
  return {resident:s,event,stock:{items:result,gold:stock.gold+price}};
 }
 function supply(candidate,n,old,stock,minute,catalog){
  const s=state(n,old),day=Math.floor(minute/DAY),it=catalog.find(i=>i.name===candidate.item);
  if(s.lastSupplyDay===day||!it||!useful.has(it.category)||!stock||stock.gold<100)return null;
  const price=Math.max(1,Math.round(it.price)),items=stock.items.slice(),index=items.findIndex(i=>i.name===it.name&&!i.playerItem&&!i.sig&&i.price===it.price);
  // Real production is intentionally limited to low stock. Preserve the
  // merchant's capital and don't flood the economy with generated goods.
  if(stock.gold-price<100||total(items,it.name)>=5||index<0&&items.length>=300)return null;
  if(index>=0)items[index]={...items[index],qty:(items[index].qty||1)+1};
  else items.push({name:it.name,category:it.category,weight:it.weight||0,price:it.price,effect:it.effect||'',qty:1});
  s.lastSupplyDay=day;s.budget+=price;s.earned+=price;
  const event={kind:'supply',npcId:n.id,merchantId:candidate.merchantId,cityId:candidate.cityId,sceneId:candidate.sceneId,originSceneId:candidate.originSceneId,originCityId:candidate.originCityId,minute,item:it.name,qty:1,gold:price};s.last=event;
  return {resident:s,event,stock:{items,gold:stock.gold-price}};
 }
 // Actual restocking requests are an open offer to sell a normal item;
 // they disappear when supply (NPC or player) reaches the target. No
 // additional gold reward is invented and no player quest is revoked.
 function orders(stock,patch,event,minute){
  const before=stock.worldOrders||[],items=patch?.items||stock.items;
  const closed=before.filter(o=>total(items,o.item)>=o.target);
  const open=before.filter(o=>total(items,o.item)<o.target);
  const wanted=event?.kind==='purchase'?event.item:event?.requestedItem;
  const newRows=[];
  if(wanted&&open.length<6&&!open.some(o=>o.item===wanted)&&total(items,wanted)<=RESERVE){
   const item=items.find(i=>i.name===wanted&&stockable(i,'shop'));
   if(item){const row={item:wanted,target:RESERVE+1,createdMinute:minute};open.push(row);newRows.push(row);}
  }
  if(!closed.length&&!newRows.length)return null;
  return {worldOrders:open,opened:newRows.map(o=>o.item),filled:closed.map(o=>o.item)};
 }
 window.MareNpcEconomy={DAY,slots,MAX,RESERVE,nextSlot,state,plan,purchase,supply,orders,total};
})();
