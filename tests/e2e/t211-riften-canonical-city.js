const assert=require('node:assert/strict');
const H=require('./lib');
const {walkCity}=require('./map-walk');
const path=require('node:path');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'riften26',email:'city@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});
 await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 await f.locator('#scene-select').selectOption('riften-city');
 const data=await f.locator('body').evaluate(()=>{
   const M=MareCityMaps,s=M.get('riften-city'),c=M.get('riften-canal'),pt=id=>s.points.find(p=>p.id===id);
   return {entry:pt('entry'),market:pt('market'),mead:pt('meadery'),keep:pt('mistveil'),bolli:pt('bolli'),fish:pt('fishery-pier'),canal:c.points,
       audit:M.audit(),revision:M.sceneVersion(s.id),lowerRevision:M.sceneVersion(c.id),whiterun:M.sceneVersion('whiterun-city'),shore:M.sceneVersion('riften-shore'),
       westWater:s.rows[10][3],bridges:s.rows.some(r=>r.includes('kkkk')),doors:s.portals};
 });
 assert.deepEqual(data.audit,[]);assert.ok(data.entry.y<data.market.y&&data.keep.y>data.market.y);
 assert.ok(data.mead.x<data.market.x&&data.bolli.x>data.market.x&&data.fish.x<data.mead.x);
 assert.equal(data.westWater,'W');assert.equal(data.bridges,true);
 assert.equal(data.revision,3);assert.equal(data.lowerRevision,2);assert.equal(data.whiterun,2);assert.equal(data.shore,1);
 await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('#scene-fit').click();
 await p.screenshot({path:path.join(__dirname,'out','riften-26-city.png')});
 const click=l=>l.click();const portal=async (scene,id)=>{const dest=await f.locator('body').evaluate((_,[scene,id])=>MareCityMaps.get(scene).portals.find(p=>p.id===id),[scene,id]);await walkCity(f,dest.x,dest.y,click);await click(f.locator('[data-portal="'+id+'"]'));await f.locator('image[data-art-loaded=true]').waitFor();};
 await portal('riften-city','down-canal');assert.equal(await f.locator('#scene-title').textContent(),'Рифтен — нижние улицы');
 await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','riften-26-canal.png')});
 await portal('riften-canal','door-elgrim');assert.equal(await f.locator('#scene-title').textContent(),'Эликсиры Элгрима');await portal('riften-elgrim','exit');await portal('riften-canal','up-city');
 await portal('riften-city','door-fishery-pier');assert.equal(await f.locator('#scene-title').textContent(),'Рыбный склад Рифтена');
 await portal('riften-fishery','city-pier-exit');await portal('riften-city','dock-shore');assert.equal(await f.locator('#scene-title').textContent(),'Рифтен — порт и окрестности');
 await portal('riften-shore','dock-city');assert.equal(await f.locator('#scene-title').textContent(),'Рифтен');
 await portal('riften-city','south-shore');assert.equal(await f.locator('#scene-title').textContent(),'Рифтен — порт и окрестности');await portal('riften-shore','south-city');assert.equal(await f.locator('#scene-title').textContent(),'Рифтен');
 await p.close();assert.deepEqual(H.issues,[]);
 console.log('PASS revised Riften: canonical district relationships, old position migration, upper/lower routes, fishery and docks, loaded map art');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
