const assert=require('node:assert/strict');
const path=require('node:path');
const H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'architecture29',email:'architecture@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});
 await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(async()=>{
  const M=MareCityMaps,ss=M.scenes,errors=[],structures=[];
  for(const s of ss){
   const image=new Image();image.src=MareMapMaterials.artUrl(s.art);await image.decode();
   if(!image.naturalWidth||!image.naturalHeight)errors.push(s.id);
   for(const p of MareMapProps.create(s).filter(q=>q.structure)){
    const z=p.structure,svg=MareMapProps.structureUrl(p),expected= Math.max(3,Math.round(z.run*48/(z.kind==='bridge'?(z.material==='wood'?10:22):(z.material==='wood'?11:13))));
    if(p.stretch||z.run!==(z.axis==='x'?p.w:p.h)||z.span!==(z.axis==='x'?p.h:p.w)||z.treads!==expected||!svg.startsWith('data:image/svg+xml')||decodeURIComponent(svg).includes('<image'))errors.push([s.id,p.id]);
    const im=new Image();im.src=svg;await im.decode();if(im.naturalWidth!==p.w*48||im.naturalHeight!==p.h*48)errors.push([s.id,p.id,'aspect']);
    structures.push({scene:s.id,...z,x:p.x,y:p.y});
   }
  }
  return{count:ss.length,errors,structures,audit:M.audit()};
 });
 assert.equal(a.count,248);assert.equal(a.structures.length,69);assert.deepEqual(a.audit,[]);assert.deepEqual(a.errors,[]);
 assert.equal(a.structures.filter(s=>s.scene==='markarth-city'&&s.kind==='bridge').length,4);
 assert.equal(a.structures.filter(s=>s.scene==='windhelm-gnisis'&&s.kind==='stairs').length,1);
 assert.deepEqual(a.structures.filter(s=>s.scene==='winterhold-city').map(s=>s.treads),[11,11,7]);
 for(const id of ['whiterun-city','riften-city','solitude-city','falkreath-city','markarth-city','windhelm-city','morthal-city','dawnstar-city','winterhold-city','raven-rock-city']){
  await f.locator('#scene-select').selectOption(id);
  await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('#scene-fit').click();
  await p.screenshot({path:path.join(__dirname,'out','city29-'+id+'.png')});
 }
 await p.close();assert.deepEqual(H.issues,[]);
 console.log('PASS 248 map assets decoded, 69 world-scale structures, correct SVG fallback dimensions, four Markarth bridges, three Winterhold flights, 10 actual game screens');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
