const paleHistory=require('./pale-history');
const reachCities=require('../../tools/art/reach-village-revisions.json');
const eastmarchCities=require('../../tools/art/eastmarch-village-revisions.json');
const ruralCities=require('../../tools/art/rural-village-revisions.json');
const ivarsteadCity=require('../../tools/art/ivarstead-city-revision.json');
const dragonBridgeCity=require('../../tools/art/dragon-bridge-city-revision.json');
const riverwoodCity=require('../../tools/art/riverwood-city-revision.json');
const ravenCity=require('../../tools/art/raven-rock-city-revision.json');
const riftExteriors=require('../../tools/art/riften-exterior-revisions.json');
const solitudeCity=require('../../tools/art/solitude-city-revision.json');
const markarthCity=require('../../tools/art/markarth-city-revision.json');
const windhelmCity=require('../../tools/art/windhelm-city-revision.json');
const dawnstarCity=require('../../tools/art/dawnstar-city-revision.json');
const morthalCity=require('../../tools/art/morthal-city-revision.json');
const winterholdExteriors=require('../../tools/art/winterhold-exterior-revisions.json');
const falkreathCity=require('../../tools/art/falkreath-city-revision.json');
const whiterunCity=require('../../tools/art/whiterun-city-revision.json');
const winterholdRooms=require('../../tools/art/winterhold-interior-revisions.json');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk');
const telRevision=require('../../tools/art/tel-mithryn-city-revision.json'),telRooms=require('../../tools/art/tel-mithryn-interior-revisions.json'),skaalRooms=require('../../tools/art/skaal-interior-revisions.json'),skaalCity=require('../../tools/art/skaal-city-revision.json');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'raven87',email:'raven87@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(async()=>{
  const M=MareCityMaps,P=MareMapProps,G=GridCore,ids=['raven-rock-city','raven-rock-morvayn','raven-rock-temple'],pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],geom=s=>[s.id,s.rows,s.points,s.portals,s.buildings,M.sceneVersion(s.id)],data=[];
  for(const id of ids){const s=M.get(id),g=M.grid(id),entry=s.points.find(x=>x.id==='entry'),seen=G.reachable(g,entry,null,g.w*g.h*5),bad=[],water=[];for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++){if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);if(s.rows[y][x]==='W')water.push({x,y,pass:G.passable(g,x,y),edge:x===0||y===s.h-1});}
   const im=new Image();im.src=MareMapMaterials.artUrl(s.art);await im.decode();
   data.push({id,revision:M.sceneVersion(id),art:s.art,decode:im.naturalWidth===s.w*48&&im.naturalHeight===s.h*48,bad,water,skipped:s.layoutSkipped||[],props:P.create(s).map(o=>[o.type,o.x,o.y,o.char]),lights:MareMapLighting.decorative(s),stations:MareStations.list(id).map(t=>t.id)});
  }
  const city=M.get(ids[0]);return{data,others:M.scenes.filter(s=>!ids.includes(s.id)).map(pack),oldInterior:ids.slice(1).map(id=>geom(M.get(id))),portals:[city.portals,city.points,city.entry],npcAudit:MareNpcCatalog.audit(),audit:M.audit()};
 });
 const sprites=await p.evaluate(async()=>{const sprites=[];for(const k of ['shrine-azura','shrine-boethiah','shrine-mephala','dunmer-lantern','dunmer-urn','redoran-banner']){const i=new Image();i.src='img/scenes/objects/'+k+'.webp';await i.decode();const cv=document.createElement('canvas');cv.width=i.naturalWidth;cv.height=i.naturalHeight;const c=cv.getContext('2d');c.drawImage(i,0,0);const a=c.getImageData(0,0,cv.width,cv.height).data;let empty=0,solid=0;for(let j=3;j<a.length;j+=4){if(a[j]===0)empty++;if(a[j]>220)solid++;}sprites.push([k,cv.width,cv.height,empty,solid,cv.toDataURL()]);}return sprites;});
 const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
 assert.equal(sha(paleHistory.oldScenes(a.others).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row[0]===dragonBridgeCity.id?dragonBridgeCity.before:row[0]===riverwoodCity.id?riverwoodCity.before:row[0]===ravenCity.id?ravenCity.before:riftExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===solitudeCity.id?solitudeCity.before:row[0]===markarthCity.id?markarthCity.before:row[0]===windhelmCity.id?windhelmCity.before:row[0]===dawnstarCity.id?dawnstarCity.before:row[0]===morthalCity.id?morthalCity.before:winterholdExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===falkreathCity.id?falkreathCity.before:row[0]===whiterunCity.id?whiterunCity.before:winterholdRooms.scenes.find(x=>x.id===row[0])?.before||(row[0]===telRevision.id?telRevision.before:telRooms.scenes.find(x=>x.id===row[0])?.before||skaalRooms.scenes.find(x=>x.id===row[0])?.before||(row[0]===skaalCity.id?skaalCity.before:row)))))),'d497ef07def56e59af0fcdb02a73ecbdfd3431d6eefacf0b7104383e570ffe28');
 assert.equal(sha(a.oldInterior),'bbe42e6b09aaec1fb25cbcbc90a1e01b7ec08a0d19fe9f21b0ddfae295404c68');
 assert.equal(sha(ravenCity.portalBefore),'4c77448c60dce2b1550412624451e91142d98fa06148d57ab4a3d6656b6ece0a');assert.equal(sha(a.portals),ravenCity.portalAfterSha);
 assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);
 assert.ok(a.data.every((x,i)=>x.decode&&x.art.endsWith(i===0?'-v5.webp':'-v4.webp')&&!x.bad.length&&!x.skipped.length));
 assert.equal(a.data[0].revision,4);assert.ok(a.data[0].water.length>100&&a.data[0].water.some(w=>w.edge)&&a.data[0].water.every(w=>!w.pass));
 assert.deepEqual(a.data[0].stations,ravenCity.stations);assert.equal(a.data[0].stations.length,8);
 assert.ok(a.data[0].props.some(x=>x[0]==='redoran-banner')&&a.data[1].props.filter(x=>x[0]==='redoran-banner').length===2);
 assert.ok(['shrine-azura','shrine-boethiah','shrine-mephala'].every(x=>a.data[2].props.some(r=>r[0]===x)));
 assert.ok(a.data[2].lights.filter(x=>x.kind==='candle').length>=3);assert.ok(sprites.every(x=>x[1]===256&&x[2]===256&&x[3]>2000&&x[4]>2000));assert.equal(new Set(sprites.map(x=>x[5])).size,6);
 await f.locator('#scene-select').selectOption('raven-rock-city');await f.locator('image[data-art-loaded=true][href*="raven-rock-city-v5.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','raven-rock87-coast.png')});
 for(const id of ['raven-rock-morvayn','raven-rock-temple']){
  const link=await f.locator('body').evaluate((_,id)=>MareCityMaps.get(id).portals.find(p=>p.id==='exit'),id);await f.locator('#scene-select').selectOption(link.toScene);
  const target=await f.locator('body').evaluate((_,[s,d])=>MareCityMaps.get(s).portals.find(x=>x.id===d),[link.toScene,link.toPortal]);await walkCity(f,target.x,target.y);
  await f.locator('[data-portal="'+link.toPortal+'"]').click();await f.locator('image[data-art-loaded=true][href*="'+id+'-v4.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','raven-rock87-'+id+'.png')});await f.locator('[data-portal="exit"]').click();
 }
 assert.deepEqual(H.issues,[]);console.log('PASS natural connected coastline, 8 exact stations and old door routes, 241 unchanged other maps, 6 distinct transparent art assets and actual shrine/Redoran room screens');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
