const assert=require('node:assert/strict');
const H=require('./lib');
(async()=>{
 await H.launch();
 try{
  const p=await H.openPage('index.html',{uid:'revision',email:'city@x',displayName:'Игрок'});
  const check=await p.evaluate(()=>{
   const maps=MareCityMaps,C=MareCitySession,uid='revision';
   const mk=(cityId,sceneId,mapVersion,ctVersion=maps.version)=>{
    const c=maps.cities.find(c=>c.id===cityId),s=maps.get(sceneId),pt=s.points.find(p=>p.id===s.entry);
    return {status:'active',partyPos:{name:c.name,hold:c.hold},sceneControl:{id:'version-check',rev:0,enabled:true,mode:'city',cityId,cityVersion:ctVersion},participants:{[uid]:{name:'Игрок',curHp:100,maxHp:100,speed:30}},cityScenes:{[cityId]:{positions:{[uid]:{sceneId,mapVersion,x:pt.x,y:pt.y,rev:7}}}}};
   };
   const outdated=mk('solitude','solitude-city',1,1);
   const reopened=mk('solitude','solitude-city',1),wh=mk('whiterun','whiterun-city',1),falk=mk('falkreath','falkreath-city',1);
   const oldCtlBlocked=C.view(outdated,uid)===null;
   const lastSol=C.view(mk('solitude','solitude-city',2),uid),solHouse=C.view(mk('solitude','solitude-vittoria',2),uid);
   const enter=C.plan(reopened,uid,{action:'enter',id:'version-check',rev:0,cityId:'solitude',positionRev:null});
   const after={...reopened,cityScenes:{solitude:{positions:{[uid]:enter.position}}}};
   const oldPosDenied=C.view(reopened,uid).canEnter&&C.view(reopened,uid).pos===null;
   const migration=C.view(after,uid).pos;
   const whPos=C.view(wh,uid),untouchedPos=C.view(mk('whiterun','whiterun-breezehome',1),uid);
   const oldFalkDenied=C.view(falk,uid).canEnter;
   const masterPlace=C.masterPlace(falk,'falkreath',uid,'falkreath-city','entry');
   const art=maps.scenes.filter(s=>['solitude','falkreath'].includes(s.cityId));
   return {lastSolDenied:lastSol.canEnter&&lastSol.pos===null,solHousePlaced:solHouse.canMove&&!solHouse.canEnter,oldCtlBlocked,oldPosDenied,oldFalkDenied,whOldDenied:whPos.canEnter&&whPos.pos===null,untouchedStillPlaced:untouchedPos.canMove&&!untouchedPos.canEnter&&untouchedPos.positionRev===7,revision:enter.position.rev,mapVersion:enter.position.mapVersion,migration,masterPlace,art:art.every(s=>typeof s.art==='string'),count:art.length,audit:maps.audit()};
  });
  assert.equal(check.lastSolDenied,true);assert.equal(check.solHousePlaced,true);assert.equal(check.oldCtlBlocked,true);assert.equal(check.oldPosDenied,true);
  assert.equal(check.oldFalkDenied,true);assert.equal(check.whOldDenied,true);assert.equal(check.untouchedStillPlaced,true);
  assert.equal(check.revision,8);assert.equal(check.mapVersion,3);
  assert.deepEqual(check.migration,{x:4,y:32,size:1});
  assert.equal(check.masterPlace.mapVersion,3);assert.equal(check.masterPlace.rev,8);
  assert.equal(check.art,true);assert.equal(check.count,40);assert.deepEqual(check.audit,[]);
  await p.close();assert.deepEqual(H.issues,[]);
  console.log('PASS city protocol revision: reopen outdated controls; only changed city positions invalidated, revised Whiterun invalidated and untouched Breezehome preserved, new art and maps valid');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
