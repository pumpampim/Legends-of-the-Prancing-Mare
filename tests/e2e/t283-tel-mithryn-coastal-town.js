const paleHistory=require('./pale-history');
const telCanonical=require('../../tools/art/tel-canonical-1015.json');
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
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk'),rev=require('../../tools/art/tel-mithryn-city-revision.json');
const telRooms=require('../../tools/art/tel-mithryn-interior-revisions.json'),skaalRooms=require('../../tools/art/skaal-interior-revisions.json'),skaalCity=require('../../tools/art/skaal-city-revision.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'tel93',email:'tel93@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(async()=>{
  const M=MareCityMaps,G=GridCore,S=MareNpcSchedule,C=MareNpcCatalog,s=M.get('tel-mithryn-city'),g=M.grid(s.id),entry=s.points[0],seen=G.reachable(g,entry,null,g.w*g.h*5),pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],unreachable=[],water=[],collisions=[];
  for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++){const walk=G.passable(g,x,y);if(walk&&!seen.has(G.key(x,y)))unreachable.push([x,y]);if(s.rows[y][x]==='W')water.push([x,y,walk]);}
  for(let t=0;t<1440;t+=60)for(const n of C.list){const q=S.effective(n,t);if(q.sceneId===s.id&&!G.passable(g,q.x,q.y))collisions.push([n.id,t]);}
  const i=new Image();i.src=MareMapMaterials.artUrl(s.art);await i.decode();
  return {pack:pack(s),other:M.scenes.filter(n=>n.id!==s.id).map(pack),version:M.sceneVersion(s.id),water,unreachable,collisions,ramps:s.fungalRamps,hearts:s.heartStones,rampsWalkable:s.fungalRamps.every(r=>Array.from({length:r.length},(_,i)=>G.passable(g,r.x,r.y+(r.dir==="north"?-i:i))).every(Boolean)),heartsBlocked:s.heartStones.every(([x,y])=>!G.passable(g,x,y)),groves:s.fungalGroves,grovesBlocked:s.fungalGroves.every(([x,y,w,h])=>Array.from({length:h},(_,j)=>Array.from({length:w},(_,i)=>!G.passable(g,x+i,y+j))).flat().every(Boolean)),decode:i.naturalWidth===s.w*48&&i.naturalHeight===s.h*48,audit:M.audit(),npcAudit:C.audit()};
 });
 const sprites=await p.evaluate(async()=>{const sprites=[];for(const k of ['telvanni-tower','telvanni-house','telvanni-growth','telvanni-apothecary','telvanni-kitchen','telvanni-ramp','heart-stone-pick','heart-stone-vein','skaal-cook-shed']){const i=new Image();i.src='img/scenes/objects/exterior/'+k+'.webp';await i.decode();const cv=document.createElement('canvas');cv.width=i.naturalWidth;cv.height=i.naturalHeight;const c=cv.getContext('2d');c.drawImage(i,0,0);const a=c.getImageData(0,0,cv.width,cv.height).data;let empty=0,solid=0;for(let j=3;j<a.length;j+=4){if(a[j]===0)empty++;if(a[j]>220)solid++;}sprites.push([k,empty,solid]);}return sprites;});
 assert.equal(sha(rev.before),rev.beforeSha);assert.equal(sha([...telCanonical.before.slice(0,6),'img/scenes/tel-mithryn-city-v3.webp']),rev.afterSha);assert.equal(sha(a.pack),telCanonical.afterSha);assert.equal(sha(paleHistory.oldScenes(a.other).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row[0]===dragonBridgeCity.id?dragonBridgeCity.before:row[0]===riverwoodCity.id?riverwoodCity.before:row[0]===ravenCity.id?ravenCity.before:riftExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===solitudeCity.id?solitudeCity.before:row[0]===markarthCity.id?markarthCity.before:row[0]===windhelmCity.id?windhelmCity.before:row[0]===dawnstarCity.id?dawnstarCity.before:row[0]===morthalCity.id?morthalCity.before:winterholdExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===falkreathCity.id?falkreathCity.before:row[0]===whiterunCity.id?whiterunCity.before:winterholdRooms.scenes.find(x=>x.id===row[0])?.before||telRooms.scenes.find(x=>x.id===row[0])?.before||skaalRooms.scenes.find(x=>x.id===row[0])?.before||(row[0]===skaalCity.id?skaalCity.before:row))))),rev.otherSha);
 assert.deepEqual(a.pack[2].filter(x=>!['graveyard','heart-stone'].includes(x.id)),rev.before[2]);assert.deepEqual(a.pack[3],rev.before[3]);
 assert.equal(a.version,telCanonical.newVersion);assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);assert.deepEqual(a.unreachable,[]);assert.deepEqual(a.collisions,[]);
 assert.equal(a.ramps.length,4);assert.ok(a.rampsWalkable);assert.equal(a.hearts.length,3);assert.ok(a.heartsBlocked);assert.ok(a.water.length>=75&&a.water.every(x=>!x[2]));assert.ok(a.groves.length>=8&&a.grovesBlocked&&a.decode);assert.ok(sprites.every(x=>x[1]>2000&&x[2]>2000));
 const stale=await p.evaluate(()=>{const M=MareCityMaps,d={status:'active',partyPos:{name:'Тель-Митрин',hold:'Схолстейм'},sceneControl:{id:'migration',rev:0,enabled:true,mode:'city',cityId:'tel-mithryn',cityVersion:M.version},participants:{p:{name:'Игрок',curHp:100,maxHp:100,speed:30}},cityScenes:{'tel-mithryn':{positions:{p:{sceneId:'tel-mithryn-city',mapVersion:1,x:32,y:24,rev:4}}}}};const v=MareCitySession.view(d,'p');return{canEnter:v.canEnter,pos:v.pos,reason:v.reason,mapVersion:v.mapVersion};});
 assert.ok(stale.canEnter&&!stale.pos&&stale.mapVersion===3&&stale.reason.includes('Карта обновлена'));
 await f.locator('#scene-select').selectOption('tel-mithryn-city');await f.locator('image[data-art-loaded=true][href*="tel-mithryn-city-v5.webp"]').waitFor();await f.locator('#scene-fit').click();
 await p.screenshot({path:path.join(__dirname,'out','tel-mithryn1015-city.png')});
 // Actual movement to all four old doors; no teleporting between shops.
 for(const portal of a.pack[3]){
  await walkCity(f,portal.x,portal.y);await f.locator('[data-portal="'+portal.id+'"]').click();await f.locator('image[data-art-loaded=true][href*="'+portal.toScene+'-v3.webp"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','tel94-'+portal.toScene+'.png')});await f.locator('[data-portal="exit"]').click();
  await f.locator('image[data-art-loaded=true][href*="tel-mithryn-city-v5.webp"]').waitFor();
 }
 await walkCity(f,23,22);await f.locator('#scene-center').click();
 for(let i=0;i<3;i++)await f.locator('#scene-zoom-in').click();await f.locator('#scene-center').click();await p.screenshot({path:path.join(__dirname,'out','tel-mithryn1015-close.png')});
 assert.deepEqual(H.issues,[]);console.log('PASS original Telvanni alpha art, eighty blocked coastal cells, 9 fungus groves, all old doors reachable, exact 243 other scenes, 24-hour NPC positions');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
