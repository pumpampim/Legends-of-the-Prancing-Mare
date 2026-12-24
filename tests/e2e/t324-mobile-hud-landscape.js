const assert=require('node:assert/strict'),path=require('node:path'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'hud-rotation',email:'hud@x',displayName:'Игрок'},{viewport:{width:844,height:390},touch:true});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').tap();
 const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const measure=()=>f.locator('body').evaluate(()=>{const v=document.querySelector('#scene-viewport').getBoundingClientRect();return {w:innerWidth,h:innerHeight,coarse:matchMedia('(pointer:coarse)').matches,map:v.height,sw:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll('button[data-action]')].map(e=>{const r=e.getBoundingClientRect();return [e.dataset.action,r.width,r.height,r.left,r.top,r.right,r.bottom]})};});
 const m=await measure();assert(m.coarse&&m.map>=110&&m.sw===m.w,JSON.stringify(m));
 assert.equal(m.buttons.length,7);assert(m.buttons.every(b=>b[1]>=44&&b[2]>=44&&b[3]>=0&&b[4]>=0&&b[5]<=m.w&&b[6]<=m.h+1),JSON.stringify(m));
 await f.locator('#mobile-details-toggle').tap();await f.locator('#scene-world-details').waitFor();await f.locator('#mobile-details-toggle').tap();assert(await f.locator('#scene-world-details').isHidden());
 await f.locator('#scene-select').selectOption('whiterun-city');await f.locator('image[data-art-loaded=true]').waitFor();assert.equal(await f.locator('#scene-side #scene-context-actions').count(),1);await f.locator('#scene-context-actions button').first().waitFor();const city=await measure();assert(city.map>=125,JSON.stringify(city));await p.screenshot({path:path.join(__dirname,'out','mobile-hud-landscape.png')});
 const initial=await f.locator('.cell.current').getAttribute('data-cell');
 await p.setViewportSize({width:390,height:844});await f.locator('#scene-minimap').waitFor({state:'visible'});assert.equal(await f.locator('.world #scene-context-actions').count(),1);const portrait=await measure();assert(portrait.map>=340&&portrait.sw===portrait.w,JSON.stringify(portrait));assert.equal(await f.locator('.cell.current').getAttribute('data-cell'),initial);
 await f.locator('[data-action=inventory]').tap();await f.locator('#scene-look-panel').waitFor();await f.locator('#scene-look-close').tap();
 await p.close();assert.deepEqual(H.issues,[]);
 console.log(JSON.stringify({m,city,portrait}));console.log('PASS touch landscape and rotation, visible 7 actions and status, map permission and camera position retained');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
