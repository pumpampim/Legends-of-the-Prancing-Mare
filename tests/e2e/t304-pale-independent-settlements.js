const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path');
const {walkCity}=require('./map-walk');
const S=require('./setup'),rev=require('../../tools/art/pale-split-1016.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc;
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const result=await p.evaluate(async()=>{
   const M=MareCityMaps,G=GridCore,R=MareNpcSchedule,C=MareNpcCatalog,ids=['nightgate','loreius-farm','angas-mill'],pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],scenes=M.scenes.filter(s=>ids.includes(s.cityId));
   const errors=[],maps=[];
   for(const s of scenes){
    let g=M.grid(s.id),entry=s.points.find(x=>x.id==='entry'),seen=G.reachable(g,entry,null,g.w*g.h*5),st=MareStations.list(s.id);
    for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))errors.push([s.id,'unreachable',x,y]);
    for(let t=0;t<1440;t+=60){
     const used=new Set;for(const n of C.list){const q=R.effective(n,t);if(q.sceneId!==s.id)continue;const k=G.key(q.x,q.y);if(used.has(k)||!G.passable(g,q.x,q.y))errors.push([s.id,'npc',q.id,t]);used.add(k);}
     for(const a of st){let ok=false;for(let y=0;y<g.h&&!ok;y++)for(let x=0;x<g.w;x++)if(seen.has(G.key(x,y))&&!used.has(G.key(x,y))&&MareStations.nearby(g,{x,y},a)){ok=true;break;}if(!ok)errors.push([s.id,'station',a.id,t]);}
    }
    const im=new Image();im.src=MareMapMaterials.artUrl(s.art);await im.decode();
    if(im.naturalWidth!==g.w*48||im.naturalHeight!==g.h*48)errors.push([s.id,'art']);
    if(s.layoutSkipped?.length)errors.push([s.id,'layout',s.layoutSkipped]);
    maps.push({pack:pack(s),cityId:s.cityId,portals:s.portals,props:MareMapProps.create(s).map(x=>x.type),stations:st.map(q=>q.type),structure:MareMapProps.create(s).filter(q=>q.structure).map(q=>q.structure),buildings:s.buildings});
   }
   const residents=['npc-e31e7210644a','npc-bb1ad93adc17','npc-c0626a18ba08','npc-a3de75166a95'].map(id=>{const n=C.get(id);return[n.id,n.sceneId,n.locations[0].settlement,M.get(n.sceneId).cityId];});
   const stale={sceneId:'dawnstar-outskirts-nightgate',mapVersion:3,x:7,y:3,rev:4};
   return {maps,errors,residents,audit:[M.audit(),C.audit()],other:M.scenes.filter(s=>!ids.includes(s.cityId)).map(pack),cities:M.cities.filter(c=>ids.includes(c.id)),oldCity:MareCitySession.validCity('dawnstar-outskirts'),oldPos:MareCitySession.validPos('dawnstar-outskirts',stale),oldArrival:ids.some(id=>MareCitySession.arrived({partyPos:{name:'Окрестности Данстара',hold:'Белый берег (Данстар)'}},id)),count:M.scenes.length,world:ids.every(id=>{const c=M.cities.find(c=>c.id===id);return !!HoldsMap.SETTLE[c.hold][c.name];})};
  });
  assert.equal(sha(rev.beforeScenes),rev.beforeSha);assert.equal(sha(rev.beforeExteriors),rev.beforeExteriorsSha);assert.equal(sha(result.other),rev.otherSha);assert.equal(result.other.length,240);assert.equal(result.count,248);assert.deepEqual(result.errors,[]);assert.deepEqual(result.audit,[[],[]]);assert.equal(result.oldCity,null);assert.equal(result.oldPos,false);assert.equal(result.oldArrival,false);assert.equal(result.world,true);
  for(const a of result.maps)assert.equal(sha(a.pack),rev.afterScenes.find(x=>x.id===a.pack[0]).sha);
  assert.deepEqual(result.residents.map(n=>[n[1],n[3]]),[['dawnstar-outskirts-nightgate','nightgate'],['dawnstar-outskirts-nightgate','nightgate'],['dawnstar-outskirts-loreius','loreius-farm'],['dawnstar-outskirts-loreius','loreius-farm']]);
  const m=id=>result.maps.find(x=>x.pack[0]===id);
  assert.equal(m('nightgate-city').portals.length,2);assert.equal(m('dawnstar-outskirts-nightgate').portals.length,2);assert.equal(m('nightgate-cellar').portals.length,2);
  assert.equal(m('dawnstar-outskirts-nightgate').props.filter(x=>x==='bed-single').length,3);
  assert.deepEqual(m('angas-mill-city').structure.map(z=>[z.kind,z.material,z.run,z.span]),[['bridge','stone',10,3]]);
  assert.deepEqual(m('angas-mill-city').stations,['grindstone']);
  // A legacy combined-map campaign is not silently assigned to any site.
  const old={sceneId:'dawnstar-outskirts-nightgate',mapVersion:3,x:7,y:3,rev:4};
  await gm.evaluate(([code,old])=>firebase.firestore().doc('sessions/'+code).update({partyPos:{hold:'Белый берег (Данстар)',name:'Окрестности Данстара',x:575,y:155},sceneControl:{enabled:true,mode:'city',cityId:'dawnstar-outskirts',cityVersion:MareCityMaps.version,id:'legacy-pale',rev:0,activeUid:''},'cityScenes.dawnstar-outskirts':{positions:{p1:old}}}),[code,old]);
  await S.until('legacy recorded',()=>read().sceneControl?.id==='legacy-pale');
  await gm.locator('#gg-city-status').filter({hasText:'разделена'}).waitFor({state:'attached'});assert.equal(await gm.locator('#gg-city-close').isEnabled(),true);
  assert.equal(await p.evaluate(()=>CloudSync.sceneSnapshot()),null);
  await gm.evaluate(()=>GmGrid.disableScene());await S.until('legacy closed',()=>!read().sceneControl.enabled);
  assert.deepEqual(read().cityScenes['dawnstar-outskirts'].positions.p1,old);
  const oldTick=read().sessionTickCounter,oldClock=read().clockMinute;
  const enter=()=>p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actCityScene({action:'enter',sessionKey:v.sessionKey,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev});});
  for(const city of result.cities){
   await gm.evaluate(c=>{gmMapPickSettle(c.hold+'|'+c.name);gmMapSetParty();},city);await S.until('arrived '+city.name,()=>read().partyPos?.name===city.name);
   await gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},city.id);await p.waitForFunction(id=>CloudSync.sceneSnapshot()?.cityId===id&&CloudSync.sceneSnapshot()?.canEnter,city.id);await enter();await p.waitForFunction(id=>CloudSync.sceneSnapshot()?.sceneId===id&&CloudSync.sceneSnapshot()?.pos,city.root);
   if(!await p.locator('#scene-frame').isVisible())await p.locator('#scene-entry').click();
   const f=p.frameLocator('#scene-frame');await f.locator('image[data-art-loaded=true][href*="'+city.root+'"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out',city.root+'-1016.png')});
   await gm.evaluate(()=>GmGrid.disableScene());await S.until('closed '+city.id,()=>!read().sceneControl.enabled);
  }
  // Exercise every new real local portal, including the two ways into
  // Nightgate's cellar and the separate lumberjacks' common house.
  if(await p.locator('#scene-frame').isVisible())await p.locator('#scene-close').click();
  await p.locator('#scene-preview').click();
  const f=p.frameLocator('#scene-frame');
  for(const city of result.cities){
   await f.locator('#scene-select').selectOption(city.root);
   await f.locator('image[data-art-loaded=true][href*="'+city.root+'"]').waitFor();
   for(const portal of m(city.root).portals){
    await walkCity(f,portal.x,portal.y);await f.locator('[data-portal="'+portal.id+'"]').click();
    await f.locator('image[data-art-loaded=true][href*="'+portal.toScene+'"]').waitFor();
    if(portal.toScene==='dawnstar-outskirts-nightgate'){
     const down=m(portal.toScene).portals.find(x=>x.id==='stairs-cellar');await walkCity(f,down.x,down.y);await f.locator('[data-portal="stairs-cellar"]').click();
     await f.locator('image[data-art-loaded=true][href*="nightgate-cellar"]').waitFor();await f.locator('[data-portal="stairs-taproom"]').click();await f.locator('image[data-art-loaded=true][href*="dawnstar-outskirts-nightgate"]').waitFor();
     const exit=m(portal.toScene).portals.find(x=>x.id==='exit');await walkCity(f,exit.x,exit.y);
    }
    await f.locator('[data-portal="exit"]').click();await f.locator('image[data-art-loaded=true][href*="'+city.root+'"]').waitFor();
   }
  }
  assert.equal(read().sessionTickCounter,oldTick);assert.equal(read().clockMinute,oldClock);assert.deepEqual(read().cityScenes['dawnstar-outskirts'].positions.p1,old);assert.deepEqual(H.issues,[]);
  console.log('PASS three separate Pale arrivals, legacy closure without automatic transfer, four old NPC IDs, 8 local maps, all paths and fixtures, unchanged historical 240 maps');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
