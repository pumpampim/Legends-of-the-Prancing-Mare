const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sess=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc;
 const queue=()=>sess().participants.p1.pendingStatusEffects||[];
 const send=e=>gm.evaluate(([code,e])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion(e)}),[code,e]);
 try {
  const initial=await pc.evaluate(()=>{
   finishCreation();
   addToInventory('Железная кираса','Железная кираса',1,5,'Тяжелая броня','',{slot:'chest',armorType:'heavy',armorValue:20});
   addToInventory('Кожаные сапоги','Кожаные сапоги',1,2,'Легкая броня','',{slot:'boots',armorType:'light',armorValue:10});
   applyItemToSlot(playerInventory.find(x=>x.itemId==='Железная кираса'),'chest');
   applyItemToSlot(playerInventory.find(x=>x.itemId==='Кожаные сапоги'),'boots');
   activeTimedEffects.push({id:'conc-test',name:'Концентрация',effectName:'Концентрация',concentration:true,concSchool:'alter',concTier:1,concSpell:'Тестовая концентрация',turnsRemaining:5});
   const ids=['Тяжелая броня','Легкая броня'].map(n=>skillNames.indexOf(n));
   for(const i of ids)skillProgress[i]=getSuccessesNeededForSkill(getOwnSkillValue(skillNames[i]))-0.5;
   updateAll();saveLocalStorage(true);
   const p=Object.getPrototypeOf(firebase.firestore().doc('sessions/test')),orig=p.update;
   p.update=function(patch,...args){if(Object.keys(patch).some(k=>k.endsWith('.pendingStatusEffects')))return new Promise(r=>setTimeout(r,3000)).then(()=>orig.call(this,patch,...args));return orig.call(this,patch,...args);};
   Math.random=()=>.99;
   return {ids,raw:ids.map(i=>Number(document.getElementById('skill-'+i).dataset.rawVal)),progress:ids.map(i=>skillProgress[i]),level:levelUpProgress,classes:wornArmorClasses()};
  });
  assert.equal(initial.classes.length,2);
  await S.until('preparation persisted',()=>sheet().activeTimedEffects.some(e=>e.id==='conc-test')&&initial.ids.every((i,j)=>sheet().skillProgress[i]===initial.progress[j]));
  const effect={id:'damage-once',cmd:'damaged',dmg:5,dmgType:'physical',ts:Date.now()};
  await send(effect);
  for(let i=1;i<=5;i++){await gm.evaluate(([code,i])=>firebase.firestore().doc('sessions/'+code).update({partyGold:i}),[code,i]);await S.wait(175);}
  await S.until('one committed check and level progress',()=>!queue().length&&initial.ids.every((i,j)=>Number(sheet().skills[i])===initial.raw[j]+1));
  assert.equal(sess().combatLog.filter(l=>l.id===effect.id).length,1);
  assert.ok(sheet().activeTimedEffects.some(e=>e.id==='conc-test'));
  assert.equal(sheet().levelUpProgress,initial.level+2);
  for(const i of initial.ids)assert.equal(Number(sheet().skillProgress[i]),0);
  await send(effect);await S.until('repeat cleared',()=>!queue().length);
  assert.equal(sess().combatLog.filter(l=>l.id===effect.id).length,1);
  for(const i of initial.ids)assert.equal(Number(sheet().skillProgress[i]),0);
  await send({...effect,id:'damage-new',ts:1}); // old hit gives armor experience but no expired concentration roll.
  await S.until('fresh armor experience',()=>!queue().length&&initial.ids.every(i=>sheet().skillProgress[i]===.5));
  assert.equal(sess().combatLog.filter(l=>l.id==='damage-new').length,0);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  assert.deepEqual(await pc.evaluate(ids=>ids.map(i=>skillProgress[i]),initial.ids),[.5,.5]);
  console.log('PASS concentration once, heavy+light 0.5 once, skill level thresholds, same ID/new old hit and reload');
 }catch(e){console.log('DEBUG',JSON.stringify({skills:sheet().skills,progress:sheet().skillProgress,level:sheet().levelUpProgress,inventory:sheet().inventory,equipped:sheet().equippedSlots,queue:queue(),log:sess().combatLog,issues:H.issues}));throw e;}finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
