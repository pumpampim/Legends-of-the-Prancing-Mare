const assert=require('node:assert/strict');const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sess=()=>H.store['sessions/'+code].doc;
 const e=id=>sess().enemies.find(e=>e.id===id);
 try{
  await pc.evaluate(()=>{
   finishCreation();for(const n of ['Клинок Скала (Bloodskal Blade)','Боевой молот опъянения']){
    const p=uniqueWeaponsData.find(i=>i.name===n);playerInventory.push({...p,itemId:n,count:1,weaponDmg:p.damage});
   }
   const wine=allItems.find(i=>i.name==='Нордский мёд');
   if(!wine)throw Error('нет нордского мёда');
   playerInventory.push({...wine,itemId:'drink-test',count:1});
   applyItemToSlot(playerInventory.find(i=>i.name==='Клинок Скала (Bloodskal Blade)'),'melee');saveLocalStorage(true);
  });
  const enemies=[
   {id:'aim',name:'Цель',kind:'people',curHp:100,maxHp:100,resist:{physical:100,true:100},x:4,y:3},
   {id:'side',name:'Рядом',kind:'people',curHp:100,maxHp:100,resist:{physical:100,true:100},x:4,y:5},
   {id:'far',name:'Далеко',kind:'people',curHp:100,maxHp:100,resist:{},x:9,y:3},
   {id:'friendly',name:'Союзный',kind:'undead',curHp:100,maxHp:100,friendly:true,x:5,y:3},
   {id:'hammer',name:'Молотобоец',kind:'people',curHp:200,maxHp:200,resist:{physical:100},weaponDmg:23,weaponNote:'Боевой молот опъянения',equip:{hands:['Боевой молот опъянения']},hands:'two',x:2,y:3}
  ];
  const grid={w:20,h:20,cells:{},runes:{},zones:{},tokens:{p_p1:{kind:'p',ref:'p1',x:1,y:3,size:1}}};
  for(const x of enemies)grid.tokens['e_'+x.id]={kind:'e',ref:x.id,x:x.x,y:x.y,size:1};
  await gm.evaluate(([code,grid,enemies])=>firebase.firestore().doc('sessions/'+code).update({grid,enemies}),[code,grid,enemies]);
  await pc.waitForFunction(()=>CloudSync.getSessionData().enemies?.length===5);
  const attack=async(id,power)=>{
   await S.gmNextTurn(pc);
   const p=await pc.evaluate(([id,power])=>{
    document.getElementById('chk-power-attack').checked=power;renderAttackTargetSelect();document.getElementById('attack-target-select').value=id;document.getElementById('attack-action-select').value='melee';
    const orig=Math.random,d=[.99,0];Math.random=()=>d.length?d.shift():orig();try{rollPlayerAttack();}finally{Math.random=orig;}
    if(!pendingPlayerAttack)throw Error('нет попадания '+document.getElementById('attack-roll-text').textContent);attackStepNext();const p={dmg:pendingPlayerAttack.dmg,type:pendingPlayerAttack.dmgType,parts:pendingPlayerAttack.intrinsicHit?.components,log:pendingPlayerAttack.logText,preview:document.getElementById('attack-preview-line').textContent};
    applyPlayerAttackDamage();applyPlayerAttackDamage();return p;
   },[id,power]);await pc.waitForFunction(()=>pendingPlayerAttack===null);return p;
  };
  const wave=await attack('aim',true);
  assert.equal(wave.dmg,0);assert.deepEqual(wave.parts,[{type:'true',dmg:25}]);assert.match(wave.preview,/останется ~75/);
  assert.equal(e('aim').curHp,75);assert.equal(e('side').curHp,75);assert.equal(e('far').curHp,100);assert.equal(e('friendly').curHp,100);
  await S.gmNextTurn(pc);
  assert.equal(await pc.evaluate(()=>{const ok=applyItemToSlot(playerInventory.find(i=>i.name==='Боевой молот опъянения'),'melee');document.getElementById('faith-god').value='none';updateAll();saveLocalStorage(true);return ok;}),true);
  const sober=await attack('hammer',false);assert.equal(sober.type,'physical');assert.match(sober.log,/−1 без благословения/);
  const original=e('hammer').curHp;
  await S.gmNextTurn(pc);
  await pc.evaluate(()=>eatAnyFood('drink-test'));
  assert.equal(await pc.evaluate(()=>activeTimedEffects.find(x=>x.weaponDrunk)?.turnsRemaining),10);
  const drunk=await attack('hammer',false);assert.equal(drunk.type,'true');assert.equal(e('hammer').curHp,original-drunk.dmg);
  await S.until('опьянение сохранено',()=>H.store['characters/p1'].doc.activeTimedEffects?.some(s=>s.weaponDrunk&&s.turnsRemaining===9));
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  assert.equal(await pc.evaluate(()=>activeTimedEffects.find(x=>x.weaponDrunk)?.turnsRemaining),9);
  for(let i=0;i<9;i++)await S.gmNextTurn(pc);
  assert.equal(await pc.evaluate(()=>activeTimedEffects.some(x=>x.weaponDrunk)),false);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({grid:null}),code);
  await gm.evaluate(()=>gmDrinkEnemyHammer('hammer'));
  await S.until('опьянение врага',()=>e('hammer').statusEffects?.some(s=>s.weaponDrunk&&s.ownTurnsRemaining===10));
  await gm.evaluate(()=>gmSetEnemySanguine('hammer',true));
  await S.until('благословение врага',()=>e('hammer').sanguineBlessing===true);
  await S.gmNextTurn(pc);
  assert.equal(e('hammer').statusEffects.find(s=>s.weaponDrunk).ownTurnsRemaining,10);
  const r=await gm.evaluate(()=>{
   populateGmAttackSelects();document.getElementById('gm-attack-attacker-select').value='hammer';onGmAttackAttackerPicked();document.getElementById('gm-attack-target-select').value='p1';document.getElementById('gm-attack-action-select').value='weapon';
   const orig=Math.random,d=[.99,0];Math.random=()=>d.length?d.shift():orig();try{rollGmAttack();}finally{Math.random=orig;}
   const out=document.getElementById('gm-attack-roll-text').textContent;applyGmAttackDamage();return out;
  });
  assert.match(r,/опьянение: чистый урон/);assert.match(r,/Попадание/);assert.doesNotMatch(r,/−1 без благословения/);
  await S.until('ход врага',()=>e('hammer').statusEffects.find(s=>s.weaponDrunk)?.ownTurnsRemaining===9);
  for(let i=0;i<9;i++){await S.gmNextTurn(pc);await gm.evaluate(()=>gmFinishEnemyTurn('hammer'));await S.until('истёк собственный ход '+i,()=>i===8?!e('hammer').statusEffects.some(s=>s.weaponDrunk):e('hammer').statusEffects.find(s=>s.weaponDrunk)?.ownTurnsRemaining===8-i);}
  assert.deepEqual(H.issues,[]);
  console.log('OK: distant wave 25 true, radius, no friendly, drunk hammer player actual drink+reload+expiry, enemy own turns only');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
