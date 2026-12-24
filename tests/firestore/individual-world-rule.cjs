'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDocFromServer,updateDoc}=require('firebase/firestore');
let env;const session='sessions/individual-world-test';
const as=id=>env.authenticatedContext(id).firestore(),denied=p=>assert.rejects(p,{code:'permission-denied'});
const pos=(x,rev,sceneId='whiterun-city')=>({x,y:5,rev,mapVersion:1,sceneId});
before(async()=>{const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');env=await initializeTestEnvironment({projectId:'demo-mare-local',firestore:{host,port:Number(port)}});
 await env.withSecurityRulesDisabled(async context=>setDoc(doc(context.firestore(),session),{gmUid:'master',status:'active',joinMode:'approval',worldMode:'individual',participants:{a:{name:'A'},b:{name:'B'},kicked:{name:'K'}},kicked:{kicked:true},clockMinute:720,gameDayCounter:1,cityAssignments:{a:{cityId:'whiterun',rev:1},b:{cityId:'falkreath',rev:1}},sceneControl:{enabled:true,mode:'city',cityId:'whiterun',id:'city-test'},cityScenes:{whiterun:{positions:{a:pos(5,1)}},falkreath:{positions:{b:pos(5,1,'falkreath-city')}}}}));});
after(async()=>{if(env)await env.cleanup();});
test('new mode: own city movement permitted, forged changes denied',async()=>{
 const a=doc(as('a'),session),b=doc(as('b'),session),master=doc(as('master'),session);
 await updateDoc(a,{'cityScenes.whiterun.positions.a':pos(6,2)});
 await updateDoc(b,{'cityScenes.falkreath.positions.b':pos(6,2,'falkreath-city')});
 for(const patch of [{'cityScenes.whiterun.positions.a':pos(9,99)},{'cityScenes.whiterun.positions.b':pos(7,3)},{'cityScenes.falkreath.positions.a':pos(7,3,'falkreath-city')},{'cityAssignments.a':{cityId:'falkreath',rev:2}},{worldMode:'classic'},{clockMinute:60},{gameDayCounter:10},{'sceneControl.id':'fake'}])await denied(updateDoc(a,patch));
 for(const uid of ['outsider','kicked'])await denied(updateDoc(doc(as(uid),session),{'cityScenes.whiterun.positions.a':pos(9,3)}));
 await updateDoc(master,{'cityAssignments.a':{cityId:'falkreath',rev:2},'cityScenes.falkreath.positions.a':pos(7,1,'falkreath-city'),clockMinute:780});
 await denied(updateDoc(a,{'cityScenes.whiterun.positions.a':pos(7,3)}));
 await updateDoc(a,{'cityScenes.falkreath.positions.a':pos(8,2,'falkreath-city')});
 const d=(await getDocFromServer(master)).data();assert.equal(d.clockMinute,780);assert.deepEqual(d.cityScenes.falkreath.positions.b,pos(6,2,'falkreath-city'));
});
test('individual session: late join stays compatible with admission backend',async()=>{
 const late=doc(as('late'),session);
 const join={'participants.late':{name:'Late',curHp:100,curMp:20,maxHp:100,maxMp:20},'gameDayByUid.late':0};
 await denied(updateDoc(late,{...join,clockMinute:5}));
 if(process.env.MARE_LEGACY_WORLD==='1'){
  await updateDoc(late,join);
  await denied(updateDoc(late,{'cityAssignments.late':{cityId:'whiterun',rev:1}}));
 }else await denied(updateDoc(late,join));
});
