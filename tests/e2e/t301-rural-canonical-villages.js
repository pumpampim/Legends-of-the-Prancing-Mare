const paleHistory=require('./pale-history');
const telCanonical=require('../../tools/art/tel-canonical-1015.json');
const skaalCanonical=require('../../tools/art/skaal-canonical-1014.json');
const reachCities=require('../../tools/art/reach-village-revisions.json');
const eastmarchCities=require('../../tools/art/eastmarch-village-revisions.json');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk'),rev=require('../../tools/art/rural-village-revisions.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'rural1011',email:'rural1011@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(()=>{
  const M=MareCityMaps,G=GridCore,S=MareStations,C=MareNpcCatalog,R=MareNpcSchedule,ids=['rorikstead-city','shors-stone-city'],pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art];
  const villages=ids.map(id=>{const s=M.get(id),g=M.grid(id),stations=S.list(id),seen=G.reachable(g,s.points[0],null,g.w*g.h*5),bad=[],collision=[],access=[];
   for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
   for(let t=0;t<1440;t+=60){const used=new Set;for(const n of C.list){const p=R.effective(n,t);if(p.sceneId!==id)continue;const k=G.key(p.x,p.y);if(used.has(k)||!G.passable(g,p.x,p.y))collision.push([n.id,t,k]);used.add(k);}
    for(const station of stations){let ok=false;for(let y=0;y<g.h&&!ok;y++)for(let x=0;x<g.w;x++)if(seen.has(G.key(x,y))&&!used.has(G.key(x,y))&&S.nearby(g,{x,y},station)){ok=true;break;}if(!ok)access.push([station.id,t]);}}
   return {id,pack:pack(s),version:M.sceneVersion(id),bad,collision,access,stations,props:MareMapProps.create(s).map(x=>x.type),buildings:s.buildings,portals:s.portals};});
  const workers=['npc-816150bac3b9','npc-17eb21ff5949','npc-b347c3aa5137','npc-ca3c797725a3'].map(id=>[id,...[0,720,1260].map(t=>{const n=R.effective(C.get(id),t);return[n.sceneId,n.available,n.x,n.y]})]);
  return {villages,other:M.scenes.filter(s=>!ids.includes(s.id)).map(pack),audit:M.audit(),npcAudit:C.audit(),workers,stationCount:M.scenes.flatMap(s=>S.list(s.id)).length};
 });
 assert.equal(sha(paleHistory.oldScenes(a.other).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>row[0]===skaalCanonical.id?skaalCanonical.before:row).map(row=>reachCities.scenes.find(x=>x.id===row[0])?.before||eastmarchCities.scenes.find(x=>x.id===row[0])?.before||row)),rev.otherSha);assert.equal(a.other.length,246);assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);assert.equal(a.stationCount,234);
 for(const v of a.villages){const r=rev.scenes.find(s=>s.id===v.id);assert.equal(sha(r.before),r.beforeSha);assert.equal(sha(v.pack),r.afterSha);assert.equal(v.version,2);assert.deepEqual(v.bad,[]);assert.deepEqual(v.collision,[]);assert.deepEqual(v.access,[]);const identity=ports=>ports.map(({id,toScene,toPortal})=>[id,toScene,toPortal]);assert.deepEqual(identity(v.portals),identity(r.before[3]));}
 const [r,s]=a.villages,rb=id=>r.buildings.find(b=>b.id===id),sb=id=>s.buildings.find(b=>b.id===id);
 assert.ok(rb('rorik').x<rb('frostfruit').x&&rb('frostfruit').x<rb('cowflop').x&&rb('lemkil').y>rb('frostfruit').y&&rb('rorik-wing').y===rb('rorik').y+rb('rorik').h);
 assert.equal(r.stations.length,1);assert.equal(r.stations[0].type,'tanning');assert.equal(r.portals.length,4);
 assert.ok(sb('redbelly').x<sb('filnjar').x&&sb('filnjar').y>sb('odfel').y&&sb('odfel').y>sb('sylgja').y);assert.equal(s.portals.length,3);assert.deepEqual(s.stations.map(x=>x.type).sort(),['forge','grindstone','smelter','tanning','workbench']);assert.ok(s.stations.find(x=>x.type==='smelter').cells.every(c=>c.x<sb('filnjar').x));assert.ok(s.props.includes('campfire'));
 assert.deepEqual(a.workers.map(w=>w.slice(1).map(p=>p.slice(0,2))),[[['rorikstead-cowflop',false],['rorikstead-city',true],['rorikstead-cowflop',false]],[['rorikstead-cowflop',false],['rorikstead-city',true],['rorikstead-cowflop',false]],[['rorikstead-lemkil',false],['rorikstead-city',true],['rorikstead-lemkil',false]],[['shors-stone-filnjar',false],['shors-stone-city',true],['shors-stone-filnjar',false]]]);
 for(const v of a.villages){await f.locator('#scene-select').selectOption(v.id);await f.locator('image[data-art-loaded=true][href*="'+v.id+'-v3.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out',v.id+'-1011.png')});for(const portal of v.portals){await walkCity(f,portal.x,portal.y);await f.locator('[data-portal="'+portal.id+'"]').click();await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('[data-portal="exit"]').click();}}
 assert.deepEqual(H.issues,[]);console.log('PASS source Rorikstead and Shors Stone, all seven doors, six real stations, 24-hour schedule/access and 242 other scenes exact');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
