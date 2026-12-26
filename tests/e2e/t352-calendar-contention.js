const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'А'},{uid:'p2',name:'Б'}]});
 const sheet=u=>H.store['characters/'+u].doc;
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({gameDayCounter:0,clockMinute:1430,timePeriod:'Ночь',partyDateAnchor:{counter:0,year:201,month:11,date:30}}),code);
  await S.until('calendar initialized',()=>['p1','p2'].every(u=>sheet(u).worldCalendar?.counter===0&&Number(sheet(u).gameDayNum)===30&&Number(sheet(u).gameMonth)===11&&JSON.parse(sheet(u).worldCalendar.anchorSig||'null')?.date===30));
  await p.evaluate(()=>{const db=firebase.firestore(),original=db.runTransaction.bind(db);window.calendarContention=0;db.runTransaction=fn=>{if(fn.toString().includes('MareCalendar.plan')&&window.calendarContention<1){window.calendarContention++;return Promise.reject(new Error('transaction contention'));}return original(fn);};});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({gameDayCounter:1,clockMinute:5,timePeriod:'Ночь'}),code);
  await S.until('calendar caught up without another master event',()=>['p1','p2'].every(u=>sheet(u).worldCalendar?.counter===1&&Number(sheet(u).gameDayNum)===1&&Number(sheet(u).gameYear)===202));
  assert.equal(await p.evaluate(()=>calendarContention),1);assert.deepEqual(H.issues,[]);
  console.log('PASS exhausted calendar transaction retries recover by fresh read, two heroes, year rollover, no repeated day');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
