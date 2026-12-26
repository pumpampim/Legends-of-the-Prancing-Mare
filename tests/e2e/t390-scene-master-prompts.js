const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{const {gm,players:[p,k],code,H}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Астрид',race:'nord'},{uid:'p2',name:'Бьорн',race:'nord'}]});const party=()=>H.store['sessions/'+code].doc;
try{
 for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 await p.setViewportSize({width:390,height:844});await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
 await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('.cell.current').waitFor();
 await gm.evaluate(()=>{document.getElementById('group-check-skill-select').value='Скрытность';document.getElementById('group-check-dc').value='12';requestGroupCheck();});
 await p.locator('#scene-check-box').waitFor();assert.match(await p.locator('#scene-check-text').textContent(),/12/);
 await p.locator('#scene-check-box').getByRole('button',{name:'Позже',exact:true}).click();await p.locator('#scene-check-box').waitFor({state:'hidden'});await p.locator('#scene-check-toggle').click();
 const stamp=party().groupCheck.requestedAt;
 await p.locator('#scene-check-roll').click();await S.until('roll persisted',()=>party().groupCheck.results.p1);const result=JSON.stringify(party().groupCheck.results.p1);assert.equal(party().groupCheck.results.p2,undefined);
 await p.locator('#scene-check-box').waitFor({state:'hidden'});assert.equal(await p.evaluate(stamp=>CloudSync.submitGroupCheckResult('p1',1,0,1,stamp).then(()=>true,()=>false),stamp),false);assert.equal(JSON.stringify(party().groupCheck.results.p1),result);
 await gm.evaluate(()=>{document.getElementById('gm-poll-question').value='Идём через перевал?';document.getElementById('gm-poll-options').value='Да\nНет';gmCreatePoll();});
 await p.locator('#scene-shell #poll-modal').waitFor();await k.locator('#poll-modal').waitFor();await p.locator('#poll-options input').first().check();await k.locator('#poll-options input').last().check();await k.getByRole('button',{name:'Проголосовать'}).click();const pollId=Object.keys(party().polls)[0];await p.waitForFunction(id=>CloudSync.getSessionData()?.polls?.[id]?.votes?.p2===1,pollId);assert.equal(await p.locator('#poll-options input').first().isChecked(),true);await p.getByRole('button',{name:'Проголосовать'}).click();await S.until('poll vote',()=>party().polls[pollId].votes.p1===0);await assert.rejects(p.evaluate(id=>CloudSync.votePoll(id,1),pollId),/уже проголосовал/);assert.equal(party().polls[pollId].votes.p1,0);
 assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);
 // The actual original spell/selection overlay should be interactive in top layer.
 await p.evaluate(()=>dockOpenModal('weather-spell-modal','Погода','<button type="button" id="qa-overlay-choice">Ясно</button>'));
 await p.locator('#scene-shell #weather-spell-modal').waitFor();await p.locator('#qa-overlay-choice').click();await p.locator('#weather-spell-modal').getByRole('button',{name:'Закрыть'}).click();
 // The original death UI is also interactive, and can be minimized/restored on map.
 await p.evaluate(()=>{document.getElementById('cur-hp').value=0;checkDeath();});await p.locator('#scene-shell #death-overlay').waitFor();
 await p.getByRole('button',{name:/Свернуть \(пока друзья/}).click();await p.locator('#scene-shell #death-mini').waitFor();await p.locator('#death-mini').click();await p.locator('#death-overlay').waitFor();
 await p.evaluate(()=>{document.getElementById('cur-hp').value=10;checkDeath();});await p.locator('#death-overlay').waitFor({state:'hidden'});
 await p.locator('#scene-close').click();await p.locator('#scene-shell').waitFor({state:'hidden'});assert.equal(await p.locator('#poll-modal').evaluate(e=>e.closest('#scene-shell')===null),true);assert.equal(await p.locator('#death-overlay').evaluate(e=>e.closest('#scene-shell')===null),true);
 await gm.evaluate(()=>requestGroupCheck());await p.waitForFunction(stamp=>CloudSync.getSessionData()?.groupCheck?.requestedAt!==stamp,stamp);assert.equal(await p.evaluate(stamp=>CloudSync.submitGroupCheckResult('p1',1,0,1,stamp).then(()=>true,()=>false),stamp),false);
 assert.deepEqual(H.issues,[]);console.log('PASS scene check actual roll, duplicate/stale guard, poll actual vote, dynamic modal, death minimize/restore, legacy node restore');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
