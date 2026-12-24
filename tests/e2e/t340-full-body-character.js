const assert=require('node:assert/strict'),path=require('node:path'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'fullhero',email:'full@x',displayName:'Герой'},{viewport:{width:1440,height:900}});
 await p.evaluate(()=>{dismissOnboarding();creationState.done=false;updateAll();});
 const result=await p.evaluate(async()=>{
  const keys=Object.keys(MareFullActorAnchors),missing=[];
  for(const key of keys){const im=new Image();im.src='img/scenes/actors/full/'+key+'.webp';try{await im.decode();if(im.naturalWidth!==320||im.naturalHeight!==525)missing.push(key);}catch{missing.push(key);}}
  const races=[...document.getElementById('char-race').options].map(o=>o.value).filter(Boolean);
  return{keys,missing,races};
 });
 assert.equal(result.keys.length,20);assert.deepEqual(result.missing,[]);
 for(const gender of ['male','female'])for(const race of result.races.filter(r=>result.keys.includes(r+'-'+gender))){
   await p.locator('#char-race').selectOption(race);await p.locator('#char-gender').selectOption(gender);
   await p.locator('#creation-actor-art [data-full-actor-body="'+race+'-'+gender+'"]').waitFor({state:'attached'});
 }
 await p.locator('#char-race').selectOption('khajiit');await p.locator('#char-gender').selectOption('female');
 await p.locator('#creation-actor-preview').scrollIntoViewIfNeeded();
 await p.screenshot({path:path.join(__dirname,'out','full-body-creation-desktop.png')});
 await p.setViewportSize({width:390,height:844});await p.locator('#creation-actor-preview').scrollIntoViewIfNeeded();
 const size=await p.locator('#creation-actor-art').boundingBox();assert(size.height>=175);assert(size.width<=390);
 await p.screenshot({path:path.join(__dirname,'out','full-body-creation-mobile.png')});
 assert.equal(await p.evaluate(()=>creationState.done),false);
 assert.deepEqual(H.issues,[]);
 console.log('PASS 20 original full-body race/gender models decode, all selections update, desktop and mobile, creation state intact');
 }finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
