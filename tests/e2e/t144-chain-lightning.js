const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc,ally],H,code}=await S.setupSession({players:[
  {uid:'p1',name:'Маг',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:16,wis:14,cha:10}},
  {uid:'p2',name:'Союзник',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:10,wis:10,cha:10}}
 ]});
 const session=()=>H.store['sessions/'+code].doc;
 const enemy=id=>session().enemies.find(e=>e.id===id);
 const data=[
  {id:'a',x:3,y:3,hp:500,mp:200,resist:{},dmg:25,drain:25},
  {id:'b',x:6,y:3,hp:500,mp:200,resist:{shock:50},dmg:13,drain:25},
  {id:'c',x:9,y:3,hp:500,mp:200,resist:{magic:20},dmg:20,drain:25},
  {id:'d',x:12,y:3,hp:500,mp:10,resist:{},dmg:25,drain:10},
  {id:'far',x:16,y:3,hp:500,mp:200,resist:{},dmg:0,drain:0},
  {id:'wall',x:12,y:6,hp:500,mp:200,resist:{},dmg:0,drain:0},
  {id:'dead',x:13,y:3,hp:0,mp:0,resist:{},dmg:0,drain:0}
 ];
 const grid={w:20,h:20,cells:{},runes:{},zones:{},tokens:{p_p1:{kind:'p',ref:'p1',x:1,y:3,size:1},p_p2:{kind:'p',ref:'p2',x:5,y:2,size:1}}};
 for(let x=0;x<20;x++)grid.cells[x+'_4']='wall';
 for(const e of data)grid.tokens['e_'+e.id]={kind:'e',ref:e.id,x:e.x,y:e.y,size:1};
 const enemies=data.map(e=>({id:e.id,name:e.id,curHp:e.hp,maxHp:500,curMp:e.mp,maxMp:200,resist:e.resist,weaponDmg:1}));
 async function reset(useGrid=true){await gm.evaluate(([code,grid,enemies])=>firebase.firestore().doc('sessions/'+code).update({grid,enemies}),[code,useGrid?grid:null,enemies]);await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.every(x=>x.curHp===500||x.id==='dead'));}
 try{
  const id=await pc.evaluate(()=>{
   finishCreation();learnSpellIntoBook('destr','Нестабильное напряжение');
   const spell=customSpells.find(s=>s.name==='Нестабильное напряжение');
   addToInventory('chain-scroll','Свиток: '+spell.name,1,.1,'Свиток',spell.desc,{scrollSpellName:spell.name,scrollSchool:'destr'});
   addToInventory('chain-staff','Посох-заклинатель: '+spell.name,1,8,'Посох',spell.desc,{isMagicStaff:true,spellName:spell.name,usesLeft:5,maxUses:5,slot:'ranged'});
   updateAll();saveLocalStorage(true);return spell.id;
  });
  const allyHp=Number(H.store['characters/p2'].doc.vitals[0]),allyMp=Number(H.store['characters/p2'].doc.vitals[1]);
  await reset();
  async function cast(source,hit=true){
   return pc.evaluate(([source,hit])=>{
    document.getElementById('cur-mp').value=350;
    renderAttackTargetSelect();renderAttackActionSelect();
    document.getElementById('attack-target-select').value='a';document.getElementById('attack-action-select').value=source;
    document.getElementById('chk-enhanced-cast').checked=false;
    const old=Math.random,dice=hit?[.99,0]:[0,.99];Math.random=()=>dice.length?dice.shift():old();
    try{rollPlayerAttack();}finally{Math.random=old;}
    if(pendingPlayerAttack)attackStepNext();
    return {hit:!!pendingPlayerAttack,mp:Number(document.getElementById('cur-mp').value),scroll:countInInventory('chain-scroll'),charges:playerInventory.find(i=>i.itemId==='chain-staff').usesLeft};
   },[source,hit]);
  }
  async function checkAll(){
   await pc.waitForFunction(()=>pendingPlayerAttack===null);
   for(const e of data){assert.equal(enemy(e.id).curHp,e.hp-e.dmg,e.id+' HP');assert.equal(enemy(e.id).curMp,e.mp-e.drain,e.id+' MP');}
   assert.equal(Number(H.store['characters/p2'].doc.vitals[0]),allyHp);assert.equal(Number(H.store['characters/p2'].doc.vitals[1]),allyMp);
  }
  const sources=['spell:'+id,'scroll:chain-scroll','mstaff:chain-staff'];
  for(let i=0;i<sources.length;i++){
    if(i){await S.gmNextTurn(pc);await reset();}
    const r=await cast(sources[i]);assert.equal(r.hit,true);assert.equal(r.mp,i===0?285:350);
    assert.equal(r.scroll,i===0?1:0);assert.equal(r.charges,i===2?4:5);
    await pc.evaluate(()=>{applyPlayerAttackDamage();applyPlayerAttackDamage();});
    await checkAll();
  }
  // Готовность листа и восстановление подписки сессии — разные события.
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');
  for(const e of data){assert.equal(enemy(e.id).curHp,e.hp-e.dmg);assert.equal(enemy(e.id).curMp,e.mp-e.drain);}
  await S.gmNextTurn(pc);await reset();const miss=await cast('spell:'+id,false);assert.equal(miss.hit,false);await S.wait(300);
  for(const e of data){assert.equal(enemy(e.id).curHp,e.hp);assert.equal(enemy(e.id).curMp,e.mp);}
  await S.gmNextTurn(pc);await reset(false);await pc.waitForFunction(()=>!CloudSync.getSessionData()?.grid);
  assert.equal((await cast('spell:'+id)).hit,true);await pc.evaluate(()=>applyPlayerAttackDamage());await pc.waitForFunction(()=>pendingPlayerAttack===null);
  assert.equal(enemy('a').curHp,475);assert.equal(enemy('a').curMp,175);assert.equal(enemy('b').curHp,500);
  console.log('PASS book/scroll/staff, jumps 15ft from previous target, separate resists and MP, no allies/wall/dead/far, double apply, miss, reload, no grid');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
