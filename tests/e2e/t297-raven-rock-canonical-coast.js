const paleHistory=require('./pale-history');
const telCanonical=require('../../tools/art/tel-canonical-1015.json');
const skaalCanonical=require('../../tools/art/skaal-canonical-1014.json');
const reachCities=require('../../tools/art/reach-village-revisions.json');
const eastmarchCities=require('../../tools/art/eastmarch-village-revisions.json');
const ruralCities=require('../../tools/art/rural-village-revisions.json');
const ivarsteadCity=require('../../tools/art/ivarstead-city-revision.json');
const dragonBridgeCity=require('../../tools/art/dragon-bridge-city-revision.json');
const riverwoodCity=require('../../tools/art/riverwood-city-revision.json');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk'),rev=require('../../tools/art/raven-rock-city-revision.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'raven107',email:'raven107@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(()=>{
  const M=MareCityMaps,G=GridCore,S=MareStations,C=MareNpcCatalog,R=MareNpcSchedule,id='raven-rock-city',s=M.get(id),g=M.grid(id),stations=S.list(id),pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],entry=s.points[0],seen=G.reachable(g,entry,null,g.w*g.h*5),bad=[],collision=[],access=[];
  for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
  for(let t=0;t<1440;t+=60){const used=new Set;for(const n of C.list){const p=R.effective(n,t);if(p.sceneId!==id)continue;const k=G.key(p.x,p.y);if(used.has(k)||!G.passable(g,p.x,p.y))collision.push([n.id,t,k]);used.add(k);}
   for(const station of stations){let ok=false;for(let y=0;y<g.h&&!ok;y++)for(let x=0;x<g.w;x++)if(seen.has(G.key(x,y))&&!used.has(G.key(x,y))&&S.nearby(g,{x,y},station)){ok=true;break;}if(!ok)access.push([station.id,t]);}
  }
  const smiths=['npc-6ae33213e13c','npc-dd1a6786b2cd','npc-2622b4470b5b'].map(id=>[id,...[0,720,1260].map(t=>{const n=R.effective(C.get(id),t);return[n.sceneId,n.available,n.x,n.y]})]);
  return {pack:pack(s),other:M.scenes.filter(n=>n.id!==id).map(pack),version:M.sceneVersion(id),bad,collision,access,stations,props:MareMapProps.create(s).map(x=>x.type),buildings:s.buildings,portals:s.portals,audit:M.audit(),npcAudit:C.audit(),smiths};
 });
 assert.equal(sha(rev.before),rev.beforeSha);assert.equal(sha(a.pack),rev.afterSha);assert.equal(sha(paleHistory.oldScenes(a.other).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>row[0]===skaalCanonical.id?skaalCanonical.before:row).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row[0]===dragonBridgeCity.id?dragonBridgeCity.before:row[0]===riverwoodCity.id?riverwoodCity.before:row)),rev.otherSha);
 assert.deepEqual(a.bad,[]);assert.deepEqual(a.collision,[]);assert.deepEqual(a.access,[]);assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);
 assert.equal(a.version,4);const identity=ports=>ports.map(({id,toScene,toPortal})=>[id,toScene,toPortal]);assert.deepEqual(identity(a.portals),identity(rev.before[3]));
 const b=id=>a.buildings.find(b=>b.id===id), pt=id=>a.pack[2].find(x=>x.id===id);
 assert.ok(b('mine').x<pt('market').x&&b('severin').x<pt('market').x&&pt('earth-stone').x<b('severin').x);
 assert.ok(b('morvayn').x>pt('market').x&&b('morvayn').x<b('bulwark').x&&b('temple').x>b('glover').x&&b('temple').y<b('morvayn').y);
 assert.ok(Math.abs(b('morvayn-tomb').x-b('temple').x)<8&&Math.abs(b('ulen-tomb').x-b('temple').x)<8&&b('prison').x===b('bulwark').x&&pt('entry').x>b('bulwark').x);
 assert.equal(a.stations.length,8);assert.ok(['forge','anvil','grindstone','smelter','workbench','alchemy','tanning'].every(t=>a.stations.some(s=>s.type===t)));assert.ok(a.props.includes('earth-stone'));
 assert.deepEqual(a.smiths.map(r=>r.slice(1).map(p=>p.slice(0,2))),[[['raven-rock-glover',false],['raven-rock-city',true],['raven-rock-retching-netch',false]],[['raven-rock-ienth',false],['raven-rock-city',true],['raven-rock-ienth',false]],[['raven-rock-alor',false],['raven-rock-city',true],['raven-rock-retching-netch',false]]]);
 assert.ok(a.smiths.slice(0,2).every(r=>a.stations.some(t=>t.cells.some(c=>Math.abs(c.x-r[2][2])+Math.abs(c.y-r[2][3])<=1))));
 for(let y=32;y<35;y++)assert.equal(a.pack[1][y].slice(36,43),'WWWWWWW');
 const alpha=await p.evaluate(async()=>{let out=[];for(const name of ['raven-morvayn','raven-temple','raven-netch']){let i=new Image();i.src='img/scenes/objects/exterior/'+name+'.webp';await i.decode();let c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;let ctx=c.getContext('2d');ctx.drawImage(i,0,0);let r=ctx.getImageData(0,0,c.width,c.height).data,a=0,b=0;for(let j=3;j<r.length;j+=4){if(r[j]===0)a++;if(r[j]>220)b++;}out.push([c.width,c.height,a,b]);}return out;});assert.ok(alpha.every(x=>x[0]<=768&&x[1]<=768&&x[2]>5000&&x[3]>5000));
 await f.locator('#scene-select').selectOption('raven-rock-city');await f.locator('image[data-art-loaded=true][href*="raven-rock-city-v5.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','raven107-city.png')});
 for(const portal of a.portals){await walkCity(f,portal.x,portal.y);await f.locator('[data-portal="'+portal.id+'"]').click();await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('[data-portal="exit"]').click();}
 await walkCity(f,pt('market').x,pt('market').y);await f.locator('#scene-center').click();for(let i=0;i<2;i++)await f.locator('#scene-zoom-in').click();await f.locator('#scene-center').click();await p.screenshot({path:path.join(__dirname,'out','raven107-market.png')});
 assert.deepEqual(H.issues,[]);console.log('PASS Raven Rock east gate, waterfront Morvayn, northwest mine, source crypts and Earth Stone, ten real doors, source eight stations, 24-hour schedules, 243 other maps exact');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
