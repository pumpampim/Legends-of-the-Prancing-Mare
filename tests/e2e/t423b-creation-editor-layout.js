const assert=require('node:assert/strict'),H=require('./lib');
(async()=>{await H.launch();try{
 for(const [w,h,touch] of [[320,640,true],[390,844,true],[768,1024,true],[1440,900,false]]){
  const p=await H.openPage('index.html',{uid:'editor'+w,email:'ux@x',displayName:'Игрок'},{viewport:{width:w,height:h},touch});
  await p.evaluate(()=>{dismissOnboarding();creationState.done=false;updateAll()});
  await p.locator('#creation-actor-preview').waitFor();
  await p.locator('#char-name').fill('Аргонианин с очень длинным именем');
  await p.locator('#char-race').selectOption('argonian');
  await p.locator('#char-gender').selectOption('female');
  const sel=p.locator('#char-appearance');
  const geometry=await p.evaluate(()=>{
   const preview=document.getElementById('creation-actor-preview'),pr=preview.getBoundingClientRect();
   const children=[...preview.querySelectorAll('#creation-actor-art,#char-appearance,#creation-face-preview,#creation-appearance-label,.creation-appearance-button')];
   return {overflow:preview.scrollWidth-preview.clientWidth,pageOverflow:document.documentElement.scrollWidth-innerWidth,
    inside:children.every(e=>{const r=e.getBoundingClientRect();return r.left>=pr.left-.5&&r.right<=pr.right+.5}),
    artRight:document.getElementById('creation-actor-art').getBoundingClientRect().right,
    controlsLeft:document.getElementById('char-appearance').getBoundingClientRect().left,
    tap:[...preview.querySelectorAll('.creation-appearance-button')].every(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44}),
    selectWidth:document.getElementById('char-appearance').getBoundingClientRect().width,height:pr.height};
  });
  assert(geometry.overflow<=1&&geometry.pageOverflow<=1&&geometry.inside&&geometry.tap,JSON.stringify({w,geometry}));
  assert(geometry.artRight<=geometry.controlsLeft+.5,JSON.stringify({w,geometry}));
  assert(geometry.selectWidth>=130&&geometry.height<720,JSON.stringify({w,geometry}));
  await sel.focus();await p.keyboard.press('End');await p.keyboard.press('Enter');assert.equal(await sel.inputValue(),'warpaint');
  const b=p.locator('[data-appearance-choice=veteran]');await b.focus();await p.keyboard.press('Space');assert.equal(await sel.inputValue(),'veteran');
  assert.equal(await b.getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('#creation-appearance-label').textContent(),await sel.locator('option:checked').textContent());
  await p.locator('#char-race').selectOption('nord');await p.locator('#char-gender').selectOption('male');assert.equal(await sel.inputValue(),'veteran');
  assert.match(await p.locator('#creation-actor-art [data-appearance-preset=veteran]').getAttribute('href'),/nord-male-veteran.webp$/);
  await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.stBuildSheet&&stBuildSheet().appearanceId==='veteran');
  assert.deepEqual(await p.evaluate(()=>{const s=stBuildSheet();return [s.race,s.gender,s.appearanceId,s.creationState.done]}),['nord','male','veteran',false]);
  const result=await p.evaluate(()=>{const old=stBuildSheet();delete old.appearanceId;delete old.gender;const before=JSON.stringify(old.stats);const r=applyCharacterData(old),s=stBuildSheet();return {r,gender:s.gender,ap:s.appearanceId,statsSame:JSON.stringify(s.stats)===before}});
  assert.deepEqual(result,{r:true,gender:'male',ap:'default',statsSame:true});
  await p.close();
 }assert.deepEqual(H.issues,[]);console.log('PASS creation editor 320/390/768/1440, no overflow or art overlap, 44px touch targets, keyboard selection, race/sex change, interrupted creation reload and legacy migration');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
