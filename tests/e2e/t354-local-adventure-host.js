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
  await gm.locator('body').evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.getSessionData()?.partyPos?.name==='Вайтран');
  await gm.locator('body').evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.sceneSnapshot()?.cityId==='whiterun');
  // Local master/player actually use production city session and CloudSync. No cloud requests.
  await p.locator('#solo-back').click();await p.locator('#solo-resume').click();await p.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});
  const restored=await p.evaluate(()=>{const pl=document.getElementById('solo-player').contentWindow;return [pl.stGetSessionCode(),pl.CloudSync.getSessionData().partyPos.name,pl.document.getElementById('char-name').value,localStorage.getItem('mare-solo-current-v1'),localStorage.getItem('ordinary-sentinel')];});
  assert.deepEqual(restored,[state.code,'Вайтран','Локальный герой',state.id,'keep']);
  const p2=await c.newPage();await p2.goto(url+'/adventure.html');await p2.locator('#solo-resume').click();await p2.locator('#solo-status').filter({hasText:'уже открыто'}).waitFor();
  const rogue=await c.newPage();await rogue.goto(url+'/index.html?mareSoloRole=master&mareSoloNonce=invalidnonce123456');assert.equal(await rogue.evaluate(()=>FIREBASE_CONFIGURED),false);
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('PASS actual local Firebase-independent GM/player, distinct roles, existing city and sheet, storage isolation, save/resume, multiple-tab lock, forged solo query cannot use cloud');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
