const paleHistory=require('./pale-history');
const telCanonical=require('../../tools/art/tel-canonical-1015.json');
const skaalCanonical=require('../../tools/art/skaal-canonical-1014.json');
const reachCities=require('../../tools/art/reach-village-revisions.json');
const eastmarchCities=require('../../tools/art/eastmarch-village-revisions.json');
const ruralCities=require('../../tools/art/rural-village-revisions.json');
const ivarsteadCity=require('../../tools/art/ivarstead-city-revision.json');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk'),rev=require('../../tools/art/dragon-bridge-city-revision.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'dragonbridge109',email:'dragonbridge109@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(()=>{
  const M=MareCityMaps,G=GridCore,S=MareStations,C=MareNpcCatalog,R=MareNpcSchedule,id='dragon-bridge-city',s=M.get(id),g=M.grid(id),stations=S.list(id),pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],entry=s.points[0],seen=G.reachable(g,entry,null,g.w*g.h*5),bad=[],collision=[],access=[];
  for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
  for(let t=0;t<1440;t+=60){const used=new Set;for(const n of C.list){const p=R.effective(n,t);if(p.sceneId!==id)continue;const k=G.key(p.x,p.y);if(used.has(k)||!G.passable(g,p.x,p.y))collision.push([n.id,t,k]);used.add(k);}
   for(const station of stations){let ok=false;for(let y=0;y<g.h&&!ok;y++)for(let x=0;x<g.w;x++)if(seen.has(G.key(x,y))&&!used.has(G.key(x,y))&&S.nearby(g,{x,y},station)){ok=true;break;}if(!ok)access.push([station.id,t]);}
  }
  const smiths=['npc-878a0a5561e7','npc-2f42311a158e','npc-09529172baeb'].map(id=>[id,...[0,720,1260].map(t=>{const n=R.effective(C.get(id),t);return[n.sceneId,n.available,n.x,n.y]})]);
  return {pack:pack(s),other:M.scenes.filter(n=>n.id!==id).map(pack),version:M.sceneVersion(id),bad,collision,access,stations,props:MareMapProps.create(s).map(x=>x.type),structures:MareMapProps.create(s).filter(x=>x.structure).map(x=>x.structure),buildings:s.buildings,portals:s.portals,audit:M.audit(),npcAudit:C.audit(),smiths};
 });
 assert.equal(sha(rev.before),rev.beforeSha);assert.equal(sha(a.pack),rev.afterSha);assert.equal(sha(paleHistory.oldScenes(a.other).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>row[0]===skaalCanonical.id?skaalCanonical.before:row).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row)),rev.otherSha);
 assert.deepEqual(a.bad,[]);assert.deepEqual(a.collision,[]);assert.deepEqual(a.access,[]);assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);
 assert.equal(a.version,2);const identity=ports=>ports.map(({id,toScene,toPortal})=>[id,toScene,toPortal]);assert.deepEqual(identity(a.portals),identity(rev.before[3]));
 const b=id=>a.buildings.find(b=>b.id===id), pt=id=>a.pack[2].find(x=>x.id===id);
 assert.ok(b('lumber-camp').x<pt('bridge').x&&b('lumber-camp').y>b('penitus').y&&b('penitus').x<b('horgeir').x&&b('horgeir').x<b('lylveve').x);
 assert.ok(b('four-shields').x>b('horgeir').x&&b('four-shields').x>b('lylveve').x&&pt('bridge').y>b('lumber-camp').y&&pt('north-road').y<pt('entry').y);
 assert.equal(a.stations.length,0);assert.deepEqual(a.structures.map(z=>[z.kind,z.material,z.axis,z.run,z.span]),[['bridge','stone','y',9,5]]);
 for(let y=23;y<32;y++)assert.equal(a.pack[1][y].slice(18,23),'sssss');
 assert.deepEqual(a.smiths.map(r=>r.slice(1).map(p=>p.slice(0,2))),[[['dragon-bridge-lylveve',false],['dragon-bridge-city',true],['dragon-bridge-lylveve',false]],[['dragon-bridge-horgeir',false],['dragon-bridge-city',true],['dragon-bridge-horgeir',false]],[['dragon-bridge-horgeir',false],['dragon-bridge-city',true],['dragon-bridge-horgeir',false]]]);
 const alpha=await p.evaluate(async()=>{let out=[];for(const name of ['dragon-bridge-arch','dragon-bridge-penitus','dragon-bridge-four-shields','dragon-bridge-horgeir','dragon-bridge-lylveve']){let i=new Image();i.src='img/scenes/objects/exterior/'+name+'.webp';await i.decode();let c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;let ctx=c.getContext('2d');ctx.drawImage(i,0,0);let r=ctx.getImageData(0,0,c.width,c.height).data,a=0,b=0;for(let j=3;j<r.length;j+=4){if(r[j]===0)a++;if(r[j]>220)b++;}out.push([c.width,c.height,a,b]);}return out;});assert.ok(alpha.every(x=>x[0]<=768&&x[1]<=768&&x[2]>5000&&x[3]>5000));
 await f.locator('#scene-select').selectOption('dragon-bridge-city');await f.locator('image[data-art-loaded=true][href*="dragon-bridge-city-v3.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','dragonbridge109-city.png')});
 for(const portal of a.portals){await walkCity(f,portal.x,portal.y);await f.locator('[data-portal="'+portal.id+'"]').click();await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('[data-portal="exit"]').click();}
 await walkCity(f,pt('bridge').x,pt('bridge').y);await f.locator('#scene-center').click();for(let i=0;i<2;i++)await f.locator('#scene-zoom-in').click();await f.locator('#scene-center').click();await p.screenshot({path:path.join(__dirname,'out','dragonbridge109-market.png')});
 assert.deepEqual(H.issues,[]);console.log('PASS Dragon Bridge source stone span and open crossing, west lumber and homes, inn east, four actual doors, 24-hour schedule, 243 other maps exact');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
