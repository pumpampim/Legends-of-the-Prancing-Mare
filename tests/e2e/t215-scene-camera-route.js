const assert=require('node:assert/strict');
const path=require('node:path');
const H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'camera30',email:'camera@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();
 const f=p.frameLocator('#scene-frame'),cell=(x,y)=>f.locator('[data-cell="'+x+'_'+y+'"]'),pos=()=>f.locator('.cell.current').getAttribute('data-cell');
 await f.locator('.cell.current').waitFor();
 await cell(3,9).hover();await f.locator('[data-route-cost="5"]').waitFor({state:'attached'});assert.equal(await f.locator('#scene-route-readout').textContent(),'5 фт · останется 25 фт');
 assert.equal(await pos(),'3_10');assert.equal(await f.locator('#scene-remaining').textContent(),'30 / 30 фт');
 await p.screenshot({path:path.join(__dirname,'out','camera30-route.png')});
 await cell(3,9).click();assert.equal(await pos(),'3_9');assert.equal(await f.locator('#scene-remaining').textContent(),'25 / 30 фт');
 await cell(7,9).hover();assert.equal(await f.locator('#scene-route [data-route-cost]').count(),0);
 await f.locator('#scene-fit').click();assert.equal(await f.locator('#scene-follow').getAttribute('aria-pressed'),'false');
 await f.locator('#scene-zoom-in').click();assert.equal(await pos(),'3_9');
 await f.locator('#scene-minimap').click();assert.equal(await pos(),'3_9');assert.equal(await f.locator('#scene-follow').getAttribute('aria-pressed'),'false');
 await f.locator('#scene-follow').click();assert.equal(await f.locator('#scene-follow').getAttribute('aria-pressed'),'true');
 await f.locator('#scene-select').selectOption('whiterun-city');await f.locator('image[data-art-loaded=true]').waitFor();
 assert.equal(await f.locator('#scene-follow').getAttribute('aria-pressed'),'true');
 await f.locator('#scene-fit').click();
 // Find a walkable route over one stride in this real city.
 const goal=await f.locator('body').evaluate(()=>{const s=MareCityMaps.get('whiterun-city'),{grid,entry}=MareSceneData.makeGrid(s);for(let y=0;y<grid.h;y++)for(let x=0;x<grid.w;x++){const route=GridCore.pathRoute(grid,entry,{x,y});if(route&&route.length>8)return {x,y};}return null;});
 assert.ok(goal);await cell(goal.x,goal.y).hover();await f.locator('.route-next').waitFor({state:'attached'});
 assert.equal(await f.locator('[data-route-cost]').getAttribute('data-route-cost'),'30');
 await p.close();assert.deepEqual(H.issues,[]);
 console.log('PASS route preview, no movement before click, exact remaining budget, blocked route, overview and free camera, city first stride + continuation');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
