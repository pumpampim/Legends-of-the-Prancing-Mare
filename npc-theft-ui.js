/* The same hybrid skill check as the sheet, but with immutable map context. */
(function(){
 'use strict';
 const T=window.MareNpcTheft;
 async function open(c,live,world){
  const party=CloudSync.getSessionData(),uid=CloudSync.getCurrentUid(),visit=T.visit(party,uid,c,world);
  if(typeof inJailNow==='function'&&inJailNow())throw Error('В тюрьме это действие недоступно.');
  const kind=c.kind||'purse',tier=T.TIERS[kind];if(!tier)throw Error('Неизвестный вид кражи.');
  const label=visit.n.name+' · '+tier.name+' · сложность '+tier.dc+(visit.witnesses.length?' · рядом '+visit.witnesses.length+' свид.':'');
  return new Promise((resolve,reject)=>{
   const ok=MareSkillChallenge.open('theft',{label,target:visit.n.name,item:tier.name,itemKind:kind,dc:tier.dc,portrait:window.MareNpcCatalog?.portraitUrl(visit.n),witnesses:visit.witnesses.length,skill:getSkillRawValue('Карманные кражи'),dex:calcAbilityMod(parseInt(document.getElementById('stat-dex').value)||10),difficulty:Math.max(0,Math.round((tier.dc-9)/3)),onCancel:()=>resolve({cancelled:true})},async precision=>{
    try{
     const fresh=CloudSync.getSessionData(),check=T.visit(fresh,uid,c,world),pb=window.perkBonuses||{},skill=getSkillRawValue('Карманные кражи'),dex=calcAbilityMod(parseInt(document.getElementById('stat-dex').value)||10);
     const bonus=getSessionRollBonus(false),mod=dex+(skill<tier.threshold?tier.penalty:0)+(pb.pickpocketBonus||0)+(check.asleep?pb.sleepTheftBonus||0:0)+getActiveRollPenalty()+hungerRollPenalty()+getActiveSkillRollBonus('Карманные кражи')+bonus.value+MareSkillChallenge.modifier(precision);
     const roll=1+Math.floor(Math.random()*20),boost=boostDiceFlat(getSkillBoostPercent('Карманные кражи')),p=check.profile.purse,rolls=kind==='purse'?Array.from({length:p[0]},()=>1+Math.floor(Math.random()*p[1])):[];
     const result=await CloudSync.requestNpcTheft({...c,kind,attemptId:'pocket-'+crypto.randomUUID(),inspire:fresh.inspire?.[uid]||null},{roll,mod,boost,precision:MareSkillChallenge.modifier(precision),rolls,sleeperKeeps:check.asleep&&!!pb.sleepTheftBonus});
     diceHistory.unshift({roll:result.roll,dieSize:20,statLabel:'Ловкость',statMod:result.total-result.roll,skillLabel:'Карманные кражи ('+visit.n.name+')',total:result.total,dc:tier.dc,verdict:result.outcome==='success'});diceHistory=diceHistory.slice(0,20);renderDiceHistory();
     resolve({text:'к20 '+result.roll+' → '+result.total+' / '+tier.dc+' · точность '+(result.precision>0?'+':'')+result.precision+' · '+({success:'Удачная попытка. Мастер проверяет добычу.',caught:'Пойман с поличным. Мастер решит последствия.',failed:'Кража не удалась.'}[result.outcome])});
    }catch(e){reject(e);}
   });if(!ok)reject(Error('Заверши предыдущую попытку.'));
  });
 }
 window.MareNpcTheftUi={open};
})();
