const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
(async()=>{
 const server=http.createServer((req,res)=>{const rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\//,''),file=path.resolve(root,rel);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);res.end();return;}const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg'};res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.MARE_CHROMIUM_PATH,args:['--no-sandbox']});
 try{
  const c=await browser.newContext({viewport:{width:390,height:844}}),external=[],errors=[];
  await c.route('**/*',route=>{if(route.request().url().startsWith(url+'/'))return route.continue();external.push(route.request().url());return route.abort();});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(String(e)));p.on('dialog',d=>d.accept());
  await p.goto(url+'/index.html');const link=p.locator('.solo-auth-entry');await link.waitFor();
  assert.equal(await link.getAttribute('href'),'adventure.html');assert.equal(await link.getAttribute('target'),'_blank');const solo=await c.newPage();await solo.goto(new URL(await link.getAttribute('href'),p.url()).href);assert.match(solo.url(),/adventure.html$/);
  solo.on('pageerror',e=>errors.push(String(e)));solo.on('dialog',d=>d.accept());
  await solo.locator('#solo-new').click();await solo.locator('#solo-play').waitFor();
  const pl=solo.frameLocator('#solo-player');await pl.locator('#char-name').waitFor({state:'attached'});
  await pl.locator('body').evaluate(()=>{document.getElementById('char-name').value='Путник';finishCreation();updateAll();saveLocalStorage(true);});
  await solo.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});
  assert.equal(await pl.locator('.solo-entry').last().isVisible(),false);
  await solo.locator('#solo-start-story').click();await solo.locator('#solo-begin').click();
  await solo.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.soloAdventure?.phase==='combat');
  const before=await solo.evaluate(()=>{const pl=document.getElementById('solo-player').contentWindow;return [pl.document.getElementById('cur-hp').value,pl.document.getElementById('char-gold').value];});
  await solo.locator('#solo-retreat').click();await solo.locator('#solo-story').filter({hasText:'отступил'}).waitFor();
  await solo.waitForFunction(()=>!document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.sceneControl.enabled);
  assert.equal(await solo.locator('#solo-end-turn').isVisible(),false);assert.equal(await solo.locator('#solo-finish').isVisible(),false);
  const after=await solo.evaluate(()=>{const pl=document.getElementById('solo-player').contentWindow,d=pl.CloudSync.getSessionData();return [pl.document.getElementById('cur-hp').value,pl.document.getElementById('char-gold').value,d.enemies.length,d.soloAdventure.phase];});assert.deepEqual(after,[...before,0,'retreated']);
  await solo.locator('#solo-back').click();await solo.locator('#solo-resume').click();await solo.locator('#solo-story').filter({hasText:'отступил'}).waitFor({timeout:30000});
  const size=await solo.evaluate(()=>({w:document.documentElement.scrollWidth,v:innerWidth,h:document.getElementById('solo-player').getBoundingClientRect().height}));assert(size.w<=size.v+1&&size.h>250,JSON.stringify(size));
  assert.deepEqual(errors,[]);console.log('PASS mobile public entry, hidden nested entry, actual retreat with no rewards and resume');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
