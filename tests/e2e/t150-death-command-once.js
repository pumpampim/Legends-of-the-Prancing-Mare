const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sess=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc;
 const queue=()=>sess().participants.p1.pendingStatusEffects||[];
 const send=e=>gm.evaluate(([code,e])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion(e)}),[code,e]);
 const cleared=()=>S.until('queue cleared',()=>!queue().length);
 async function actual(command,n){H.sleep(pc);await gm.evaluate(([cmd,n])=>gmDeathCmd('p1',cmd,n),[command,n]);await S.until('actual command queued',()=>queue().some(e=>e.cmd==='death'&&e.action===command));const e=queue().find(e=>e.cmd==='death'&&e.action===command);H.wake(pc);return e;}
 try{
  await pc.evaluate(()=>{
   finishCreation();document.getElementById('char-lives').value=5;
   addToInventory('Железная кираса','Железная кираса',1,5,'Тяжелая броня','',{slot:'chest',armorType:'heavy',armorValue:20});
   applyItemToSlot(playerInventory.find(x=>x.itemId==='Железная кираса'),'chest');
   addToInventory('audit-stack','Проверочная стопка',10,1,'Бытовые предметы','');
   updateAll();document.getElementById('cur-hp').value=50;saveLocalStorage(true);
  });
  await S.until('fixture',()=>Number(sheet().lives)===5&&Number(sheet().vitals[0])===50&&sheet().equippedSlots.chest==='Железная кираса'&&sheet().inventory.find(i=>i.itemId==='audit-stack')?.count===10);
  const lives=await actual('addLives',1);await S.until('life committed',()=>Number(sheet().lives)===6&&!queue().length);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady()&&_dLives()===6);
  await send(lives);await cleared();assert.equal(Number(sheet().lives),6);
  const negative=await actual('addLives',-1);await S.until('new life operation',()=>Number(sheet().lives)===5&&!queue().length);
  const loss=await actual('loseItems',1);await S.until('stack halved',()=>sheet().inventory.find(i=>i.itemId==='audit-stack')?.count===5&&!queue().length);
  assert.equal(sheet().equippedSlots.chest,'Железная кираса');
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  await send(loss);await cleared();assert.equal(sheet().inventory.find(i=>i.itemId==='audit-stack').count,5);
  await actual('loseItems',1);await S.until('new loss',()=>sheet().inventory.find(i=>i.itemId==='audit-stack')?.count===2&&!queue().length);
  H.sleep(pc);await gm.evaluate(()=>gmPartyFell());await S.until('fall queued',()=>queue().some(e=>e.action==='fall'));const fall=queue().find(e=>e.action==='fall');H.wake(pc);
  await S.until('fallen saved',()=>Number(sheet().vitals[0])===0&&sheet().deathState.fallen&&!queue().length);
  const deaths=sheet().deathState.deaths||0;
  await gm.evaluate(()=>gmDeathCmd('p1','revive'));await S.until('GM revived',()=>Number(sheet().vitals[0])>0&&!sheet().deathState.fallen);
  assert.equal(sheet().deathState.deaths,deaths+1);const hp=Number(sheet().vitals[0]);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady()&&!deathState.fallen);
  await send(fall);await cleared();assert.equal(Number(sheet().vitals[0]),hp);
  assert.equal(Number(sheet().lives),5);
  console.log('PASS actual master life/loss/fall/revive, replay after reload, equipped gear retained, new ID once');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
