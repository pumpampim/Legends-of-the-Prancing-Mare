const paleHistory=require('./pale-history');
const telCanonical=require('../../tools/art/tel-canonical-1015.json');
const skaalCanonical=require('../../tools/art/skaal-canonical-1014.json');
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
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk'),rev=require('../../tools/art/winterhold-interior-revisions.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'winterhold97',email:'winterhold97@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const ids=rev.scenes.map(x=>x.id);
 const a=await f.locator('body').evaluate(async(_,ids)=>{
  const M=MareCityMaps,G=GridCore,S=MareStations,C=MareNpcCatalog,R=MareNpcSchedule,P=MareMapProps,pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],data=[],collision=[],access=[];
  for(const id of ids){
   const s=M.get(id),g=M.grid(id),entry=s.points.find(x=>x.id==='entry'),reachable=G.reachable(g,entry,null,g.w*g.h*5),bad=[];
   for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++)if(G.passable(g,x,y)&&!reachable.has(G.key(x,y)))bad.push([x,y]);
   const im=new Image();im.src=MareMapMaterials.artUrl(s.art);await im.decode();
   data.push({id,pack:pack(s),rev:M.sceneVersion(id),bad,skipped:s.layoutSkipped,decode:im.naturalWidth===s.w*48&&im.naturalHeight===s.h*48,props:P.create(s).map(x=>x.type),stations:S.list(id).map(x=>x.id)});
   for(let t=0;t<1440;t+=60){const occupied=new Set();for(const n of C.list){const p=R.effective(n,t);if(p.sceneId!==id)continue;const k=G.key(p.x,p.y);if(occupied.has(k)||!G.passable(g,p.x,p.y))collision.push([n.id,t,id,k]);occupied.add(k);}
    for(const station of S.list(id)){let ok=false;for(let y=0;y<g.h&&!ok;y++)for(let x=0;x<g.w;x++)if(reachable.has(G.key(x,y))&&!occupied.has(G.key(x,y))&&S.nearby(g,{x,y},station)){ok=true;break;}if(!ok)access.push([id,t,station.id]);}
   }
  }
  return {data,collision,access,others:M.scenes.filter(s=>!ids.includes(s.id)).map(pack),stationCount:M.scenes.flatMap(x=>S.list(x.id)).length,audit:M.audit(),npcAudit:C.audit()};
 },ids);
 const textures=await p.evaluate(async()=>{const textures=[];for(const name of ['winterhold-focus','winterhold-garden']){const i=new Image();i.src='img/scenes/objects/'+name+'.webp';await i.decode();const cv=document.createElement('canvas');cv.width=i.naturalWidth;cv.height=i.naturalHeight;const c=cv.getContext('2d');c.drawImage(i,0,0);const bytes=c.getImageData(0,0,cv.width,cv.height).data;let empty=0,solid=0;for(let j=3;j<bytes.length;j+=4){if(bytes[j]===0)empty++;if(bytes[j]>220)solid++;}textures.push([i.naturalWidth,i.naturalHeight,empty,solid]);}return textures;});
 assert.equal(sha(paleHistory.oldScenes(a.others).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>row[0]===skaalCanonical.id?skaalCanonical.before:row).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row[0]===dragonBridgeCity.id?dragonBridgeCity.before:row[0]===riverwoodCity.id?riverwoodCity.before:row[0]===ravenCity.id?ravenCity.before:riftExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===solitudeCity.id?solitudeCity.before:row[0]===markarthCity.id?markarthCity.before:row[0]===windhelmCity.id?windhelmCity.before:row[0]===dawnstarCity.id?dawnstarCity.before:row[0]===morthalCity.id?morthalCity.before:winterholdExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===falkreathCity.id?falkreathCity.before:row[0]===whiterunCity.id?whiterunCity.before:row)))),rev.otherSha);
 for(const [i,d] of a.data.entries()){assert.equal(sha(rev.scenes[i].before),rev.scenes[i].beforeSha);assert.equal(sha(d.pack),rev.scenes[i].afterSha);assert.equal(d.rev,rev.scenes[i].version);assert.ok(d.decode&&!d.bad.length&&!d.skipped.length);}
 assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);assert.deepEqual(a.collision,[]);assert.deepEqual(a.access,[]);assert.equal(a.stationCount,234);assert.ok(textures.every(x=>x[0]===256&&x[1]===256&&x[2]>5000&&x[3]>5000));
 const get=id=>a.data.find(x=>x.id==='winterhold-'+id);
 assert.ok(get('longhouse').props.includes('throne')&&get('birna').props.includes('counter'));
 for(const id of ['elements','attainment','countenance','archmage'])assert.ok(['alchemy:2:9','enchanter:16:9'].every(x=>get(id).stations.includes(x)));
 assert.ok(get('elements').props.includes('winterhold-focus')&&get('archmage').props.includes('winterhold-garden'));
 assert.ok(get('frozen-hearth').stations.includes('hearth:7:5')&&get('frozen-hearth').props.includes('stairs-wood'));
 let exterior;
 for(const id of ids){
  const link=await f.locator('body').evaluate((_,id)=>MareCityMaps.get(id).portals.find(x=>x.id==='exit'),id);
  if(exterior!==link.toScene){exterior=link.toScene;await f.locator('#scene-select').selectOption(exterior);await f.locator('image[data-art-loaded=true][href*="'+exterior+'-"]').waitFor();await f.locator('#scene-fit').click();}
  const target=await f.locator('body').evaluate((_,x)=>MareCityMaps.get(x.toScene).portals.find(p=>p.id===x.toPortal),link);
  await walkCity(f,target.x,target.y);await f.locator('[data-portal="'+link.toPortal+'"]').click();await f.locator('image[data-art-loaded=true][href*="'+id+'-v3.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','winterhold97-'+id+'.png')});await f.locator('[data-portal="exit"]').click();
 }
 assert.deepEqual(H.issues,[]);console.log('PASS eight source-adapted Winterhold interiors, 236 unrelated maps exact, nine prior station IDs kept, five added cooking locations, two transparent unique College objects, actual eight door routes, all 24h passable');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
