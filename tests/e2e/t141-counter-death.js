const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {H,gm,players:[pc],code}=await S.setupSession();
 try{
  await pc.evaluate(()=>{finishCreation();playerInventory=[{itemId:'audit-sword',name:'Железный меч',slot:'melee',weaponType:'onehand:меч',weaponDmg:12,count:1,weight:1}];applyItemToSlot(playerInventory[0],'melee');const b=document.querySelector('.perk-checkbox[data-skillidx="0"][data-perkidx="5"][data-step="1"]'); b.checked=true;applyPerks();updateAll();saveLocalStorage(true);});
  await S.until('counter perk synced',()=>H.store['characters/p1'].doc.perkStates?.['skill0-perk5-step1']);
  await S.gmAddEnemy(gm,'Волк',{'enemy-hp-input':500,'enemy-dmg-input':1});
  await S.gmAddEnemy(gm,'Снежный волк',{'enemy-hp-input':500,'enemy-dmg-input':1});
  const [a,b]=H.store['sessions/'+code].doc.enemies.map(e=>e.id);
  async function hit(id,n){
   const r=await S.gmAttack(gm,id,'p1','weapon',{tries:20});
   assert.ok(r.at(-1)?.hit,'enemy hit: '+JSON.stringify(r));
   await pc.waitForFunction(([id,n])=>counterHits[id]===n,[id,n],{timeout:10000});
   await S.until('saved '+n,()=>H.store['characters/p1'].doc.counterHits?.[id]===n);
   console.log(id,n,'hits');
  }
  async function playerRoll(id,want){
   const r=await pc.evaluate((id)=>{
    renderAttackTargetSelect();renderAttackActionSelect();
    document.getElementById('attack-target-select').value=id;
    document.getElementById('attack-action-select').value='melee';document.getElementById('chk-power-attack').checked=false;
    const saved=Math.random;let i=0;Math.random=()=>i++%2===0?.95:0.01;
    try{rollPlayerAttack();const t=document.getElementById('attack-roll-text').innerText;const p=pendingPlayerAttack;const log=p?.logText??'';if(p)attackStepNext();return {t,log,hit:!!p};}finally{Math.random=saved;}
   },id);assert.ok(r.hit,JSON.stringify(r));console.log(r);
   if(want===0)assert.doesNotMatch(r.log,/Контрудар/);else assert.match(r.log,new RegExp('Контрудар \\+'+want));
   await pc.evaluate(()=>applyPlayerAttackDamage());await S.wait(700);await S.gmNextTurn(pc);
  }
  await hit(a,1);await playerRoll(a,0);
  await hit(a,2);await playerRoll(a,1);
  await hit(b,1);await playerRoll(b,0);
  await hit(a,3);await hit(a,4);await playerRoll(a,2);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  assert.equal(await pc.evaluate(id=>counterHits[id],a),4);
  assert.equal(await pc.evaluate(id=>counterHits[id],b),1);
  await playerRoll(a,2);
  console.log('PASS Counter: 1/2/4 hits, two enemies, reload preserved');
  // A separate enemy is still alive: combat never ends while GM kills/revives A.
  await gm.evaluate(id=>setEnemyField(id,'curHp',0),a);
  await pc.waitForFunction(id=>CloudSync.getSessionData().enemies.find(e=>e.id===id).curHp===0,a);
  await S.wait(700);
  const onDeath=await pc.evaluate(id=>counterHits[id]||0,a);
  await gm.evaluate(id=>setEnemyField(id,'curHp',500),a);
  await pc.waitForFunction(id=>CloudSync.getSessionData().enemies.find(e=>e.id===id).curHp===500,a);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  const afterRevival=await pc.evaluate(id=>counterHits[id]||0,a);
  console.log('Counter after GM death / revive / reload:',onDeath,afterRevival);
  assert.equal(onDeath,0);
  assert.equal(afterRevival,0,'counter must reset on enemy death (GM changes HP to 0)');
  assert.equal(await pc.evaluate(id=>counterHits[id],b),1,'another living enemy keeps its hits');
  const get=()=>H.store['sessions/'+code].doc;
  const enemy=id=>get().enemies.find(e=>e.id===id);
  assert.equal(enemy(a).deathSeq,1);
  await playerRoll(a,0);
  await hit(a,1);await hit(a,2);
  // New life hits persist. A queued command from the previous life is obsolete.
  await gm.evaluate(id=>firebase.firestore().doc('characters/p1').update({gmCmds:firebase.firestore.FieldValue.arrayUnion({id:'obsolete-counter-test',type:'hitTaken',enemyId:id,enemyLife:0})}),a);
  await S.until('old hit acknowledged',()=>!(H.store['characters/p1'].doc.gmCmds||[]).some(c=>c.id==='obsolete-counter-test'));
  assert.equal(await pc.evaluate(id=>counterHits[id],a),2);
  const turn=get().sessionTurnCounter;
  H.sleep(pc);
  await gm.evaluate(id=>setEnemyField(id,'curHp',0),a);
  await S.until('offline death',()=>enemy(a).curHp===0 && enemy(a).deathSeq===2);
  await gm.evaluate(id=>setEnemyField(id,'curHp',500),a);
  await S.until('same turn revival',()=>enemy(a).curHp===500);
  assert.equal(get().sessionTurnCounter,turn);
  H.wake(pc);
  await S.until('offline counter reset',()=>H.store['characters/p1'].doc.counterHits?.[a]===0);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  assert.equal(await pc.evaluate(id=>counterHits[id]||0,a),0);
  assert.equal(await pc.evaluate(id=>counterHits[id],b),1);
  await hit(a,1);await hit(a,2);
  await gm.evaluate(id=>setEnemyField(id,'curHp',1),a);
  await pc.waitForFunction(id=>CloudSync.getSessionData().enemies.find(e=>e.id===id).curHp===1,a);
  await playerRoll(a,1);
  await S.until('own kill generation and reset',()=>enemy(a).curHp===0 && enemy(a).deathSeq===3 && H.store['characters/p1'].doc.counterHits?.[a]===0);
  console.log('PASS GM death/revival, old queued hit, offline same-turn death/revival, own kill and other enemy unaffected');

 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
