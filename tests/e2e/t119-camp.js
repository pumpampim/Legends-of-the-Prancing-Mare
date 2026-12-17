const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
  const { gm, players, code, H } = await S.setupSession({players:['p1','p2'].map(uid => ({uid,name:uid,race:'nord',sign:'warrior',stats:{}}))});
  const [p, other] = players;
  const session = () => H.store['sessions/'+code].doc;
  const sheet = id => H.store['characters/'+id].doc;
  const effects = [{fromFood:true,fromAlchemy:true},{fromItem:true,fromFood:true,turnsRemaining:1},
    {fromItem:true},{fromAlchemy:true},{statusFlag:'mute'}].map((e,i) =>
    ({id:String(i), name:'Одинаковое имя',effectName:'Сила',turnsRemaining:5,value:9,...e}));
  try {
    for (const page of players) await page.evaluate(() => finishCreation());
    await S.until('созданы',()=>['p1','p2'].every(id=>sheet(id).creationState.done));
    const set = async (page,rest) => page.evaluate(([effects,rest])=>{
      activeTimedEffects=effects;
      if (rest) window[rest]();
      saveLocalStorage(true);
      return activeTimedEffects.map(e=>[e.id,e.turnsRemaining,e.value]);
    },[effects,rest]);
    assert.deepEqual(await set(p,'shortRest'),[['0',2,9],['4',5,9]]);
    assert.deepEqual(await set(p,'nextDay'),[['4',5,9]]);
    await S.until('день',()=>session().gameDayCounter===1 && sheet('p1').gameDayNum===11);
    for (const page of players) await set(page);
    await S.until('эффекты',()=>['p1','p2'].every(id=>sheet(id).activeTimedEffects.length===5));
    const camp = async safe => {
      await gm.evaluate(([code,safe])=>firebase.firestore().collection('sessions').doc(code).update({
        campState:{active:true,isMagicallySafe:safe},clockMinute:1430,timePeriod:'Ночь'
      }),[code,safe]);
      await p.waitForFunction(()=>CloudSync.getSessionData().campState?.active);
    };
    await camp(false);
    await gm.evaluate(async()=>{ const rnd=Math.random; Math.random=()=>0; try{await resolveCampNight();} finally{Math.random=rnd;} });
    await S.until('засада',()=>!session().campState.active);
    assert.equal(session().gameDayCounter,1);
    assert.equal(sheet('p1').gameDayNum,11);
    assert.equal(sheet('p2').activeTimedEffects.length,5);
    await camp(true);
    H.sleep(other);
    await gm.evaluate(()=>Promise.all([resolveCampNight(),resolveCampNight()]));
    H.wake(other);
    await S.until('ночь',()=>session().gameDayCounter===2);
    assert.equal(session().clockMinute,1430);
    assert.equal(session().combatLog.filter(e=>e.text.includes('Ночь прошла спокойно')).length,1);
    for (const [i,page] of players.entries()) {
      const expected = 12-i;
      const check = () => page.waitForFunction(day=>CloudSync.isDataReady() && gameDayNum===day
        && activeTimedEffects.filter(e=>e.effectName==='Полноценный отдых').length===1,expected);
      await check();
      await page.reload();
      await check();
      assert.equal(sheet('p'+(i+1)).gameDayNum,expected);
      assert.deepEqual(await page.evaluate(()=>activeTimedEffects.map(e=>e.effectName)),['Сила','Полноценный отдых']);
    }
    await gm.reload();
    await gm.waitForFunction(()=>document.getElementById('gm-party-list').textContent.includes('p1'));
    await gm.evaluate(()=>resolveCampNight());
    assert.equal(session().gameDayCounter,2);
    assert.deepEqual(H.issues,[]);
    console.log('OK лагерь и отдых');
  } finally { await H.close(); }
})();
