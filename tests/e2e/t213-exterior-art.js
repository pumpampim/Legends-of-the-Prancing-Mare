const paleHistory=require('./pale-history'),pale=require('../../tools/art/pale-split-1016.json');
const assert=require('node:assert/strict');
const crypto=require('node:crypto'),path=require('node:path');
const H=require('./lib'),changes=require('../../tools/art/exterior-geometry-regression.json');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'landscape28',email:'landscape@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});
 await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(async()=>{
  const M=MareCityMaps,ss=M.scenes.filter(s=>!s.interior),errors=[];
  const data=ss.map(s=>[s.id,s.rows,s.points,s.portals,s.buildings,M.sceneVersion(s.id)]);
  for(const s of ss){const i=new Image();i.src=MareMapMaterials.artUrl(s.art);await i.decode();if(i.naturalWidth!==s.w*48||i.naturalHeight!==s.h*48)errors.push([s.id,i.naturalWidth,i.naturalHeight]);}
  const assets='nord-cottage nord-merchant nord-tavern jorrvaskr dragonsreach nord-temple nord-smith forest-hall stable imperial-house imperial-merchant blue-palace rift-house rift-tavern stone-keep snow-house snow-palace dwemer-house cart stall logs cargo well sign lantern bridge-wood birch pine rocks reeds ship tower dwemer-tower ash-house mushroom-tower ash-temple skyforge talos gatehouse stairs-stone windmill fountain orc-longhouse orc-watchtower orc-gate orc-trapdoor'.split(' ');
  for(const name of assets){const im=new Image();im.src='img/scenes/objects/exterior/'+name+'.webp';await im.decode();if(!im.naturalWidth||!im.naturalHeight)errors.push(name);}
  return{data,errors,audit:M.audit(),count:ss.length,assets:assets.length};
 });
 const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
 for(const c of changes){assert.equal(hash(c.before),c.beforeSha);assert.equal(hash(a.data.find(x=>x[0]===c.id)),c.afterSha);}
 for(const c of pale.afterExteriors)assert.equal(hash(a.data.find(x=>x[0]===c.id)),c.sha);
 const normalized=paleHistory.oldExteriors(a.data).map(x=>changes.find(c=>c.id===x[0])?.before||x);
 assert.equal(a.count,34);assert.equal(a.assets,46);assert.deepEqual(a.errors,[]);assert.deepEqual(a.audit,[]);
 assert.equal(crypto.createHash('sha256').update(JSON.stringify(normalized.filter(s=>!['mor-khazgur-city','old-hroldan-city','raven-rock-city'].includes(s[0])))).digest('hex'),'d7ad2029f2a73e8e9d80e4b4805bfaec97343ecb95366a2bd61fb4503c2562b9');
 // Only Karthwasten exterior was revised and the new mine settlement added.
 assert.equal(crypto.createHash('sha256').update(JSON.stringify(normalized.filter(s=>!['karthwasten-city','left-hand-mine-city','mor-khazgur-city','old-hroldan-city','raven-rock-city'].includes(s[0])))).digest('hex'),'ba5bf0feb87b01c0b79c4215930911eda2d4df96126b29183763f0d83fb02738');
 for(const id of ['whiterun-city','riften-city','solitude-city','falkreath-city','markarth-city','windhelm-city','raven-rock-city']){
  await f.locator('#scene-select').selectOption(id);
  await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('#scene-fit').click();
  await p.screenshot({path:path.join(__dirname,'out','city28-'+id+'.png')});
 }
 await p.close();assert.deepEqual(H.issues,[]);
 console.log('PASS 34 high-resolution exterior maps, 46 outdoor assets decode, unchanged grid geometry, landmarks/doors and all routes, 7 actual game screenshots');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
