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
  await p.goto(url+'/adventure.html');
  const pl=p.frameLocator('#solo-player'),gm=p.frameLocator('#solo-master');
  const get=()=>p.evaluate(()=>{const pl=document.getElementById('solo-player').contentWindow,d=pl.CloudSync.getSessionData();return {tick:d.sessionTickCounter||0,phase:d.soloAdventure?.phase,turn:d.soloAdventure?.turn,approach:d.soloAdventure?.approach,enemies:d.enemies,grid:d.grid,weather:d.currentWeather,clock:d.clockMinute,template:d.sceneControl?.templateId,hp:Number(pl.document.getElementById('cur-hp').value),summons:d.participants['solo-player'].summons,logs:(d.combatLog||[]).filter(x=>String(x.text).includes('атакует')).map(x=>x.text)};});
  const create=async id=>{await p.locator('#solo-adventure-select').selectOption(id);await p.locator('#solo-new').click();await p.locator('#solo-play').waitFor();await pl.locator('#char-name').waitFor({state:'attached'});await pl.locator('body').evaluate(()=>{document.getElementById('char-name').value='Испытатель';finishCreation();updateAll();saveLocalStorage(true);});await p.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});await p.locator('#solo-start-story').click();await p.locator('#solo-begin').waitFor();};
  await create('falkreath-hunter');await p.locator('#solo-approach').selectOption('direct');await p.locator('#solo-begin').click();await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.soloAdventure?.phase==='combat');
  const first=await get();assert.equal(first.clock,960);assert.equal(first.weather,'rain');assert.equal(first.phase,'combat');
  await pl.locator('body').evaluate(()=>{document.getElementById('cur-hp').value=1;updateVitalBars();saveLocalStorage(true);});
  await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.participants['solo-player']?.curHp===1);
  await gm.locator('body').evaluate(()=>{const orig=rollGmAttack;window.rollGmAttack=()=>{const rand=Math.random;let i=0;Math.random=()=>i++%2===0?.99:.01;try{return orig();}finally{Math.random=rand;}};});
  await p.locator('#solo-end-turn').click();await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.soloAdventure?.phase==='defeat',{},{timeout:20000});
  const defeated=await get();console.log(defeated.hp,defeated.logs);assert(defeated.hp<=0);assert.equal(defeated.logs.length,1);assert.equal(await p.locator('#solo-finish').isVisible(),false);assert.equal(await p.locator('#solo-end-turn').isVisible(),false);
  await p.locator('#solo-back').click();await p.locator('#solo-resume').click();await p.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});const restored=await get();assert.equal(restored.phase,'defeat');assert.equal(restored.hp,defeated.hp);assert.deepEqual(restored.logs,defeated.logs);
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log('PASS wolf direct rain and actual hit defeats hero, no reward, no next turn, persisted outcome');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
