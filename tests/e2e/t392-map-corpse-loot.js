const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{const {gm,players:[p,k],code,H}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Астрид',race:'nord'},{uid:'p2',name:'Бьорн',race:'nord'}]});const party=()=>H.store['sessions/'+code].doc;
try{
 for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);window.stForceSave();});
 const enemies=[{id:'far-body',name:'Бандит',curHp:0,maxHp:12,corpseLoot:{gold:13,items:[]}}];
 await gm.evaluate(async ([code,enemies])=>{await firebase.firestore().doc('sessions/'+code).update({enemies});document.getElementById('gg-scene-template').value='demo-courtyard';document.getElementById('gg-fog').checked=false;await GmGrid.enableScene();},[code,enemies]);
 await S.until('grid',()=>party().sceneControl?.enabled&&party().grid);
 const place=async (px,py,kx,ky)=>{await gm.evaluate(async ([code,px,py,kx,ky])=>{const r=firebase.firestore().doc('sessions/'+code),d=(await r.get()).data();await r.update({grid:{...d.grid,cells:{},tokens:{p_p1:{kind:'p',ref:'p1',x:px,y:py,size:1},p_p2:{kind:'p',ref:'p2',x:kx,y:ky,size:1},'e_far-body':{kind:'e',ref:'far-body',x:3,y:9,size:1}}}});},[code,px,py,kx,ky]);await p.waitForFunction(([x,y])=>CloudSync.sceneSnapshot()?.pos?.x===x&&CloudSync.sceneSnapshot()?.pos?.y===y,[px,py]);};
 await place(3,3,4,8);const before=H.store['characters/p1'].doc.gold;
 await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current[data-cell="3_3"]').waitFor();assert.equal(await f.locator('[data-loot-corpse]').count(),0);await assert.rejects(p.evaluate(()=>CloudSync.lootCorpseForSelf('far-body')),/5 фт/);assert.equal(H.store['characters/p1'].doc.gold,before);
 await place(3,8,4,8);await f.locator('[data-loot-corpse="far-body"]').waitFor();await f.locator('[data-loot-corpse="far-body"]').click();await S.until('body claimed',()=>party().enemies[0].looted&&H.store['characters/p1'].doc.gold===before+13);await f.locator('[data-loot-corpse]').waitFor({state:'detached'});await assert.rejects(k.evaluate(()=>CloudSync.lootCorpseForSelf('far-body')),/обыскан/);await p.reload();await p.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.enemies[0]?.looted);assert.equal(H.store['characters/p1'].doc.gold,before+13);
 assert.deepEqual(H.issues,[]);console.log('PASS individual real scene, far corpse blocked, close loot button, exactly once, other player refused, reload');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
