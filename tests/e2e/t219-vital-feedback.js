const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{const {gm,players:[p],H,code}=await S.setupSession();const read=()=>H.store['sessions/'+code].doc;
try{
 await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});await S.until('здоров',()=>read().participants.p1.curHp>0);
 await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='demo-whiterun';return GmGrid.enableScene()});await S.until('сцена включилась',()=>read().sceneControl?.enabled);
 await gm.evaluate(()=>GmGrid._place('p_p1',15,22));await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
 await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const old=structuredClone(read().grid.tokens.p_p1);const hp=read().participants.p1.curHp,mp=read().participants.p1.curMp;
 assert.equal(await f.locator('.vital-float').count(),0);
 await gm.evaluate(([code,hp,mp])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.curHp':hp-12,'participants.p1.curMp':mp-5}),[code,hp,mp]);
 await f.locator('.vital-float.loss').waitFor();assert.equal(await f.locator('.vital-float.loss').textContent(),'−12 ХП');assert.equal(await f.locator('.vital-float.mana').textContent(),'−5 МП');
 await p.screenshot({path:path.join(__dirname,'out','window33-vitals.png')});
 await f.locator('.vital-float').first().waitFor({state:'detached'});
 assert.deepEqual(read().grid.tokens.p_p1,old);
 await p.emulateMedia({reducedMotion:'reduce'});await gm.evaluate(([code,hp])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.curHp':hp-4}),[code,hp]);
 await f.locator('.vital-float.gain').waitFor();assert.equal(await f.locator('.vital-float.gain').textContent(),'+8 ХП');assert.equal(await f.locator('.vital-float.gain').evaluate(a=>getComputedStyle(a).animationName),'none');
 assert.deepEqual(read().grid.tokens.p_p1,old);assert.deepEqual(H.issues,[]);
 console.log('PASS confirmed HP and mana changes, no fabricated combat source, no position write, reduced motion');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
