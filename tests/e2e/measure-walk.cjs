const assert=require('node:assert/strict'),S=require('./setup'),{performance:clock}=require('node:perf_hooks');
(async()=>{const {gm,players:[p],H,code}=await S.setupSession({worldMode:'individual'});
try{
 await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{finishCreation();addToInventory('Карта владения','Карта владения',1,.1,'Походное снаряжение','',{price:10});updateAll();saveLocalStorage(true);});
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
 const c=await p.context().newCDPSession(p);await c.send('Network.enable');await c.send('Network.emulateNetworkConditions',{offline:false,latency:20,downloadThroughput:2500000,uploadThroughput:1250000});await c.send('Emulation.setCPUThrottlingRate',{rate:4});await c.send('Performance.enable');
 await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('.cell.current').waitFor();await f.locator('[data-mobile-art][data-art-ready=true]').waitFor();await S.wait(1500);
 await f.locator('body').evaluate(()=>{window.qaWalk={map:0,mini:0,long:[]};new MutationObserver(r=>qaWalk.map+=r.length).observe(document.querySelector('#scene-map'),{attributes:true,childList:true,subtree:true});new MutationObserver(r=>qaWalk.mini+=r.length).observe(document.querySelector('#scene-minimap'),{attributes:true,childList:true,subtree:true});if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(l=>qaWalk.long.push(...l.getEntries().map(e=>Math.round(e.duration)))).observe({type:'longtask',buffered:false});});
 const samples=[],metrics=async()=>Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value])),before=await metrics();
 for(let i=0;i<5;i++){
  const target=await f.locator('body').evaluate(()=>{const here=document.querySelector('.cell.current').dataset.cell,[x,y]=here.split('_').map(Number);return [...document.querySelectorAll('.cell.reachable')].map(e=>({k:e.dataset.cell,p:e.dataset.cell.split('_').map(Number)})).find(q=>Math.max(Math.abs(q.p[0]-x),Math.abs(q.p[1]-y))===1)?.k;});
  assert.ok(target);const t=clock.now();await f.locator('[data-cell="'+target+'"]').evaluate(e=>e.click());await f.locator('.cell.current[data-cell="'+target+'"]').waitFor();samples.push(Math.round(clock.now()-t));await S.wait(500);
 }
 const after=await metrics(),changes=await f.locator('body').evaluate(()=>window.qaWalk);console.log(JSON.stringify({profile:'390x844',CPU:4,steps:5,samples,changes,scriptMs:Math.round((after.ScriptDuration-before.ScriptDuration)*1000),layoutMs:Math.round((after.LayoutDuration-before.LayoutDuration)*1000),taskMs:Math.round((after.TaskDuration-before.TaskDuration)*1000)}));assert.deepEqual(H.issues,[]);
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
