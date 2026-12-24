const paleHistory=require('./pale-history');
const telCanonical=require('../../tools/art/tel-canonical-1015.json');
const canonical=require('../../tools/art/skaal-canonical-1014.json');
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
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),S=require('./setup'),rev=require('../../tools/art/skaal-city-revision.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Кузнец',race:'nord',sign:'warrior'},{uid:'p2',name:'Литейщик',race:'nord',sign:'warrior'}]}),read=()=>H.store['sessions/'+code].doc;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const city=await gm.evaluate(()=>MareCityMaps.cities.find(c=>c.id==='skaal'));
  await gm.evaluate(c=>{gmMapPickSettle(c.hold+'|'+c.name);gmMapSetParty();},city);await S.until('arrived',()=>read().partyPos?.name===city.name);
  await gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},city.id);
  const a=await p1.evaluate(async()=>{
    const M=MareCityMaps,S=MareStations,G=GridCore,C=MareNpcCatalog,R=MareNpcSchedule,sceneId='skaal-city',s=M.get(sceneId),g=M.grid(sceneId),st=S.list(sceneId),pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],entry=s.points[0],seen=G.reachable(g,entry,null,g.w*g.h*5),bad=[],collision=[],access=[];
    for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
    for(let t=0;t<1440;t+=60){
     const used=new Set;for(const n of C.list){const p=R.effective(n,t);if(p.sceneId!==sceneId)continue;const k=G.key(p.x,p.y);if(used.has(k)||!G.passable(g,p.x,p.y))collision.push([n.id,t,k]);used.add(k);}
     for(const station of st){let ok=false;for(let y=0;y<g.h&&!ok;y++)for(let x=0;x<g.w;x++)if(seen.has(G.key(x,y))&&!used.has(G.key(x,y))&&S.nearby(g,{x,y},station)){ok=true;break;}if(!ok)access.push([station.id,t]);}
    }
    const occupied=new Set(C.list.map(n=>R.effective(n,720)).filter(n=>n.sceneId===sceneId).map(n=>G.key(n.x,n.y)));
    // Two distant station targets, mutually invisible as interaction buttons.
    const forge=st.find(x=>x.id==='outside:forge'),smelter=st.find(x=>x.type==='smelter');
    const locate=(station,other)=>{for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(seen.has(G.key(x,y))&&!occupied.has(G.key(x,y))&&S.nearby(g,{x,y},station)&&!S.nearby(g,{x,y},other))return{x,y};};
    const near1=locate(forge,smelter);occupied.add(G.key(near1.x,near1.y));const near2=locate(smelter,forge);
    const stale={status:'active',partyPos:{name:'Деревня Скаалов',hold:'Схолстейм'},sceneControl:{id:'migration',rev:0,enabled:true,mode:'city',cityId:'skaal',cityVersion:M.version},participants:{p:{name:'Игрок',curHp:100,maxHp:100,speed:30}},cityScenes:{skaal:{positions:{p:{sceneId,mapVersion:1,x:2,y:24,rev:4}}}}};
    const v=MareCitySession.view(stale,'p');
    const textures=[];for(const name of ['skaal-fur-pelt','skaal-herb-tray','exterior/skaal-greathall','exterior/skaal-cottage-a','exterior/skaal-cottage-b']){const i=new Image();i.src='img/scenes/objects/'+name+'.webp';await i.decode();const cv=document.createElement('canvas');cv.width=i.naturalWidth;cv.height=i.naturalHeight;const c=cv.getContext('2d');c.drawImage(i,0,0);const bytes=c.getImageData(0,0,cv.width,cv.height).data;let empty=0,solid=0;for(let j=3;j<bytes.length;j+=4){if(bytes[j]===0)empty++;if(bytes[j]>220)solid++;}textures.push([i.naturalWidth,i.naturalHeight,empty,solid]);}
    return {sceneId,mapVersion:M.sceneVersion(sceneId),pack:pack(s),other:M.scenes.filter(n=>n.id!==sceneId).map(pack),bad,collision,access,st,old:S.list('skaal-baldor').map(x=>x.id),forge:{station:forge,near:near1},smelter:{station:smelter,near:near2},far:entry,stale:{canEnter:v.canEnter,pos:v.pos,reason:v.reason,mapVersion:v.mapVersion},props:MareMapProps.create(s).map(x=>x.type),textures,audit:M.audit(),npcAudit:C.audit()};
  });
  assert.equal(sha(rev.before),rev.beforeSha);assert.equal(sha(canonical.before),rev.afterSha);assert.equal(sha(a.pack),canonical.afterSha);assert.equal(sha(paleHistory.oldScenes(a.other).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>{const reach=reachCities.scenes.find(x=>x.id===row[0]);if(reach)return reach.before;const eastmarch=eastmarchCities.scenes.find(x=>x.id===row[0]);if(eastmarch)return eastmarch.before;const rural=ruralCities.scenes.find(x=>x.id===row[0]);if(rural)return rural.before;if(row[0]===ivarsteadCity.id)return ivarsteadCity.before;if(row[0]===dragonBridgeCity.id)return dragonBridgeCity.before;if(row[0]===riverwoodCity.id)return riverwoodCity.before;if(row[0]===ravenCity.id)return ravenCity.before;const rift=riftExteriors.scenes.find(x=>x.id===row[0]);if(rift)return rift.before;if(row[0]===solitudeCity.id)return solitudeCity.before;if(row[0]===markarthCity.id)return markarthCity.before;if(row[0]===windhelmCity.id)return windhelmCity.before;if(row[0]===dawnstarCity.id)return dawnstarCity.before;if(row[0]===morthalCity.id)return morthalCity.before;const w=winterholdExteriors.scenes.find(x=>x.id===row[0]);if(w)return w.before;if(row[0]===falkreathCity.id)return falkreathCity.before;if(row[0]===whiterunCity.id)return whiterunCity.before;const before=winterholdRooms.scenes.find(x=>x.id===row[0])?.before;if(before)return before;const r=rev.visualRooms.find(x=>x.id===row[0]);return r?[...row.slice(0,6),r.beforeArt]:row;})),rev.otherSha);
  for(const r of rev.visualRooms){const row=a.other.find(x=>x[0]===r.id);assert.equal(sha(row.slice(0,6)),r.geomSha);assert.equal(row[6],r.afterArt);}
  assert.deepEqual(a.pack[2].filter(x=>rev.before[2].some(q=>q.id===x.id)).map(x=>[x.id,x.name]),rev.before[2].map(x=>[x.id,x.name]));const ports=p=>p.map(x=>[x.id,x.toScene,x.toPortal]);assert.deepEqual(ports(a.pack[3]),ports(rev.before[3]));const pt=id=>a.pack[2].find(x=>x.id===id);assert.ok(pt("great-hall").x>pt("well").x&&pt("shaman").x>pt("well").x&&pt("baldor").x<pt("well").x&&pt("cook-shed").x>pt("well").x);
  assert.deepEqual(a.bad,[]);assert.deepEqual(a.collision,[]);assert.deepEqual(a.access,[]);assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);
  assert.equal(a.st.length,9);assert.equal(a.st.filter(x=>x.type==='forge').length,1);assert.deepEqual(a.forge.station.cells,[{x:12,y:15}]);assert.equal(a.st.filter(x=>x.type==='workbench').length,2);assert.equal(a.st.filter(x=>x.type==='tanning').length,2);assert.equal(a.st.filter(x=>x.type==='cooking-pot').length,1);
  assert.ok(['workbench:8:2','grindstone:9:4','anvil:8:5','forge:9:6','tanning:1:5'].every(x=>a.old.includes(x)));
  assert.ok(a.props.includes('well')&&a.props.filter(x=>x==='fence-wood').length===4&&a.props.filter(x=>x==='pine-snow').length>10&&a.props.includes('chopping-block'));
  assert.ok(a.textures.every((x,j)=>j<2?x[0]===256&&x[1]===256&&x[2]>5000&&x[3]>5000:x[0]<=768&&x[1]<=768&&x[2]>5000&&x[3]>5000));assert.ok(a.stale.canEnter&&!a.stale.pos&&a.stale.mapVersion===3&&a.stale.reason.includes('Карта обновлена'));
  await gm.evaluate(([code,a,id])=>firebase.firestore().doc('sessions/'+code).update({['cityScenes.'+id+'.positions.p1']:{...a.forge.near,sceneId:a.sceneId,mapVersion:a.mapVersion,rev:1},['cityScenes.'+id+'.positions.p2']:{...a.smelter.near,sceneId:a.sceneId,mapVersion:a.mapVersion,rev:1},clockMinute:720,timePeriod:'День'}),[code,a,city.id]);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),s1='[data-station="'+a.forge.station.id+'"]',s2='[data-station="'+a.smelter.station.id+'"]';
  await f1.locator(s1).waitFor();await f2.locator(s2).waitFor();assert.equal(await f1.locator(s2).count(),0);assert.equal(await f2.locator(s1).count(),0);
  await f1.locator('#scene-fit').click();await p1.screenshot({path:path.join(__dirname,'out','skaal1014-exterior.png')});
  await f2.locator('#scene-center').click();for(let i=0;i<3;i++)await f2.locator('#scene-zoom-in').click();await f2.locator('#scene-center').click();await p2.screenshot({path:path.join(__dirname,'out','skaal1014-workshop.png')});
  await f1.locator(s1).click();await p1.locator('#station-visit').waitFor();assert.match(await p1.locator('#station-visit-title').innerText(),/Кузница/i);
  await f2.locator(s2).click();await p2.locator('#station-visit').waitFor();assert.match(await p2.locator('#station-visit-title').innerText(),/Плавильня/i);
  await p1.evaluate(()=>brewPotion());assert.match(await p1.locator('#station-visit-message').textContent(),/другой станок/);
  await gm.evaluate(([code,a,id])=>firebase.firestore().doc('sessions/'+code).update({['cityScenes.'+id+'.positions.p2']:{x:a.far.x,y:a.far.y,sceneId:a.sceneId,mapVersion:a.mapVersion,rev:2}}),[code,a,city.id]);
  await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===2);await p2.evaluate(()=>smeltItem(0));assert.match(await p2.locator('#station-visit-message').textContent(),/Позиция у станка изменилась/);
  assert.deepEqual(H.issues,[]);
  console.log('PASS revised Skaal exterior; original eight portals and forge ID; eight real additional outdoor stations, actual two-player range and LOS, stale and wrong profession denied; all 24h passable; four room art-only changes; exact 243 other geometries.');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
