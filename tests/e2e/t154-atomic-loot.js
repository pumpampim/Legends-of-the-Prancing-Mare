const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Первый',race:'nord'},{uid:'p2',name:'Второй',race:'nord'}]});
 const sess=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc;
 const gold=u=>Number(sheet(u).gold);
 try {
  for(const p of [pc,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);window.confirm=()=>true;});
  const first=gold('p1'),second=gold('p2'), bread=()=>sheet('p1').inventory.find(x=>x.name==='Хлеб')?.count||0, initialBread=bread();
  const loot={gold:75,items:[{name:'Хлеб',qty:2,weight:0.5,category:'Еда'}]};
  const dg={name:'Тест',items:[{id:'one',label:'Сундук',...loot},{id:'two',label:'Второй сундук',...loot}],lootTaken:[]};
  const enemies=[{id:'alive',name:'Живой',curHp:100,maxHp:100,corpseLoot:loot},{id:'corpse',name:'Труп',curHp:0,maxHp:100,corpseLoot:loot},{id:'gmloot',name:'Труп 2',curHp:0,maxHp:100,corpseLoot:loot,killedBy:'p1'}];
  await gm.evaluate(([code,dg,enemies])=>firebase.firestore().doc('sessions/'+code).update({currentDungeon:dg,enemies}),[code,dg,enemies]);
  await pc.evaluate(()=>{const fn=CloudSync.takeFromDungeon;CloudSync.takeFromDungeon=id=>fn(id).then(r=>{window.lootClaimed=true;return new Promise(()=>{});}); playerSearchContainer('one');});
  await pc.waitForFunction(()=>window.lootClaimed);
  assert.ok(sess().currentDungeon.lootTaken.includes('one'));assert.equal(gold('p1'),first+75);assert.equal(bread(),initialBread+2);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  const race=await Promise.all([pc,p2].map(p=>p.evaluate(async()=>{try{await CloudSync.takeFromDungeon('two');return 'ok';}catch(e){return e.message;}})));
  assert.equal(race.filter(x=>x==='ok').length,1);assert.equal(gold('p1')+gold('p2'),first+second+150);
  const alive=await pc.evaluate(async()=>{try{await CloudSync.lootCorpseForSelf('alive');return 'ok';}catch(e){return e.message;}});
  assert.match(alive,/жив/);assert.ok(!sess().enemies[0].looted);
  await pc.evaluate(()=>{const fn=CloudSync.lootCorpseForSelf;CloudSync.lootCorpseForSelf=id=>fn(id).then(r=>{window.corpseClaimed=true;return new Promise(()=>{});});playerLootCorpse('corpse');});
  await pc.waitForFunction(()=>window.corpseClaimed);
  assert.equal(gold('p1')+gold('p2'),first+second+225);assert.ok(sess().enemies[1].looted);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  await gm.evaluate(()=>{window.alert=()=>{};lootCorpse('gmloot');lootCorpse('gmloot');});
  await S.until('gm loot once',()=>sess().enemies[2].looted&&gold('p1')+gold('p2')===first+second+300);
  await S.wait(800);assert.equal(gold('p1')+gold('p2'),first+second+300);assert.ok(sess().enemies[2].looted);
  console.log('PASS container and corpse durable before response, two players race, living target forbidden, GM double click');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
