const assert=require('node:assert/strict');const H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'art',email:'art@x',displayName:'Игрок'},{viewport:{width:390,height:844},touch:true});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').tap();
 const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const r=await f.locator('body').evaluate(async()=>{
  const P=MareMapProps,M=MareMapMaterials,loaded=await Promise.all(Object.keys(P.labels).map(async k=>{const im=new Image();im.src=P.url(k);await im.decode();return [im.naturalWidth,im.naturalHeight];}));
  const mixed=await Promise.all(['stone','crypt','cave','mine','dwemer','ice','ash','grass','dirt','rock'].map(async k=>{const im=new Image();im.src=M.url('mixed-'+k);await im.decode();return [im.naturalWidth,im.naturalHeight];}));
  const required={'whiterun-arcadia':['alchemy','counter','bookshelf'],'whiterun-warmaidens':['forge','anvil','workbench','grindstone','tanning'],'whiterun-dragonsreach':['throne','enchanter','alchemy'],'whiterun-bannered-mare':['bar','hearth','cooking-pot','table-long','table-round'],'markarth-city':['smelter']};
  const stations=Object.entries(required).every(([id,types])=>types.every(type=>P.create(MareCityMaps.get(id)).some(o=>o.type===type)));
  const scenes=[...MareCityMaps.scenes.filter(s=>s.art),...MareDungeonMaps.list.map(x=>MareDungeonMaps.get(x.id))],errors=[];let count=0;
  for(const s of scenes){const set=new Set();for(const a of P.create(s)){count++;for(const p of a.cells){const k=p.x+'_'+p.y;if(set.has(k)||s.rows[p.y][p.x]!==a.char||P.byCell(s,p.x,p.y)?.id!==a.id)errors.push([s.id,k]);set.add(k);}}}
  return {stations,loaded,mixed,count,maps:scenes.length,errors,atlas:Object.keys(MareDungeonCanonicalProfiles).length,sourceCount:MareDungeonMaps.list.filter(n=>MareDungeonMaps.get(n.id).layoutSource.startsWith('https://primagames.com/')).length,authorCount:MareDungeonMaps.list.filter(n=>MareDungeonMaps.get(n.id).layoutSource==='project-author-approved').length,unique:new Set(MareDungeonMaps.list.map(x=>MareDungeonMaps.get(x.id).rows.join('/'))).size,small:MareDungeonMaps.get('dungeon-auto-gx54bb').points.length,large:MareDungeonMaps.get('dungeon-auto-14nlua8').points.length};
 });
 assert.equal(r.stations,true);assert.equal(r.loaded.length,134);assert.ok(r.loaded.every(a=>a.every(n=>n>0&&n<=256)));assert.ok(r.mixed.every(a=>a.every(n=>n===384)));assert.equal(r.maps,582);assert.equal(r.unique,334);assert.equal(r.atlas,334);assert.equal(r.sourceCount,333);assert.equal(r.authorCount,1);assert.ok(r.small<r.large);assert.deepEqual(r.errors,[]);assert.deepEqual(H.issues,[]);
 console.log('PASS 134 props, 10 mixed textures, '+r.count+' non-overlapping placements, '+r.atlas+' individually authored maps (333 atlas, 1 original) and '+r.unique+' distinct layouts');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
