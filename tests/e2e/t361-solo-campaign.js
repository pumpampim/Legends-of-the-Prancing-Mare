const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
(async()=>{
 const server=http.createServer((req,res)=>{const rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\//,''),file=path.resolve(root,rel);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);res.end();return;}const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg'};res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.MARE_CHROMIUM_PATH,args:['--no-sandbox']});
 try{
  const c=await browser.newContext({viewport:{width:1440,height:1000}}),external=[],errors=[];
  await c.route('**/*',route=>{if(route.request().url().startsWith(url+'/'))return route.continue();external.push(route.request().url());return route.abort();});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(String(e)));p.on('dialog',d=>d.accept());
  await p.goto(url+'/adventure.html');await p.evaluate(()=>{localStorage.setItem('ttrpg_gm_session_code','REALXX');localStorage.setItem('ttrpg_session_code','REALYY');localStorage.setItem('ordinary-sentinel','keep');});
  await p.locator('#solo-new').click();await p.locator('#solo-play').waitFor();
  const pl=p.frameLocator('#solo-player'),gm=p.frameLocator('#solo-master');await pl.locator('#char-name').waitFor({state:'attached'});await gm.locator('#gm-world-mode').waitFor({state:'attached'});
  await pl.locator('body').evaluate(()=>{if(!MareSoloActive)throw Error('Local bridge absent');document.getElementById('char-name').value='Локальный герой';finishCreation();updateAll();saveLocalStorage(true);});
  await p.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});
  const state=await p.evaluate(()=>{const g=document.getElementById('solo-master').contentWindow,pl=document.getElementById('solo-player').contentWindow;const code=g.GmBridge.code();return {code,master:g.firebase.auth().currentUser.uid,player:pl.firebase.auth().currentUser.uid,session:pl.CloudSync.getSessionData(),local:pl.localStorage.getItem('ordinary-sentinel'),ordinary:localStorage.getItem('ordinary-sentinel'),ordinaryCode:localStorage.getItem('ttrpg_gm_session_code'),id:localStorage.getItem('mare-solo-current-v1')};});
  assert.equal(state.master,'solo-master');assert.equal(state.player,'solo-player');assert.equal(state.session.participants['solo-player'].name,'Локальный герой');assert.equal(state.local,null);assert.equal(state.ordinary,'keep');assert.equal(state.ordinaryCode,'REALXX');
  await pl.locator('body').evaluate(()=>{addToInventory('solo-test-axe','Эбонитовый боевой топор',1,5,'Оружие','',{slot:'melee',weaponType:'onehand:топор',weaponDmg:23});equippedSlots.meleeWeapon=playerInventory.find(i=>i.name==='Эбонитовый боевой топор').itemId;document.getElementById('active-combat-weapon').value='melee';updateAll();saveLocalStorage(true);});
  await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.participants['solo-player']?.sceneActorProfile?.equipment?.some(i=>i.visualKind==='axe'));
  await p.locator('#solo-start-story').click();await p.locator('#solo-story').filter({hasText:'Следы у Оберега Ветров'}).waitFor();
  await p.locator('#solo-begin').click();await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.sceneSnapshot()?.canMove);
  console.log('scene',await pl.locator('body').evaluate(()=>({open:document.getElementById('scene-shell').open,src:document.getElementById('scene-frame').src,view:CloudSync.sceneSnapshot()?.templateId})));
  if(!await pl.locator('#scene-shell').evaluate(e=>e.open))await pl.locator('#scene-entry').click();
  const scene=pl.frameLocator('#scene-frame');await scene.getByRole('button',{name:'Выбрать противника: Злокрыс'}).waitFor();
  const battle=await p.evaluate(()=>{const pl=document.getElementById('solo-player').contentWindow,d=pl.CloudSync.getSessionData();return {e:d.enemies[0],phase:d.soloAdventure.phase,grid:d.grid,template:d.sceneControl.templateId,weather:d.currentWeather,clock:d.clockMinute};});
  assert.equal(battle.e.name,'Злокрыс');assert.equal(battle.e.maxHp,20);assert.equal(battle.e.weaponDmg,10);assert.equal(battle.phase,'combat');assert.equal(battle.weather,'cloudy');assert.equal(battle.clock,480);
  const dest=await pl.locator('body').evaluate(()=>{const d=CloudSync.getSessionData(),G=GridCore,from=G.tokenOf(d.grid,'p','solo-player'),target=G.tokenOf(d.grid,'e','solo-encounter-1');for(let y=target.y-1;y<=target.y+1;y++)for(let x=target.x-1;x<=target.x+1;x++){if(G.feet({x,y},target)!==5||!G.losFigures(d.grid,{x,y},target)||!G.passable(d.grid,x,y))continue;const n=G.pathFeet(d.grid,from,{x,y},(x,y)=>x===target.x&&y===target.y,30);if(Number.isFinite(n))return {x,y};}});
  assert(dest);
  await scene.locator('[data-cell="'+dest.x+'_'+dest.y+'"]').click();await p.waitForFunction(pos=>{const t=document.getElementById('solo-player').contentWindow.CloudSync.sceneSnapshot()?.pos;return t?.x===pos.x&&t?.y===pos.y;},dest);
  await scene.getByRole('button',{name:'Выбрать противника: Злокрыс'}).click();await scene.getByLabel('Боевое действие').selectOption('melee');await scene.locator('#scene-power-choice').check();
  await pl.locator('body').evaluate(()=>{window.realRollRandom=Math.random;let i=0;Math.random=()=>i++%2===0?.99:.01;});
  await scene.getByRole('button',{name:'Бросить кубы'}).click();await scene.locator('.look-combat-result').waitFor();
  await pl.locator('body').evaluate(()=>{Math.random=window.realRollRandom;});
  assert.match(await scene.locator('.look-combat-text').first().textContent(),/Попадание/);
  await scene.getByRole('button',{name:/показать урон/i}).click();await scene.getByRole('button',{name:'Применить урон к цели'}).click();
  await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.enemies[0]?.curHp<20);
  if(await pl.locator('body').evaluate(()=>CloudSync.getSessionData().enemies[0].curHp>0)){
   await p.locator('#solo-end-turn').click();await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.soloAdventure?.turn===1);
   await scene.getByRole('button',{name:'Выбрать противника: Злокрыс'}).click();await scene.getByLabel('Боевое действие').selectOption('melee');await scene.locator('#scene-power-choice').uncheck();
   await pl.locator('body').evaluate(()=>{let i=0;Math.random=()=>i++%2===0?.99:.01;});
   await scene.getByRole('button',{name:'Бросить кубы'}).click();await scene.locator('.look-combat-result').waitFor();await pl.locator('body').evaluate(()=>{Math.random=window.realRollRandom;});
   await scene.getByRole('button',{name:/показать урон/i}).click();await scene.getByRole('button',{name:'Применить урон к цели'}).click();
  }
  await p.waitForTimeout(800);console.log('after attack',await pl.locator('body').evaluate(()=>({hp:CloudSync.getSessionData().enemies[0].curHp,phase:CloudSync.getSessionData().soloAdventure.phase})),errors);
  await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.soloAdventure?.phase==='victory',{},{timeout:20000});
  await p.locator('#solo-story').filter({hasText:'сумку с припасами'}).waitFor();
  assert.equal(await pl.locator('body').evaluate(()=>CloudSync.sceneSnapshot().canMove),true);
  if(await scene.locator("#scene-look-close").isVisible())await scene.locator("#scene-look-close").click();
  await p.locator('#solo-corpse').click();
  await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.enemies[0].looted);
  const corpse=await pl.locator('body').evaluate(async()=>{try{await CloudSync.lootCorpseForSelf('solo-encounter-1');return false;}catch{return true;}});assert(corpse);
  await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.sceneSnapshot()?.containers?.some(c=>c.id==='solo-supplies'));
  const bag=await pl.locator('body').evaluate(()=>CloudSync.sceneSnapshot().containers.find(c=>c.id==='solo-supplies'));
  const pre=await pl.locator('body').evaluate(()=>playerInventory.filter(x=>['Хлеб','Красное яблоко','Хвост злокрыса'].includes(x.name)).map(x=>[x.name,x.count]));
  assert(pre.some(x=>x[0]==='Хвост злокрыса'&&x[1]===1));
  if(!bag.inRange){const reject=await pl.locator('body').evaluate(async()=>{try{await CloudSync.takeFromDungeon('solo-supplies');return false;}catch(e){return /5 фт/.test(e.message);}});assert(reject);
   for(let i=0;i<8;i++){
    const step=await pl.locator('body').evaluate(()=>{const d=CloudSync.getSessionData(),G=GridCore,v=CloudSync.sceneSnapshot(),from=v.pos,b=v.containers.find(x=>x.id==='solo-supplies');if(b.inRange)return 'ready';const reachable=Array.from(G.reachable(d.grid,from,null,v.left)).map(k=>{const [x,y]=k.split('_').map(Number);return{x,y,dist:G.feet({x,y},b),los:G.losFigures(d.grid,{x,y},b)};}).sort((a,b)=>a.dist-b.dist||Number(b.los)-Number(a.los));return reachable.find(x=>x.x!==from.x||x.y!==from.y)||null;});
    if(step==='ready')break;
    if(step){await scene.locator('[data-cell="'+step.x+'_'+step.y+'"]').click();await p.waitForFunction(pos=>{const t=document.getElementById('solo-player').contentWindow.CloudSync.sceneSnapshot()?.pos;return t?.x===pos.x&&t?.y===pos.y;},step);}
    if(await pl.locator('body').evaluate(()=>CloudSync.sceneSnapshot().containers.find(x=>x.id==='solo-supplies').inRange))break;
    await p.locator('#solo-end-turn').click();await p.waitForTimeout(600);
   }
  }
  await scene.locator('[data-loot-container="solo-supplies"]').click();
  await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.soloAdventure?.phase==='recovered');
  const after=await pl.locator('body').evaluate(()=>playerInventory.filter(x=>['Хлеб','Красное яблоко','Хвост злокрыса'].includes(x.name)).map(x=>[x.name,x.count]));
  for(const [name,qty] of [['Хлеб',2],['Красное яблоко',1]])assert.equal(after.find(x=>x[0]===name)?.[1],(pre.find(x=>x[0]===name)?.[1]||0)+qty);
  assert(await pl.locator('body').evaluate(async()=>{try{await CloudSync.takeFromDungeon('solo-supplies');return false;}catch{return true;}}));
  await p.locator('#solo-finish').click();await p.locator('#solo-story').filter({hasText:'Поручение выполнено'}).waitFor();
  const snap=()=>p.evaluate(()=>{const pl=document.getElementById('solo-player').contentWindow,d=pl.CloudSync.getSessionData();return {code:pl.stGetSessionCode(),hero:pl.document.getElementById('char-name').value,hp:pl.document.getElementById('cur-hp').value,gold:pl.document.getElementById('char-gold').value,inventory:pl.eval("playerInventory.map(it=>[it.itemId,it.count]).sort()"),phase:d.soloAdventure.phase,story:d.soloAdventure,history:d.soloHistory||[],now:pl.GameClock.now(d),day:d.gameDayCounter||0,tick:d.sessionTickCounter||0,scene:d.sceneControl,worldCalendar:d.partyDateAnchor};});
  const completed=await snap();assert.equal(completed.history.length,1);assert.equal(completed.history[0].phase,'completed');
  await p.locator('#solo-back').click();
  // Compatibility with original version-1 save that lacked a campaign history.
  await p.evaluate(()=>{const id=localStorage.getItem('mare-solo-current-v1'),key='mare-solo:'+id+':documents',data=JSON.parse(localStorage.getItem(key)),row=Object.values(data.records).find(r=>r.doc?.gmUid==='solo-master'&&r.doc?.soloAdventure);delete row.doc.soloHistory;delete row.doc.soloAdventure.sequence;delete row.doc.soloAdventure.supplyId;row.doc.soloAdventure.version=1;localStorage.setItem(key,JSON.stringify(data));});
  await p.locator('#solo-resume').click();await p.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});
  await p.locator('#solo-next-label').waitFor();assert.deepEqual(await p.locator('#solo-next-select option').evaluateAll(o=>o.map(x=>x.value)),['falkreath-hunter','falkreath-catacombs','whiterun-cold-echo','whiterun-cave-echo','solitude-salt-water']);
  await p.locator('#solo-next-select').selectOption('falkreath-hunter');await p.locator('#solo-next-story').click();await p.locator('#solo-story').filter({hasText:'Путь Данстар → Фолкрит'}).waitFor();
  const second=await snap();assert.equal(second.phase,'intro');assert.equal(second.history.length,1);assert.equal(second.story.sequence,2);assert.equal(second.now,completed.now);assert.equal(second.hero,completed.hero);assert.equal(second.code,completed.code);assert.deepEqual(second.inventory,completed.inventory);assert.equal(second.hp,completed.hp);assert.equal(second.gold,completed.gold);
  const route=await gm.locator('body').evaluate(()=>{const d=GmBridge.data(),H=HoldsMap;return Math.ceil(H.planRoute(H.NODES['Данстар'],H.NODES['Фолкрит'],d.mapCfg,d.mapSettle).days.foot*600);});
  // Reload in transit after the new map exists in memory but before the calendar update is durable.
  await pl.locator('body').evaluate(()=>{const db=firebase.firestore(),base=db.runTransaction.bind(db);db.runTransaction=fn=>fn.toString().includes('MareCalendar.plan')?new Promise(r=>setTimeout(r,5000)).then(()=>base(fn)):base(fn);});
  await p.locator('#solo-approach').selectOption('wait');await p.locator('#solo-begin').click();await p.waitForFunction(()=>document.getElementById('solo-back').disabled&&document.getElementById('solo-player').contentWindow.CloudSync?.getSessionData()?.soloAdventure?.phase==='combat');
  await p.reload();await p.locator('#solo-resume').click();await p.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});await p.locator('#solo-begin').waitFor();
  const interrupted=await snap();assert.equal(interrupted.phase,'intro');assert.equal(interrupted.now,second.now);assert.deepEqual(interrupted.inventory,second.inventory);assert.equal(interrupted.hp,second.hp);
  await p.locator('#solo-approach').selectOption('wait');await p.locator('#solo-begin').evaluate(b=>{b.click();b.click();});await p.locator('#solo-back').isEnabled();await p.waitForFunction(()=>document.getElementById('solo-back').disabled===false&&document.getElementById('solo-player').contentWindow.CloudSync?.getSessionData()?.soloAdventure?.phase==='combat',{},{timeout:30000});
  const arrived=await snap();assert.equal(arrived.now,completed.now+route+60);assert.equal(arrived.story.route.minutes,route);assert.equal(arrived.story.approach,'wait');assert.equal(arrived.hp,completed.hp);assert.equal(arrived.hero,completed.hero);assert.equal(arrived.code,completed.code);assert.deepEqual(arrived.inventory,completed.inventory);assert.equal(arrived.gold,completed.gold);assert(arrived.scene.rev>completed.scene.rev);assert.equal(arrived.story.enemyId,'solo-encounter-2-1');assert.equal(arrived.tick,completed.tick);
  assert(await pl.locator('body').evaluate(async()=>{try{await CloudSync.lootCorpseForSelf('solo-encounter-1');return false;}catch{return true;}}));
  // Actual existing durable damage transaction fixture; second scenario's reward is real and uniquely identified.
  await pl.locator('body').evaluate(()=>CloudSync.applyDamageToEnemy('solo-encounter-2-1',999,'Герой','Тестовый подтверждённый удар','physical'));
  await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync?.getSessionData()?.soloAdventure?.phase==='victory');
  assert.equal((await snap()).story.supplyId,'solo-supplies-2');assert(await pl.locator('body').evaluate(async()=>{try{await CloudSync.takeFromDungeon('solo-supplies');return false;}catch{return true;}}));
  const secondScene=pl.frameLocator('#scene-frame');
  const target=await pl.locator('body').evaluate(()=>{const d=CloudSync.getSessionData(),G=GridCore,v=CloudSync.sceneSnapshot(),b=v.containers.find(x=>x.id==='solo-supplies-2');if(b.inRange)return 'ready';return [...G.reachable(d.grid,v.pos,null,v.left)].map(k=>{const [x,y]=k.split('_').map(Number);return{x,y};}).find(c=>G.feet(c,b)<=5&&G.losFigures(d.grid,c,b));});assert(target);
  if(target!=='ready'){await secondScene.locator('[data-cell="'+target.x+'_'+target.y+'"]').click();await p.waitForFunction(pos=>{const t=document.getElementById('solo-player').contentWindow.CloudSync.sceneSnapshot()?.pos;return t?.x===pos.x&&t?.y===pos.y;},target);}
  await secondScene.locator('[data-loot-container="solo-supplies-2"]').click();await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.soloAdventure?.phase==='recovered');
  const newInv=await snap();assert.equal(newInv.inventory.find(x=>x[0]==='Факел')?.[1],(arrived.inventory.find(x=>x[0]==='Факел')?.[1]||0)+1);assert.equal(newInv.inventory.find(x=>x[0]==='Хлеб')?.[1],(arrived.inventory.find(x=>x[0]==='Хлеб')?.[1]||0)+2);
  assert(await pl.locator('body').evaluate(async()=>{try{await CloudSync.takeFromDungeon('solo-supplies-2');return false;}catch{return true;}}));
  await p.locator('#solo-finish').click();await p.locator('#solo-next-label').waitFor();assert.deepEqual(await p.locator('#solo-next-select option').evaluateAll(o=>o.map(x=>x.value)),['falkreath-catacombs','whiterun-cold-echo','whiterun-cave-echo','solitude-salt-water']);
  const beforeThird=await snap();assert.equal(beforeThird.history.length,2);
  await p.locator('#solo-next-story').click();await p.locator('#solo-begin').waitFor();await p.locator('#solo-approach').selectOption('scout');await p.locator('#solo-begin').click();await p.waitForFunction(()=>document.getElementById('solo-back').disabled===false&&document.getElementById('solo-player').contentWindow.CloudSync?.getSessionData()?.soloAdventure?.phase==='combat',{},{timeout:30000});const third=await snap();assert.equal(third.now,beforeThird.now+30);assert.equal(third.story.route.minutes,0);assert.equal(third.story.sequence,3);assert.deepEqual(third.inventory,beforeThird.inventory);
  await p.locator('#solo-retreat').click();await p.locator('#solo-story').filter({hasText:'не устранив угрозу'}).waitFor();await p.locator('#solo-next-label').waitFor();assert.deepEqual(await p.locator('#solo-next-select option').evaluateAll(o=>o.map(x=>x.value)),['whiterun-cold-echo','whiterun-cave-echo','solitude-salt-water']);await p.locator('#solo-next-story').click();await p.locator('#solo-begin').waitFor();await p.locator('#solo-retreat').click();await p.locator('#solo-story').filter({hasText:'не вернув сумку'}).waitFor();await p.locator('#solo-next-label').waitFor();assert.deepEqual(await p.locator('#solo-next-select option').evaluateAll(o=>o.map(x=>x.value)),['whiterun-cave-echo','solitude-salt-water']);await p.locator('#solo-next-story').click();await p.locator('#solo-begin').waitFor();await p.locator('#solo-retreat').click();await p.locator('#solo-story').filter({hasText:'отступил от пещеры'}).waitFor();await p.locator('#solo-next-label').waitFor();assert.deepEqual(await p.locator('#solo-next-select option').evaluateAll(o=>o.map(x=>x.value)),['solitude-salt-water']);await p.locator('#solo-next-story').click();await p.locator('#solo-begin').waitFor();await p.locator('#solo-retreat').click();await p.locator('#solo-story').filter({hasText:'оставил ящик у грота'}).waitFor();assert.equal(await p.locator('#solo-next-story').isVisible(),false);const final=await snap();assert.deepEqual(final.history.map(x=>[x.id,x.phase]),[['winds-ruin-scout','completed'],['falkreath-hunter','completed'],['falkreath-catacombs','retreated'],['whiterun-cold-echo','retreated'],['whiterun-cave-echo','retreated'],['solitude-salt-water','retreated']]);assert.equal(final.code,completed.code);assert.deepEqual(final.inventory,third.inventory);assert.equal(final.hp,completed.hp);
  await p.locator('#solo-back').click();await p.locator('#solo-resume').click();await p.locator('#solo-story').filter({hasText:'Доступных новых поручений нет'}).waitFor({timeout:30000});const resumed=await snap();assert.deepEqual(resumed.history,final.history);await p.locator('#solo-story details summary').click();await p.waitForTimeout(700);assert(await p.locator('#solo-story details').evaluate(e=>e.open));assert.equal(await p.locator('#solo-story details li').count(),6);assert.deepEqual(resumed.inventory,final.inventory);assert.equal(resumed.now,final.now);assert.equal(resumed.code,final.code);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('PASS same hero three linked adventures, legacy save migration, genuine two rewards exactly once, actual route time and rollback during travel, same-hold choice, retreat, no repeat, preserved HP/inventory/coins, resume');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
