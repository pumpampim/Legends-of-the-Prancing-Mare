// Метки выставляют activateTimedEffectFromItem и applyAlchemyEffectsToSelf.
// Блюдо с алхимической добавкой остаётся едой. Постоянные эффекты не тикают.
window.effectsAfterRest = function (effects, short) {
    return effects.flatMap(e => {
        if (!Number.isFinite(e.turnsRemaining)) return [e];
        if (e.fromFood) {
            const turnsRemaining = Math.floor(e.turnsRemaining / 2);
            return short && turnsRemaining > 0 ? [{ ...e, turnsRemaining }] : [];
        }
        return e.fromAlchemy || e.fromItem ? [] : [e];
    });
};

// Shared pure calculation for atomic room-rest settlement. The legacy
// sheet's interactive rest remains available, using the same mana formula.
window.MareRest = (()=>{
 const mana=(max,cur,sign)=>{
  const spent=Math.max(0,max-cur),atronach=sign==='atronach',gain=atronach?Math.ceil(spent/2):spent;
  return {gain,spent,atronach,maxMp:max,value:Math.max(cur,Math.min(max,cur+gain))};
 };
 function cultRest(sheet){
  const c=sheet.supernaturalState?.cult,l=sheet.supernaturalState?.lich,p=sheet.paladin;
  const day=(Number(sheet.gameYear)||0)*360+(Number(sheet.gameMonth)||0)*30+(Number(sheet.gameDayNum)||0);
  if(!c?.god||!c.perks?.[0]||c.abandoned||c.fallen||c.banned||sheet.faithGod!==c.god||l?.perks?.pact||(Number(l?.stage)||0)>=1||p?.perks?.p1&&!p.abandoned||c.lastOffer!=null&&day-c.lastOffer>window.CULT_OFFER_DAYS)return 0;
  return (window.CULT_GODS?.[c.god]?.perks||[]).reduce((a,p,i)=>a+(c.perks[i]?Number(p.b?.restBonus)||0:0),0);
 }
 function plan(sheet,usePoultice){
  if(!sheet||!Array.isArray(sheet.vitals)||sheet.vitals.length!==4||sheet.vitals.some(v=>!Number.isFinite(Number(v))||Number(v)<0))throw Error('Лист или запасы героя недоступны.');
  const [hp,mp,maxHp,maxMp]=sheet.vitals.map(Number);if(hp<=0)throw Error('Павший герой не может отдыхать в комнате.');
  const r=mana(maxMp,mp,sheet.sign),inventory=(sheet.inventory||[]).map(i=>({...i}));
  let health=hp,magic=r.value,used=false;
  if(usePoultice&&hp<maxHp){
   const i=inventory.findIndex(i=>Number(i.count)>0&&(/^Лечебная припарка/.test(i.itemId||'')||/^Лечебная припарка/.test(i.name||'')));
   if(i>=0){inventory[i].count=Number(inventory[i].count)-1;if(inventory[i].count===0)inventory.splice(i,1);health=maxHp;used=true;}
  }
  const pct=cultRest(sheet);if(pct){health=Math.min(maxHp,health+Math.round(maxHp*pct/100));magic=Math.min(maxMp,magic+Math.round(maxMp*pct/100));}
  const prior=sheet.activeTimedEffects||[],effects=effectsAfterRest(prior.filter(e=>!e.estateBuff),false);
  const patch={vitals:[...sheet.vitals],inventory,activeTimedEffects:effects,shortRestsUsed:0,scrollWisdomSpent:0};
  patch.gearSpecial={...(sheet.gearSpecial||{}),foodAbsorbPct:Math.min(100,effects.reduce((n,e)=>n+(e.fromFood&&e.turnsRemaining>0?Number(e.foodAbsorb)||0:0),0))};
  patch.vitals[0]=typeof sheet.vitals[0]==='string'?String(health):health;patch.vitals[1]=typeof sheet.vitals[1]==='string'?String(magic):magic;
  if(sheet.supernaturalState?.lich?.weakened)patch.supernaturalState={...sheet.supernaturalState,lich:{...sheet.supernaturalState.lich,weakened:false}};
  return {patch,result:{hpBefore:hp,hpAfter:health,mpBefore:mp,mpAfter:magic,poultice:used,removed:prior.length-effects.length,cultBonus:pct}};
 }
 function stamped(sheet,patch,id){
  const stamp={...patch,saveBy:'effect:room-'+id,saveSeq:(parseInt(sheet.saveSeq)||0)+1,saveBase:sheet.saveBy?(parseInt(sheet.saveSeq)||0)+':'+sheet.saveBy:null};
  // A deliberately different stamp/hash forces the existing cloud merge
  // path to take the transaction result rather than reapply a local action.
  const c={...sheet,...stamp};delete c.saveBy;delete c.saveSeq;delete c.saveHash;delete c.saveBase;
  const str=JSON.stringify(c);let h=0x811c9dc5;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,0x01000193);}
  stamp.saveHash=(h>>>0).toString(36)+'.'+str.length.toString(36);return stamp;
 }
 return {mana,plan,stamped};
})();

