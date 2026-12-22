const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sess=()=>H.store['sessions/'+code].doc;
 try {
  await pc.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);
    const p=Object.getPrototypeOf(firebase.firestore().doc('sessions/test')),orig=p.update;
    p.update=function(patch,...args){if(Object.keys(patch).some(k=>k.endsWith('.pendingStatusEffects')))return new Promise(r=>setTimeout(r,3000)).then(()=>orig.call(this,patch,...args));return orig.call(this,patch,...args);};
  });
  const effect={id:'audit-save-once',effectName:'Паралич (проверка)',name:'Мастер',description:'Спасбросок по атаке',turnsRemaining:3,save:{stat:'con',dc:100},rollPenalty:-3};
  const send=e=>gm.evaluate(([code,e])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion(e)}),[code,e]);
  const sheet=()=>H.store['characters/p1'].doc;
  const matching=()=>sheet().activeTimedEffects?.filter(e=>e.effectName===effect.effectName)||[];
  await send(effect);
  for(let i=1;i<=5;i++){await gm.evaluate(([code,i])=>firebase.firestore().doc('sessions/'+code).update({partyGold:i}),[code,i]);await S.wait(175);}
  await S.until('queue cleared',()=>!(sess().participants.p1.pendingStatusEffects||[]).length);
  const logs=(sess().combatLog||[]).filter(l=>l.text.includes('Паралич (проверка)')&&l.text.includes('спасбросок'));
  console.log('One status, save rolls:',logs.length,logs.map(l=>l.text));
  assert.equal(logs.length,1,'same incoming status must cause exactly one saving throw');
  await S.until('committed timed status',()=>matching().length===1 && matching()[0].turnsRemaining===3);
  assert.equal(matching()[0].rollPenalty,-3);
  await pc.waitForFunction(()=>activeTimedEffects.some(e=>e.effectName==='Паралич (проверка)'));
  // Replaying the same id after the next turn must not reset its timer.
  await S.gmNextTurn(pc);
  await S.until('one turn consumed',()=>matching()[0]?.turnsRemaining===2);
  await send(effect);
  await S.until('same ID cleared',()=>!(sess().participants.p1.pendingStatusEffects||[]).length);
  assert.equal(matching()[0].turnsRemaining,2);
  assert.equal(sess().combatLog.filter(l=>l.id===effect.id).length,1);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  await pc.waitForFunction(()=>activeTimedEffects.some(e=>e.effectName==='Паралич (проверка)'&&e.turnsRemaining===2));
  // A new status id of the same name can legitimately refresh it, one roll.
  await send({...effect,id:'audit-save-fresh'});
  await S.until('fresh effect applied',()=>matching()[0]?.turnsRemaining===3 && sess().combatLog.filter(l=>l.id==='audit-save-fresh').length===1);
  assert.equal(matching().length,1);
  await send({...effect,id:'audit-save-success',effectName:'Страх (проверка)',save:{stat:'wis',dc:1}});
  await S.until('successful saving throw',()=>sess().combatLog.some(l=>l.id==='audit-save-success'));
  assert.ok(!sheet().activeTimedEffects.some(e=>e.effectName==='Страх (проверка)'));
  await S.gmAddEnemy(gm,'Волк',{'enemy-hp-input':200,'enemy-dmg-input':1});
  const eid=sess().enemies[0].id;
  const hit=await S.gmAttack(gm,eid,'p1','weapon',{status:'paralyze',tries:20});
  assert.ok(hit.at(-1)?.hit,'actual master hit');
  await S.until('real GM paralyze saving throw',()=>sess().combatLog.some(l=>String(l.id||'').startsWith('st-')&&l.text.includes('«Паралич»')&&l.text.includes('против СЛ 13')));
  const actual=sess().combatLog.filter(l=>String(l.id||'').startsWith('st-')&&l.text.includes('«Паралич»'));
  assert.equal(actual.length,1);
  console.log('PASS failed and successful save, same ID and fresh ID, duration, reloaded sheet, actual GM attack');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
