const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'А',race:'nord',sign:'warrior'},{uid:'p2',name:'Б',race:'nord',sign:'warrior'}]});
 const sheet=u=>H.store['characters/'+u].doc,read=()=>H.store['sessions/'+code].doc;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({gameDayCounter:0,clockMinute:1430,timePeriod:'Ночь',partyDateAnchor:{counter:0,year:201,month:11,date:30}}),code);
  await S.until('shared initial date',()=>['p1','p2'].every(u=>sheet(u).worldCalendar?.counter===0&&Number(sheet(u).gameDayNum)===30&&Number(sheet(u).gameMonth)===11));
  for(const p of [p1,p2])await p.evaluate(()=>{
   activeTimedEffects=[{id:'day-end',name:'Крик',effectName:'Крик',untilDayEnd:true,turnsRemaining:100},{id:'food',name:'Еда',effectName:'Еда',fromFood:true,turnsRemaining:50}];
   shortRestsUsed=2;scrollWisdomSpent=1;mageSignFreeUsed=true;godDay={light:2,heavy:1};powersUsedToday={test:true};lastMealDay=mealDayKey();daysWithoutFood=4;
   addToInventory('calendar-charge','Календарный тест',1,1,'Прочее','',{chargeDaysLeft:3});updateAll();document.getElementById('cur-hp').value=20;document.getElementById('cur-mp').value=10;saveLocalStorage(true);
  });
  await S.until('daily fixture',()=>['p1','p2'].every(u=>sheet(u).activeTimedEffects?.length===2&&sheet(u).mageSignFreeUsed&&Number(sheet(u).vitals[1])===10));
  const b=await H.openPage('index.html',{uid:'p1',email:'p1@x',displayName:'А'},{tag:'second-calendar-tab'});
  await b.waitForFunction(()=>CloudSync.isDataReady());
  await b.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);
  await b.waitForFunction(()=>CloudSync.getSessionData()?.worldMode==='individual');
  H.sleep(p2);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({gameDayCounter:2,clockMinute:10,timePeriod:'Ночь'}),code);
  await S.until('first shared advance',()=>sheet('p1').worldCalendar?.counter===2&&Number(sheet('p1').gameYear)===202&&Number(sheet('p1').gameDayNum)===2);
  H.wake(p2);await p2.reload();
  await S.until('offline catchup',()=>sheet('p2').worldCalendar?.counter===2&&Number(sheet('p2').gameYear)===202&&Number(sheet('p2').gameDayNum)===2);
  const proof=u=>{const s=sheet(u);return {v:s.vitals.slice(0,2).map(Number),effects:s.activeTimedEffects.map(e=>e.id),used:s.shortRestsUsed,scroll:s.scrollWisdomSpent,mage:s.mageSignFreeUsed,food:s.daysWithoutFood,power:s.powersUsedToday,charge:s.inventory.find(i=>i.itemId==='calendar-charge')?.chargeDaysLeft,date:[s.gameYear,s.gameMonth,s.gameDayNum].map(Number)};};
  for(const u of ['p1','p2'])assert.deepEqual(proof(u),{v:[20,10],effects:['food'],used:2,scroll:1,mage:false,food:1,power:{},charge:1,date:[202,0,2]});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({combatLog:firebase.firestore.FieldValue.arrayUnion({text:'Проверка',author:'Мастер',ts:Date.now()})}),code);
  await p1.reload();await p1.waitForFunction(()=>CloudSync.isDataReady()&&gameDayNum===2&&gameYear===202);
  assert.equal(proof('p1').charge,1);assert.equal(proof('p1').food,1);assert.equal(read().gameDayCounter,2);assert.deepEqual(H.issues,[]);
  console.log('PASS shared date, year rollover, 2 days no rest, food persists/dated effect expires, item charges and hunger once, second tab and offline reload');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
