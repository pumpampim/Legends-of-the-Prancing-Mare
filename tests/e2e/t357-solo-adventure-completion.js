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
  await p.locator('#solo-back').click();await p.locator('#solo-resume').click();await p.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});
  const restored=await p.evaluate(()=>{const pl=document.getElementById('solo-player').contentWindow,d=pl.CloudSync.getSessionData();return [pl.stGetSessionCode(),d.soloAdventure.phase,d.currentDungeon,d.sceneControl.enabled,localStorage.getItem('ordinary-sentinel')];});
  assert.deepEqual(restored,[state.code,'completed',null,false,'keep']);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('PASS actual combat victory, corpse loot, 5-ft supply search, real inventory once, finish and resume, no cloud');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
