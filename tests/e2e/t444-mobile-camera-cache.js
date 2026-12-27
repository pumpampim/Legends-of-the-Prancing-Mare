const A=require('node:assert/strict'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'camera-cache',email:'cam@x',displayName:'Игрок'},{viewport:{width:844,height:390},touch:true});
 const full=[];p.on('request',r=>{if(/\/img\/scenes\/(whiterun-city-v3|riften-city-v3)\.webp(?:\?|$)/.test(r.url()))full.push(r.url())});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').tap();const f=p.frameLocator('#scene-frame'),vp=f.locator('#scene-viewport'),layer=f.locator('[data-mobile-art]');await f.locator('.cell.current').waitFor();
 const ready=async()=>{await f.locator('body').evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await f.locator('[data-mobile-art][data-art-ready=true][data-art-mode=tiles]').waitFor();};
 const get=()=>f.locator('body').evaluate(()=>{const v=document.querySelector('#scene-viewport'),m=document.querySelector('#scene-map'),a=document.querySelector('[data-mobile-art]'),ts=[...a.querySelectorAll('[data-map-tile]')],active=ts.filter(t=>t.style.display!=='none'),cell=parseFloat(m.style.getPropertyValue('--cell')),vr=v.getBoundingClientRect(),mr=m.getBoundingClientRect(),rr=active.filter(t=>t.dataset.tileLoaded==='true').map(t=>t.getBoundingClientRect());let uncovered=0;for(let y=Math.max(vr.top,mr.top)+3;y<Math.min(vr.bottom,mr.bottom)-3;y+=31)for(let x=Math.max(vr.left,mr.left)+3;x<Math.min(vr.right,mr.right)-3;x+=31)if(!rr.some(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom))uncovered++;return {tiles:ts.length,visible:active.length,uncovered,hero:document.querySelector('.cell.current').dataset.cell,follow:document.querySelector('#scene-follow').getAttribute('aria-pressed'),camera:[(v.scrollLeft+v.clientWidth/2-m.offsetLeft)/cell,(v.scrollTop+v.clientHeight/2-m.offsetTop)/cell],overflow:document.documentElement.scrollWidth>innerWidth};});
 for(const scene of ['whiterun-city','riften-city']){
  await f.locator('#scene-select').selectOption(scene);await ready();A.equal(await layer.count(),1);await p.setViewportSize({width:390,height:844});await ready();const start=await get();A.equal(start.uncovered,0);A.equal(start.overflow,false);await f.locator('#scene-follow').tap();
  let max=0;for(let y=0;y<4;y++)for(let x=0;x<5;x++){await vp.evaluate((v,[x,y])=>v.scrollTo({left:(v.scrollWidth-v.clientWidth)*x/4,top:(v.scrollHeight-v.clientHeight)*y/3,behavior:'instant'}),[x,y]);await ready();const m=await get();max=Math.max(max,m.tiles);A.equal(m.uncovered,0);A.ok(m.tiles<=Math.max(16,m.visible+6),JSON.stringify(m));A.equal(m.hero,start.hero);}
  A.ok(max>=8); // genuinely traversed beyond first visible tile set
  await vp.evaluate(v=>v.scrollTo({left:(v.scrollWidth-v.clientWidth)*.65,top:(v.scrollHeight-v.clientHeight)*.55,behavior:'instant'}));await ready();await p.waitForTimeout(100);const anchor=await get();A.equal(anchor.follow,'false');
  for(let i=0;i<4;i++){await p.setViewportSize(i%2?{width:390,height:844}:{width:844,height:390});await ready();await p.waitForTimeout(100);A.equal((await get()).hero,start.hero);}
  const end=await get();A.ok(Math.hypot(anchor.camera[0]-end.camera[0],anchor.camera[1]-end.camera[1])<.75,JSON.stringify({anchor,end}));A.equal(end.follow,'false');A.equal(end.uncovered,0);
  // Clamping at the edge while landscape is wider must not erase the
  // intended portrait location. Round trip returns to the same edge.
  await vp.evaluate(v=>v.scrollTo({left:0,top:0,behavior:'instant'}));await ready();await p.waitForTimeout(100);const edge=await get();
  await p.setViewportSize({width:844,height:390});await ready();await p.waitForTimeout(100);
  await p.setViewportSize({width:390,height:844});await ready();await p.waitForTimeout(100);
  const edgeReturn=await get();A.ok(Math.hypot(edge.camera[0]-edgeReturn.camera[0],edge.camera[1]-edgeReturn.camera[1])<.75,JSON.stringify({edge,edgeReturn}));A.equal(edgeReturn.hero,start.hero);
  await p.setViewportSize({width:844,height:390});await ready();
  console.log(scene,'peak mounted textures',max,'active',end.visible,'camera drift',Math.hypot(anchor.camera[0]-end.camera[0],anchor.camera[1]-end.camera[1]).toFixed(3));
 }
 A.deepEqual(full,[]);A.deepEqual(H.issues,[]);console.log('PASS 2 city tile LRU, touch landscape, free camera orientation, visible coverage and unchanged hero');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
