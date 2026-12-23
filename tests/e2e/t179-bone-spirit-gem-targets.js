const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc,ally],H,code}=await S.setupSession({players:[
  {uid:'p1',name:'Маг',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:16,wis:14,cha:10}},
  {uid:'p2',name:'Друг',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:10,wis:10,cha:10}}
 ]});
 const session=()=>H.store['sessions/'+code].doc;
 const enemy=id=>session().enemies.find(e=>e.id===id);
 const grid={w:20,h:20,cells:{},runes:{},zones:{},tokens:{p_p1:{kind:'p',ref:'p1',x:1,y:3,size:1},p_p2:{kind:'p',ref:'p2',x:2,y:2,size:1}}};
 const enemies=[
  {id:'friendly',name:'Союзный скелет',kind:'undead',curHp:100,maxHp:100,ownerUid:'p2',summoned:true,x:2,y:3},
  {id:'living',name:'Бандит',kind:'people',curHp:100,maxHp:100,x:3,y:3},
  {id:'far',name:'Драугр дальний',kind:'undead',curHp:100,maxHp:100,x:9,y:3},
  {id:'near',name:'Драугр ближний',kind:'undead',curHp:100,maxHp:100,x:5,y:3},
  {id:'corpse',name:'Скелет мёртвый',kind:'undead',curHp:0,maxHp:100,x:4,y:3},
  {id:'raised',name:'Поднятый труп',kind:'undead',curHp:100,maxHp:100,raised:true,x:3,y:4}
 ];
 for(const e of enemies)grid.tokens['e_'+e.id]={kind:'e',ref:e.id,x:e.x,y:e.y,size:1};
 try{
  const ids=await pc.evaluate(()=>{
   finishCreation();for(const n of ['Костяной дух','Очистка камней'])learnSpellIntoBook('restor',n);
   const p=fullPerksManifest['Восстановление'].findIndex(p=>p.name==='Двойное восстановление');
   document.querySelector('#perk-'+skillNames.indexOf('Восстановление')+'-'+p+'-1').checked=true;applyPerks();
   const b=customSpells.find(s=>s.name==='Костяной дух'),c=customSpells.find(s=>s.name==='Очистка камней');
   for(const [name,q] of [[soulFilledGemName('petty'),3],[soulFilledGemName('grand'),2],[soulEmptyGemName('black'),1]]){
    const proto=allItems.find(i=>i.name===name);addToInventory(name,name,q,proto?.weight||0.1,'Камни душ',proto?.effect||'',{price:proto?.price||1});
   }
   for(const [id,s] of [['bone',b],['gem',c]]){
    addToInventory(id+'-scroll','Свиток: '+s.name,1,0.1,'Свиток',s.desc,{scrollSpellName:s.name,scrollSchool:'restor'});
    addToInventory(id+'-staff','Посох-заклинатель: '+s.name,1,8,'Посох',s.desc,{isMagicStaff:true,spellName:s.name,usesLeft:2,maxUses:2,slot:'ranged'});
   }
   activeSummons.push({id:'skeleton',category:'skeleton',name:'Скелет свой',curHp:50,maxHp:100,permanent:true});
   updateAll();saveLocalStorage(true);return {bone:b.id,gem:c.id};
  });
  await S.until('исходные камни сохранены',()=>H.store['characters/p1'].doc.inventory.find(i=>i.name==='Заполненный великий камень душ')?.count===2);
  await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
  const gems=()=>pc.evaluate(()=>Object.fromEntries(['petty','grand','black'].map(k=>[k,[countInInventory(soulFilledGemName(k)),countInInventory(soulEmptyGemName(k))]])));
  async function gemCast(target){
   return pc.evaluate(([id,target])=>{
    document.getElementById('cur-mp').value=200;const sel=document.querySelector('#card-'+id+' .spell-target-select');populateSpellTargetSelect(sel);
    const opts=[...sel.options].map(o=>o.value);if(!opts.includes(target))sel.add(new Option('Старая цель',target));sel.value=target;
    castCustomSpell(id,false);return {opts,mp:+document.getElementById('cur-mp').value,grand:[countInInventory(soulFilledGemName('grand')),countInInventory(soulEmptyGemName('grand'))]};
   },[ids.gem,target]);
  }
  assert.equal((await gemCast('gem:black')).mp,200);
  assert.deepEqual(await gems(),{petty:[3,0],grand:[2,0],black:[0,1]});
  const g=await gemCast('gem:grand');assert.equal(g.mp,175);assert.deepEqual(g.grand,[1,1]);assert.ok(g.opts.includes('gem:petty')&&g.opts.includes('gem:grand')&&!g.opts.includes('ally:p2'));
  await S.until('очистка сохранена',()=>H.store['characters/p1'].doc.inventory.find(i=>i.name==='Великий камень душ')?.count===1);
  assert.deepEqual(await gems(),{petty:[3,0],grand:[1,1],black:[0,1]});
  await pc.evaluate(()=>{window.prompt=()=>null;useScrollItem('gem-scroll');});
  assert.equal(await pc.evaluate(()=>countInInventory('gem-scroll')),1);
  await pc.evaluate(()=>{window.prompt=()=> '1';useScrollItem('gem-scroll');});
  assert.equal(await pc.evaluate(()=>countInInventory('gem-scroll')),0);
  await pc.evaluate(()=>{window.prompt=()=> '2';useMagicStaff('gem-staff');});
  assert.deepEqual(await gems(),{petty:[2,1],grand:[0,2],black:[0,1]});
  assert.equal(await pc.evaluate(()=>playerInventory.find(i=>i.itemId==='gem-staff').usesLeft),1);
  // Missing distances with several hostile undead: no arbitrary selected target.
  await gm.evaluate(([code,enemies])=>firebase.firestore().doc('sessions/'+code).update({grid:null,enemies}),[code,enemies]);
  await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===6);
  async function bone(target,enhanced=false){
   return pc.evaluate(async ([id,target,enhanced])=>{
    document.getElementById('cur-mp').value=200;
    const sel=document.querySelector('#card-'+id+' .spell-target-select');populateSpellTargetSelect(sel);
    const opts=[...sel.options].map(o=>o.value);if(!opts.includes(target))sel.add(new Option('Старая цель',target));sel.value=target;
    await castCustomSpell(id,enhanced);
    return {mp:+document.getElementById('cur-mp').value,opts};
   },[ids.bone,target,enhanced]);
  }
  assert.equal((await bone('self')).mp,200);
  await gm.evaluate(([code,grid])=>firebase.firestore().doc('sessions/'+code).update({grid}),[code,grid]);
  await pc.waitForFunction(()=>CloudSync.getSessionData()?.grid?.tokens?.e_near);
  assert.equal((await bone('ally:p2')).mp,200);
  const a=await bone('self');assert.equal(a.mp,170);assert.deepEqual(a.opts,['self']);
  assert.equal(enemy('near').curHp,75);assert.equal(enemy('far').curHp,100);for(const n of ['friendly','living','raised'])assert.equal(enemy(n).curHp,100);
  await S.gmNextTurn(pc);
  await gm.evaluate(([code,enemies])=>firebase.firestore().doc('sessions/'+code).update({enemies:enemies.map(e=>({...e,curHp:e.id==='near'?20:e.curHp}))}),[code,enemies]);
  await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.find(e=>e.id==='near')?.curHp===20);
  assert.equal((await bone('self',true)).mp,140);
  assert.equal(enemy('near').curHp,0);assert.equal(enemy('far').curHp,70);
  await S.gmNextTurn(pc);await pc.evaluate(()=>useScrollItem('bone-scroll'));await S.until('дух со свитка',()=>enemy('far').curHp===45);
  assert.equal(await pc.evaluate(()=>countInInventory('bone-scroll')),0);
  await S.gmNextTurn(pc);await pc.evaluate(()=>useMagicStaff('bone-staff'));await S.until('дух с посоха',()=>enemy('far').curHp===20);
  assert.equal(await pc.evaluate(()=>playerInventory.find(i=>i.itemId==='bone-staff').usesLeft),1);
  await S.gmNextTurn(pc);const forced=await pc.evaluate(id=>{
    renderAttackTargetSelect();renderAttackActionSelect();const s=document.getElementById('attack-action-select');
    const options=[...s.options].map(o=>o.value);s.add(new Option('Старая атака','spell:'+id));s.value='spell:'+id;
    document.getElementById('attack-target-select').value='far';document.getElementById('cur-mp').value=200;rollPlayerAttack();
    return {options,mp:+document.getElementById('cur-mp').value,hit:!!pendingPlayerAttack};
  },ids.bone);
  assert.ok(!forced.options.includes('spell:'+ids.bone)&&!forced.options.includes('mstaff:bone-staff'));assert.equal(forced.mp,200);assert.equal(forced.hit,false);
  assert.equal(enemy('far').curHp,20);assert.deepEqual(H.issues,[]);
  console.log('OK: selected single soul gem, cancellation, scroll/staff; automatic nearest hostile undead, no friendly undead, two spirits retarget, manual attack refused');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
