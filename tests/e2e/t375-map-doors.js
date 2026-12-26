const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],code,H}=await S.setupSession({players:[{uid:'p1',name:'Вор',race:'nord'},{uid:'p2',name:'Спутник',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc,picks=()=>(sheet().inventory||[]).filter(i=>i.name==='Отмычка').reduce((n,i)=>n+(Number(i.count)||0),0);
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);window.stForceSave();});
  await p.evaluate(()=>{addToInventory('Отмычка','Отмычка',2,.1,'Походное снаряжение');updateAll();saveLocalStorage(true);window.stForceSave();});await S.until('picks',()=>picks()===2);
  const template=await gm.evaluate(()=>MareDungeonMaps.list.find(x=>x.name==='Ветреный пик'));const dungeon={presetId:template.id.slice('dungeon-'.length),name:template.name,openedAt:12345,lootTaken:[],items:[]};
  await gm.evaluate(([code,dg])=>firebase.firestore().doc('sessions/'+code).update({currentDungeon:dg}),[code,dungeon]);await gm.evaluate(id=>{document.getElementById('gg-scene-template').value=id;return GmGrid.enableScene();},template.id);
  let target=await gm.evaluate(()=>{const d=GmBridge.code();return firebase.firestore().doc('sessions/'+d).get().then(doc=>{const p=doc.data(),g=p.grid,G=GridCore;for(const door of MareMapContainers.doorView(p)){if(door.opened)continue;const near=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},door)===5&&G.losFigures(g,{x,y},door))near.push({x,y});if(near.length>=2)return {...door,near};}return null;});});
  if(!target){const q=await gm.evaluate(()=>{return firebase.firestore().doc('sessions/'+GmBridge.code()).get().then(doc=>{const g=doc.data().grid,G=GridCore;for(let y=1;y<g.h-1;y++)for(let x=1;x<g.w-1;x++){if(!G.passable(g,x,y)||g.cells[G.key(x,y)])continue;const near=[{x:x-1,y},{x:x+1,y},{x,y:y-1},{x,y:y+1}].filter(p=>G.passable(g,p.x,p.y));if(near.length>=2)return {x,y,near};}return null;});});assert(q);await gm.evaluate(q=>GmGrid._paint(q.x,q.y,'door'),q);const key=q.x+'_'+q.y;await S.until('master placed physical door',()=>party().grid.cells[key]==='door');target={id:'door:'+key,k:key,...q};}
  assert(target,'Dungeon needs a real door');
  await gm.evaluate(q=>GmGrid._place('p_p1',q.x,q.y),target.near[0]);await p.waitForFunction(id=>CloudSync.sceneSnapshot()?.doors.some(d=>d.id===id&&d.inRange),target.id);
  await gm.evaluate(q=>GmGrid._place('p_p2',q.x,q.y),target.near[1]);await k.waitForFunction(id=>CloudSync.sceneSnapshot()?.doors.some(d=>d.id===id&&d.inRange),target.id);
  const sel=gm.locator('[data-door-lock="'+target.id+'"]');await sel.evaluate(el=>{el.value='0';el.dispatchEvent(new Event('change'));});
  await S.until('locked door',()=>party().grid.doorLocks?.doors[target.k]?.locked);
  await p.waitForFunction(id=>CloudSync.sceneSnapshot()?.doors.find(d=>d.id===id)?.locked,target.id);
  const cmd=await p.evaluate(id=>{const v=CloudSync.sceneSnapshot();return {sessionKey:v.sessionKey,id:v.id,rev:v.rev,containerId:id,open:true};},target.id);
  await assert.rejects(p.evaluate(c=>CloudSync.actMapDoor(c),cmd),/заперта/);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame'),btn=f.locator('[data-map-door="'+target.id+'"]');await btn.waitFor();assert.match(await btn.textContent(),/Взломать/);
  await btn.click();await p.locator('#skill-challenge').waitFor();await p.evaluate(()=>Math.random=()=>.99);await p.locator('#skill-challenge-plain').click();
  await S.until('opened shared door',()=>party().grid.cells[target.k]==='openDoor'&&party().grid.doorLocks.doors[target.k].locked===false);assert.equal(picks(),2);assert.equal(sheet().skillProgress._practice.c.Взлом,1);
  await k.waitForFunction(id=>CloudSync.sceneSnapshot()?.doors.some(d=>d.id===id&&d.opened&&!d.locked),target.id);
  await btn.filter({hasText:'Закрыть'}).waitFor();await btn.click();await S.until('closed unlocked door',()=>party().grid.cells[target.k]==='door');assert.equal(party().grid.doorLocks.doors[target.k].locked,false);
  await btn.filter({hasText:'Открыть'}).waitFor();await btn.click();await S.until('opened again',()=>party().grid.cells[target.k]==='openDoor');assert.equal(party().currentDungeon.lockAttempts.length,1);
  await gm.evaluate(q=>GmGrid._place('p_p2',q.x,q.y),target);await S.until('other player in doorway',()=>party().grid.tokens.p_p2.x===target.x&&party().grid.tokens.p_p2.y===target.y);
  await assert.rejects(p.evaluate(c=>CloudSync.actMapDoor({...c,open:false}),cmd),/фигуре/);assert.equal(party().grid.cells[target.k],'openDoor');
  await p.reload();await p.waitForFunction(id=>CloudSync.sceneSnapshot()?.doors.some(d=>d.id===id&&d.opened&&!d.locked),target.id);
  assert.deepEqual(H.issues,[]);console.log('PASS real dungeon door, master lock, hybrid shared unlock, open/close with collision guard, shared state and reload');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
