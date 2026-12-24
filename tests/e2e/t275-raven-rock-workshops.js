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
 const p=await H.openPage('index.html',{uid:'interior82',email:'interior@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const ids=['raven-rock-ienth','raven-rock-alor','raven-rock-glover','raven-rock-caerellius','raven-rock-bulwark','raven-rock-abandoned','raven-rock-city'];
 const a=await f.locator('body').evaluate(async(_,ids)=>{
  const M=MareCityMaps,P=MareMapProps,G=GridCore,pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],data=[];
  for(const id of ids){const s=M.get(id),g=M.grid(id),entry=s.points.find(x=>x.id==='entry'),seen=G.reachable(g,entry,null,g.w*g.h*5),bad=[],water=[];for(let y=1;y<s.h-1;y++)for(let x=1;x<s.w-1;x++){if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);if(s.rows[y][x]==='W')water.push({x,y,pass:G.passable(g,x,y)});}
   const im=new Image();im.src=MareMapMaterials.artUrl(s.art);await im.decode();
   data.push({id,revision:M.sceneVersion(id),size:[s.w,s.h],art:s.art,decode:im.naturalWidth===s.w*48&&im.naturalHeight===s.h*48,bad,water,skipped:s.layoutSkipped||[],props:P.create(s).map(o=>o.type),points:s.points.map(p=>p.id),npc:MareNpcCatalog.forScene(id).every(n=>G.passable(g,n.x,n.y)),portals:s.portals.map(p=>p.id)});
  }
  const later=['raven-rock-morvayn','raven-rock-temple'];
  return {data,others:M.scenes.filter(s=>!ids.includes(s.id)&&!later.includes(s.id)).map(pack),audit:M.audit(),npcAudit:MareNpcCatalog.audit()};
 },ids);
 const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
 assert.equal(sha(paleHistory.oldScenes(a.others).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row[0]===dragonBridgeCity.id?dragonBridgeCity.before:row[0]===riverwoodCity.id?riverwoodCity.before:row[0]===ravenCity.id?ravenCity.before:riftExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===solitudeCity.id?solitudeCity.before:row[0]===markarthCity.id?markarthCity.before:row[0]===windhelmCity.id?windhelmCity.before:row[0]===dawnstarCity.id?dawnstarCity.before:row[0]===morthalCity.id?morthalCity.before:winterholdExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===falkreathCity.id?falkreathCity.before:row[0]===whiterunCity.id?whiterunCity.before:winterholdRooms.scenes.find(x=>x.id===row[0])?.before||(row[0]===telRevision.id?telRevision.before:telRooms.scenes.find(x=>x.id===row[0])?.before||skaalRooms.scenes.find(x=>x.id===row[0])?.before||(row[0]===skaalCity.id?skaalCity.before:row)))))),'0c3dc53594ed49306d3290a0f2d2053b5031bbf38987257c79541f73868b4f79');
 assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);
 assert.ok(a.data.every(x=>x.decode&&x.art.endsWith(x.id.endsWith('-city')?'-v5.webp':'-v3.webp')&&x.npc&&!x.bad.length&&!x.skipped.length&&x.revision===(x.id.endsWith("-city")?4:x.id.endsWith("glover")||x.id.endsWith("bulwark")?4:3)));
 assert.ok(a.data[0].props.includes('alchemy')&&a.data[0].props.includes('cooking-pot')&&a.data[0].props.includes('bed-double'));
 assert.ok(a.data[1].props.includes('tanning')&&a.data[1].props.includes('workbench')&&a.data[1].props.includes('grindstone')&&a.data[1].props.includes('cooking-pot'));
 assert.ok(a.data[2].props.includes('forge')&&a.data[2].props.includes('anvil')&&a.data[2].props.includes('training-dummy')&&a.data[2].props.includes('cooking-pot'));
 assert.ok(a.data[3].props.includes('stairs-wood')&&a.data[3].props.includes('cooking-pot'));
 assert.ok(a.data[4].props.filter(x=>x==='bed-single').length===4&&a.data[4].props.includes('cooking-pot'));
 assert.ok(a.data[5].props.filter(x=>x==='bedroll').length===2&&a.data[5].props.includes('urn-broken'));
 assert.ok(a.data[6].props.includes('smelter')&&a.data[6].props.includes('forge')&&a.data[6].props.includes('alchemy')&&a.data[6].water.every(x=>!x.pass));
 await f.locator('#scene-select').selectOption('raven-rock-city');await f.locator('image[data-art-loaded=true][href*="raven-rock-city-v5.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','raven-rock86-city.png')});
 for(const id of ids.filter(id=>!id.endsWith('-city'))){
  const link=await f.locator('body').evaluate((_,id)=>MareCityMaps.get(id).portals.find(p=>p.id==='exit'),id);
  const outside=link.toScene,portal=link.toPortal,door=portal.replace(/^door-/,'');
  await f.locator('#scene-select').selectOption(outside);
  const target=await f.locator('body').evaluate((_,[s,d])=>MareCityMaps.get(s).portals.find(x=>x.id===d),[outside,portal]);assert.ok(target,portal);
  await walkCity(f,target.x,target.y);await f.locator('[data-portal="'+portal+'"]').click();await f.locator('image[data-art-loaded=true][href*="'+id+'-v3.webp"]').waitFor();await f.locator('#scene-fit').click();
  await p.screenshot({path:path.join(__dirname,'out','interior86-'+door+'.png')});
  await f.locator('[data-portal="exit"]').click();
 }
 assert.deepEqual(H.issues,[]);console.log('PASS six distinct Raven Rock interiors and improved outdoor city, 235 other historical maps unchanged, six real door routes and NPC placements');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
