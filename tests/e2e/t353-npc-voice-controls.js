const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),id='npc-4bfef109ad68';
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>H.store['sessions/'+code].doc.partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const loc=await p.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};},id);
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':loc,clockMinute:720,timePeriod:'День'}),[code,loc]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('[data-npc-id="'+id+'"]').waitFor();await f.locator('[data-npc-id="'+id+'"]').evaluate(e=>e.click());await f.locator('#scene-npc-talk:enabled').click();await f.locator('[data-choice]').first().waitFor();
  // No real sound file: manifest is empty, no simulated or generated audio is shipped.
  assert.equal(await f.locator('#scene-npc-voice').isVisible(),false);
  const old=JSON.stringify(H.store['characters/p1'].doc);
  await f.locator('body').evaluate((el,id)=>{window.voiceEvents=[];window.Audio=class MockAudio{play(){voiceEvents.push(['play',this.src]);return Promise.resolve();}pause(){voiceEvents.push(['pause',this.src]);}removeAttribute(){this.src='';}load(){}};const text=document.getElementById('scene-npc-greeting').textContent;window.MareNpcVoiceClips[id]=[{text,file:'img/npc-voices/test-greeting.ogg'},{text:'bogus',file:'https://example.invalid/sound.ogg'}];if(MareNpcVoice.find(id,'bogus')||MareNpcVoice.find(id,text+'!'))throw Error('Unsafe or stale audio matched');MareNpcVoice.show(id,text);},id);
  assert.equal(await f.locator('#scene-npc-voice').isVisible(),true);assert.deepEqual(await f.locator('body').evaluate(()=>voiceEvents),[]);
  await f.locator('#scene-npc-voice-toggle').click();assert.equal(await f.locator('#scene-npc-voice-toggle').getAttribute('aria-pressed'),'true');assert.deepEqual(await f.locator('body').evaluate(()=>voiceEvents),[['play','img/npc-voices/test-greeting.ogg']]);
  await f.locator('#scene-npc-voice-replay').click();assert.deepEqual(await f.locator('body').evaluate(()=>voiceEvents.map(x=>x[0])),['play','pause','play']);
  await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').filter({hasText:/\S/}).waitFor();assert.equal(await f.locator('#scene-npc-voice').isVisible(),false);assert.equal((await f.locator('body').evaluate(()=>voiceEvents)).at(-1)[0],'pause');
  await f.locator('#scene-npc-talk').click();await f.locator('#scene-npc-voice-toggle').waitFor();await f.locator('#scene-npc-voice-toggle').click();assert.equal(await f.locator('#scene-npc-voice-toggle').getAttribute('aria-pressed'),'false');
  await f.locator('#scene-npc-close').click();assert.equal(await f.locator('#scene-npc-voice').isVisible(),false);assert.equal(JSON.stringify(H.store['characters/p1'].doc),old);assert.deepEqual(H.issues,[]);
  console.log('PASS voice manifest exact original text matching, silent fallback, opt-in and replay, stops on choice/mute/close, no audio generation/files or gameplay changes');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
