const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{const {gm,players:[p,k],code,H}=await S.setupSession({players:[{uid:'p1',name:'Астрид',race:'nord'},{uid:'p2',name:'Бьорн',race:'nord'}]});const d=()=>H.store['sessions/'+code].doc;
try{
 for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='demo-whiterun';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
 await S.until('grid',()=>d().sceneControl?.enabled&&d().grid);
 await gm.evaluate(async code=>{const ref=firebase.firestore().doc('sessions/'+code),data=(await ref.get()).data();await ref.update({grid:{...data.grid,tokens:{p_p1:{kind:'p',ref:'p1',x:15,y:22,size:1},p_p2:{kind:'p',ref:'p2',x:14,y:22,size:1}}}});return GmGrid.setSceneActor('p1');},code);
 await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove&&CloudSync.sceneSnapshot().tokens.length===2);
 await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 await S.wait(1200);
 const target=f.locator('[data-cell="15_21"]');await target.dispatchEvent('pointerover',{pointerType:'mouse'});
 await f.locator('#scene-route .route-path').waitFor({state:'attached'});
 const before=await f.locator('#scene-map').evaluate(n=>{window.qaCell=n.querySelector('[data-cell="15_21"]');window.qaRoute=n.querySelector('#scene-route .route-path');window.qaMut=0;window.qaMapObserver=new MutationObserver(r=>window.qaMut+=r.length);window.qaMapObserver.observe(n,{subtree:true,attributes:true,childList:true});return n.querySelector('#scene-route').innerHTML;});
 // Existing journal update is delivered but shouldn't clear a movement preview.
 await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:'Мастер',text:'Проверка карты без изменения позиции'})}),code);
 await p.waitForFunction(()=>CloudSync.getSessionData()?.combatLog?.some(m=>m.text==='Проверка карты без изменения позиции'));await S.wait(1300);
 const result=await f.locator('#scene-map').evaluate(n=>({sameCell:window.qaCell===n.querySelector('[data-cell="15_21"]'),sameRoute:window.qaRoute===n.querySelector('#scene-route .route-path'),route:n.querySelector('#scene-route').innerHTML,mutations:window.qaMut}));
 assert.equal(result.sameCell,true);assert.equal(result.sameRoute,true);assert.equal(result.route,before);assert.ok(result.mutations<10,JSON.stringify(result));
 await f.locator('#scene-minimap').evaluate(n=>{window.qaMiniBackground=n.firstElementChild;window.qaMiniMarker=n.querySelector('circle');window.qaMoveMut=0;window.qaMoveObserver=new MutationObserver(r=>window.qaMoveMut+=r.length);window.qaMoveObserver.observe(document.querySelector('#scene-map'),{subtree:true,attributes:true,childList:true});});
 await target.evaluate(e=>e.click());await f.locator('.cell.current[data-cell="15_21"]').waitFor();await S.until('committed step',()=>d().grid.tokens.p_p1.y===21);
 const moved=await f.locator('#scene-minimap').evaluate(n=>({sameTerrain:n.firstElementChild===window.qaMiniBackground,sameMarker:n.querySelector('circle')===window.qaMiniMarker,mutations:window.qaMoveMut}));
 assert.equal(moved.sameTerrain,true);assert.equal(moved.sameMarker,true);assert.ok(moved.mutations<1000,JSON.stringify(moved));
 await f.locator('[data-cell="15_20"]').dispatchEvent('pointerover',{pointerType:'mouse'});await f.locator('#scene-route .route-path').waitFor({state:'attached'});
 await gm.evaluate(()=>GmGrid.setSceneActor('p2'));await f.locator('#scene-route .route-path').waitFor({state:'detached'});await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove===false);
 await f.locator('[data-action=social]').click();await f.getByRole('button',{name:'Журнал',exact:true}).click();await f.getByText('Проверка карты без изменения позиции',{exact:true}).waitFor();
 assert.deepEqual(H.issues,[]);console.log('PASS journal update retains route, real move retains map terrain and marker, turn change clears route, low DOM churn');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
