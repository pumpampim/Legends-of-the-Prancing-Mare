const assert=require('node:assert/strict'),S=require('./setup');
const {performance:clock}=require('node:perf_hooks');
const round=v=>Math.round(v*10)/10;
const metrics=async c=>Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
const diff=(a,b)=>Object.fromEntries(['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','JSHeapUsedSize'].map(k=>[k,k==='JSHeapUsedSize'?Math.round(b[k]/1048576*10)/10:round((b[k]-a[k])*1000)]));
const snap=async frame=>frame.locator('body').evaluate(()=>{const rs=performance.getEntriesByType('resource');const n=document.querySelector('#scene-map');return {nodes:n?.querySelectorAll('*').length,buttons:n?.querySelectorAll('.cell').length,art:rs.filter(r=>r.name.includes('/img/scenes/')).map(r=>({name:r.name.split('/').pop(),bytes:r.encodedBodySize})),bytes:rs.reduce((s,r)=>s+r.encodedBodySize,0),resources:rs.length};});
(async()=>{const {gm,players:[p,k],code,H}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Астрид',race:'nord'},{uid:'p2',name:'Бьорн',race:'nord'}]});
try{
 for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
 const windows=[];
 for(const [a,w,h,cpu] of [[p,1440,900,1],[k,390,844,4]]){
   await a.setViewportSize({width:w,height:h});
   const c=await a.context().newCDPSession(a);await c.send('Network.enable');await c.send('Network.emulateNetworkConditions',{offline:false,latency:20,downloadThroughput:2500000,uploadThroughput:1250000});await c.send('Emulation.setCPUThrottlingRate',{rate:cpu});await c.send('Performance.enable');
   const start=clock.now();await a.reload({waitUntil:'load'});await a.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.sceneSnapshot()?.canEnter);
   const sheet=await a.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0],r=performance.getEntriesByType('resource');return{loadEnd:n.loadEventEnd,resources:r.length,bytes:r.reduce((s,e)=>s+e.encodedBodySize,0)};});
   const sheetMs=round(clock.now()-start),t=clock.now();
   await a.locator('#scene-entry').click();const f=a.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('.cell.current').waitFor();
   if(w<500){await f.locator('[data-mobile-art][data-art-ready=true]').waitFor();}else await f.locator('image[data-art-loaded=true]').first().waitFor();
   const openMs=round(clock.now()-t),initial=await snap(f);
   await f.locator('body').evaluate(()=>{const n=document.querySelector('#scene-map');window.__benchMut=0;window.__benchObserver=new MutationObserver(records=>window.__benchMut+=records.length);window.__benchObserver.observe(n,{subtree:true,attributes:true,childList:true,characterData:true});window.__benchLong=[];if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(l=>window.__benchLong.push(...l.getEntries().map(e=>e.duration))).observe({type:'longtask',buffered:false});});
   windows.push({a,f,c,w,h,cpu,sheetMs,sheet,openMs,initial});
 }
 // Chat-only change should not repaint the map; the real session journal
 // travels through the same snapshot/serialization pipeline as most actions.
 const pre=await Promise.all(windows.map(x=>metrics(x.c)));
 const latencies=[];
 for(let i=0;i<5;i++){
   const token='qa-perf-'+i+'-'+Date.now(),t=clock.now();
   await gm.evaluate(([code,token])=>firebase.firestore().doc('sessions/'+code).update({combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:'Мастер',text:token})}),[code,token]);
   // Wait until both clients see the actual committed message.
   await Promise.all(windows.map(({a})=>a.waitForFunction(token=>CloudSync.getSessionData()?.combatLog?.some(l=>l.text===token),token)));
   await Promise.all(windows.map(({f})=>f.locator('body').evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))));
   latencies.push(round(clock.now()-t));await S.wait(250);
 }
 const post=await Promise.all(windows.map(x=>metrics(x.c)));
 for(let i=0;i<windows.length;i++){const x=windows[i];const changes=await x.f.locator('body').evaluate(()=>({mutations:window.__benchMut,longTasks:window.__benchLong.map(Math.round)}));console.log(JSON.stringify({profile:x.w+'x'+x.h,CPU:x.cpu,sheetLoadMs:x.sheetMs,sheet:x.sheet,sceneOpenMs:x.openMs,scene:x.initial,chatUpdates:5,latencies,render:diff(pre[i],post[i]),changes}));}
 assert.deepEqual(H.issues,[]);
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
