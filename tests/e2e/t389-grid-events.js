const assert=require('node:assert/strict'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'grid-qa',email:'grid-qa@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});
 await p.context().addInitScript(()=>{window.qaGridListeners=0;const old=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(n,...args){if(this instanceof HTMLElement&&this.classList.contains('cell')&&['click','focus','keydown'].includes(n))window.qaGridListeners++;return old.call(this,n,...args);};});
 await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame'),cell=(x,y)=>f.locator('[data-cell="'+x+'_'+y+'"]');await f.locator('.cell.current[data-cell="3_10"]').waitFor();
 await cell(3,10).focus();await cell(3,10).press('ArrowUp');assert.equal(await cell(3,9).evaluate(e=>e===document.activeElement),true);assert.equal(await cell(3,10).getAttribute('tabindex'),'-1');assert.equal(await cell(3,9).getAttribute('tabindex'),'0');
 await cell(3,9).press('Enter');await f.locator('.cell.current[data-cell="3_9"]').waitFor();assert.equal(await f.locator('#scene-remaining').textContent(),'25 / 30 фт');
 const c=await p.context().newCDPSession(p);await c.send('Emulation.setCPUThrottlingRate',{rate:4});
 const samples=[];
 for(let i=0;i<3;i++){
  const t=Date.now();await f.locator('#scene-select').selectOption('whiterun-city');await f.locator('image[data-art-loaded=true][href*="/whiterun-city"]').waitFor();const time=Date.now()-t;
  const metrics=await f.locator('body').evaluate(()=>({directTileListeners:window.qaGridListeners,cells:document.querySelectorAll('.cell').length}));
  assert(metrics.cells>3000);if(!process.env.BENCH_BASELINE)assert.equal(metrics.directTileListeners,0);else assert(metrics.directTileListeners>=3*metrics.cells);
  samples.push({time,...metrics});await f.locator('#scene-select').selectOption('demo-courtyard');await f.locator('.cell.current[data-cell="3_10"]').waitFor();
 }
 await cell(3,9).click();await f.locator('.cell.current[data-cell="3_9"]').waitFor();assert.deepEqual(H.issues,[]);console.log(JSON.stringify({samples}));
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
