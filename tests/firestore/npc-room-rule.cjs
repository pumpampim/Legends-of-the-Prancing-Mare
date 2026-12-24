'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDocFromServer,updateDoc,writeBatch}=require('firebase/firestore');
let env;const session='sessions/room-rule-test',npcId='npc-047cb309dcea',bookPath=session+'/npcBookings/a/orders/book-room-test-1234',offerPath=session+'/npcServiceOffers/'+npcId;
const as=uid=>env.authenticatedContext(uid).firestore(),denied=p=>assert.rejects(p,{code:'permission-denied'});
const offer={kind:'room',label:'Комната',price:10,details:'Таверна'};
const book={version:1,uid:'a',npcId,offerId:'room',offerRev:1,...offer,status:'reserved',day:0,lodging:{cityId:'whiterun',sceneId:'whiterun-bannered-mare'}};
const restRequest={usePoultice:true,cityId:'whiterun',sceneId:'whiterun-bannered-mare',positionRev:2,requestedMinute:1200};
before(async()=>{const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');env=await initializeTestEnvironment({projectId:'demo-mare-local',firestore:{host,port:Number(port)}});
 await env.withSecurityRulesDisabled(async context=>{const db=context.firestore();await setDoc(doc(db,'characters/a'),{gold:100,sessionCode:'room-rule-test'});await setDoc(doc(db,session),{gmUid:'master',status:'active',joinMode:'approval',worldMode:'individual',participants:{a:{name:'A'},b:{name:'B'}},cityAssignments:{a:{cityId:'whiterun',rev:1},b:{cityId:'whiterun',rev:1}},cityScenes:{whiterun:{positions:{a:{sceneId:'whiterun-bannered-mare',mapVersion:1,x:5,y:5,rev:2}}}},clockMinute:1200,gameDayCounter:0,sceneControl:{enabled:true,mode:'city',cityId:'whiterun'}});await setDoc(doc(db,offerPath),{version:1,rev:1,offers:{room:offer}});});});
after(async()=>{if(env)await env.cleanup();});
test('paid lodging bound to actual city; only owner requests; GM completion once',async()=>{
 const a=as('a'),b=as('b'),gm=as('master');
 const bad=writeBatch(a);bad.set(doc(a,bookPath),{...book,lodging:{cityId:'solitude',sceneId:'fake'}});bad.update(doc(a,'characters/a'),{gold:90});await denied(bad.commit());
 const pay=writeBatch(a);pay.set(doc(a,bookPath),book);pay.update(doc(a,'characters/a'),{gold:90});await pay.commit();
 await denied(updateDoc(doc(gm,bookPath),{status:'completed'})); // no actual rest request
 await denied(updateDoc(doc(b,bookPath),{restRequest}));await denied(updateDoc(doc(a,bookPath),{restRequest:{...restRequest,positionRev:1}}));
 await denied(updateDoc(doc(a,bookPath),{restRequest:{...restRequest,cityId:'solitude'}}));
 await updateDoc(doc(a,bookPath),{restRequest});
 const result={hpBefore:20,hpAfter:100,mpBefore:10,mpAfter:50,poultice:true,removed:2,cultBonus:0};
 await denied(updateDoc(doc(a,bookPath),{status:'completed',restMinutes:600,restResult:result}));
 const finish=writeBatch(gm);finish.update(doc(gm,bookPath),{status:'completed',restMinutes:600,restResult:result});finish.update(doc(gm,session),{clockMinute:360,gameDayCounter:1});finish.update(doc(gm,'characters/a'),{vitals:[100,50,100,80]});await finish.commit();
 await denied(updateDoc(doc(gm,bookPath),{status:'completed',restMinutes:601,restResult:result}));
 assert.equal((await getDocFromServer(doc(a,'characters/a'))).data().gold,90);
});
