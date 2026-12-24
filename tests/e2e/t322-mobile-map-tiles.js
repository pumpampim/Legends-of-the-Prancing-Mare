const assert=require('node:assert/strict'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'mobile-tiles',email:'tiles@x',displayName:'Игрок'},{viewport:{width:390,height:844},touch:true});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').tap();
 const f=p.frameLocator('#scene-frame'),layer=f.locator('[data-mobile-art]'),vp=f.locator('#scene-viewport'),pos=()=>f.locator('.cell.current').getAttribute('data-cell');
 await f.locator('.cell.current').waitFor();
 const oldRequests=[],record=r=>{if(r.url().includes('/img/scenes/whiterun-city-v3.webp'))oldRequests.push(r.url())};p.on('request',record);
 await f.locator('#scene-select').selectOption('whiterun-city');
 await f.locator('[data-mobile-art][data-art-ready=true][data-art-mode=tiles]').waitFor();
 assert.equal(await layer.getAttribute('data-source-art'),'img/scenes/whiterun-city-v3.webp');
 const initial=await pos();
 // Raster dimensions and world-space positions agree, including the 2px
 // overlap, and every viewport sample is covered by a fully decoded tile.
 const coverage=()=>layer.evaluate(n=>{
  const m=document.getElementById('scene-map').getBoundingClientRect(),v=document.getElementById('scene-viewport').getBoundingClientRect();
  const tiles=[...n.querySelectorAll('image[data-tile-loaded=true]')].filter(el=>el.style.display!=='none').map(el=>el.getBoundingClientRect());
  const a=Math.max(v.left+2,m.left+1),b=Math.max(v.top+2,m.top+1),c=Math.min(v.right-2,m.right-1),d=Math.min(v.bottom-2,m.bottom-1);
  let uncovered=0;for(let y=b;y<=d;y+=7)for(let x=a;x<=c;x+=7)if(!tiles.some(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom))uncovered++;
  return {uncovered,count:tiles.length,all:n.querySelectorAll('[data-map-tile]').length};
 });
 const first=await coverage();assert.equal(first.uncovered,0);assert(first.count>0&&first.count<12);assert.deepEqual(oldRequests,[]);
 await f.locator('#scene-fit').tap();await f.locator('[data-art-mode=overview][data-art-ready=true]').waitFor();
 assert.equal(await layer.locator('image[data-map-tile]:visible').count(),0);
 assert.equal(await pos(),initial);assert.deepEqual(oldRequests,[]);
 for(let i=0;i<5;i++)await f.locator('#scene-zoom-in').tap();
 await f.locator('[data-art-mode=tiles][data-art-ready=true]').waitFor();
 const old=await layer.getAttribute('data-visible-tiles');
 await vp.evaluate(v=>v.scrollTo({left:v.scrollWidth,top:0,behavior:'instant'}));
 await layer.evaluate((n,old)=>new Promise((resolve,reject)=>{const end=Date.now()+15000;const poll=()=>{if(n.dataset.visibleTiles!==old&&n.dataset.artReady==='true')return resolve();if(Date.now()>end)return reject(Error('pan tiles missing'));setTimeout(poll,50);};poll();}),old);
 const second=await coverage();assert.equal(second.uncovered,0);assert(second.all>first.all);assert.equal(await pos(),initial);assert.deepEqual(oldRequests,[]);
 await f.locator('#scene-select').selectOption('demo-courtyard');
 assert.equal(await layer.count(),0);assert.equal(await f.locator('.cell.current').count(),1);
 await p.close();assert.deepEqual(H.issues,[]);
 console.log('PASS mobile visible tiles cover viewport before and after pan, fit uses overview, same hero and grid, original unrequested, scene transition correct');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
