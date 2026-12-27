const assert=require('node:assert/strict'),S=require('./setup');
// Regression by operation counts, not fragile wall-clock thresholds. Run
// BENCH_BASELINE=1 on the old revision to compare the same UI exercise.
(async()=>{const {gm,players:[p],H,code}=await S.setupSession({worldMode:'classic',screen:{viewport:{width:1440,height:900}}});try{
 await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 // Count training and real map construction without relying on cache timings.
 await p.context().addInitScript(()=>{if(window===window.top)return;window.mapBuilds=[];const old=Element.prototype.replaceChildren;Element.prototype.replaceChildren=function(...args){if(this.id==='scene-cells')window.mapBuilds.push(args.reduce((n,a)=>n+(a.nodeType===11?a.childNodes.length:1),0));return old.apply(this,args);};});
 await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>H.store['sessions/'+code].doc.partyPos?.name==='Вайтран');
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
 const t0=Date.now();await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('.cell.current').waitFor();await f.locator('image[data-art-loaded=true][href*="/whiterun-city"]').waitFor();
 const builds=await f.locator('body').evaluate(()=>window.mapBuilds);const openMs=Date.now()-t0;assert(builds.at(-1)>3000);
 if(!process.env.BENCH_BASELINE)assert.deepEqual(builds,[builds.at(-1)],'actual session must not build the training scene first');
 // Reach/ARIA highlighting on a genuine move: instrument only public
 // terrain lookups so we can detect a full-grid repaint regression.
 await f.locator('body').evaluate(()=>{window.passableQueries=0;const old=GridCore.passable;GridCore.passable=(...args)=>{window.passableQueries++;return old(...args);};});
 const target=await f.locator('body').evaluate(()=>{const here=document.querySelector('.cell.current').dataset.cell,[x,y]=here.split('_').map(Number);return [...document.querySelectorAll('.cell.reachable')].find(e=>{const [a,b]=e.dataset.cell.split('_').map(Number);return Math.max(Math.abs(a-x),Math.abs(b-y))===1;}).dataset.cell;});
 const t1=Date.now();await f.locator(`[data-cell="${target}"]`).evaluate(e=>e.click());await f.locator(`.cell.current[data-cell="${target}"]`).waitFor();const stepMs=Date.now()-t1;
 const cells=await f.locator('body').evaluate(()=>({passable:window.passableQueries,reachable:document.querySelectorAll('.cell.reachable').length,aria:document.querySelector('.cell.current').getAttribute('aria-current')}));assert.equal(cells.aria,'location');assert(cells.reachable>0);
 if(!process.env.BENCH_BASELINE)assert(cells.passable<3000,`too many repeat terrain queries: ${cells.passable}`);
 // Switch to the master's tactical field. Full-canvas painting should occur
 // on a cell transition, not every pointer micron; preserve tooltip and grid.
 await gm.evaluate(()=>GmGrid.disableScene());await S.until('city closed',()=>!H.store['sessions/'+code].doc.sceneControl?.enabled);await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='demo-whiterun';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});await S.until('battle',()=>H.store['sessions/'+code].doc.grid?.w===30);await gm.evaluate(()=>gmDeskOpen('gg-panel'));
 await gm.waitForFunction(()=>document.getElementById('gg-canvas').width>100);await S.wait(500);
 const c=await gm.context().newCDPSession(gm);await c.send('Emulation.setCPUThrottlingRate',{rate:4});
 const mouse=await gm.evaluate(()=>{const cv=document.getElementById('gg-canvas'),r=cv.getBoundingClientRect(),g=GmGrid._state().grid,cs=cv.width/g.w;let full=0;const fill=CanvasRenderingContext2D.prototype.fillRect;CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){if(this.canvas===cv&&x===0&&y===0&&w===cv.width&&h===cv.height)full++;return fill.call(this,x,y,w,h);};
 const start=performance.now();try{for(let cell=0;cell<12;cell++)for(let i=0;i<8;i++)cv.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+(cell+2)*cs+2+i*.5,clientY:r.top+10*cs+3,bubbles:true,pointerType:'mouse'}));return {events:96,full,ms:Math.round(performance.now()-start),tip:document.getElementById('gg-tip').innerHTML};}finally{CanvasRenderingContext2D.prototype.fillRect=fill;}});
 if(!process.env.BENCH_BASELINE)assert(mouse.full<=12,JSON.stringify(mouse));
 // The ruler still follows the cursor inside a square and dragging the
 // terrain brush over two different squares still commits both edits.
 const interactions=await gm.evaluate(()=>{const cv=document.getElementById('gg-canvas'),r=cv.getBoundingClientRect(),g=GmGrid._state().grid,cs=cv.width/g.w,tip=document.getElementById('gg-tip');
 const send=(kind,x,y,offset=0)=>cv.dispatchEvent(new PointerEvent(kind,{clientX:r.left+x*cs+3+offset,clientY:r.top+y*cs+3,bubbles:true,pointerType:'mouse',button:0}));
 GmGrid.setTool('ruler');send('pointerdown',2,10);send('pointermove',5,10);const first=tip.textContent,left=tip.style.left;send('pointermove',5,10,2);const second=tip.textContent,shifted=left!==tip.style.left;send('pointerleave',5,10);const hidden=tip.style.display==='none';
 const points=[];for(let y=1;y<g.h-1&&!points.length;y++)for(let x=1;x<g.w-2;x++)if(!g.cells[GridCore.key(x,y)]&&!g.cells[GridCore.key(x+1,y)]){points.push([x,y],[x+1,y]);break;}
 GmGrid.setTool('wall');send('pointerdown',...points[0]);send('pointermove',...points[0],1);send('pointermove',...points[1]);window.dispatchEvent(new PointerEvent('pointerup'));GmGrid.setTool('select');return {ruler:first,stillSame:first===second,shifted,hidden,points};});
 assert.match(interactions.ruler,/15 фт/);assert(interactions.stillSame&&interactions.shifted&&interactions.hidden);await S.until('both painted',()=>interactions.points.every(([x,y])=>H.store['sessions/'+code].doc.grid.cells[x+'_'+y]==='wall'));
 assert.deepEqual(H.issues,[]);console.log(JSON.stringify({profile:'desktop + 4× GM CPU',builds,openMs,stepMs,cells,mouse,interactions}));
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
