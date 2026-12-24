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
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk'),rev=require('../../tools/art/winterhold-exterior-revisions.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'winterhold100',email:'winterhold100@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const ids=rev.scenes.map(x=>x.id);
 const a=await f.locator('body').evaluate((_,ids)=>{
  const M=MareCityMaps,G=GridCore,C=MareNpcCatalog,R=MareNpcSchedule,pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],data=[],bad=[];
  for(const id of ids){const s=M.get(id),g=M.grid(id),seen=G.reachable(g,s.points[0],null,g.w*g.h*5);for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([id,x,y]);for(let t=0;t<1440;t+=60){const used=new Set;for(const n of C.list){const p=R.effective(n,t);if(p.sceneId!==id)continue;const k=G.key(p.x,p.y);if(used.has(k)||!G.passable(g,p.x,p.y))bad.push([id,t,n.id,k]);used.add(k);}}
   data.push({id,pack:pack(s),version:M.sceneVersion(id),buildings:s.buildings,portals:s.portals,props:MareMapProps.create(s).map(x=>x.type),water:s.rows.join('').split('W').length-1});}
  return {data,bad,other:M.scenes.filter(n=>!ids.includes(n.id)).map(pack),audit:M.audit(),npcAudit:C.audit()};
 },ids);
 assert.equal(sha(paleHistory.oldScenes(a.other).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>row[0]===skaalCanonical.id?skaalCanonical.before:row).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row[0]===dragonBridgeCity.id?dragonBridgeCity.before:row[0]===riverwoodCity.id?riverwoodCity.before:row[0]===ravenCity.id?ravenCity.before:riftExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===solitudeCity.id?solitudeCity.before:row[0]===markarthCity.id?markarthCity.before:row[0]===windhelmCity.id?windhelmCity.before:row[0]===dawnstarCity.id?dawnstarCity.before:row[0]===morthalCity.id?morthalCity.before:row))),rev.otherSha);assert.deepEqual(a.bad,[]);assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);
 const identity=ports=>ports.map(({id,toScene,toPortal})=>[id,toScene,toPortal]);for(const [i,d] of a.data.entries()){assert.equal(sha(rev.scenes[i].before),rev.scenes[i].beforeSha);assert.equal(sha(d.pack),rev.scenes[i].afterSha);assert.equal(d.version,2);assert.deepEqual(identity(d.portals),identity(rev.scenes[i].before[3]));assert.ok(d.water>100);}
 const b=(d,id)=>d.buildings.find(b=>b.id===id),town=a.data[0],college=a.data[1];assert.ok(b(town,'longhouse').y>b(town,'birna').y&&b(town,'birna').y>b(town,'kraldar').y&&['longhouse','birna','kraldar'].every(id=>b(town,id).x<17)&&b(town,'frozen-hearth').x>20);
 assert.ok(b(college,'attainment').x<b(college,'elements').x&&b(college,'countenance').x>b(college,'attainment').x&&b(college,'countenance').y>b(college,'elements').y&&college.props.includes('winterhold-focus')&&college.props.includes('statue'));
 await f.locator('#scene-select').selectOption('winterhold-city');await f.locator('image[data-art-loaded=true][href*="winterhold-city-v3.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','winterhold100-city.png')});
 for(const portal of town.portals.filter(x=>x.id!=='college-bridge')){await walkCity(f,portal.x,portal.y);await f.locator('[data-portal="'+portal.id+'"]').click();await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('[data-portal="exit"]').click();}
 let link=town.portals.find(x=>x.id==='college-bridge');await walkCity(f,link.x,link.y);await f.locator('[data-portal="college-bridge"]').click();await f.locator('image[data-art-loaded=true][href*="winterhold-college-v3.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','winterhold100-college.png')});
 for(const portal of college.portals.filter(x=>x.id!=='town-bridge')){await walkCity(f,portal.x,portal.y);await f.locator('[data-portal="'+portal.id+'"]').click();await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('[data-portal="exit"]').click();}
 link=college.portals.find(x=>x.id==='town-bridge');await walkCity(f,link.x,link.y);await f.locator('[data-portal="town-bridge"]').click();await f.locator('image[data-art-loaded=true][href*="winterhold-city-v3.webp"]').waitFor();
 assert.deepEqual(H.issues,[]);console.log('PASS revised Winterhold and College, eight doors, bridge both ways, 24-hour schedule, 242 other maps exact');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
