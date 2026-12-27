const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{const {gm,players:[p],H,code}=await S.setupSession({players:[{uid:'p1',name:'Астрид',race:'nord'}]});try{
 const party=()=>H.store['sessions/'+code].doc;
 await p.evaluate(()=>{dismissOnboarding();creationState.done=false;updateAll();});
 const assets=await p.evaluate(async()=>{let failures=[],count=0;for(const k of Object.keys(MareFullActorAnchors)){const [r,g]=k.split('-');for(const opt of MareActorAppearance.options(r,g).filter(x=>x.src)){count++;const im=new Image();im.src=opt.src;try{await im.decode();if(im.naturalHeight<140)failures.push(k);}catch{failures.push(k);}}}return{failures,count};});
 assert.equal(assets.count,80);assert.deepEqual(assets.failures,[]);
 // Choose a race not in the baseline authored-pose pack so standalone
 // fallback, sheet data and remote representation can be tested independently.
 await p.locator('#char-race').selectOption('breton');await p.locator('#char-gender').selectOption('female');
 const stats=await p.evaluate(()=>[creationStatSpent(),creationSkillSpent(),stBuildSheet().stats]);
 assert.equal(await p.locator('#creation-appearance-options [data-appearance-choice]').count(),5);
 await p.locator('#creation-appearance-options [data-appearance-choice=warpaint]').click();await p.locator('#creation-actor-art [data-appearance-preset=warpaint]').waitFor({state:'attached'});assert.equal(await p.locator('#char-appearance').inputValue(),'warpaint');assert.equal(await p.locator('#creation-appearance-options [data-appearance-choice=warpaint]').getAttribute('aria-pressed'),'true');
 await p.locator('#char-appearance').selectOption('wanderer');await p.locator('#creation-actor-art [data-appearance-preset=wanderer]').waitFor({state:'attached'});
 await p.locator('#char-appearance').selectOption('veteran');
 await p.locator('#creation-actor-art [data-appearance-preset="veteran"]').waitFor({state:'attached'});
 assert.match(await p.locator('#creation-actor-art [data-appearance-preset="veteran"]').getAttribute('href'),/breton-female-veteran.webp$/);
 await p.locator('#char-appearance').selectOption('alternate');
 await p.locator('#creation-actor-art [data-appearance-preset="alternate"]').waitFor({state:'attached'});
 assert.deepEqual(await p.evaluate(()=>[creationStatSpent(),creationSkillSpent(),stBuildSheet().stats]),stats);
 assert.equal(await p.evaluate(()=>stBuildSheet().appearanceId),'alternate');
 await S.until('shared appearance',()=>party().participants.p1.sceneActorProfile?.appearanceId==='alternate');
 assert.equal(await gm.evaluate(()=>MareSharedActor.sanitize({raceId:'breton',gender:'female',appearanceId:'../../other'}).appearanceId),'default');
 assert.equal(await gm.evaluate(()=>MareSharedActor.sanitize({raceId:'breton',gender:'female'}).appearanceId),'default');
 await p.locator('#creation-actor-preview').scrollIntoViewIfNeeded();
 await p.screenshot({path:path.join(__dirname,'out','appearance-creator-pc.png')});
 await p.setViewportSize({width:390,height:844});await p.locator('#creation-actor-preview').scrollIntoViewIfNeeded();
 assert(await p.locator('#char-appearance').isVisible());
 const width=await p.locator('#creation-actor-preview').boundingBox();assert(width.width<=390);
 await p.screenshot({path:path.join(__dirname,'out','appearance-creator-mobile.png')});
 // The persisted record is read independently of transient editor state.
 await p.evaluate(()=>{finishCreation();saveLocalStorage(true);});
 const sheet=await p.evaluate(()=>stBuildSheet());assert.equal(sheet.appearanceId,'alternate');assert(sheet.creationState.done);
 await p.evaluate(s=>{document.getElementById('char-appearance').value='default';applyCharacterData(s);},sheet);
 assert.equal(await p.evaluate(()=>stBuildSheet().appearanceId),'alternate');
 assert(await p.locator('#creation-actor-preview').isHidden());
 const result=await p.evaluate(s=>{const host=document.createElement('div');host.id='appearance-test-scene';document.body.append(host);const visual=MareSharedActor.fromSheet(s);MareFullActorVisual.build(host,visual);const alt=host.querySelector('[data-appearance-preset]')?.getAttribute('href');MareFullActorVisual.build(host,{...visual,equipment:[{id:'helmet',name:'Шлем',armorType:'Тяжёлая',material:'iron',variant:'iron-helm'}]});const helmetHides=!host.querySelector('[data-appearance-preset]');MareFullActorVisual.build(host,{...visual,appearanceId:'default'});const defaultHides=!host.querySelector('[data-appearance-preset]');host.remove();return{alt,helmetHides,defaultHides};},sheet);
 assert.match(result.alt,/appearance\/breton-female-alternate.webp$/);assert(result.helmetHides);assert(result.defaultHides);
 await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.stBuildSheet&&stBuildSheet().appearanceId==='alternate');
 await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>party().partyPos?.name==='Вайтран');
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
 await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('[data-action=character]').click();await f.locator('#scene-portrait [data-appearance-preset=alternate]').waitFor({state:'attached'});
 assert.deepEqual(H.issues,[]);console.log('PASS 80 decode, thumbnail gallery and 5 presets, race/sex art editor, no stat change, profile whitelist, finish/reload, mobile and helmet concealment');
 }finally{await S.cleanup?.();await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
