'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),S=require('./setup');
fs.mkdirSync(path.join(__dirname,'out'),{recursive:true});
(async()=>{
 const {gm,players:[a,b],H,code}=await S.setupSession({players:[{uid:'p1',name:'Проверка ПК',race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:10,wis:10,cha:10}},{uid:'p2',name:'Проверка телефона',race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:10,wis:10,cha:10}}]});
 try{
  for(const p of [a,b])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await a.setViewportSize({width:1440,height:900});await b.setViewportSize({width:390,height:844});
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('город',()=>H.store['sessions/'+code].doc.partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  for(const p of [a,b]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actCityScene({action:'enter',id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,sessionKey:v.sessionKey,positionRev:v.positionRev});});await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='whiterun-city'&&CloudSync.sceneSnapshot()?.pos);}
  const metrics=[];
  for(const [label,p,slow] of [['desktop',a,false],['mobile',b,true]]){
   const cdp=await p.context().newCDPSession(p);
   await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
   if(slow)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:625000,uploadThroughput:250000,connectionType:'cellular4g'});
   const records=[],completed=new Map(),start=Date.now();const collect=res=>{const u=res.url();if(u.includes('/img/')||u.includes('game-scene'))records.push({url:u.split('?')[0],status:res.status(),res});};const done=req=>{const u=req.url().split('?')[0];if(u.includes('/img/')||u.includes('game-scene'))completed.set(u,Date.now()-start);};p.on('response',collect);p.on('requestfinished',done);
   await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-map .cell.current').waitFor({timeout:60000});
   const interactive=Date.now()-start;
   let mapImageMs;
   assert.equal(await f.locator('[data-mobile-art]').count(),slow?1:0,'mobile tiling / desktop original');
   if(slow&&await f.locator('[data-mobile-art]').count()){
    await f.locator('[data-mobile-art][data-art-ready=true][data-art-mode=tiles]').waitFor({timeout:60000});
    mapImageMs=Date.now()-start;
    const g=await f.locator('[data-mobile-art]').evaluate(n=>({visible:n.dataset.visibleTiles.split(','),loaded:[...n.querySelectorAll('[data-tile-loaded=true]')].map(t=>t.dataset.mapTile)}));
    assert(g.visible.length>0&&g.visible.every(k=>g.loaded.includes(k)));
    assert(g.loaded.length<16,'do not load the entire city');
    assert(![...completed.keys()].some(u=>u.includes('/img/scenes/whiterun-city-v3.webp')),'original not fetched');
   }else{
    await S.until('Фон Вайтрана получен',()=>[...completed.keys()].some(u=>u.includes('/img/scenes/whiterun-city-v3.webp')),60000);
    mapImageMs=[...completed].find(([url])=>url.includes('/img/scenes/whiterun-city-v3.webp'))[1];
   }
   await p.screenshot({path:path.join(__dirname,'out','qa334-whiterun-follow-'+label+'.png')});
   await f.locator('#scene-fit').click();await S.wait(slow?2200:900);
   if(slow&&await f.locator('[data-mobile-art]').count())await f.locator('[data-art-mode=overview][data-art-ready=true]').waitFor({timeout:60000});
   const v=await f.locator('body').evaluate(()=>({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,images:document.querySelectorAll('#scene-map image').length,npcs:document.querySelectorAll('[data-npc-id]').length,actions:document.querySelectorAll('[data-action]').length,resources:performance.getEntriesByType('resource').filter(e=>e.name.includes('/img/')).map(e=>({path:e.name.split('?')[0],size:e.transferSize,ms:Math.round(e.duration)}))}));
   const finished=Date.now()-start;await p.screenshot({path:path.join(__dirname,'out','qa334-whiterun-'+label+'.png')});
   p.off('response',collect);p.off('requestfinished',done);
   let bytes=0,errors=[];const unique=new Set();
   for(const r of records){if(r.status>=400)errors.push([r.url,r.status]);if(unique.has(r.url))continue;unique.add(r.url);try{const sz=await r.res.request().sizes();bytes+=sz.responseBodySize;}catch{}}
   assert.equal(v.width,v.scrollWidth);assert.equal(errors.length,0);
   if(slow&&await f.locator('[data-mobile-art]').count()){
    const n=f.locator('[data-mobile-art]');
    const before=await n.evaluate(e=>e.querySelectorAll('[data-map-tile]').length);
    assert(before>0&&before<16);
    assert.equal(await n.locator('image[data-map-tile]:visible').count(),0);
    // Restore normal camera zoom; then pan to the opposite end of the map.
    for(let i=0;i<5;i++)await f.locator('#scene-zoom-in').click();
    await f.locator('[data-mobile-art][data-art-ready=true][data-art-mode=tiles]').waitFor({timeout:60000});
    const old=await n.getAttribute('data-visible-tiles');
    await f.locator('#scene-viewport').evaluate(v=>v.scrollTo({left:v.scrollWidth,top:0,behavior:'instant'}));
    await S.until('pan loads new tiles',async()=>{const x=await n.getAttribute('data-visible-tiles');return x!==old&&await n.getAttribute('data-art-ready')==='true';},60000);
    const after=await n.evaluate(e=>e.querySelectorAll('[data-map-tile]').length);
    assert(after>before);
    await p.screenshot({path:path.join(__dirname,'out','qa334-whiterun-mobile-pan.png')});
    // Deliberately fail a different tile after panning: desktop original must
    // become the safe fallback without touching scene state.
    const issueStart=H.issues.length;let aborted=0;
    await p.route('**/img/scenes/mobile/whiterun-city-v3/**',r=>{aborted++;return r.abort();});
    await f.locator('#scene-viewport').evaluate(v=>v.scrollTo({left:0,top:0,behavior:'instant'}));
    await f.locator('image[data-art-loaded=true][href*="/whiterun-city-v3.webp"]').waitFor({timeout:60000});
    await p.unroute('**/img/scenes/mobile/whiterun-city-v3/**');
    assert.equal(await n.count(),0);
    assert(aborted>0);await S.wait(250);
    const expected=H.issues.splice(issueStart);assert(expected.length<=aborted&&expected.every(e=>e.page==='p2'&&e.kind==='console.error'&&e.text==='Failed to load resource: net::ERR_FAILED'),JSON.stringify(expected));
    assert.equal(await f.locator('#scene-map .cell.current').count(),1);
   }
   await f.locator('[data-action=inventory]').click();await f.locator('#scene-look-panel').waitFor();const panel=await f.locator('body').evaluate(()=>({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth}));assert.equal(panel.width,panel.scrollWidth);
   await p.screenshot({path:path.join(__dirname,'out','qa334-inventory-'+label+'.png')});
   await f.locator('#scene-look-close').click();await p.locator('#scene-close').click();await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});await cdp.detach();
   metrics.push({label,interactive,mapImageMs,observationWindowMs:finished,uniqueResponses:unique.size,bodyBytes:bytes,viewport:v.width,scrollWidth:v.scrollWidth,npcs:v.npcs,actions:v.actions,images:v.images,resources:v.resources.slice(0,8),errors});
  }
  assert.deepEqual(H.issues,[]);console.log(JSON.stringify(metrics,null,2));console.log('PASS desktop/mobile scene and inventory fit, no failed asset requests');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
