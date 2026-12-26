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
  await pl.locator('body').evaluate(()=>{addToInventory('solo-test-axe','Стальной топор',1,5,'Оружие','',{slot:'melee',weaponType:'onehand:топор',weaponDmg:12});equippedSlots.meleeWeapon=playerInventory.find(i=>i.name==='Стальной топор').itemId;document.getElementById('active-combat-weapon').value='melee';updateAll();saveLocalStorage(true);});
  await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.participants['solo-player']?.sceneActorProfile?.equipment?.some(i=>i.visualKind==='axe'));
  await p.locator('#solo-start-story').click();await p.locator('#solo-story').filter({hasText:'Следы у Оберега Ветров'}).waitFor();
  await p.locator('#solo-begin').click();await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.sceneSnapshot()?.canMove);
  console.log('scene',await pl.locator('body').evaluate(()=>({open:document.getElementById('scene-shell').open,src:document.getElementById('scene-frame').src,view:CloudSync.sceneSnapshot()?.templateId})));
  if(!await pl.locator('#scene-shell').evaluate(e=>e.open))await pl.locator('#scene-entry').click();
  const scene=pl.frameLocator('#scene-frame');await scene.getByRole('button',{name:'Выбрать противника: Злокрыс'}).waitFor();
  const battle=await p.evaluate(()=>{const pl=document.getElementById('solo-player').contentWindow,d=pl.CloudSync.getSessionData();return {e:d.enemies[0],phase:d.soloAdventure.phase,grid:d.grid,template:d.sceneControl.templateId,weather:d.currentWeather,clock:d.clockMinute};});
  assert.equal(battle.e.name,'Злокрыс');assert.equal(battle.e.maxHp,20);assert.equal(battle.e.weaponDmg,10);assert.equal(battle.phase,'combat');assert.equal(battle.weather,'cloudy');assert.equal(battle.clock,480);
  const current=()=>p.evaluate(()=>{const pl=document.getElementById('solo-player').contentWindow,d=pl.CloudSync.getSessionData();return {tick:d.sessionTickCounter||0,turn:d.soloAdventure.turn,phase:d.soloAdventure.phase,hp:Number(pl.document.getElementById('cur-hp').value),own:d.enemies[0].ownTurn,logs:d.combatLog.filter(x=>x.text.includes('Злокрыс атакует')).map(x=>x.text),code:pl.stGetSessionCode(),pos:d.grid.tokens['e_solo-encounter-1']};});
  const first=await current();await new Promise(r=>setTimeout(r,700));assert.deepEqual(await current(),first);
  await gm.locator('body').evaluate(()=>{const orig=rollGmAttack;window.rollGmAttack=()=>{const rand=Math.random;let i=0;Math.random=()=>i++%2===0?.99:.01;try{return orig();}finally{Math.random=rand;}};});
  await gm.locator('body').evaluate(()=>{const orig=applyGmAttackDamage;window.applyGmAttackDamage=async opts=>{const rnd=Math.random;let i=0;Math.random=()=>.02+(i++%9)*.01;try{return await orig(opts);}finally{Math.random=rnd;window.applyGmAttackDamage=orig;}};});
  await p.locator('#solo-end-turn').evaluate(b=>{b.click();b.click();});
  await p.waitForFunction(()=>{const pl=document.getElementById('solo-player').contentWindow,d=pl.CloudSync.getSessionData();return d.soloAdventure?.turn===1&&d.soloAdventure.phase==='combat'&&d.sceneControl.activeUid==='solo-player';},{},{timeout:20000});
  const hit=await current();assert.equal(hit.logs.length,1);assert.match(hit.logs[0],/ПОПАДАНИЕ/);assert(hit.hp<first.hp);assert.equal(hit.own.seq,1);assert.equal(hit.own.active,false);assert.equal(hit.tick,first.tick+2);assert.match(hit.logs[0],/Заражение!/);assert(await pl.locator('body').evaluate(()=>activeTimedEffects.some(e=>e.effectName==='Болезнь: Атаксия'&&e.turnsRemaining===Infinity)));
  assert.notDeepEqual([hit.pos.x,hit.pos.y],[first.pos.x,first.pos.y]);
  await p.locator('#solo-back').click();await p.locator('#solo-resume').click();await p.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});
  const restored=await current();assert.equal(restored.hp,hit.hp);assert.equal(restored.logs.length,1);assert.equal(restored.turn,1);assert.equal(restored.code,state.code);assert(await pl.locator('body').evaluate(()=>activeTimedEffects.some(e=>e.effectName==='Болезнь: Атаксия'&&e.turnsRemaining===Infinity)));
  await gm.locator('body').evaluate(()=>{const orig=rollGmAttack;window.rollGmAttack=()=>{const rand=Math.random;let i=0;Math.random=()=>i++%2===0?.01:.99;try{return orig();}finally{Math.random=rand;}};});
  await pl.locator('body').evaluate(()=>nextTurn());
  await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.soloAdventure?.turn===2,{},{timeout:20000});
  const miss=await current();assert.equal(miss.logs.length,2);assert.match(miss.logs[1],/ПРОМАХ/);assert.equal(miss.hp,hit.hp);assert.equal(miss.own.seq,2);assert.equal(miss.own.active,false);assert.equal(miss.tick,hit.tick+2);
  await new Promise(r=>setTimeout(r,700));assert.deepEqual(await current(),miss);
  // Crash after the actual damage is visible to both frames but before the
  // local group commits: the last COMPLETE turn remains authoritative.
  await gm.locator('body').evaluate(()=>{const origRoll=rollGmAttack,origApply=applyGmAttackDamage;window.rollGmAttack=()=>{const rand=Math.random;let i=0;Math.random=()=>i++%2===0?.99:.01;try{return origRoll();}finally{Math.random=rand;}};window.applyGmAttackDamage=async opts=>{const r=await origApply(opts);await new Promise(r=>setTimeout(r,5000));return r;};});
  await p.locator('#solo-end-turn').click();
  await p.waitForFunction(()=>{const pl=document.getElementById('solo-player').contentWindow,d=pl.CloudSync.getSessionData();return d.soloAdventure?.phase==='enemy'&&(d.combatLog||[]).filter(x=>x.text.includes('Злокрыс атакует')).length===3;},{},{timeout:20000});
  await p.reload();await p.locator('#solo-resume').click();await p.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});
  const afterInterrupted=await current();assert.equal(afterInterrupted.phase,'combat');assert.equal(afterInterrupted.hp,miss.hp);assert.equal(afterInterrupted.logs.length,2);assert.equal(afterInterrupted.turn,2);assert.equal(afterInterrupted.tick,miss.tick);
  await gm.locator('body').evaluate(()=>{const orig=rollGmAttack;window.rollGmAttack=()=>{const rand=Math.random;let i=0;Math.random=()=>i++%2===0?.01:.99;try{return orig();}finally{Math.random=rand;}};});
  await p.locator('#solo-end-turn').click();await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.soloAdventure?.turn===3,{},{timeout:20000});
  const final=await current();assert.equal(final.logs.length,3);assert.equal(final.hp,miss.hp);assert.equal(final.tick,miss.tick+2);

  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('PASS actual automaster enemy turns: grid pursuit, real GM hit/miss, two effect ticks per round, own turns, no background or duplicate attack, save/reload and classic turn routed, interrupted action rolled back and replayed once');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
