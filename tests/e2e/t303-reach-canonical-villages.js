const paleHistory=require('./pale-history');
const telCanonical=require('../../tools/art/tel-canonical-1015.json');
const skaalCanonical=require('../../tools/art/skaal-canonical-1014.json');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk'),rev=require('../../tools/art/reach-village-revisions.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'reach1013',email:'reach1013@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(()=>{
  const M=MareCityMaps,G=GridCore,S=MareStations,C=MareNpcCatalog,R=MareNpcSchedule,ids=['karthwasten-city','left-hand-mine-city','mor-khazgur-city','old-hroldan-city'],pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art];
  const villages=ids.map(id=>{const s=M.get(id),g=M.grid(id),stations=S.list(id),seen=G.reachable(g,s.points[0],null,g.w*g.h*5),bad=[],collision=[],access=[];
   for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
   for(let t=0;t<1440;t+=60){const used=new Set;for(const n of C.list){const p=R.effective(n,t);if(p.sceneId!==id)continue;const k=G.key(p.x,p.y);if(used.has(k)||!G.passable(g,p.x,p.y))collision.push([n.id,t,k]);used.add(k);}
    for(const station of stations){let ok=false;for(let y=0;y<g.h&&!ok;y++)for(let x=0;x<g.w;x++)if(seen.has(G.key(x,y))&&!used.has(G.key(x,y))&&S.nearby(g,{x,y},station)){ok=true;break;}if(!ok)access.push([station.id,t]);}}
   return {id,pack:pack(s),version:M.sceneVersion(id),bad,collision,access,stations,props:MareMapProps.create(s).map(x=>x.type),structures:MareMapProps.create(s).filter(q=>q.structure).map(q=>q.structure),buildings:s.buildings,portals:s.portals};});
  const fort=M.get('mor-khazgur-city'),fg=M.grid(fort.id),closed=G.reachable(fg,fort.points[0],(x,y)=>x>=19&&x<=22&&y===4,fg.w*fg.h*5);
  return {villages,other:M.scenes.filter(s=>!ids.includes(s.id)).map(pack),audit:M.audit(),npcAudit:C.audit(),stationCount:M.scenes.flatMap(s=>S.list(s.id)).length,gateBypass:closed.has(G.key(22,16))};
 });
 assert.equal(sha(paleHistory.oldScenes(a.other).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>row[0]===skaalCanonical.id?skaalCanonical.before:row)),rev.otherSha);assert.equal(a.other.length,244);assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);assert.equal(a.stationCount,234);assert.equal(a.gateBypass,false);
 for(const v of a.villages){const r=rev.scenes.find(s=>s.id===v.id);assert.equal(sha(r.before),r.beforeSha);assert.equal(sha(v.pack),r.afterSha);assert.equal(v.version,v.id==='left-hand-mine-city'?2:3);assert.deepEqual(v.bad,[]);assert.deepEqual(v.collision,[]);assert.deepEqual(v.access,[]);const identity=ports=>ports.map(({id,toScene,toPortal})=>[id,toScene,toPortal]);assert.deepEqual(identity(v.portals),identity(r.before[3]));}
 const [k,l,m,o]=a.villages,building=(v,id)=>v.buildings.find(b=>b.id===id),pt=(v,id)=>v.pack[2].find(x=>x.id===id);
 assert.ok(building(k,'sanuarach').y<building(k,'hall').y);assert.deepEqual(k.stations.map(x=>x.type).sort(),['grindstone','smelter','smelter','tanning']);
 assert.ok(building(l,'left-hand').y>building(l,'miners-one').y&&building(l,'left-hand').x<building(l,'skaggi').x&&building(l,'dae').x>building(l,'miners-one').x);assert.deepEqual(l.stations.map(x=>x.type),['smelter']);assert.deepEqual(l.structures.map(z=>[z.kind,z.material,z.run,z.span]),[['bridge','stone',9,3]]);
 assert.ok(pt(m,'gate').y<building(m,'longhouse').y&&pt(m,'entry').y<pt(m,'gate').y&&pt(m,'garden').y<building(m,'longhouse').y+2);assert.deepEqual(m.stations.map(x=>x.type).sort(),['alchemy','forge','grindstone','smelter']);assert.ok(m.props.includes('training-dummy'));
 assert.ok(building(o,'inn').y<pt(o,'bridge').y&&pt(o,'confluence').y<pt(o,'bridge').y);assert.deepEqual(o.structures.map(z=>[z.kind,z.material,z.run,z.span]),[['bridge','stone',9,3]]);assert.ok(o.props.includes('chopping-block'));assert.equal(o.stations.length,0);
 for(const v of a.villages){await f.locator('#scene-select').selectOption(v.id);await f.locator('image[data-art-loaded=true][href*="'+v.id+'-v3.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out',v.id+'-1013.png')});for(const portal of v.portals){await walkCity(f,portal.x,portal.y);await f.locator('[data-portal="'+portal.id+'"]').click();await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('[data-portal="exit"]').click();}}
 await f.locator('#scene-select').selectOption('left-hand-mine-city');await walkCity(f,pt(l,'bridge').x,pt(l,'bridge').y);await walkCity(f,pt(l,'smelter').x,pt(l,'smelter').y);
 assert.deepEqual(H.issues,[]);console.log('PASS source four Reach villages, nine original doors, two ancient stone bridges, nine station targets, 24-hour access and 240 other scenes exact');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
