'use strict';
// Actual Auth/Firestore transactions and the same production dialogue code.
const assert=require('node:assert/strict');const {opener,run}=require('./site.cjs');
async function scenario(browser){
 const errors=[],open=opener(browser,errors),gm=await open('gm.html');await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>{document.getElementById('gm-world-mode').value='individual';createSession();});
 await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')),path='sessions/'+code;
 const read=p=>gm.evaluate(async p=>(await firebase.firestore().doc(p).get({source:'server'})).data(),p);
 const a=await open('index.html'),b=await open('index.html');
 const join=async(q,name)=>{await q.waitForFunction(()=>CloudSync.isDataReady());await q.evaluate(name=>{document.getElementById('char-name').value=name;finishCreation();updateAll();saveLocalStorage(true);},name);await q.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));await q.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await q.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');return q.evaluate(()=>firebase.auth().currentUser.uid)};
 const uidA=await join(a,'Доверенный'),uidB=await join(b,'Незнакомец');
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
 const id='npc-4bfef109ad68',offer='opt-test-conditioned-quest',follow='opt-test-conditioned-follow',child='opt-test-conditioned-child',done='opt-test-conditioned-done';
 const base={version:1,rev:1,greeting:'Испытание доверия',choices:[{id:offer,label:'Поручение',reply:'Помоги',delta:0,quest:{title:'Травы',desc:'Проверка',requirement:'Принеси',reward:'Определит мастер'},when:{minRep:2,quest:{optionId:offer,state:'absent'}}},{id:follow,label:'Обсудить',reply:'Расскажи',delta:0,quest:null,when:{minRep:2,quest:{optionId:offer,state:'active'}},children:[{id:child,label:'Подсказка',reply:'Спасибо',delta:1,quest:null}]},{id:done,label:'Завершено',reply:'Благодарю',delta:2,quest:null,when:{quest:{optionId:offer,state:'done'}}}]};
 await gm.evaluate(([path,id,base])=>firebase.firestore().doc(path+'/npcDialogues/'+id).set(MareNpcDialogue.sanitize(base)),[path,id,base]);assert.equal((await read(path+'/npcDialogues/'+id)).choices[0].when.minRep,2);
 const positions=await gm.evaluate(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,720).map(n=>G.key(n.x,n.y))),out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1});return out;},id);assert(positions.length>=2);
 await gm.evaluate(([path,uidA,uidB,positions])=>firebase.firestore().doc(path).update({['cityScenes.whiterun.positions.'+uidA]:positions[0],['cityScenes.whiterun.positions.'+uidB]:positions[1],clockMinute:720,timePeriod:'День'}),[path,uidA,uidB,positions]);
 for(const q of [a,b])await q.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
 const changeRep=(uid,n)=>gm.evaluate(([uid,n])=>firebase.firestore().doc('characters/'+uid).update({'reputationByRegion.Вайтран':n}),[uid,n]);await changeRep(uidA,2);
 const talk=(q,choiceId,path=[])=>q.evaluate(([id,code,choiceId,path])=>{const v=CloudSync.sceneSnapshot();return CloudSync.npcDialogue({npcId:id,sessionKey:code,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,...(choiceId?{choiceId,dialogueRev:1,choicePath:path}:{})},!!choiceId);},[id,code,choiceId,path]);
 const keys=d=>d.dialogue.choices.map(c=>c.id);assert.deepEqual(keys(await talk(a)),[offer]);assert.deepEqual(keys(await talk(b)),[]);await assert.rejects(talk(b,offer),/Условия разговора/);
 const result=await talk(a,offer);assert(result.questTitle);assert.deepEqual(result.worldRefresh.choices.map(c=>c.id),[follow]);assert.equal((await read('characters/'+uidA)).playerQuests.length,1);
 assert.equal((await talk(a,follow)).followUp.choices[0].id,child);await changeRep(uidA,0);await assert.rejects(talk(a,child,[follow]),/Условия разговора/);
 await changeRep(uidA,2);const grant=await talk(a,child,[follow]);assert.equal(grant.reputationChange.after,3);assert.equal((await talk(a,child,[follow])).repeat,true);assert.equal((await read('characters/'+uidA)).reputationByRegion.Вайтран,3);
 await a.waitForFunction(()=>playerQuests.some(q=>q.title==='Травы'));await a.evaluate(()=>{markQuestDone(playerQuests.find(q=>q.title==='Травы').id);window.stForceSave();});await a.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
 assert.deepEqual(keys(await talk(a)),[done]);await talk(a,done);await talk(a,done);assert.equal((await read('characters/'+uidA)).reputationByRegion.Вайтран,5);assert.equal((await read('characters/'+uidB)).playerQuests?.length||0,0);
 const denied=await b.evaluate(async ([path,id])=>{try{await firebase.firestore().doc(path+'/npcDialogues/'+id).update({rev:2});return false;}catch(e){return e.code==='permission-denied';}},[path,id]);assert(denied);assert.deepEqual(errors,[]);
 console.log('OK real conditional dialogue publication, two characters, fresh stale-parent rejection, exact-once change, member cannot edit');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
