const paleHistory=require('./pale-history');
const telCanonical=require('../../tools/art/tel-canonical-1015.json');
const skaalCanonical=require('../../tools/art/skaal-canonical-1014.json');
const reachCities=require('../../tools/art/reach-village-revisions.json');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk'),rev=require('../../tools/art/eastmarch-village-revisions.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'eastmarch1012',email:'eastmarch1012@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(()=>{
  const M=MareCityMaps,G=GridCore,S=MareStations,C=MareNpcCatalog,R=MareNpcSchedule,ids=['darkwater-city','kynesgrove-city'],pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art];
  const villages=ids.map(id=>{const s=M.get(id),g=M.grid(id),stations=S.list(id),seen=G.reachable(g,s.points[0],null,g.w*g.h*5),bad=[],collision=[],access=[];
   for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
   for(let t=0;t<1440;t+=60){const used=new Set;for(const n of C.list){const p=R.effective(n,t);if(p.sceneId!==id)continue;const k=G.key(p.x,p.y);if(used.has(k)||!G.passable(g,p.x,p.y))collision.push([n.id,t,k]);used.add(k);}
    for(const station of stations){let ok=false;for(let y=0;y<g.h&&!ok;y++)for(let x=0;x<g.w;x++)if(seen.has(G.key(x,y))&&!used.has(G.key(x,y))&&S.nearby(g,{x,y},station)){ok=true;break;}if(!ok)access.push([station.id,t]);}}
   return {id,pack:pack(s),version:M.sceneVersion(id),bad,collision,access,stations,props:MareMapProps.create(s).map(x=>x.type),structures:MareMapProps.create(s).filter(q=>q.structure).map(q=>q.structure),buildings:s.buildings,portals:s.portals};});
  return {villages,other:M.scenes.filter(s=>!ids.includes(s.id)).map(pack),audit:M.audit(),npcAudit:C.audit(),stationCount:M.scenes.flatMap(s=>S.list(s.id)).length};
 });
 assert.equal(sha(paleHistory.oldScenes(a.other).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>row[0]===skaalCanonical.id?skaalCanonical.before:row).map(row=>reachCities.scenes.find(x=>x.id===row[0])?.before||row)),rev.otherSha);assert.equal(a.other.length,246);assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);assert.equal(a.stationCount,234);
 for(const v of a.villages){const r=rev.scenes.find(s=>s.id===v.id);assert.equal(sha(r.before),r.beforeSha);assert.equal(sha(v.pack),r.afterSha);assert.equal(v.version,2);assert.deepEqual(v.bad,[]);assert.deepEqual(v.collision,[]);assert.deepEqual(v.access,[]);const identity=ports=>ports.map(({id,toScene,toPortal})=>[id,toScene,toPortal]);assert.deepEqual(identity(v.portals),identity(r.before[3]));}
 const [d,k]=a.villages,db=id=>d.buildings.find(b=>b.id===id),kb=id=>k.buildings.find(b=>b.id===id),pt=(v,id)=>v.pack[2].find(x=>x.id===id);
 assert.ok(db('goldenrock').x>db('verner').x&&Math.abs(db('goldenrock').y-db('verner').y)<=2);assert.equal(d.props.filter(x=>x==='tent').length,4);assert.ok(d.props.includes('fish-table'));assert.deepEqual(d.stations.map(x=>x.type),['smelter']);assert.deepEqual(d.structures.map(z=>[z.kind,z.material,z.run,z.span]),[['bridge','stone',10,3]]);
 assert.ok(kb('steamscorch').y<pt(k,'camp').y&&pt(k,'camp').y<kb('braidwood').y&&pt(k,'quarry').x>kb('braidwood').x&&pt(k,'mound').x>kb('steamscorch').x);assert.deepEqual(k.stations.map(x=>x.type).sort(),['grindstone','smelter','tanning']);assert.equal(k.props.filter(x=>x==='tent').length,3);assert.ok(!k.buildings.some(b=>/mill|мельница/.test(b.id)));
 for(const v of a.villages){await f.locator('#scene-select').selectOption(v.id);await f.locator('image[data-art-loaded=true][href*="'+v.id+'-v3.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out',v.id+'-1012.png')});for(const portal of v.portals){await walkCity(f,portal.x,portal.y);await f.locator('[data-portal="'+portal.id+'"]').click();await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('[data-portal="exit"]').click();}}
 await f.locator('#scene-select').selectOption('darkwater-city');await walkCity(f,pt(d,'bridge').x,pt(d,'bridge').y);await walkCity(f,pt(d,'camp').x,pt(d,'camp').y);
 assert.deepEqual(H.issues,[]);console.log('PASS source Darkwater and Kynesgrove, both original doors, ancient stone bridge, four station targets, 24-hour access and 242 other scenes exact');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
