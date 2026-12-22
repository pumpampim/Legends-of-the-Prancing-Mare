const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sess=()=>H.store['sessions/'+code].doc;
 const enemy=id=>sess().enemies.find(e=>e.id===id);
 const status=id=>(enemy(id).statusEffects||[]).find(e=>e.name==='Хватка теней');
 const pos=id=>sess().grid.tokens['e_'+id];
 const enemies=['a','b'].map(id=>({id,name:id,curHp:500,maxHp:500,weaponDmg:1,resist:{physical:30}}));
 function grid(water=false){const g={w:20,h:20,cells:{},runes:{},zones:{},tokens:{p_p1:{kind:'p',ref:'p1',x:1,y:3,size:1},e_a:{kind:'e',ref:'a',x:6,y:3,size:1},e_b:{kind:'e',ref:'b',x:2,y:4,size:1}}};if(water)for(let y=0;y<20;y++)g.cells['3_'+y]='water';return g;}
 async function reset(water=false){const g=grid(water);await gm.evaluate(([code,grid,enemies])=>firebase.firestore().doc('sessions/'+code).update({grid,enemies}),[code,g,enemies]);await pc.waitForFunction(()=>CloudSync.getSessionData()?.grid?.tokens?.e_a?.x===6);}
 try{
  const id=await pc.evaluate(()=>{
   finishCreation();learnSpellIntoBook('alter','Хватка теней');
   const spell=customSpells.find(s=>s.name==='Хватка теней');
   const i=skillNames.indexOf('Изменение'),j=fullPerksManifest['Изменение'].findIndex(p=>p.name==='Двойное изменение');
   document.querySelector('#perk-'+i+'-'+j+'-1').checked=true;applyPerks();
   addToInventory('grasp-scroll','Свиток: '+spell.name,1,.1,'Свиток',spell.desc,{scrollSpellName:spell.name,scrollSchool:'alter'});
   addToInventory('grasp-staff','Посох-заклинатель: '+spell.name,1,8,'Посох',spell.desc,{isMagicStaff:true,spellName:spell.name,usesLeft:5,maxUses:5,slot:'ranged'});
   updateAll();saveLocalStorage(true);return spell.id;
  });
  async function cast(source,enhanced=false,hit=true){
    return pc.evaluate(([source,enhanced,hit])=>{
      document.getElementById('cur-mp').value=900;
      renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value='a';document.getElementById('attack-action-select').value=source;
      document.getElementById('chk-enhanced-cast').checked=enhanced;
      const r=Math.random,dice=hit?[.99,0]:[0,.99];Math.random=()=>dice.length?dice.shift():r();try{rollPlayerAttack();}finally{Math.random=r;}
      if(pendingPlayerAttack)attackStepNext();return {hit:!!pendingPlayerAttack,mp:Number(document.getElementById('cur-mp').value),scroll:countInInventory('grasp-scroll'),charges:playerInventory.find(i=>i.itemId==='grasp-staff').usesLeft};
    },[source,enhanced,hit]);
  }
  async function check(armor,hp,x){await pc.evaluate(()=>{applyPlayerAttackDamage();applyPlayerAttackDamage();});await pc.waitForFunction(()=>pendingPlayerAttack===null);assert.equal(enemy('a').curHp,hp);assert.equal(status('a').armorBreak,armor);assert.equal(status('a').ownTurnsRemaining,2);assert.equal(pos('a').x,x);assert.equal(pos('a').y,3);assert.equal(enemy('b').curHp,500);
   const calc=await pc.evaluate(e=>StCombat.previewDamage(e,100,'physical',0).finalDmg,enemy('a'));assert.equal(calc,70+armor/10);}
  await reset();let r=await cast('spell:'+id);assert.equal(r.hit,true);assert.equal(r.mp,700);await check(80,440,2);
  // Shared step and another enemy's action must not decrement this creature's duration.
  await S.gmNextTurn(pc);const other=await S.gmAttack(gm,'b','p1','weapon',{tries:20});assert.ok(other.some(x=>x.hit));assert.equal(status('a').ownTurnsRemaining,2);
  const a=await S.gmAttack(gm,'a','p1','weapon',{tries:20});assert.ok(a.some(x=>x.hit));await S.until('first own turn',()=>status('a')?.ownTurnsRemaining===1);
  await gm.evaluate(()=>gmFinishEnemyTurn('a'));assert.equal(status('a').ownTurnsRemaining,1,'same shared step cannot consume twice');
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');
  assert.equal(status('a').ownTurnsRemaining,1);
  await S.gmNextTurn(pc);await gm.evaluate(()=>gmFinishEnemyTurn('a'));await S.until('second own turn removes',()=>!status('a'));
  await S.gmNextTurn(pc);await reset(true);r=await cast('spell:'+id,true);assert.equal(r.hit,true);assert.equal(r.mp,500);await check(140,410,4);
  await S.gmNextTurn(pc);await reset();r=await cast('scroll:grasp-scroll');assert.equal(r.hit,true);assert.equal(r.scroll,0);await check(80,440,2);
  await S.gmNextTurn(pc);await reset();r=await cast('mstaff:grasp-staff');assert.equal(r.hit,true);assert.equal(r.charges,4);await check(80,440,2);
  await S.gmNextTurn(pc);await reset();r=await cast('spell:'+id,false,false);assert.equal(r.hit,false);assert.equal(enemy('a').curHp,500);assert.equal(pos('a').x,6);assert.ok(!status('a'));
  console.log('PASS book/enhanced/scroll/staff, pull adjacent, blocked water, armor and own turns, other actor, reload, double click, miss');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
