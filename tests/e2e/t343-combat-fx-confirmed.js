const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{const {gm,players:[p,k],H,code}=await S.setupSession({players:[{uid:'p1',name:'Астрид',race:'nord'},{uid:'p2',name:'Друг',race:'nord'}]});const db=()=>H.store['sessions/'+code].doc;
try{
 for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 await p.setViewportSize({width:1440,height:900});await k.setViewportSize({width:390,height:844});await k.emulateMedia({reducedMotion:'reduce'});
 await gm.evaluate(async code=>{await firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'fx-foe',name:'Бандит',curHp:100,maxHp:100,speed:30,dmg:10,curMp:0,maxMp:0},{id:'fx-hidden',name:'Волк',curHp:100,maxHp:100,speed:30,dmg:10,curMp:0,maxMp:0}]});document.getElementById('gg-scene-template').value='demo-whiterun';document.getElementById('gg-fog').checked=false;await GmGrid.enableScene();},code);
 await S.until('grid active',()=>db().sceneControl?.enabled&&db().grid);
 await gm.evaluate(async code=>{const ref=firebase.firestore().doc('sessions/'+code),d=(await ref.get()).data();await ref.update({grid:{...d.grid,tokens:{p_p1:{kind:'p',ref:'p1',x:15,y:22,size:1},p_p2:{kind:'p',ref:'p2',x:14,y:22,size:1},'e_fx-foe':{kind:'e',ref:'fx-foe',x:15,y:21,size:1},'e_fx-hidden':{kind:'e',ref:'fx-hidden',x:2,y:2,size:1}}}});await GmGrid.setSceneActor('p1');},code);
 for(const a of [p,k]){await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.tokens.length===4);await a.locator('#scene-entry').click();await a.frameLocator('#scene-frame').locator('.cell.current').waitFor();}
 const f=p.frameLocator('#scene-frame'),f2=k.frameLocator('#scene-frame');assert.equal(await f.locator('[data-combat-fx]').count(),0);
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('fx-foe',20,'Астрид','Пламя: тест подтверждённого урона','fire',0));
 await S.until('damage',()=>db().enemies[0].curHp===80);
 for(const r of [f,f2])await r.locator('[data-combat-fx=fire]').waitFor({state:'attached'});
 assert.equal(await f.locator('[data-combat-fx=fire] [data-fx-label]').getAttribute('data-fx-label'),'−20');
 assert.equal(await f2.locator('[data-combat-fx=fire]').evaluate(e=>getComputedStyle(e).animationName),'none');
 await p.screenshot({path:path.join(__dirname,'out','combat-fx-fire.png')});
 await f.locator('[data-combat-fx=fire]').waitFor({state:'detached'});
 // No animation replay on a repeated sync or after reload.
 await p.evaluate(()=>window.dispatchEvent(new Event('mare-scene-state-changed')));assert.equal(await f.locator('[data-combat-fx]').count(),0);
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('fx-foe',11,'Астрид','Удар луком','physical',0,null,{fxWeapon:'ranged'}));
 await f.locator('[data-combat-fx=ranged]').waitFor({state:'attached'});assert.equal(db().enemies[0].curHp,69);
 await p.evaluate(()=>CloudSync.postCombatLog('Промах','Астрид','fx-foe'));await f.locator('[data-combat-fx=miss]').waitFor({state:'attached'});assert.equal(db().enemies[0].curHp,69);
 // A closed scene should baseline again, not animate attacks from while it was closed.
 await p.evaluate(()=>document.getElementById('scene-shell').close());
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('fx-foe',4,'Астрид','Удар холодом','frost',0));
 await S.until('offscreen damage',()=>db().enemies[0].curHp===65);
 await p.locator('#scene-entry').click();await f.locator('.cell.current').waitFor();assert.equal(await f.locator('[data-combat-fx=frost]').count(),0);
 await k.evaluate(()=>{document.getElementById('cur-hp').value=25;updateAll();saveLocalStorage(true);});await S.until('ally hurt',()=>db().participants.p2.curHp===25);
 await p.evaluate(()=>CloudSync.pushEffectToPlayer('p2',{id:'fx-heal-test',instant:true,effectName:'Лечение',hp:12}));
 await S.until('ally healed',()=>db().participants.p2.curHp===37);await f.locator('[data-combat-fx=heal]').waitFor({state:'attached'});
 assert.equal(await f.locator('[data-combat-fx=heal] [data-fx-label]').getAttribute('data-fx-label'),'+12');
 // Move the second enemy into the real chain range, then use the existing chain transaction.
 await gm.evaluate(async code=>{const ref=firebase.firestore().doc('sessions/'+code);await ref.update({'grid.tokens.e_fx-hidden.x':16,'grid.tokens.e_fx-hidden.y':21});},code);
 await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.tokens.some(t=>t.key==='e_fx-hidden'&&t.x===16));
 const chain=await p.evaluate(()=>CloudSync.applyChainLightning('fx-foe',7,0,'Астрид','Цепь',0));assert.equal(chain.chainHits,2);
 await f.locator('[data-combat-fx=shock]').first().waitFor({state:'attached'});assert.equal(await f.locator('[data-combat-fx=shock]').count(),2);
 await p.reload();await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.tokens.length===4);await p.locator('#scene-entry').click();await f.locator('.cell.current').waitFor();assert.equal(await f.locator('[data-combat-fx]').count(),0);
 // Projection is conservative even for a newly received hidden event.
 const proof=await gm.evaluate(async code=>{const d=(await firebase.firestore().doc('sessions/'+code).get()).data();d.sceneControl.fog=true;d.sceneControl.visionFt=15;d.grid.tokens['e_fx-hidden'].x=2;d.grid.tokens['e_fx-hidden'].y=2;const z=MareCombatFX.record(d,'p_p1','e_fx-hidden','shock',10);d.combatLog=[{fx:z}];const v=MareSceneSession.status(d,'p1');return {events:v.combatFx.events,tokens:v.tokens.map(t=>t.key),cursor:v.combatFx.count};},code);
 assert.deepEqual(proof.events,[]);assert.ok(!proof.tokens.includes('e_fx-hidden'));assert.equal(proof.cursor,1);
 assert.deepEqual(H.issues,[]);console.log('PASS confirmed fire/ranged/miss, real ally healing, multi-target chain, two clients, no replay, hidden target excluded, reduced motion');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
