const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Путник',race:'nord',sign:'warrior'},{uid:'p2',name:'Гость',race:'nord',sign:'warrior'}]}),read=()=>H.store['sessions/'+code].doc;
 const gl='npc-6ae33213e13c',geldis='npc-51582a478f57',captain='npc-c85dc49928e9',dreyla='npc-bb4ba93a1295',morwen='npc-34ac4365da63';
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await gm.evaluate(ids=>{
   const [gl,g,c,d,m]=ids,S=MareNpcSchedule,C=MareNpcCatalog,D=MareNpcDialogue,all=Object.keys(MareNpcDialogueBranches),sol=all.filter(id=>C.get(id).locations[0].hold==='Схолстейм'),errs=[];
   let child=0;for(const id of all){const v=D.baseline(id),ch=v.choices[1]?.children;child+=ch?.length||0;if(v.rev!==0||v.choices.filter(c=>c.id.startsWith('opt-base-')).length!==2||!ch?.length||ch.some(x=>x.delta||x.quest||x.children)||new Set(ch.map(x=>x.label)).size!==ch.length)errs.push(id);}
   const at=(id,t)=>{const n=S.effective(C.get(id),t);return[n.sceneId,n.available]};
   return {all:all.length,sol:sol.length,child,errs,count:Object.keys(S.defaults).length,captain:[359,360,479,480,599,600,839,840,1079,1080,1199,1200,1439,0].map(t=>at(c,t)),dreyla:[479,480,599,600,1199,1200].map(t=>at(d,t)[0]),morwen:[479,480,1199,1200].map(t=>at(m,t)[0]),dreylaEvening:S.effective(C.get(d),1200).routineKind,dreylaActivity:S.effective(C.get(d),1200).activity};
  },[gl,geldis,captain,dreyla,morwen]);
  assert.deepEqual({all:data.all,sol:data.sol,child:data.child,errs:data.errs,count:data.count},{all:537,sol:47,child:1026,errs:[],count:275});
  assert.deepEqual(data.captain,[['raven-rock-bulwark',false],['raven-rock-city',true],['raven-rock-city',true],['raven-rock-retching-netch',true],['raven-rock-retching-netch',true],['raven-rock-city',true],['raven-rock-city',true],['raven-rock-city',true],['raven-rock-city',true],['raven-rock-retching-netch',true],['raven-rock-retching-netch',true],['raven-rock-city',true],['raven-rock-city',true],['raven-rock-bulwark',false]]);
  assert.deepEqual(data.dreyla,['raven-rock-alor','raven-rock-retching-netch','raven-rock-retching-netch','raven-rock-city','raven-rock-city','raven-rock-retching-netch']);
  assert.equal(data.dreylaEvening,'tavern');assert.match(data.dreylaActivity,/приблизительно/);
  assert.deepEqual(data.morwen,['skaal-morwen','skaal-city','skaal-city','skaal-morwen']);
  const city=await gm.evaluate(()=>MareCityMaps.cities.find(c=>c.id==='raven-rock'));
  await gm.evaluate(c=>{gmMapPickSettle(c.hold+'|'+c.name);gmMapSetParty();},city);await S.until('arrived',()=>read().partyPos?.name===city.name);
  await gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},city.id);
  const locs=await p1.evaluate(ids=>ids.map(id=>{
   const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),M=MareCityMaps,G=GridCore,g=M.grid(n.sceneId),occupied=new Set(MareNpcCatalog.list.map(n=>MareNpcSchedule.effective(n,720)).filter(p=>p.sceneId===n.sceneId).map(p=>p.x+'_'+p.y));
   for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!occupied.has(x+'_'+y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:M.sceneVersion(n.sceneId),x,y,rev:1};
  }),[gl,geldis]);
  assert.ok(locs.every(Boolean));
  await gm.evaluate(([code,locs,id])=>firebase.firestore().doc('sessions/'+code).update({['cityScenes.'+id+'.positions.p1']:locs[0],['cityScenes.'+id+'.positions.p2']:locs[1],clockMinute:720,timePeriod:'День'}),[code,locs,city.id]);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  const sheets=['p1','p2'].map(uid=>JSON.stringify(H.store['characters/'+uid].doc));
  for(const [p,id,q,reply,shot] of [[p1,gl,'Как называется твоя кузница?','Эбеновая наковальня','glover'],[p2,geldis,'Что здесь стоит попробовать?','Суджамму','geldis']]){
   const f=p.frameLocator('#scene-frame'),sel='[data-npc-id="'+id+'"]';await f.locator(sel).waitFor();await f.locator(sel).evaluate(el=>el.click());await f.locator('#scene-npc-talk:enabled').click();
   await f.locator('[data-choice]').first().waitFor();await f.locator('[data-choice]').nth(1).click();await f.locator('[data-choice]').filter({hasText:q}).waitFor();await f.locator('[data-choice]').filter({hasText:q}).click();await f.locator('#scene-npc-reply').filter({hasText:reply}).waitFor();
   await p.screenshot({path:path.join(__dirname,'out','dialogue88-'+shot+'.png')});
   await f.locator('#scene-npc-talk-root').click();await f.locator('[data-choice]').first().waitFor();
  }
  assert.deepEqual(['p1','p2'].map(uid=>JSON.stringify(H.store['characters/'+uid].doc)),sheets);assert.deepEqual(H.issues,[]);
  console.log('PASS 47 Solstheim neutral branches (537/1026 total), 3 source schedules and actual Glover/Geldis conversations; no hero/quest/reputation change');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
