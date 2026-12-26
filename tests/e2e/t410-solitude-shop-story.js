const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({players:[{uid:'p1',name:'Путник'},{uid:'p2',name:'Спутник'}]}),party=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc,ref='sessions/'+code;
 const sayma='npc-c407d1a4ded8',jaree='npc-1c88505a589d',offer='opt-story-jaree-ra-lights-out',business='opt-story-jaree-ra-business',a='pawnbrokerLive@Хаафингар',b='grocer@Хаафингар';
 try{
  for(const q of [p,k])await q.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=1000;updateAll();saveLocalStorage(true);window.stForceSave();});
  await S.until('gold saved',()=>sheet('p1').gold===1000&&sheet('p2').gold===1000);
  await gm.evaluate(()=>{gmMapPickSettle('Солитьюд (Хаафингар)|Солитьюд');gmMapSetParty();});await S.until('arrived',()=>party().partyPos?.name==='Солитьюд');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='solitude';return GmGrid.openCity();});
  const base={npcId:sayma,hold:'Хаафингар',gold:100,disposition:0,generatedOnDay:0,items:[{name:'Кожа',category:'Кузнечные ингредиенты',price:10,weight:1,qty:3}]};
  await gm.evaluate(([ref,a,b,base])=>firebase.firestore().doc(ref).update({clockMinute:720,timePeriod:'День',['merchantStocks.'+a]:{...base,label:'Барахольщик: Сэйма'},['merchantStocks.'+b]:{...base,label:'Бакалейщик: Сэйма'}}),[ref,a,b,base]);
  const positions=await p.evaluate(ids=>ids.map(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,720).map(n=>G.key(n.x,n.y))),out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1});return out;}),[sayma,jaree]);assert(positions[0].length&&positions[1].length>=2);
  const place=(u,v)=>gm.evaluate(([ref,u,v])=>firebase.firestore().doc(ref).update({['cityScenes.solitude.positions.'+u]:v}),[ref,u,v]);
  await place('p1',positions[0][0]);await place('p2',positions[1][1]);await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('[data-npc-id='+sayma+']').evaluate(e=>e.click());
  await f.locator('#scene-npc-stock-choice').waitFor();assert.equal(await f.locator('#scene-npc-stock option').count(),2);await f.locator('#scene-npc-stock').selectOption(b);await f.locator('#scene-npc-trade:enabled').click();await p.locator('#scene-sheet-dock #npc-trade-visit').waitFor();assert.equal(await p.locator('#buy-merchant-type').inputValue(),b);
  await p.evaluate(key=>MareCartUi.addBuy(key,0),b);assert.equal(await p.evaluate(()=>MareCartUi.submit('buy')),true);await S.until('shop purchase',()=>party().merchantStocks[b].items[0].qty===2);assert.equal(party().merchantStocks[a].items[0].qty,3);assert.equal(sheet('p1').gold+party().merchantStocks[b].gold,1100);
  await p.locator('#scene-sheet-dock-back').click();if(!await p.locator('#scene-shell').evaluate(e=>e.open))await p.locator('#scene-entry').click();
  await place('p1',{...positions[1][0],rev:2});await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===2);await f.locator('[data-npc-id='+jaree+']').evaluate(e=>e.click());await f.locator('#scene-npc-talk:enabled').click();await f.locator('[data-choice='+business+']').click();await f.locator('[data-choice='+offer+']').click();await S.until('quest awarded',()=>sheet('p1').playerQuests?.some(q=>q.title==='Погасить огни'));const q=sheet('p1').playerQuests.find(q=>q.title==='Погасить огни');assert.equal(q.status,'active');assert.match(q.requirement,/маяка/);assert.equal(party().npcStoryState[jaree+'|'+offer].uid,'p1');
  const other=await k.evaluate(id=>{const v=CloudSync.sceneSnapshot();return CloudSync.npcDialogue({npcId:id,sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId});},jaree);assert(!other.dialogue.choices.some(c=>c.id===business));assert(!sheet('p2').playerQuests?.some(q=>q.title==='Погасить огни'));
  await p.reload();await p.waitForFunction(id=>playerQuests.some(q=>q.id===id),q.id);assert.equal(sheet('p1').playerQuests.filter(r=>r.id===q.id).length,1);assert.deepEqual(H.issues,[]);console.log('PASS Solitude Sayma two legacy vitrines, correct atomic cart, Jaree-Ra canonical available and unique world quest, reload');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
