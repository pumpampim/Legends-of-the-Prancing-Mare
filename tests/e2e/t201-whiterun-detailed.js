const assert=require('node:assert/strict');
const {walkCity}=require('./map-walk');
const H=require('./lib');
const path=require('node:path');
(async()=>{
 await H.launch();
 try{
  for(const [width,height,touch] of [[1440,900,false],[390,844,true]]){
   const p=await H.openPage('index.html',{uid:'whiterun-art-'+width,email:'city@x',displayName:'Игрок'},{viewport:{width,height},touch});
   await p.evaluate(()=>{dismissOnboarding();finishCreation();});
   const tap=l=>touch?l.tap():l.click();
   await tap(p.locator('#scene-entry'));const f=p.frameLocator('#scene-frame');
   await f.locator('.cell.current').waitFor();
   await f.locator('#scene-select').selectOption('whiterun-city');
   const map=await f.locator('body').evaluate(()=>{
    const s=MareCityMaps.get('whiterun-city'),g=MareCityMaps.grid(s.id);
    return {audit:MareCityMaps.audit(),points:s.points,buildings:s.buildings,portals:s.portals,w:g.w,h:g.h,art:s.art};
   });
   assert.deepEqual(map.audit,[]);assert.equal(map.buildings.length,21);
   assert.equal(map.w,52);assert.equal(map.h,62);
   const get=id=>map.points.find(a=>a.id===id);
   // Reference layout: west gate and adjacent smith; market east of gate,
   // Wind district above market, Jorrvaskr east of tree, palace further north.
   assert.ok(get('entry').x<get('warmaidens').x&&get('warmaidens').x<get('market').x);
   assert.ok(get('tree').y<get('market').y&&get('dragonsreach').y<get('tree').y);
   assert.ok(get('jorrvaskr').x>get('tree').x&&get('kynareth').x<get('tree').x);
   assert.ok(get('arcadia').y>get('market').y&&get('belethor').y>get('market').y);
   async function artReady(file){
    const mobile=touch&&await f.locator('body').evaluate((_,p)=>!!MareMobileMapTiles[p],file);
    if(mobile){await f.locator('[data-mobile-art][data-source-art="'+file+'"][data-art-ready=true]').waitFor();}
    else{
      await f.locator('image[data-scene-art][data-art-loaded=true]').waitFor();
      assert.equal(await f.locator('image[data-scene-art]').getAttribute('href'),file+'?v=cc0-69');
    }

   }
   await artReady(map.art);
   await tap(f.locator('#scene-fit'));await p.screenshot({path:path.join(__dirname,'out','whiterun-detailed-'+width+'.png')});
   // Move at full working zoom to arbitrary unlabeled streets and to doors.
   await tap(f.locator('#scene-zoom-in'));await tap(f.locator('#scene-zoom-in'));
   const cell=(x,y)=>f.locator('[data-cell="'+x+'_'+y+'"]');
   await walkCity(f,11,47,tap);await cell(11,47).and(f.locator('.current')).waitFor();
   await tap(cell(7,49));assert.equal(await f.locator('.cell.current').getAttribute('data-cell'),'11_47');
   for(const id of ['bannered-mare','kynareth','jorrvaskr','dragonsreach']){
     const pt=get(id);await walkCity(f,pt.x,pt.y,tap);
     await tap(f.locator('[data-portal="door-'+id+'"]'));
     assert.equal(await f.locator('#scene-title').textContent(),pt.name);
     await artReady('img/scenes/whiterun-'+id+'-v151.webp');
     if(id==='bannered-mare'){
       await tap(f.locator('#scene-fit'));
       await p.screenshot({path:path.join(__dirname,'out','bannered-mare-detailed-'+width+'.png')});
     }
     await tap(f.locator('[data-portal="exit"]'));
     assert.equal(await f.locator('#scene-title').textContent(),'Вайтран');
     await artReady(map.art);
   }
   const gate=get('entry');await walkCity(f,gate.x,gate.y,tap);await tap(f.locator('[data-portal="outer-gate"]'));
   await artReady('img/scenes/whiterun-approach-v151.webp');
   await tap(f.locator('[data-portal="inner-gate"]'));await artReady(map.art);
   await tap(p.locator('#scene-close'));assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),false);
   await p.close();console.log('PASS detailed Whiterun',width,'21 buildings, map reference topology, art, free walking, collisions, interiors and gate');
  }
  assert.deepEqual(H.issues,[]);
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
