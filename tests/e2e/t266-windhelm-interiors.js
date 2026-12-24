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
 const p=await H.openPage('index.html',{uid:'interior78',email:'interior@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const ids=['windhelm-argonian','windhelm-company','windhelm-shatter-office','windhelm-gnisis','windhelm-atheron','windhelm-shatter-shield','windhelm-hlaalu'];
 const a=await f.locator('body').evaluate(async(_,ids)=>{
  const M=MareCityMaps,P=MareMapProps,G=GridCore,pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],data=[];
  for(const id of ids){const s=M.get(id),g=M.grid(id),entry=s.points.find(x=>x.id==='entry'),seen=G.reachable(g,entry,null,g.w*g.h*5),bad=[];
   for(let y=1;y<s.h-1;y++)for(let x=1;x<s.w-1;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
   const im=new Image();im.src=MareMapMaterials.artUrl(s.art);await im.decode();
   data.push({id,revision:M.sceneVersion(id),size:[s.w,s.h],art:s.art,decode:im.naturalWidth===s.w*48&&im.naturalHeight===s.h*48,bad,skipped:s.layoutSkipped,props:P.create(s).map(o=>o.type),points:s.points.map(p=>p.id),npc:MareNpcCatalog.forScene(id).every(n=>G.passable(g,n.x,n.y))});
  }
  const next=['riften-meadery','riften-fishery','riften-black-briar','riften-snow-shod','riften-bolli','riften-aerin','riften-valindor','riften-riften-warehouse','raven-rock-morvayn','raven-rock-severin','raven-rock-temple','raven-rock-retching-netch','raven-rock-ienth','raven-rock-alor','raven-rock-glover','raven-rock-caerellius','raven-rock-bulwark','raven-rock-abandoned','raven-rock-city'];
  return {data,others:M.scenes.filter(s=>!ids.includes(s.id)&&!next.includes(s.id)).map(pack),audit:M.audit(),npcAudit:MareNpcCatalog.audit()};
 },ids);
 const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
 assert.equal(sha(paleHistory.oldScenes(a.others).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row[0]===dragonBridgeCity.id?dragonBridgeCity.before:row[0]===riverwoodCity.id?riverwoodCity.before:row[0]===ravenCity.id?ravenCity.before:riftExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===solitudeCity.id?solitudeCity.before:row[0]===markarthCity.id?markarthCity.before:row[0]===windhelmCity.id?windhelmCity.before:row[0]===dawnstarCity.id?dawnstarCity.before:row[0]===morthalCity.id?morthalCity.before:winterholdExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===falkreathCity.id?falkreathCity.before:row[0]===whiterunCity.id?whiterunCity.before:winterholdRooms.scenes.find(x=>x.id===row[0])?.before||(row[0]===telRevision.id?telRevision.before:telRooms.scenes.find(x=>x.id===row[0])?.before||skaalRooms.scenes.find(x=>x.id===row[0])?.before||(row[0]===skaalCity.id?skaalCity.before:row)))))),'ad172ecdec4fb1baa929dc47d0f8672105c467f0f5047b87dd9365d935dcf153');
 assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);const stale=await p.evaluate(()=>{const M=MareCityMaps;
  const stale=(id,mapVersion)=>MareCitySession.view({status:'active',partyPos:{name:'Виндхельм',hold:'Истмарк (Виндхельм)'},sceneControl:{id:'migration',rev:0,enabled:true,mode:'city',cityId:'windhelm',cityVersion:M.version},participants:{p:{name:'Игрок',curHp:100,maxHp:100,speed:30}},cityScenes:{windhelm:{positions:{p:{sceneId:id,mapVersion,x:7,y:8,rev:4}}}}},'p').canEnter;
  return [stale('windhelm-argonian',1),stale('windhelm-gnisis',3)];});assert.deepEqual(stale,[true,true]);
 assert.ok(a.data.every(x=>x.decode&&x.art.endsWith('-v3.webp')&&x.npc&&!x.bad.length&&!x.skipped.length));assert.deepEqual(a.data.map(x=>x.revision),[3,3,3,4,3,3,3]);
 assert.equal(a.data[0].props.filter(x=>x==='bedroll').length,4);assert.ok(a.data[0].props.includes('table-long'));
 assert.ok(a.data[1].props.includes('bookshelf')&&!a.data[1].props.some(x=>x.startsWith('bed')));
 assert.ok(a.data[2].props.includes('cart')&&a.data[2].points.includes('records'));
 assert.equal(a.data[3].props.filter(x=>x==='table-round').length,1);assert.ok(a.data[3].props.includes('stairs-wood')&&a.data[3].props.includes('bar'));
 assert.ok(a.data[4].props.filter(x=>x==='bed-single').length===3&&a.data[5].props.includes('bed-double')&&a.data[6].props.includes('hearth'));
 for(const id of ids){
  const outside=['windhelm-argonian','windhelm-company','windhelm-shatter-office'].includes(id)?'windhelm-docks':'windhelm-city',door=id.slice('windhelm-'.length);
  await f.locator('#scene-select').selectOption(outside);
  const target=await f.locator('body').evaluate((_,[s,d])=>MareCityMaps.get(s).portals.find(x=>x.id==='door-'+d),[outside,door]);
  assert.ok(target,door);await walkCity(f,target.x,target.y);
  await f.locator('[data-portal="door-'+door+'"]').click();await f.locator('image[data-art-loaded=true][href*="'+id+'-v3.webp"]').waitFor();await f.locator('#scene-fit').click();
  assert.ok(!(await f.locator('[data-scene-label]').allTextContents()).includes('Внутри'));
  await p.screenshot({path:path.join(__dirname,'out','interior78-'+door+'.png')});
  await f.locator('[data-portal="exit"]').click();
 }
 assert.deepEqual(H.issues,[]);console.log('PASS seven distinct Windhelm interior designs, other 229 unchanged plans exact, 7 actual player entry and exit paths, reachable furniture and old map revisions');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
