'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDocFromServer,updateDoc,writeBatch}=require('firebase/firestore');
let env;const session='sessions/trip-rule-test',id='trip-123456789012345',npcId='npc-bjorlam',tripPath=session+'/npcTrips/'+id,offerPath=session+'/npcServiceOffers/'+npcId;
const as=uid=>env.authenticatedContext(uid).firestore(),denied=p=>assert.rejects(p,{code:'permission-denied'}),bookingPath=uid=>session+'/npcBookings/'+uid+'/orders/book-'+id;
const offer={kind:'carriage',label:'До Солитьюда',price:20,details:'Место в повозке'};
const trip={version:1,creator:'a',passengers:['a','b'],npcId,offerId:'solitude',offerRev:1,...offer,originCity:'whiterun',originScene:'whiterun-approach',destinationCity:'solitude',createdMinute:720,status:'open'};
const book=uid=>({version:1,uid,npcId,offerId:'solitude',offerRev:1,...offer,status:'reserved',day:0,tripId:id});
before(async()=>{const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');env=await initializeTestEnvironment({projectId:'demo-mare-local',firestore:{host,port:Number(port)}});
 await env.withSecurityRulesDisabled(async context=>{const db=context.firestore(),participants={},cityAssignments={},positions={};for(const uid of ['a','b','c']){participants[uid]={name:uid};cityAssignments[uid]={cityId:'whiterun',rev:1};positions[uid]={sceneId:'whiterun-approach',mapVersion:1,x:5,y:5,rev:1};await setDoc(doc(db,'characters/'+uid),{gold:100,sessionCode:'trip-rule-test'});}
 await setDoc(doc(db,session),{gmUid:'master',status:'active',joinMode:'approval',worldMode:'individual',participants,cityAssignments,cityScenes:{whiterun:{positions}},clockMinute:720,sceneControl:{enabled:true,mode:'city',cityId:'whiterun'},gameDayCounter:0});await setDoc(doc(db,offerPath),{version:1,rev:1,offers:{solitude:offer}});});});
after(async()=>{if(env)await env.cleanup();});
test('creator pays atomically; selected consent only; terms and roster immutable, GM refund once',async()=>{
 const a=as('a'),b=as('b'),c=as('c'),gm=as('master');
 await denied(setDoc(doc(a,tripPath),trip)); // can't create an unpaid trip
 const create=(patch={})=>{const batch=writeBatch(a);batch.set(doc(a,tripPath),{...trip,...patch});batch.set(doc(a,bookingPath('a')),book('a'));batch.update(doc(a,'characters/a'),{gold:80});return batch.commit();};
 await denied(create({passengers:['a','outsider']}));await create();
 assert.equal((await getDocFromServer(doc(a,'characters/a'))).data().gold,80);
 await denied(updateDoc(doc(a,tripPath),{passengers:['a','b','c']}));
 const pay=(db,uid,price=20)=>{const batch=writeBatch(db);batch.set(doc(db,bookingPath(uid)),{...book(uid),price});batch.update(doc(db,'characters/'+uid),{gold:100-price});return batch.commit();};
 await denied(pay(c,'c'));await denied(pay(b,'b',1));await pay(b,'b');
 await denied(pay(b,'b')); // already reserved, member can't replace
 await denied(updateDoc(doc(b,tripPath),{status:'completed',minutes:60,arrivedPassengers:['a','b']}));
 const cancel=writeBatch(gm);for(const uid of ['a','b']){cancel.update(doc(gm,'characters/'+uid),{gold:100});cancel.update(doc(gm,bookingPath(uid)),{status:'refunded'});}cancel.update(doc(gm,tripPath),{status:'cancelled',arrivedPassengers:[],minutes:0});await cancel.commit();
 assert.equal((await getDocFromServer(doc(a,'characters/a'))).data().gold,100);assert.equal((await getDocFromServer(doc(b,'characters/b'))).data().gold,100);
 await denied(updateDoc(doc(gm,tripPath),{status:'completed',arrivedPassengers:['a'],minutes:60}));
});
