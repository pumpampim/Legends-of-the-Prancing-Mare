const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc;
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await p.evaluate(async()=>{
   const M=MareCityMaps,G=GridCore,P=MareMapProps,D=MareDungeonMaps,A=MareSceneData;
   const mor=M.get('mor-khazgur-city'),inn=M.get('old-hroldan-city'),g=M.grid(mor.id),tree=M.grid(inn.id),dummy=P.create(mor).find(p=>p.type==='training-dummy');
   const entry=mor.points.find(p=>p.id===mor.entry),props=[...P.create(mor),...P.create(inn)],dProps=[];
   for(const id of ['dungeon-auto-105mcbg','dungeon-auto-4m3xb5']){
    const s=D.get(id),grid=A.makeGrid(s).grid;
    for(const a of P.create(s))if(['cave-fern','moss-boulder'].includes(a.type))dProps.push({type:a.type,char:a.char,pass:G.passable(grid,a.x,a.y),decor:!!a.decor,overlay:!!a.overlay});
   }
   const alpha=[];
   for(const type of ['training-dummy','cave-fern','moss-boulder']){const i=new Image();i.src=P.url(type);await i.decode();const cv=document.createElement('canvas');cv.width=i.naturalWidth;cv.height=i.naturalHeight;const c=cv.getContext('2d');c.drawImage(i,0,0);const a=c.getImageData(0,0,cv.width,cv.height).data;let empty=0,solid=0;for(let j=3;j<a.length;j+=4){if(a[j]===0)empty++;if(a[j]>220)solid++;}alpha.push([type,cv.width,cv.height,empty,solid]);}
   const geometryErrors=[];for(const s of M.scenes){const grid=M.grid(s.id);for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++)if(s.rows[y][x]==='Q'&&(G.passable(grid,x,y)||!G.seeThrough(grid,x,y)))geometryErrors.push([s.id,x,y]);}
   return {dummy,trees:[props.filter(p=>p.id.startsWith(mor.id+':')&&p.type==='pine').length,props.filter(p=>p.id.startsWith(inn.id+':')&&p.type==='pine').length],ferns:props.filter(p=>p.type==='cave-fern').length,dProps,alpha,geometryErrors,wall:G.seeThrough(g,17,8),tree:G.passable(tree,3,6),dummyPass:G.passable(g,dummy.x,dummy.y),dummySight:G.seeThrough(g,dummy.x,dummy.y),through:G.lineOfSight(g,{x:26,y:15},{x:28,y:15}),stale:MareCitySession.validPos('mor-khazgur',{sceneId:mor.id,mapVersion:1,x:entry.x,y:entry.y,rev:1}),revisions:[M.sceneVersion(mor.id),M.sceneVersion(inn.id)],station:MareStations.list(mor.id).some(s=>s.type==='training-dummy'),audits:[M.audit(),D.audit()]};
  });
  assert.equal(data.dummy.type,'training-dummy');assert.equal(data.dummyPass,false);assert.equal(data.dummySight,true);assert.equal(data.through,true);assert.equal(data.wall,false);assert.equal(data.tree,false);assert.equal(data.station,false);assert.equal(data.stale,false);assert.deepEqual(data.revisions,[3,3]);assert.deepEqual(data.trees,[4,8]);assert.ok(data.ferns>20);assert.deepEqual(data.geometryErrors,[]);assert.deepEqual(data.audits,[[],[]]);assert.ok(data.alpha.every(a=>a[1]===256&&a[2]===256&&a[3]>2000&&a[4]>2000));assert.ok(data.dProps.some(d=>d.type==='cave-fern'&&d.pass&&d.decor));assert.ok(data.dProps.some(d=>d.type==='moss-boulder'&&!d.pass&&d.overlay));assert.ok(data.dProps.filter(d=>d.type==='moss-boulder').every(d=>!d.pass));assert.ok(data.dProps.filter(d=>d.type==='cave-fern').every(d=>d.pass));
  await gm.evaluate(()=>{gmMapPickSettle('Маркарт (Предел)|Мор Казгур');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Мор Казгур');await gm.evaluate(()=>{document.getElementById('gg-city-select').value='mor-khazgur';return GmGrid.openCity();});
  const loc={sceneId:'mor-khazgur-city',mapVersion:3,x:27,y:16,rev:1};
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.mor-khazgur.positions.p1':loc}),[code,loc]);await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-art-loaded=true][href*="mor-khazgur-city"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','mor69-player.png')});
  for(let i=0;i<4;i++)await f.locator('#scene-zoom-in').click();await f.locator('#scene-center').click();await p.screenshot({path:path.join(__dirname,'out','mor69-detail.png')});
  await f.locator('[data-cell="27_15"]').click();assert.equal(read().cityScenes['mor-khazgur'].positions.p1.x,27);assert.equal(read().cityScenes['mor-khazgur'].positions.p1.y,16);
  const resources=()=>{const d=H.store['characters/p1'].doc;return JSON.stringify([d.gold,d.inventory,d.vitals,d.skillProgress,d.playerQuests]);};const char=resources();
  await gm.evaluate(()=>{document.getElementById('gg-city-area').value='mor-khazgur-city';GmGrid.cityPoints();return GmGrid.startCityBattle();});await S.until('battle started',()=>read().sceneControl?.mode==='battle');
  assert.equal(read().grid.cells['27_15'],'furniture');assert.equal(read().grid.tokens.p_p1.x,27);assert.equal(read().grid.tokens.p_p1.y,16);
  assert.equal(await gm.evaluate(()=>GridCore.seeThrough(MareCityMaps.grid('mor-khazgur-city'),27,15)),true);
  assert.equal(resources(),char);assert.deepEqual(H.issues,[]);
  console.log('PASS three alpha assets, 12 actual trees, no invisible obstacle for ferns, moss rocks on solid cliff, furniture blocks passage not sight, new root revisions, real city-battle transition');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
