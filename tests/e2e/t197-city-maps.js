const assert=require('node:assert/strict');
const {walkCity}=require('./map-walk');
const H=require('./lib');
const path=require('node:path');
(async()=>{
 await H.launch();
 try{
  for(const [width,height,touch] of [[1400,900,false],[390,844,true]]){
   const p=await H.openPage('index.html',{uid:'city-preview-'+width,email:'city@x',displayName:'Игрок'},{viewport:{width,height},touch});
   await p.evaluate(()=>{dismissOnboarding();finishCreation();});
   const tap=l=>touch?l.tap():l.click();
   await tap(p.locator('#scene-entry'));const f=p.frameLocator('#scene-frame');
   await f.locator('.cell.current').waitFor();
   async function artReady(file){
    const mobile=touch&&await f.locator('body').evaluate((_,p)=>!!MareMobileMapTiles[p],file);
    if(mobile){await f.locator('[data-mobile-art][data-source-art=\"'+file+'\"][data-art-ready=true]').waitFor();}
    else await f.locator('image[data-art-loaded=true][href=\"'+file+'?v=cc0-69\"]').waitFor();
   }
   const audit=await f.locator('body').evaluate(()=>({errors:MareCityMaps.audit(),cities:MareCityMaps.cities.length,scenes:MareCityMaps.scenes.length,portals:MareCityMaps.scenes.reduce((n,s)=>n+s.portals.length,0)}));
   assert.deepEqual(audit.errors,[]);assert.ok(audit.cities>=2);assert.ok(audit.scenes>=36);assert.ok(audit.portals>=66);
   // All linked interiors are available through doors, never from a "teleport" dropdown.
   assert.equal(await f.locator('#scene-select option[value="solitude-winking-skeever"]').count(),0);
   await f.locator('#scene-select').selectOption('solitude-city');
   assert.equal(await f.locator('.cell').count(),68*46);
   await f.locator('[data-cell="4_32"].current').waitFor();
   await artReady('img/scenes/solitude-city-v17.webp');
   await walkCity(f,12,28,tap); // Winking Skeever entrance, free movement
   await f.locator('[data-cell="12_28"].current').waitFor();
   await tap(f.locator('[data-portal="door-winking-skeever"]'));
   assert.equal(await f.locator('#scene-title').textContent(),'Таверна Смеющаяся крыса');
   assert.equal(await f.locator('.cell').count(),22*16);
   await artReady('img/scenes/solitude-winking-skeever-v16.webp');
   await tap(f.locator('[data-portal="exit"]'));
   assert.equal(await f.locator('#scene-title').textContent(),'Солитьюд');
   await f.locator('[data-cell="12_28"].current').waitFor();
   await tap(f.locator('#scene-fit'));
   const dim=await f.locator('.viewport').evaluate(v=>({w:v.clientWidth,h:v.clientHeight,sw:v.scrollWidth,sh:v.scrollHeight}));
   assert.ok(dim.sw<=dim.w+1&&dim.sh<=dim.h+1,JSON.stringify(dim));
   await p.screenshot({path:path.join(__dirname,'out','solitude-'+width+'.png')});
   await tap(f.locator('#scene-zoom-in'));await tap(f.locator('#scene-center'));
   await walkCity(f,3,32,tap);await tap(f.locator('[data-portal="city-road"]'));
   assert.equal(await f.locator('#scene-title').textContent(),'Доки и окрестности Солитьюда');
   await artReady('img/scenes/solitude-harbor-v16.webp');
   await tap(f.locator('#scene-fit'));await p.screenshot({path:path.join(__dirname,'out','solitude-harbor-'+width+'.png')});
   await f.locator('#scene-select').selectOption('falkreath-city');
   assert.equal(await f.locator('.cell').count(),53*37);
   await artReady('img/scenes/falkreath-city-v3.webp');await f.locator('[data-cell="2_24"].current').waitFor();
   const inn=await f.locator('body').evaluate(()=>MareCityMaps.get('falkreath-city').portals.find(x=>x.id==='door-dead-mans-drink'));await walkCity(f,inn.x,inn.y,tap);await tap(f.locator('[data-portal="door-dead-mans-drink"]'));
   assert.equal(await f.locator('#scene-title').textContent(),'Мертвецкий мёд');
   await tap(f.locator('[data-portal="exit"]'));assert.equal(await f.locator('#scene-title').textContent(),'Фолкрит');
   await tap(f.locator('#scene-fit'));await p.screenshot({path:path.join(__dirname,'out','falkreath-'+width+'.png')});
   const overflow=await f.locator('body').evaluate(()=>document.documentElement.scrollWidth>innerWidth);
   assert.equal(overflow,false);
   await tap(p.locator('#scene-close'));assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),false);
   console.log('PASS city maps',width,'36 scenes, reachable entries, reciprocal links, taverns, docks, overview');
   await p.close();
  }
  assert.deepEqual(H.issues,[]);
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
