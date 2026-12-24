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
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk'),rev=require('../../tools/art/riften-exterior-revisions.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'riften106',email:'riften106@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(()=>{
  const M=MareCityMaps,G=GridCore,S=MareStations,C=MareNpcCatalog,R=MareNpcSchedule,id='riften-city',s=M.get(id),g=M.grid(id),stations=S.list(id),pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],entry=s.points[0],seen=G.reachable(g,entry,null,g.w*g.h*5),bad=[],collision=[],access=[];
  for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
  for(let t=0;t<1440;t+=60){const used=new Set;for(const n of C.list){const p=R.effective(n,t);if(p.sceneId!==id)continue;const k=G.key(p.x,p.y);if(used.has(k)||!G.passable(g,p.x,p.y))collision.push([n.id,t,k]);used.add(k);}
   for(const station of stations){let ok=false;for(let y=0;y<g.h&&!ok;y++)for(let x=0;x<g.w;x++)if(seen.has(G.key(x,y))&&!used.has(G.key(x,y))&&S.nearby(g,{x,y},station)){ok=true;break;}if(!ok)access.push([station.id,t]);}
  }
  const smiths=['npc-05845840cda7','npc-0b346a7fcbae'].map(id=>[id,...[0,720,1260].map(t=>{const n=R.effective(C.get(id),t);return[n.sceneId,n.available]})]);
  return {packs:['riften-city','riften-canal','riften-shore'].map(id=>pack(M.get(id))),other:M.scenes.filter(n=>!['riften-city','riften-canal','riften-shore'].includes(n.id)).map(pack),version:M.sceneVersion(id),bad,collision,access,stations,props:MareMapProps.create(s).map(x=>x.type),buildings:s.buildings,portals:s.portals,audit:M.audit(),npcAudit:C.audit(),smiths};
 });
 for(const r of rev.scenes){assert.equal(sha(r.before),r.beforeSha);assert.equal(sha(a.packs.find(x=>x[0]===r.id)),r.afterSha);}assert.equal(sha(paleHistory.oldScenes(a.other).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>row[0]===skaalCanonical.id?skaalCanonical.before:row).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row[0]===dragonBridgeCity.id?dragonBridgeCity.before:row[0]===riverwoodCity.id?riverwoodCity.before:row[0]===ravenCity.id?ravenCity.before:row)),rev.otherSha);
 assert.deepEqual(a.bad,[]);assert.deepEqual(a.collision,[]);assert.deepEqual(a.access,[]);assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);
 assert.equal(a.version,3);const identity=ports=>ports.map(({id,toScene,toPortal})=>[id,toScene,toPortal]);assert.deepEqual(identity(a.portals.filter(p=>p.id!=='south-shore')),identity(rev.scenes.find(x=>x.id==='riften-city').before[3]));
 const b=id=>a.buildings.find(b=>b.id===id), pt=id=>a.packs[0][2].find(x=>x.id===id);
 assert.ok(b('bee-barb').y<pt('market').y&&b('meadery').x<pt('market').x&&b('fishery-pier').x<b('meadery').x&&b('bolli').x>pt('market').x);
 assert.ok(b('mistveil').y>pt('market').y&&pt('south-gate').x<b('mistveil').x&&pt('dead-gate').x>b('mistveil').x&&b('scorched-hammer').x<pt('market').x);
 assert.equal(a.stations.length,4);assert.ok(['forge','tanning','grindstone','workbench'].every(t=>a.stations.some(s=>s.type===t)));
 assert.deepEqual(a.smiths[0].slice(1),[['riften-scorched-hammer',false],['riften-city',true],['riften-city',true]]);assert.deepEqual(a.smiths[1].slice(1),[['riften-scorched-hammer',false],['riften-city',true],['riften-scorched-hammer',false]]);
 assert.ok(a.packs[1][2].find(p=>p.id==='ratway').x<a.packs[1][2].find(p=>p.id==='marise').x);
 const alpha=await p.evaluate(async()=>{let out=[];for(const name of ['riften-bee-barb','riften-mistveil-keep','riften-scorched-hammer','riften-fishery']){let i=new Image();i.src='img/scenes/objects/exterior/'+name+'.webp';await i.decode();let c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;let ctx=c.getContext('2d');ctx.drawImage(i,0,0);let r=ctx.getImageData(0,0,c.width,c.height).data,a=0,b=0;for(let j=3;j<r.length;j+=4){if(r[j]===0)a++;if(r[j]>220)b++;}out.push([c.width,c.height,a,b]);}return out;});assert.ok(alpha.every(x=>x[0]<=768&&x[1]<=768&&x[2]>5000&&x[3]>5000));
 await f.locator('#scene-select').selectOption('riften-city');await f.locator('image[data-art-loaded=true][href*="riften-city-v3.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','riften106-city.png')});
 for(const portal of a.portals.filter(x=>x.id.startsWith('door-'))){await walkCity(f,portal.x,portal.y);await f.locator('[data-portal="'+portal.id+'"]').click();await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('[data-portal="'+(portal.id==='door-fishery-pier'?'city-pier-exit':'exit')+'"]').click();}
 for(const [id,back,art] of [['shore-gate','city-gate','riften-shore'],['dock-shore','dock-city','riften-shore'],['south-shore','south-city','riften-shore'],['down-canal','up-city','riften-canal']]){const pier=a.portals.find(x=>x.id===id);await walkCity(f,pier.x,pier.y);await f.locator('[data-portal="'+id+'"]').click();await f.locator('image[data-art-loaded=true][href*="'+art+'"]').waitFor();await f.locator('[data-portal="'+back+'"]').click();await f.locator('image[data-art-loaded=true][href*="riften-city-v3.webp"]').waitFor();}
 await walkCity(f,pt('market').x,pt('market').y);await f.locator('#scene-center').click();for(let i=0;i<2;i++)await f.locator('#scene-zoom-in').click();await f.locator('#scene-center').click();await p.screenshot({path:path.join(__dirname,'out','riften106-market.png')});
 assert.deepEqual(H.issues,[]);console.log('PASS Riften source relative locations, seventeen doors, three shore routes and lower canal both ways, four source stations, 24-hour schedules, 241 other maps exact');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
