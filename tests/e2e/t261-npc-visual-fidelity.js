const paleLocations=require('../../tools/art/pale-npc-location-revisions.json');
const assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto'),S=require('./setup');
const ledger=require('../../tools/art/npc-visual-corrections.json');
const relocations=require('../../tools/art/npc-position-revisions.json');
const portraits=require('../../tools/art/npc-portrait-revisions.json');
const drivers=require('../../tools/art/npc-carriage-revisions.json');
const canonical=require('../../tools/art/npc-canonical-identity-corrections.json');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc;
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await p.evaluate(async()=>{
   const all=MareNpcRoster,actors=MareNpcCatalog.list,A=MareActorVisual,C=MareNpcCatalog;
   const look=n=>{const s=A.spec(C.visual(n));return{race:n.race,gender:n.gender,body:s.bodyKey}};
   const elders=actors.filter(n=>n.race==='elder').map(n=>({id:n.id,...look(n)}));const children=actors.filter(n=>n.child).map(n=>({id:n.id,...look(n)}));
   const bodies=[];for(const k of ['elder-cloth','elder-cloth-female','elder-robe','elder-robe-female','child-human-cloth','child-human-cloth-female','child-redguard-cloth','child-redguard-cloth-female']){const i=new Image();i.src='img/scenes/actors/'+k+'.webp';await i.decode();const cv=document.createElement('canvas');cv.width=i.naturalWidth;cv.height=i.naturalHeight;const c=cv.getContext('2d');c.drawImage(i,0,0);const a=c.getImageData(0,0,cv.width,cv.height).data;let empty=0,solid=0;for(let j=3;j<a.length;j+=4){if(a[j]===0)empty++;if(a[j]>220)solid++;}bodies.push([k,cv.width,cv.height,empty,solid]);}
   return {shape:all.map(({gender,race,...n})=>n),meta:all.map(n=>[n.id,n.race||'',n.gender||'']),unknown:actors.filter(n=>!n.race||!n.gender).map(n=>[n.id,n.race]),elders,children,bodies,known:['npc-777976c8b7e5','npc-db7357fa6132','npc-f9e3c279283d','npc-4517aba7c8ed','npc-7c8216ab74b5','npc-dfd6e14cb08d','npc-20d866014051'].map(id=>[id,look(C.get(id))]),audit:C.audit()};
  });
  // Preserve the original roster fingerprint even after intentional room
  // revisions: only coordinates explicitly recorded and verified may differ.
  const relocated=new Map(relocations.changes.map(n=>[n.id,n]));
  assert.equal(relocated.size,31);
  for(const entry of relocations.changes){const n=data.shape.find(n=>n.id===entry.id);assert.equal(n.sceneId,entry.sceneId);assert.deepEqual({x:n.x,y:n.y},entry.to,entry.id);}
  const added=new Map(portraits.additions.map(n=>[n.id,n]));
  assert.ok(added.size>=13);assert.equal(added.size,portraits.additions.length);assert.ok(portraits.additions.every(e=>e.from===false&&e.to===true));
  for(const entry of portraits.additions){const n=data.shape.find(n=>n.id===entry.id);assert.equal(n.hasPortrait,entry.to);assert.equal(n.name,entry.name);}
  const relocatedSites=new Map(paleLocations.changes.map(n=>[n.id,n]));for(const c of paleLocations.changes)assert.deepEqual(data.shape.find(n=>n.id===c.id).locations,c.to);
  const driverMoves=new Map(drivers.moves.map(d=>[d.id,d]));assert.equal(driverMoves.size,4);
  for(const entry of drivers.moves){const n=data.shape.find(n=>n.id===entry.id);for(const [field,value] of Object.entries(entry.to))assert.equal(n[field],value,entry.id+' '+field);}
  assert.equal(drivers.additions.length,1);const addedDriverIds=new Set(drivers.additions.map(d=>d.id));for(const entry of drivers.additions){const {gender,race,...expected}=entry.record;assert.deepEqual(data.shape.find(n=>n.id===entry.id),{...expected,...(added.has(entry.id)?{hasPortrait:added.get(entry.id).to}:{})});}
  const canonicalChanges=new Map(canonical.changes.map(c=>[c.id,c]));
  for(const c of canonical.changes){const n=data.shape.find(n=>n.id===c.id),m=data.meta.find(n=>n[0]===c.id);assert.ok(n&&m);if(c.genderTo)assert.equal(m[2],c.genderTo);if(c.raceTo)assert.equal(m[1],c.raceTo);if(c.sceneIdFrom){assert.equal(n.sceneId,c.sceneId);assert.deepEqual([n.x,n.y],c.position);assert.equal(n.locations[0].place,c.locationTo);}}
  const normalized=data.shape.filter(n=>!addedDriverIds.has(n.id)).map(n=>{let base=relocated.has(n.id)?{...n,x:relocated.get(n.id).from.x,y:relocated.get(n.id).from.y}:n;if(driverMoves.has(n.id))base={...base,...driverMoves.get(n.id).from};if(added.has(n.id))base={...base,hasPortrait:added.get(n.id).from};if(relocatedSites.has(n.id))base={...base,locations:relocatedSites.get(n.id).from};const c=canonicalChanges.get(n.id);if(c?.sceneIdFrom)base={...base,sceneId:c.sceneIdFrom,x:c.positionFrom[0],y:c.positionFrom[1],locations:base.locations.map(l=>l.place===c.locationTo?{...l,place:c.locationFrom}:l)};return base;});
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex'),'c7cfff986004531b247372eba8bf3e829bcb6eeb0b10cfa290a963f345592893');
  const meta=new Map(data.meta.map(([id,r,g])=>[id,{race:r,gender:g}]));
  assert.equal(ledger.changes.length,141);
  for(const entry of ledger.changes)for(const [field,change] of Object.entries(entry.changes))assert.equal(meta.get(entry.id)[field],canonicalChanges.get(entry.id)?.[field+'To']||change.to,entry.id+' '+field);
  assert.deepEqual(data.unknown.sort(),[['npc-7a0178920351','dog'],['npc-df75d5ab456d','dog']].sort());
  assert.equal(data.elders.length,14);assert.ok(data.elders.every(e=>e.body.startsWith('elder-')));assert.equal(data.children.length,36);assert.ok(data.children.every(e=>e.body.startsWith('child-')));assert.equal(data.children.find(e=>e.id==='npc-79d69fb64001').body,'child-redguard-cloth-female');assert.ok(data.bodies.every(a=>a[1]===232&&a[2]===232&&a[3]>2000&&a[4]>2000));
  assert.deepEqual(data.known.map(([id,k])=>[k.race,k.gender]),[['nord','male'],['breton','male'],['breton','male'],['dunmer','male'],['redguard','female'],['dunmer','male'],['nord','male']]);
  assert.deepEqual(data.audit,[]);
  await gm.evaluate(()=>{gmMapPickSettle('Рифт|Рифтен');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Рифтен');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='riften';return GmGrid.openCity();});
  const loc=await p.evaluate(()=>{const s=MareCityMaps.get('riften-elgrim'),e=s.points.find(p=>p.id==='entry');return{sceneId:s.id,mapVersion:MareCityMaps.sceneVersion(s.id),x:e.x,y:e.y,rev:1};});
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.riften.positions.p1':loc,clockMinute:720,timePeriod:'День'}),[code,loc]);await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='riften-elgrim');
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-art-loaded=true][href*="riften-elgrim"]').waitFor();await f.locator('[data-npc-id="npc-b82623948935"] [data-actor-body="elder-robe"]').waitFor();await f.locator('[data-npc-id="npc-af44f141efbf"] [data-actor-body="elder-robe-female"]').waitFor();
  await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','npc73-elgrim-hafjorg.png')});
  const childLoc=await p.evaluate(()=>{const s=MareCityMaps.get('riften-orphanage'),e=s.points.find(p=>p.id==='entry');return{sceneId:s.id,mapVersion:MareCityMaps.sceneVersion(s.id),x:e.x,y:e.y,rev:2};});
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.riften.positions.p1':loc}),[code,childLoc]);await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='riften-orphanage');
  await f.locator('image[data-art-loaded=true][href*="riften-orphanage"]').waitFor();await f.locator('[data-npc-id="npc-3e4ae3de857f"] [data-actor-body="child-human-cloth"]').waitFor();await f.locator('[data-npc-id="npc-9e13aa9d804e"] [data-actor-body="child-human-cloth-female"]').waitFor();
  await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','npc73-orphanage.png')});assert.deepEqual(H.issues,[]);
  console.log('PASS 141 source-corrected visual records, all 537 humanlike NPCs have verified gender/race, dogs species only, 14 elders, 36 children and eight alpha bodies, 31 precise coordinate migrations, all other roster fields exact & actual Elgrim/Hafjorg and orphanage models');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