// Shared calendar is not a rest. Persist the last applied world day per
// character/session. All daily consequences below are independent of
// personal HP/MP recovery, food/potion removal and short-rest limits.
window.MareCalendar = (()=>{
 const dateOf=s=>({year:Math.max(1,Number(s.gameYear)||201),month:Math.max(0,Math.min(11,Number(s.gameMonth??6)||0)),date:Math.max(1,Math.min(30,Number(s.gameDayNum)||10))});
 const key=d=>[d.year,d.month,d.date].join('-');
 function plus(d,n){const value=d.year*360+d.month*30+(d.date-1)+n,year=Math.floor(value/360),within=value-year*360;return{year,month:Math.floor(within/30),date:within%30+1};}
 function plan(sheet,party,session,uid){
  if(!sheet||party?.worldMode!=='individual'||!sheet.creationState?.done)return null;
  const counter=Math.max(0,Number(party.gameDayCounter)||0),prior=sheet.worldCalendar;
  if(!Number.isSafeInteger(counter))throw Error('Неверный игровой день');
  const anchor=GameClock.partyDate(party),anchorSig=JSON.stringify(party.partyDateAnchor||null),base=prior?.session===session?Math.max(0,Number(prior.counter)||0):Math.min(counter,Math.max(0,Number(party.gameDayByUid?.[uid]??counter)||0));
  if(prior?.session===session&&prior.counter===counter&&prior.anchorSig===anchorSig)return null;
  const days=Math.max(0,counter-base),oldDate=dateOf(sheet),date=anchor||plus(oldDate,days),ate=sheet.lastMealDay===key(oldDate);
  const patch={worldCalendar:{session,counter,anchorSig}};
  if(key(date)!==key(oldDate))Object.assign(patch,{gameDayNum:date.date,gameMonth:date.month,gameYear:date.year});
  if(!days){if(ate&&key(date)!==key(oldDate))patch.lastMealDay=key(date);return patch;}
  patch.godDay={light:0,heavy:0};patch.mageSignFreeUsed=false;patch.thrownLoose=[];patch.powersUsedToday={};patch.keeperBarrierLeft=350;
  const hasKeeper=Object.values(sheet.equippedSlots||{}).some(id=>(sheet.inventory||[]).some(i=>i.itemId===id&&/^Перчатки Хранителя(?:\s|$)/.test(i.name||'')));
  patch.gearSpecial={...(sheet.gearSpecial||{}),keeperBarrier:sheet.chkDefensiveStance&&hasKeeper?350:0};
  patch.activeTimedEffects=(sheet.activeTimedEffects||[]).filter(e=>!e.untilDayEnd).map(e=>({...e}));
  patch.inventory=(sheet.inventory||[]).map(i=>Number(i.chargeDaysLeft)>0?{...i,chargeDaysLeft:Math.max(0,Number(i.chargeDaysLeft)-days)}:i);
  const sn=sheet.supernaturalState;
  if(sn){
   const next=JSON.parse(JSON.stringify(sn));
   if(next.vampirism&&next.vampire){const v=next.vampire;v.hungerStage=Math.min(4,(Number(v.hungerStage)||0)+days);if(v.isLord&&(!v.lordPoolFedToday||days>1))v.lordPool=Math.max(typeof v.lordPool==='number'?v.lordPool:10,v.hungerStage<=2?5:2);v.lordPoolFedToday=false;}
   if(next.lycanthropy&&next.werewolf){const w=next.werewolf;w.hasTransformedToday=false;w.transformsToday=0;
    if(w.isTransformed&&(!Number.isFinite(w.endsAtMinute)||GameClock.now(party)>=w.endsAtMinute)){Object.assign(w,{isTransformed:false,hoursLeft:0,endsAtMinute:null,clockSession:null,instinctLeft:0});patch.activeSummons=(sheet.activeSummons||[]).filter(s=>s.boundToForm!=='werewolf');}
   }
   const l=next.lich;if(l){
    if(!l.resReady&&l.phylactery!=='destroyed'){l.daysSinceRes=(Number(l.daysSinceRes)||0)+days;if(l.daysSinceRes>=7){l.resReady=true;l.daysSinceRes=0;}}
    if(Number(l.sacrificeCd)>0)l.sacrificeCd=Math.max(0,Number(l.sacrificeCd)-days);
    patch.activeTimedEffects=patch.activeTimedEffects.map(e=>e.lichMask==='borrowed'?{...e,hoursLeft:(Number(e.hoursLeft)||0)-days*24}:e).filter(e=>e.lichMask!=='borrowed'||e.hoursLeft>0);
   }
   patch.supernaturalState=next;
  }
  const hungry=!sheet.crimeState?.inJail&&(Number(sn?.lich?.stage)||0)<1;
  patch.daysWithoutFood=ate?Math.max(0,hungry?days-1:0):(Number(sheet.daysWithoutFood)||0)+(hungry?days:0);
  const queued=(sheet.craftQueue||[]).filter(q=>q.status==='queued'&&typeof q.id==='string').map(q=>q.id);
  if(queued.length){
   // Delegate only the captured overnight queue to the existing client
   // brewing implementation. The ordinary GM receipt path deduplicates
   // both the result and resource consumption on reconnect.
   const id='world-night-'+session+'-'+counter,cmds=sheet.gmCmds||[];
   if(!cmds.some(c=>c.id===id)&&!sheet.gmCmdsApplied?.includes(id))patch.gmCmds=[...cmds,{id,type:'worldNightCraft',queueIds:queued}];
  }
  return patch;
 }
 return {plan};
})();
