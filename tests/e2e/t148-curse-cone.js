const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc,ally],H,code}=await S.setupSession({players:[
  {uid:'p1',name:'Некромант',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:10,wis:10,cha:10}},
  {uid:'p2',name:'Союзник',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:10,wis:10,cha:10}}
 ]});
 const session=()=>H.store['sessions/'+code].doc,sheet=uid=>H.store['characters/'+uid].doc;
 const enemy=id=>session().enemies.find(e=>e.id===id),status=id=>enemy(id).statusEffects?.find(s=>s.name==='Проклятие ужаса');
 const summon=(uid,id)=>sheet(uid).activeSummons.find(s=>s.id===id),projection=(uid,id)=>session().participants[uid].summons?.find(s=>s.id===id);
 const data=[['a',4,3],['b',3,4],['out',5,3],['side',4,5],['blocked',4,2],['behind',0,3]];
 const enemies=data.map(([id])=>({id,name:id,curHp:500,maxHp:500,weaponDmg:1,resist:{physical:30}}));
 const grid={w:20,h:20,cells:{'3_2':'wall'},runes:{},zones:{},tokens:{p_p1:{kind:'p',ref:'p1',x:1,y:3,size:1},p_p2:{kind:'p',ref:'p2',x:3,y:3,size:1},s_p1_own:{kind:'s',owner:'p1',ref:'own',x:2,y:3,size:1},s_p2_ally:{kind:'s',owner:'p2',ref:'ally',x:4,y:4,size:1},s_p2_far:{kind:'s',owner:'p2',ref:'far',x:5,y:5,size:1}}};
 for(const [id,x,y] of data)grid.tokens['e_'+id]={kind:'e',ref:id,x,y,size:1};
 try{
  const id=await pc.evaluate(()=>{
   finishCreation();learnSpellIntoBook('conj','Проклятие ужаса');
   const i=skillNames.indexOf('Колдовство'),j=fullPerksManifest['Колдовство'].findIndex(p=>p.name==='Двойное колдовство');document.querySelector('#perk-'+i+'-'+j+'-1').checked=true;applyPerks();
   const spell=customSpells.find(s=>s.name==='Проклятие ужаса');
   addToInventory('curse-scroll','Свиток: '+spell.name,1,.1,'Свиток',spell.desc,{scrollSpellName:spell.name,scrollSchool:'conj'});
   addToInventory('curse-staff','Посох-заклинатель: '+spell.name,1,8,'Посох',spell.desc,{isMagicStaff:true,spellName:spell.name,usesLeft:5,maxUses:5,slot:'ranged'});
   activeSummons=[{id:'own',name:'Свой скелет',category:'skeleton',curHp:10,maxHp:250,dmg:10,turnsRemaining:100,speed:30}];
   updateAll();saveLocalStorage(true);return spell.id;
  });
  await ally.evaluate(()=>{finishCreation();activeSummons=['ally','far'].map(id=>({id,name:id,category:'skeleton',curHp:10,maxHp:250,dmg:10,turnsRemaining:100,speed:30}));updateAll();saveLocalStorage(true);});
  await S.until('summons projected',()=>projection('p1','own')?.curHp===10&&projection('p2','ally')?.curHp===10&&projection('p2','far')?.curHp===10);
  const ownHp=Number(sheet('p1').vitals[0]),allyHp=Number(sheet('p2').vitals[0]);
  async function reset(){await gm.evaluate(([code,grid,enemies])=>firebase.firestore().doc('sessions/'+code).update({grid,enemies}),[code,grid,enemies]);await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.every(x=>x.curHp===500));}
  await reset();
  async function cast(source,enhanced=false,target='a',hit=true){
   return pc.evaluate(([source,enhanced,target,hit])=>{
    document.getElementById('cur-mp').value=900;
    renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value=target;document.getElementById('attack-action-select').value=source;document.getElementById('chk-enhanced-cast').checked=enhanced;
    const r=Math.random,dice=hit?[.99,0]:[0,.99];Math.random=()=>dice.length?dice.shift():r();try{rollPlayerAttack();}finally{Math.random=r;}
    if(pendingPlayerAttack)attackStepNext();return {hit:!!pendingPlayerAttack,mp:Number(document.getElementById('cur-mp').value),scroll:countInInventory('curse-scroll'),charges:playerInventory.find(i=>i.itemId==='curse-staff').usesLeft};
   },[source,enhanced,target,hit]);
  }
  let r=await cast('spell:'+id,false,'out');assert.equal(r.hit,false);assert.equal(r.mp,900,'outside cone no mana');
  async function check(dmg,bonus,heal){
   await pc.evaluate(()=>{applyPlayerAttackDamage();applyPlayerAttackDamage();});
   await pc.waitForFunction(()=>pendingPlayerAttack===null);
   for(const e of ['a','b']){assert.equal(enemy(e).curHp,500-dmg,e);assert.equal(status(e).armorBreak,bonus);assert.equal(status(e).ownTurnsRemaining,4);}
   for(const e of ['out','side','blocked','behind']){assert.equal(enemy(e).curHp,500,e);assert.ok(!status(e));}
   await S.until('friendly cone',()=>summon('p1','own').curHp===heal&&summon('p2','ally').curHp===heal&&projection('p1','own').armor===bonus&&projection('p2','ally').armor===bonus);
   assert.equal(summon('p2','far').curHp,10);
   assert.equal(Number(sheet('p1').vitals[0]),ownHp);assert.equal(Number(sheet('p2').vitals[0]),allyHp);
  }
  r=await cast('spell:'+id);assert.equal(r.hit,true);assert.equal(r.mp,790);await check(25,50,70);
  await S.gmNextTurn(pc);assert.equal(status('a').ownTurnsRemaining,4);assert.equal(summon('p1','own').curseArmor.ownTurnsRemaining,4);
  await gm.evaluate(()=>gmFinishEnemyTurn('a'));await S.until('target own turn',()=>status('a').ownTurnsRemaining===3);
  assert.equal(status('b').ownTurnsRemaining,4);
  await ally.evaluate(()=>finishSummonCurseTurn('ally'));await S.until('ally own turn',()=>summon('p2','ally').curseArmor.ownTurnsRemaining===3);
  assert.equal(summon('p1','own').curseArmor.ownTurnsRemaining,4);
  await S.gmNextTurn(pc);await reset();r=await cast('spell:'+id,true);assert.equal(r.hit,true);assert.equal(r.mp,680);await check(50,70,160);
  await S.gmNextTurn(pc);await reset();r=await cast('scroll:curse-scroll');assert.equal(r.hit,true);assert.equal(r.scroll,0);await check(25,50,220);
  await S.gmNextTurn(pc);await reset();r=await cast('mstaff:curse-staff');assert.equal(r.hit,true);assert.equal(r.charges,4);await check(25,50,250);
  await S.gmNextTurn(pc);await reset();r=await cast('spell:'+id,false,'a',false);assert.equal(r.hit,false);
  for(const [e] of data)assert.equal(enemy(e).curHp,500);
  console.log('PASS cone 15ft length/width, book/enhancement/scroll/staff, ally summons only, outside/wall, own turns, range refusal and miss');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
