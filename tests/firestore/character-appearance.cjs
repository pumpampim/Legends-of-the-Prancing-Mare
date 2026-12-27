'use strict';
const A=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{opener,run}=require('./site.cjs');
run(async browser=>{
 const errors=[],open=opener(browser,errors,true),gm=await open('gm.html');
 await gm.waitForSelector('#no-session-block');if(!await gm.locator('#gm-world-mode').isVisible())await gm.locator('#no-session-block h2').click();await gm.locator('#gm-world-mode').selectOption('individual');await gm.locator('#gm-create').click();
 await gm.waitForFunction(()=>window.GmBridge?.data()?.worldMode==='individual');
 const code=await gm.evaluate(()=>GmBridge.code()),ref='sessions/'+code,read=p=>gm.evaluate(async p=>(await firebase.firestore().doc(p).get({source:'server'})).data(),p);
 const wait=async(label,check)=>{const end=Date.now()+60000;for(;;){if(await check())return;if(Date.now()>end)A.fail(label);await new Promise(r=>setTimeout(r,150));}};
 const p=await open('index.html',randomUUID(),false,{viewport:{width:1440,height:900}});await p.waitForFunction(()=>CloudSync.isDataReady());
 await p.evaluate(()=>{dismissOnboarding();creationState.done=false;updateAll();document.getElementById('char-name').value='Облик';});
 await p.locator('#char-race').selectOption('khajiit');await p.locator('#char-gender').selectOption('female');
 const stats=await p.evaluate(()=>stBuildSheet().stats);await p.locator('#char-appearance').selectOption('warpaint');A.deepEqual(await p.evaluate(()=>stBuildSheet().stats),stats);
 await p.locator('#creation-actor-art [data-appearance-preset=warpaint]').waitFor({state:'attached'});
 await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});const uid=await p.evaluate(()=>CloudSync.getCurrentUid());
 await wait('real character appearance saved',async()=>{const d=await p.evaluate(async uid=>(await firebase.firestore().doc('characters/'+uid).get({source:'server'})).data(),uid);return d?.appearanceId==='warpaint'&&d?.race==='khajiit'&&d?.gender==='female';});
 await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await p.waitForFunction(()=>CloudSync.getSessionData()?.status==='active'&&document.getElementById('scene-shell').open);
 await wait('real GM actor projection',async()=>{const profile=(await read(ref)).participants?.[uid]?.sceneActorProfile;return profile?.appearanceId==='warpaint'&&profile.raceId==='khajiit'&&profile.gender==='female';});
 const profile=(await read(ref)).participants[uid].sceneActorProfile;A.deepEqual(Object.keys(profile).sort(),['appearanceId','equipment','gender','raceId']);
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('[data-action=character]').click();await f.locator('#scene-portrait [data-appearance-preset=warpaint]').waitFor({state:'attached'});
 A.match(await f.locator('#scene-portrait [data-appearance-preset=warpaint]').getAttribute('href'),/khajiit-female-warpaint.webp$/);
 await p.reload();try{await p.waitForFunction(()=>CloudSync.isDataReady()&&stBuildSheet().appearanceId==='warpaint'&&document.getElementById('scene-shell').open,{},{timeout:90000});}catch(e){console.error('Reload state',await p.evaluate(()=>({ready:CloudSync.isDataReady(),appearance:stBuildSheet().appearanceId,creation:creationActive(),open:document.getElementById('scene-shell').open,status:CloudSync.getSessionData()?.status,clock:CloudSync.clockPending?.(),code:CloudSync.getCurrentSessionCode?.(),saved:localStorage.getItem('ttrpg_session_code'),pref:localStorage.getItem('mare_scene_start'),snooze:sessionStorage.getItem('mare_scene_sheet_'+CloudSync.getCurrentSessionCode?.()),auth:document.getElementById('auth-overlay')&&getComputedStyle(document.getElementById('auth-overlay')).display})));throw e;}
 await wait('real character projection after reload',async()=>(await read(ref)).participants?.[uid]?.sceneActorProfile?.appearanceId==='warpaint');
 A.deepEqual(errors,[]);console.log('PASS real Auth/Firestore: creator preset, unchanged stats, exact persisted private sheet, minimal shared profile, city scene render and reconnect');
}).catch(e=>{console.error(e);process.exitCode=1;});
