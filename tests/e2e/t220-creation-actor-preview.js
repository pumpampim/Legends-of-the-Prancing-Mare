const assert=require('node:assert/strict'),path=require('node:path'),H=require('./lib');
(async()=>{await H.launch();try{
 for(const [w,h] of [[1440,900],[390,844]]){
   const p=await H.openPage('index.html',{uid:'creation'+w,email:'test@x',displayName:'Игрок'},{viewport:{width:w,height:h}});
   await p.evaluate(()=>{dismissOnboarding();creationState.done=false;updateAll();});
   await p.locator('#creation-actor-preview').waitFor();
   await p.locator('#char-race').selectOption('argonian');await p.locator('#creation-actor-art [data-actor-body="argonian-cloth"]').waitFor({state:'attached'});
   await p.locator('#char-name').fill('Аргонианин');assert.equal(await p.locator('#creation-actor-name').textContent(),'Аргонианин');
   await p.locator('#creation-actor-preview').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(__dirname,'out','window33-creation-'+w+'.png')});
   assert.equal(await p.evaluate(()=>creationState.done),false);await p.evaluate(()=>finishCreation());await p.locator('#creation-actor-preview').waitFor({state:'hidden'});
   assert.equal(await p.evaluate(()=>creationState.done),true);await p.close();
 }assert.deepEqual(H.issues,[]);console.log('PASS creation preview selecting a race desktop/mobile, unchanged creation state until actual finish');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
