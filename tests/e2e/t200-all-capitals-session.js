const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[p],code,H}=await S.setupSession();
 const path='sessions/'+code,read=()=>H.store[path].doc;
 const until=S.until;
 const action=async(kind,extra={})=>{
    const command=await p.evaluate(([kind,extra])=>{
     const v=CloudSync.sceneSnapshot(),q={action:kind,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,sessionKey:v.sessionKey,positionRev:v.positionRev,fromX:v.pos?.x,fromY:v.pos?.y,...extra};
     if(kind==='move')q.expectedCost=GridCore.pathFeet(v.grid,v.pos,{x:q.x,y:q.y},(x,y)=>v.tokens.some(t=>!t.own&&!t.dead&&t.x===x&&t.y===y),v.grid.w*v.grid.h*5);
     return q;
    },[kind,extra]);
    return p.evaluate(c=>CloudSync.actCityScene(c),command);
 };
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});await until('герой здоров',()=>read().participants.p1.curHp>0);
  const cities=await gm.evaluate(()=>MareCityMaps.cities.map(c=>{const s=MareCityMaps.get(c.root),portal=s.portals.find(p=>MareCityMaps.get(p.toScene)?.interior);return {...c,portal};}));
  assert.equal(cities.length,22);
  const selections=await gm.locator('#gg-city-select option').count();assert.equal(selections,22);
  for(const city of cities){
   await gm.evaluate(c=>{gmMapPickSettle(c.hold+'|'+c.name);gmMapSetParty();},city);await until('прибытие '+city.name,()=>read().partyPos?.name===city.name);
   const before=JSON.stringify({partyPos:read().partyPos,currentHold:read().currentHold,tick:read().sessionTickCounter,day:read().gameDayByUid,grid:read().grid});
   await gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},city.id);
   await p.waitForFunction(id=>CloudSync.sceneSnapshot()?.cityId===id&&CloudSync.sceneSnapshot()?.canEnter,city.id);
   await action('enter');await p.waitForFunction(root=>CloudSync.sceneSnapshot()?.sceneId===root&&CloudSync.sceneSnapshot()?.pos,city.root);
   if(city.id==='whiterun'){
    // Updated city polygons and artwork are shared with the master and live player.
    await gm.evaluate(root=>{const sel=document.getElementById('gg-city-area');sel.value=root;sel.dispatchEvent(new Event('change'));},city.root);
    await gm.waitForFunction(()=>{const c=document.getElementById('gg-city-map');return c.width===52*16&&c.height===62*16;});
    const textured=await gm.evaluate(async()=>{
     const c=document.getElementById('gg-city-map'),im=new Image();im.src=MareMapMaterials.artUrl(MareCityMaps.get('whiterun-city').art);await im.decode();
     const tmp=document.createElement('canvas');tmp.width=c.width;tmp.height=c.height;tmp.getContext('2d').drawImage(im,0,0,tmp.width,tmp.height);
     const expected=[...tmp.getContext('2d').getImageData(7,7,1,1).data].join(',');
     for(let i=0;i<30;i++){if([...c.getContext('2d').getImageData(7,7,1,1).data].join(',')===expected)return true;await new Promise(r=>setTimeout(r,100));}
     return false;
    });
    assert.ok(textured,'GM overview must render actual scene artwork');
    await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-select option[value="live"]').waitFor({state:'attached'});
    await f.locator('#scene-select').selectOption('live');await f.locator('image[data-art-loaded=true]').waitFor();
    assert.equal(await f.locator('image[data-art-loaded=true]').getAttribute('href'),'img/scenes/whiterun-city-v151.webp?v=cc0-25');
    await p.locator('#scene-close').click();
   }
   for(let i=0;i<100;i++){
    const step=await p.evaluate(target=>{const v=CloudSync.sceneSnapshot();if(v.pos.x===target.x&&v.pos.y===target.y)return null;const route=GridCore.pathRoute(v.grid,v.pos,target,(x,y)=>v.tokens.some(t=>!t.own&&!t.dead&&t.x===x&&t.y===y));return route[Math.min(route.length-1,Math.floor(v.speed/5))];},city.portal);
    if(!step)break;
    await action('move',step);await p.waitForFunction(t=>CloudSync.sceneSnapshot()?.pos?.x===t.x&&CloudSync.sceneSnapshot()?.pos?.y===t.y,step);
   }
   await p.waitForFunction(portal=>CloudSync.sceneSnapshot()?.portals.some(t=>t.id===portal),city.portal.id);
   await action('portal',{portalId:city.portal.id});await p.waitForFunction(s=>CloudSync.sceneSnapshot()?.sceneId===s,city.portal.toScene);
   await action('portal',{portalId:city.portal.toPortal});await p.waitForFunction(s=>CloudSync.sceneSnapshot()?.sceneId===s,city.root);
   assert.equal(JSON.stringify({partyPos:read().partyPos,currentHold:read().currentHold,tick:read().sessionTickCounter,day:read().gameDayByUid,grid:read().grid}),before);
   await gm.evaluate(()=>GmGrid.disableScene());await p.waitForFunction(()=>!CloudSync.sceneSnapshot());
   console.log('PASS full city session',city.name,read().cityScenes[city.id].positions.p1);
  }
  assert.equal(Object.keys(read().cityScenes).length,22);assert.deepEqual(H.issues,[]);
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
