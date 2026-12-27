const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
const person=(uid,name)=>({uid,name,race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:12,wis:12,cha:10}});
(async()=>{const {gm,players:[p,k],code,H}=await S.setupSession({players:[person('p1','Взломщик'),person('p2','Спутник')]});const read=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc,picks=u=>(sheet(u).inventory||[]).filter(i=>i.name==='Отмычка').reduce((n,i)=>n+(Number(i.count)||0),0);
try{
 for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);window.stForceSave();});
 for(const a of [p,k]){await a.locator('#st-save-badge.st-save-saved').waitFor({state:'attached'});await a.evaluate(()=>{addToInventory('Отмычка','Отмычка',3,.1,'Походное снаряжение');updateAll();saveLocalStorage(true);window.stForceSave();});}
 await S.until('picks saved',()=>picks('p1')===3&&picks('p2')===3);
 const template=await gm.evaluate(()=>{const t=MareDungeonMaps.list.find(x=>x.name==='Ветреный пик');return MareDungeonMaps.get(t.id);});
 const dg={presetId:template.id.slice('dungeon-'.length),name:template.name,openedAt:45555,lootTaken:[],items:[{id:'locked',label:'Сундук (Эксперт)',gold:18,items:[{name:'Хлеб',qty:1,category:'Готовые продукты',weight:.5}]},{id:'open',label:'Обычный ящик',gold:1,items:[]}]};
 await gm.evaluate(([code,dg])=>firebase.firestore().doc('sessions/'+code).update({currentDungeon:dg}),[code,dg]);
 await gm.evaluate(id=>{document.getElementById('gg-scene-template').value=id;return GmGrid.enableScene();},template.id);
 await S.until('container positions',()=>read().grid?.mapContainers?.positions.length===2);
 const spot=read().grid.mapContainers.positions.find(x=>x.id==='locked'),positions=await gm.evaluate(([grid,spot])=>{const out=[];for(let y=0;y<grid.h;y++)for(let x=0;x<grid.w;x++)if(GridCore.passable(grid,x,y)&&GridCore.feet({x,y},spot)<=5&&GridCore.losFigures(grid,{x,y},spot))out.push({x,y});return out;},[read().grid,spot]);assert(positions.length>=2);
 await gm.evaluate(q=>GmGrid._place('p_p1',q.x,q.y),positions[0]);await S.until('p1 near',()=>read().grid.tokens.p_p1);
 await gm.evaluate(q=>GmGrid._place('p_p2',q.x,q.y),positions[1]);await S.until('p2 near',()=>read().grid.tokens.p_p2);
 for(const a of [p,k])await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.containers.some(c=>c.id==='locked'&&c.inRange&&c.locked));
 assert.equal(await p.evaluate(()=>CloudSync.sceneSnapshot().containers.find(c=>c.id==='open').locked),undefined);
 await gm.locator('[data-container-lock=open]').evaluate(e=>{e.value='0';e.dispatchEvent(new Event('change'));});await S.until('master set lock',()=>read().currentDungeon.items.find(c=>c.id==='open').lockTier===0);
 await gm.locator('[data-container-unlock=open]').evaluate(b=>b.click());await S.until('master unlock',()=>read().currentDungeon.unlocked?.includes('open'));
 await assert.rejects(p.evaluate(()=>CloudSync.takeFromDungeon('locked')),/заперт/);
 await p.setViewportSize({width:1920,height:1080});const modal=p.locator('#skill-challenge');await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');const btn=f.locator('[data-loot-container=locked]');await btn.waitFor();assert.match(await btn.textContent(),/Взломать/);
 // Drive the real rendered dial with Playwright's virtual animation clock.
 // A busy Chromium runner may skip the narrow real-time interval entirely.
 await p.clock.install();
 // Failed actual d20, even perfect timing cannot make low roll into success.
 await btn.click();await modal.waitFor();assert.match(await modal.locator('.skill-challenge-target').textContent(),/Сундук/);assert.match(await modal.locator('.skill-challenge-readout').textContent(),/Отмычки3/);await p.screenshot({path:path.join(__dirname,'out','map-lock-minigame.png')});await p.evaluate(()=>Math.random=()=>0);
 const perfect=async()=>{
  const next=await p.evaluate(()=>Date.now()+5000);
  await p.clock.pauseAt(next);
  try{
   for(let i=0;i<270;i++){
    const grade=await p.evaluate(()=>Number(document.querySelector('#skill-challenge .skill-challenge-arena')?.dataset.grade));
    if(grade===2){await p.evaluate(()=>document.getElementById('skill-challenge-commit').click());return;}
    await p.clock.runFor(16);
   }
   assert.fail('Rendered map-lock dial never reached +2 in a full animation period');
  }finally{await p.clock.resume();}
 };
 await perfect();await S.until('failed receipt',()=>read().currentDungeon.lockAttempts?.length===1);assert.equal(picks('p1'),2);assert.equal(read().currentDungeon.lockAttempts[0].success,false);assert.equal(read().currentDungeon.lockAttempts[0].roll,1);assert.equal(read().currentDungeon.lockAttempts[0].precision,2);assert.equal(read().currentDungeon.unlocked?.includes('locked')||false,false);
 await btn.waitFor({state:'visible'});await p.waitForFunction(()=>!MareSkillChallenge.active());await f.locator('#scene-message').filter({hasText:'Отмычка сломалась'}).waitFor();
 // Open with ordinary rules plus the bounded two-point accuracy bonus.
 await p.evaluate(()=>{const orig=CloudSync.attemptMapLock.bind(CloudSync);CloudSync.attemptMapLock=(cmd,roll)=>{window.savedLockRequest=[cmd,roll];return orig(cmd,roll);};});
 await btn.click();await modal.waitFor();await p.evaluate(()=>Math.random=()=>.99);await perfect();
 await S.until('successful shared unlock',()=>read().currentDungeon.unlocked?.includes('locked'));assert.equal(read().currentDungeon.lockAttempts.length,2);assert.equal(picks('p1'),2);assert.equal(read().currentDungeon.lockAttempts[1].success,true);assert.equal(read().currentDungeon.lockAttempts[1].roll,20);assert.equal(read().currentDungeon.lockAttempts[1].precision,2);
 assert.equal(sheet('p1').skillProgress._practice.c['Взлом'],1);
 const receipt=read().currentDungeon.lockAttempts[1],before=JSON.stringify(sheet('p1').skillProgress);
 const retry=await p.evaluate(()=>CloudSync.attemptMapLock(...window.savedLockRequest));assert.deepEqual(retry,receipt);assert.equal(read().currentDungeon.lockAttempts.length,2);assert.equal(JSON.stringify(sheet('p1').skillProgress),before);
 await k.waitForFunction(()=>CloudSync.sceneSnapshot()?.containers.some(c=>c.id==='locked'&&c.inRange&&c.locked===false));
 await f.locator('[data-loot-container=locked][data-locked=false]').waitFor();await p.reload();await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.containers.some(c=>c.id==='locked'&&!c.locked));
 // Existing atomic loot rule still wins once, even two players search simultaneously.
 const results=await Promise.allSettled([p.evaluate(()=>CloudSync.takeFromDungeon('locked')),k.evaluate(()=>CloudSync.takeFromDungeon('locked'))]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.deepEqual(read().currentDungeon.lootTaken,['locked']);assert.equal(picks('p1'),2);assert.equal(picks('p2'),3);
 assert.deepEqual(H.issues,[]);console.log('PASS real shared map lock, no loot before unlock, one pick on failure, hybrid d20, one XP/receipt, shared unlock and atomic loot after reload');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
