const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'А'},{uid:'p2',name:'Б'}]});const sheet=u=>H.store['characters/'+u].doc;
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({gameDayCounter:0,clockMinute:1430,timePeriod:'Ночь',partyDateAnchor:{counter:0,year:201,month:11,date:30}}),code);
  await S.until('calendar initialized with explicit anchor',()=>['p1','p2'].every(u=>sheet(u).worldCalendar?.counter===0&&Number(sheet(u).gameDayNum)===30&&Number(sheet(u).gameMonth)===11&&JSON.parse(sheet(u).worldCalendar.anchorSig||'null')?.date===30));
  await p.evaluate(()=>{const db=firebase.firestore(),base=db.runTransaction.bind(db);window.calendarHold=true;window.calendarFirstCommitted=false;db.runTransaction=async fn=>{if(fn.toString().includes('MareCalendar.plan')&&window.calendarHold){window.calendarHold=false;const result=await base(fn);window.calendarFirstCommitted=true;await new Promise(r=>window.calendarRelease=r);return result;}return base(fn);};});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({gameDayCounter:1,clockMinute:5,timePeriod:'Ночь'}),code);
  await p.waitForFunction(()=>window.calendarFirstCommitted===true);assert.equal(sheet('p1').worldCalendar.counter,1);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({gameDayCounter:2,clockMinute:5,timePeriod:'Ночь'}),code);
  await p.waitForFunction(()=>CloudSync.getSessionData()?.gameDayCounter===2);await S.until('second player already synchronized',()=>sheet('p2').worldCalendar?.counter===2);assert.equal(sheet('p1').worldCalendar.counter,1);
  const hungerBefore=Number(sheet('p1').daysWithoutFood)||0;await p.evaluate(()=>calendarRelease());
  await S.until('queued newest day without another master event',()=>sheet('p1').worldCalendar?.counter===2&&Number(sheet('p1').gameDayNum)===2&&Number(sheet('p1').gameYear)===202);assert.equal(Number(sheet('p1').daysWithoutFood),hungerBefore+1);await p.reload();await p.waitForFunction(()=>CloudSync.isDataReady()&&gameDayNum===2&&gameYear===202);assert.equal(Number(sheet('p1').daysWithoutFood),hungerBefore+1);assert.deepEqual(H.issues,[]);
  console.log('PASS newer calendar snapshot queued during delayed acknowledgement, exact fresh date and hunger, no extra master event, reload');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
