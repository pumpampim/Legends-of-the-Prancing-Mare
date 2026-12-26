const assert=require('node:assert/strict'),path=require('node:path'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'fitted-gear',email:'fit@x',displayName:'Герой'},{viewport:{width:1440,height:900}});
 const result=await p.evaluate(async()=>{
  finishCreation();updateAll();
  const host=document.createElement('div');host.id='fit-check';host.style.cssText='position:fixed;inset:30px auto auto 30px;width:440px;height:680px;background:#1a201b;z-index:10000';document.body.append(host);
  const errors=[],refs=new Set();let rendered=0,armor=0,robes=0,bodyCount=0;
  const isNumber=n=>Number.isFinite(Number(n));
  const names=Object.keys(MareFullActorFit.garments);
  const actual=[];
  for(const name of names){const robe=name.startsWith('robe-'),variant=robe?name:name.slice(6)+'-chest';if(MareItemVisual.safeIcon(variant))actual.push({kind:name,variant,robe});}
  for(const [key,a] of Object.entries(MareFullActorAnchors)){
   const [raceId,gender]=key.split('-');bodyCount++;
   for(const g of actual){
    const hero={raceId,gender,equipment:[{id:g.robe?'robe':'chest',material:g.robe?'cloth':'steel',variant:g.variant,armorType:g.robe?'':'Тяжёлая'}]};
    MareFullActorVisual.build(host,hero);const svg=host.querySelector('svg'),mesh=svg.querySelector('[data-fitted-garment]'),patches=[...svg.querySelectorAll('[data-full-fit-patch]')],worn=svg.querySelector('[data-full-layer='+ (g.robe?'robe':'chest')+']');
    const data=MareFullActorFit.garments[g.kind];
    if(!mesh||mesh.getAttribute('data-fitted-garment')!==g.kind||patches.length!==(g.robe?8:6)||!worn?.getAttribute('href')?.endsWith('/'+g.kind+'.webp'))errors.push([key,g.kind,'wrong mesh']);
    if(!svg.querySelector('[data-full-neck-front]'))errors.push([key,g.kind,'no neck occlusion']);
    if(!g.robe&&(!svg.querySelector('[data-full-underlayer]')||!svg.querySelector('[data-full-trouser-extension]')))errors.push([key,g.kind,'no worn underlayer']);
    if(g.robe&&svg.querySelector('[data-full-trouser-extension]'))errors.push([key,g.kind,'robe should not expose trousers']);
    for(const node of patches){
     const matrix=node.getAttribute('transform')?.match(/^matrix\(([^)]+)\)$/)?.[1].split(' ');
     if(matrix?.length!==6||!matrix.every(isNumber))errors.push([key,g.kind,'invalid affine']);
     const clip=node.parentElement.getAttribute('clip-path')?.match(/^url\(#(.+)\)$/)?.[1];
     if(!clip||!svg.querySelector('#'+CSS.escape(clip)))errors.push([key,g.kind,'missing clip']);
     refs.add(node.getAttribute('href'));
    }
    const before=svg.outerHTML;MareFullActorVisual.build(host,hero);if(host.querySelector('svg')!==svg||host.querySelector('svg').outerHTML!==before)errors.push([key,g.kind,'unnecessary repaint']);
    rendered++;g.robe?robes++:armor++;
   }
  }
  const missing=[];await Promise.all([...refs].map(async src=>{const im=new Image;im.src=src;try{await im.decode()}catch{missing.push(src)}}));host.remove();
  return {rendered,armor,robes,bodyCount,garments:actual.length,refs:refs.size,errors,missing};
 });
 assert.equal(result.bodyCount,20);assert(result.garments>=45,JSON.stringify(result));assert.equal(result.rendered,result.garments*20);assert.deepEqual(result.errors,[]);assert.deepEqual(result.missing,[]);assert.deepEqual(H.issues,[]);
 console.log('PASS measured garment fits across',result.bodyCount,'bodies,',result.garments,'garments,',result.rendered,'combinations; six/eight surface pieces, occlusion, undergarment, no duplicate render,',result.refs,'decoded sources');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1});
