/* Spatial purse checks. Player requests are bound to an actual scheduled NPC;
 * only the GM may debit the private resident ledger and credit the character. */
(function(){
 'use strict';
 const DC=12,TYPES={beggar:{purse:[1,6,-1],mod:0},peasant:{purse:[1,10,0],mod:0},citizen:{purse:[2,10,0],mod:0},merchant:{purse:[3,10,10],mod:-1},mage:{purse:[2,10,0],mod:-1},guard:{purse:[2,10,0],mod:-2,fineMult:2},noble:{purse:[5,10,20],mod:-2,fineMult:2}};
 const TIERS={purse:{name:'Кошелёк',dc:12,threshold:20,penalty:-3},trinket:{name:'Мелочь',dc:9,threshold:0,penalty:-2,min:0,max:10,fallback:10},valuable:{name:'Ценная вещь',dc:15,threshold:40,penalty:-4,min:11,max:100,fallback:50},precious:{name:'Дорогая вещь',dc:17,threshold:60,penalty:-5,min:101,max:Infinity,fallback:150}};
 const CATS={beggar:['food','ingredients'],peasant:['food','ingredients','household'],citizen:['food','household','potions','jewelry'],merchant:['food','household','potions','gems','jewelry'],mage:['scrolls','potions','soulgems','ingredients'],guard:['food','lockpick'],noble:['jewelry','gems','household','potions']};
 const RE={food:/^(Готовые продукты|Сырые продукты|Напитки)$/,ingredients:/^Ингредиенты для алхимии$/,household:/^Бытовые предметы$/,potions:/^(Зелья|Яды)$/,jewelry:/^Ювелирные изделия$/,gems:/^Драгоценные камни$/,soulgems:/^Камни душ$/,scrolls:/^Свитки \(прописанные\)$/};
 function allowedItem(n,it,kind){
  const t=TIERS[kind],role=type(n),price=Number(it?.price||0),cap=({beggar:10,peasant:100,citizen:300})[role]??Infinity;
  return !!(t&&kind!=='purse'&&it&&!it.unique&&Number(it.weight||0)<=1&&price>=t.min&&price<=Math.min(t.max,cap)&&CATS[role].some(c=>c==='lockpick'?it.name==='Отмычка':RE[c]?.test(it.category||'')));
 }
 function pocketPool(n,resident,catalog,kind){
  return Object.entries(resident?.pantry||{}).filter(([,qty])=>Number.isSafeInteger(qty)&&qty>0).flatMap(([name])=>{const it=catalog.find(i=>i.name===name);return allowedItem(n,it,kind)?[it]:[];}).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
 }
 function type(n){const r=String(n?.role||'');return /ярл|управител|тан |знат/i.test(r)?'noble':/страж|солдат|офицер/i.test(r)?'guard':/продавец|торгов|трактир|таверн|кузнец/i.test(r)?'merchant':/маг|чарод|волшеб|колдун/i.test(r)?'mage':/нищий|попрошай/i.test(r)?'beggar':/крестьян|фермер|работник|лесоруб|шахт/i.test(r)?'peasant':'citizen';}
 const eligible=n=>!!(n&&!n.child&&!n.ghost&&!n.hidden&&!MareNpcCatalog.animal(n)&&!n.nonActor);
 const day=p=>GameClock.now(p)==null?null:Math.floor(GameClock.now(p)/1440);
 function daily(p,npcId,uid){const d=day(p),s=p.npcTheftState?.day===d?p.npcTheftState:{day:d,people:{}};const n=s.people?.[npcId]||{};return {day:d,alert:!!n.alert,wins:Number(n.wins?.[uid])||0,pending:(p.npcTheftRequests||[]).some(r=>r.npcId===npcId&&r.status==='pending')};}
 function visit(p,uid,c,world){
  if(p?.worldMode!=='individual'||p.gmUid==='solo-master'||p.status!=='active'||!p.participants?.[uid]||p.kicked?.[uid]||day(p)==null)throw Error('Карманная кража доступна в активном городе.');
  const {v,n}=MareNpcDialogue.visit(p,uid,c,world);
  if(v.mode==='dungeon'&&MareSceneSession.inCombatFor(p,uid)&&(p.sceneControl.activeUid!==uid||p.sceneControl.activeSummonKey))throw Error('В бою дождись своего хода.');
  if(!eligible(n))throw Error('У этого жителя нельзя красть.');
  const s=daily(p,n.id,uid);
  if(s.alert||s.pending)throw Error(s.alert?'Житель настороже до конца дня.':'У этого жителя уже проверяется кража.');
  const witnesses=MareNpcSchedule.forScene(v.sceneId,GameClock.heroMinute(p,uid),MareNpcSchedule.read(world)).filter(q=>q.id!==n.id&&eligible(q)&&GridCore.feet(v.pos,q)<=15&&GridCore.losFigures(v.grid,v.pos,q)).map(q=>({id:q.id,name:q.name})).slice(0,12);
  return {n,v,s,witnesses,profile:TYPES[type(n)],asleep:/спит|сон$/i.test(n.activity||'')};
 }
 function purse(n,rolls){const t=TYPES[type(n)].purse;if(!Array.isArray(rolls)||rolls.length!==t[0]||rolls.some(r=>!Number.isInteger(r)||r<1||r>t[1]))throw Error('Некорректный бросок кошелька.');return Math.max(0,rolls.reduce((a,b)=>a+b,t[2]));}
 function updateDaily(p,r,status){
  const before=p.npcTheftState?.day===r.day?p.npcTheftState:{day:r.day,people:{}};
  const people={...before.people},n={...(people[r.npcId]||{}),wins:{...(people[r.npcId]?.wins||{})}};
  if(status==='caught'||status==='failed'&&!r.sleeperKeeps)n.alert=true;
  if(status==='success')n.wins[r.uid]=(n.wins[r.uid]||0)+1;
  people[r.npcId]=n;return {...before,people};
 }
 function fine(profile,kind='purse'){const [count,sides,add]=profile.purse,value=kind==='purse'?count*(sides+1)/2+add:TIERS[kind]?.fallback||0;return Math.round((25+value/2)*(profile.fineMult||1));}
 window.MareNpcTheft={DC,TYPES,TIERS,allowedItem,pocketPool,type,eligible,day,daily,visit,purse,updateDaily,fine};
})();
