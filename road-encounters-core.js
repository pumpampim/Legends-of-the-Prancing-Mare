/* Journey encounter clock; independent of visual map clicks and GameClock.
 * GM transaction stores this state and advances GameClock by returned delta.
 * Persist seed at departure. Event remains pending until explicitly resolved. */
(function(root){
 'use strict';
 const INTERVAL=480,MAX_DURATION=30*1440;
 const isInt=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const clone=v=>JSON.parse(JSON.stringify(v));
 function random(seed,index,channel){let n=2166136261;const a=String(seed)+'|'+index+'|'+channel;for(let i=0;i<a.length;i++){n^=a.charCodeAt(i);n=Math.imul(n,16777619);}n^=n>>>16;n=Math.imul(n,0x7feb352d);n^=n>>>15;n=Math.imul(n,0x846ca68b);n^=n>>>16;return (n>>>0)/4294967296;}
 const roadOnly=new Set([1,2,4,7,25,30,31,32]);
 const holds={2:['Истмарк','Вайтран'],13:['Предел'],18:['Предел'],21:['Солстейм','Схолстейм'],22:['Солстейм','Схолстейм'],26:['Предел'],35:['Истмарк','Предел','Рифт'],36:['Хаафингар','Белый берег','Винтерхолд'],39:['Белый берег','Вайтран']};
 const levels={4:2,7:5,8:7,14:5,24:3,35:5,49:15};
 const norm=s=>String(s||'').toLocaleLowerCase('ru').replace(/ё/g,'е');
 const inHour=(minute,from,to)=>{const hour=((minute%1440)+1440)%1440;return from>to?hour>=from||hour<to:hour>=from&&hour<to;};
 function eligible(e,context){
  const id=Number(e?.roll),c=context||{},travelMode=c.terrain;
  if(!isInt(id,1,100)||!Number.isSafeInteger(c.minute))return false;
  // The provided table contains terrestrial/shore encounters, not a sea table.
  if(!['road','off','shore'].includes(travelMode)||id===33)return false;
  if(roadOnly.has(id)&&travelMode!=='road')return false;
  if(id===3&&c.nearWater!==true)return false;
  if(holds[id]&&!holds[id].some(h=>norm(c.hold).includes(norm(h))))return false;
  const heroes=Array.isArray(c.heroes)?c.heroes:[];
  if(levels[id]&&!heroes.some(h=>Number(h.level)>=levels[id]))return false;
  if(id===19&&c.snow!==false)return false;
  if((id===20||id===48)&&!inHour(c.minute,1320,300))return false;
  if(id===22&&!heroes.some(h=>h.werewolf===true))return false;
  if(id===34&&(!inHour(c.minute,0,300)||c.facts?.dawnguardChoice!==true))return false;
  if(id===45&&!heroes.some(h=>Array.isArray(h.magicSkills)&&h.magicSkills.some(n=>Number(n)>=50)))return false;
  if(id===53&&c.facts?.natureQuest!==true)return false;
  if(e.req&&!roadOnly.has(id)&&!holds[id]&&!levels[id]&&![3,19,20,22,34,45,48,53].includes(id))return false;
  return true;
 }
 function start({id,duration,seed,carry=0}){
  if(typeof id!=='string'||!id||id.length>120||typeof seed!=='string'||!seed||seed.length>160||!isInt(duration,1,MAX_DURATION)||!isInt(carry,0,INTERVAL-1))throw Error('Некорректный маршрут.');
  return {version:1,id,duration,seed,carry,elapsed:0,checks:[],pending:null,status:'travel'};
 }
 function advance(state,absoluteMinute,contextAt,events){
  if(state?.status!=='travel'||state.pending||!isInt(state.elapsed,0,state.duration)||!Number.isSafeInteger(absoluteMinute))throw Error('Поездка ждёт решения или уже завершена.');
  const s=clone(state),next=INTERVAL-s.carry+s.checks.length*INTERVAL,remaining=s.duration-s.elapsed;
  if(!remaining){s.status='arrived';return {state:s,minutes:0};}
  const end=Math.min(s.duration,next),delta=end-s.elapsed;
  if(delta<=0)throw Error('Проверки пути не согласованы.');s.elapsed=end;
  if(end===next){
   const checkIndex=s.checks.length+1,minute=absoluteMinute+delta,roll=1+Math.floor(random(s.seed,checkIndex,'d6')*6);
   const c={...(contextAt?.(end,minute)||{}),minute};const pool=(Array.isArray(events)?events:[]).filter(e=>eligible(e,c)).sort((a,b)=>a.roll-b.roll);
   let event=null;if(roll>=5&&pool.length){const e=pool[Math.floor(random(s.seed,checkIndex,'event')*pool.length)];event={roll:e.roll,name:String(e.name),desc:String(e.desc||''),req:String(e.req||'')};}
   const check={index:checkIndex,at:end,minute,roll,hold:String(c.hold||''),terrain:String(c.terrain||''),event,outcome:roll<5?'none':event?'pending':'manual'};s.checks.push(check);
   // Successful roll with no eligible row still requires a GM decision.
   if(roll>=5){s.pending={index:checkIndex,event,hold:check.hold,terrain:check.terrain,minute};s.status='encounter';}
  }
  if(s.elapsed===s.duration&&!s.pending)s.status='arrived';return {state:s,minutes:delta};
 }
 function resolve(state,index,choice,replacement=null){
  if(state?.status!=='encounter'||state.pending?.index!==index||!['accept','skip','replace'].includes(choice))throw Error('Встреча уже решена или изменилась.');
  if(choice==='accept'&&!state.pending.event)throw Error('Нет подходящего события из таблицы. Выбери своё или пропусти.');
  if(choice==='replace'&&(!replacement||typeof replacement.name!=='string'||!replacement.name.trim()||replacement.name.length>150||String(replacement.desc||'').length>3000))throw Error('Укажи название и описание встречи.');
  const s=clone(state),q=s.checks.find(c=>c.index===index);q.outcome=choice;q.resolvedEvent=choice==='replace'?{name:replacement.name.trim(),desc:String(replacement.desc||'')}:choice==='accept'?q.event:null;s.pending=null;s.status=s.elapsed===s.duration?'arrived':'travel';return s;
 }
 function remainder(s){if(s?.status!=='arrived')throw Error('Путь ещё не завершён.');return (s.carry+s.elapsed)%INTERVAL;}
 const api={INTERVAL,MAX_DURATION,random,eligible,start,advance,resolve,remainder};root.MareRoadEncounter=api;if(typeof module==='object')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
