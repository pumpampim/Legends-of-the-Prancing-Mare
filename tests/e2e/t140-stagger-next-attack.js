const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {H,gm,players:[pc],code}=await S.setupSession();
 try{
  const id=await pc.evaluate(()=>{
   finishCreation();learnSpellIntoBook('destr','Ледяной шип');
   for(const idx of [1,6]){let box=document.querySelector('.perk-checkbox[data-skillidx="10"][data-perkidx="'+idx+'"][data-step="1"]');box.checked=true;}
   applyPerks();updateAll();saveLocalStorage(true);
   return customSpells.find(s=>s.name==='Ледяной шип').id;
  });
  await S.gmAddEnemy(gm,'Мамонт',{'enemy-hp-input':500});
  await S.gmAddEnemy(gm,'Волк',{'enemy-hp-input':500});
  const get=()=>H.store['sessions/'+code].doc;
  const eid=get().enemies[0].id;
  const r=await pc.evaluate(([id,eid])=>{
   document.getElementById('cur-mp').value=900;
   renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value=eid;document.getElementById('attack-action-select').value='spell:'+id;document.getElementById('chk-enhanced-cast').checked=true;
   const orig=Math.random;let i=0;Math.random=()=>i++%2===0?.95:.01;
   try{rollPlayerAttack();const result={hit:!!pendingPlayerAttack,desc:pendingPlayerAttack?.logText,dual:pendingPlayerAttack?.spellPerk?.dual};if(pendingPlayerAttack)attackStepNext();return result;}finally{Math.random=orig;}
  },[id,eid]);
  assert.ok(r.hit&&r.dual,JSON.stringify(r));await pc.evaluate(()=>applyPlayerAttackDamage());
  await S.until('stagger applied',()=>get().enemies[0].statusEffects?.some(e=>e.name==='Шатается'));
  const before=get().enemies[0].statusEffects;
  await S.gmNextTurn(pc);
  await pc.waitForFunction(()=>CloudSync.getSessionData().enemyTickDone===CloudSync.getSessionData().sessionTickCounter);
  const after=get().enemies[0].statusEffects;
  console.log(JSON.stringify({attack:r,before,after,hasAdvantage:after.some(x=>x.name==='Шатается'||x.advantage)}));
  assert.ok(after.some(x=>x.name==='Шатается'||x.advantage),'stagger should survive until next attack, no attack happened yet');
  await S.gmNextTurn(pc);
  await pc.waitForFunction(()=>CloudSync.getSessionData().enemyTickDone===CloudSync.getSessionData().sessionTickCounter);
  assert.ok(get().enemies[0].statusEffects.some(x=>x.name==='Шатается'));
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.[0]?.statusEffects?.some(s=>s.name==='Шатается'));
  const other=get().enemies[1].id;
  async function roll(target, dice) {
   return pc.evaluate(([target,id,dice])=>{
    document.getElementById('cur-mp').value=900;
    renderAttackTargetSelect();renderAttackActionSelect();
    document.getElementById('attack-target-select').value=target;
    document.getElementById('attack-action-select').value='spell:'+id;
    document.getElementById('chk-enhanced-cast').checked=false;
    const orig=Math.random;let i=0;Math.random=()=>dice[i++]??orig();
    try {rollPlayerAttack();return {text:document.getElementById('attack-roll-text').innerText, hit:!!pendingPlayerAttack, draws:i};}
    finally{Math.random=orig;}
   },[target,id,dice]);
  }
  const otherRoll=await roll(other,[0,0.99]);
  assert.equal(otherRoll.hit,false,JSON.stringify(otherRoll));
  assert.ok(get().enemies[0].statusEffects.some(x=>x.name==='Шатается'));
  await S.gmNextTurn(pc);
  // 1 & 2 against 20: advantage rolled, but miss still consumes it.
  const miss=await roll(eid,[0,0.05,0.99]);console.log('miss with advantage',miss);
  assert.equal(miss.hit,false);
  assert.match(miss.text,/преимущество/);
  await S.until('advantage consumed by miss',()=>!get().enemies[0].statusEffects.some(s=>s.name==='Шатается'));
  await S.gmNextTurn(pc);
  const next=await roll(eid,[0,0.99]);
  assert.equal(next.hit,false);
  assert.doesNotMatch(next.text,/преимущество/);
  console.log('PASS next attack status survives turns/reload, consumed even on a miss, unrelated target unaffected');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
