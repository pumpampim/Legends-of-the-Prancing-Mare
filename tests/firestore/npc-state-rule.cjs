'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDocFromServer,deleteDoc,writeBatch,updateDoc}=require('firebase/firestore');
let env;const projectId='demo-mare-local',session='sessions/npc-state-test',target=session+'/npcState/world';
const as=id=>(id?env.authenticatedContext(id):env.unauthenticatedContext()).firestore(),denied=p=>assert.rejects(p,{code:'permission-denied'});
before(async()=>{const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');env=await initializeTestEnvironment({projectId,firestore:{host,port:Number(port)}});
 await env.withSecurityRulesDisabled(async context=>setDoc(doc(context.firestore(),session),{gmUid:'master',status:'active',joinMode:'approval',participants:{player:{name:'P'},kicked:{name:'K'}},kicked:{kicked:true}}));});
after(async()=>{if(env)await env.cleanup();});
test('Only owner can write NPC state; member can read, outsider and kicked cannot',async()=>{
 const payload={version:1,overrides:{'npc-4bfef109ad68':{hidden:true}}};
 await setDoc(doc(as('master'),target),payload);
 assert.deepEqual((await getDocFromServer(doc(as('player'),target))).data(),payload);
 for(const id of ['player','outsider','kicked',null])await denied(setDoc(doc(as(id),target),{version:1,overrides:{}}));
 for(const id of ['outsider','kicked',null])await denied(getDocFromServer(doc(as(id),target)));
 await denied(setDoc(doc(as('master'),target),{version:1,overrides:{},unexpected:true}));
 await denied(setDoc(doc(as('master'),target),{version:2,overrides:{}}));
 await deleteDoc(doc(as('master'),target));
});
test('Published NPC dialogue is GM-writable and current-member-readable only',async()=>{
 const path=session+'/npcDialogues/npc-4bfef109ad68',payload={version:1,rev:1,greeting:'Добрый день',choices:[{id:'opt-test-choice',label:'Приветствие',reply:'Здравствуйте',delta:0,quest:null}]};
 await setDoc(doc(as('master'),path),payload);
 assert.deepEqual((await getDocFromServer(doc(as('player'),path))).data(),payload);
 for(const id of ['player','outsider','kicked',null])await denied(setDoc(doc(as(id),path),{...payload,rev:2}));
 for(const id of ['outsider','kicked',null])await denied(getDocFromServer(doc(as(id),path)));
 await denied(setDoc(doc(as('master'),path),{...payload,secretNotes:'not public'}));
 await denied(setDoc(doc(as('master'),path),{...payload,choices:Array(9).fill(payload.choices[0])}));
 // Nested branches remain maps within choices, not a new top-level
 // document type. Both existing rule sets must accept GM publication but
 // still reject non-GM writes and revoked readers.
 const nested={...payload,rev:2,choices:[{...payload.choices[0],children:[{id:'opt-child-test',label:'Далее',reply:'Ответ',delta:1,quest:null,children:[{id:'opt-grand-test',label:'Завершить',reply:'До встречи',delta:0,quest:null}]}]}]};
 await setDoc(doc(as('master'),path),nested);
 assert.deepEqual((await getDocFromServer(doc(as('player'),path))).data(),nested);
 for(const id of ['player','outsider','kicked',null])await denied(setDoc(doc(as(id),path),{...nested,rev:3}));
 for(const id of ['outsider','kicked',null])await denied(getDocFromServer(doc(as(id),path)));
 await deleteDoc(doc(as('master'),path));
});

test('NPC service offer and booking require published price, matching gold, own membership and GM-only refund',async()=>{
 const offerPath=session+'/npcServiceOffers/npc-047cb309dcea',bookPath=session+'/npcBookings/player/orders/book-test-service',char='characters/player';
 const offer={kind:'room',label:'Ночь',details:'Таверна',price:10};
 await env.withSecurityRulesDisabled(async context=>setDoc(doc(context.firestore(),char),{gold:100,sessionCode:'npc-state-test'}));
 await setDoc(doc(as('master'),offerPath),{version:1,rev:1,offers:{room:offer}});
 for(const id of ['player','outsider','kicked',null])await denied(setDoc(doc(as(id),offerPath),{version:1,rev:2,offers:{room:offer}}));
 await getDocFromServer(doc(as('player'),offerPath));
 await denied(getDocFromServer(doc(as('outsider'),offerPath)));
 const booking={version:1,uid:'player',npcId:'npc-047cb309dcea',offerId:'room',offerRev:1,...offer,status:'reserved',day:0};
 await denied(setDoc(doc(as('player'),bookPath),booking)); // No debit.
 let db=as('player'),b=writeBatch(db);b.update(doc(db,char),{gold:99});b.set(doc(db,bookPath),{...booking,price:1});await denied(b.commit());
 b=writeBatch(db);b.update(doc(db,char),{gold:90});b.set(doc(db,bookPath),booking);await b.commit();
 assert.equal((await getDocFromServer(doc(db,bookPath))).data().status,'reserved');
 await denied(getDocFromServer(doc(as('outsider'),bookPath)));
 await denied(updateDoc(doc(db,bookPath),{status:'refunded'}));
 db=as('master');await denied(updateDoc(doc(db,bookPath),{status:'refunded'})); // no refund
 b=writeBatch(db);b.update(doc(db,char),{gold:100});b.update(doc(db,bookPath),{status:'refunded'});await b.commit();
 assert.equal((await getDocFromServer(doc(as('player'),char))).data().gold,100);
 b=writeBatch(db);b.update(doc(db,char),{gold:110});b.update(doc(db,bookPath),{status:'refunded'});await denied(b.commit());
});
