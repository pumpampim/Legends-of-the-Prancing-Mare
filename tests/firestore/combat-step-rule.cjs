'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDocFromServer,updateDoc}=require('firebase/firestore');
let env;
const as=uid=>env.authenticatedContext(uid).firestore();
const deny=p=>assert.rejects(p,{code:'permission-denied'});
const step=(turn,round,tick,kind)=>({sessionTurnCounter:turn,sessionRoundCounter:round,sessionTickCounter:tick,lastAdvance:{at:Date.now(),by:'A',kind},combatLog:[{ts:Date.now(),author:'A',text:kind}]});
before(async()=>{const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');env=await initializeTestEnvironment({projectId:'demo-mare-local',firestore:{host,port:Number(port)}});});
after(async()=>env?.cleanup());
for(const mode of ['classic','individual']) test(`${mode}: ordinary turns/rounds allowed, forged ticks and summon bypass denied`,async()=>{
 const path=`sessions/combat-step-${mode}`, ref=uid=>doc(as(uid),path);
 await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),path),{
  gmUid:'gm',status:'active',joinMode:'approval',worldMode:mode,participants:{a:{name:'A'},b:{name:'B'},k:{name:'K'}},kicked:{k:true},
  sceneControl:{enabled:true,mode:'battle',activeUid:'a'},sessionTurnCounter:2,sessionRoundCounter:1,sessionTickCounter:3,
  combatLog:[],grid:{w:16,h:16,cells:{},tokens:{s_a_s1:{kind:'s',owner:'a',ref:'s1',x:3,y:3}}}
 }));
 await deny(updateDoc(ref('outsider'),step(3,1,4,'turn')));
 await deny(updateDoc(ref('k'),step(3,1,4,'turn')));
 await deny(updateDoc(ref('a'),{sessionTickCounter:4}));
 await deny(updateDoc(ref('a'),step(3,1,6,'turn')));
 await deny(updateDoc(ref('a'),step(2,2,4,'turn')));
 await deny(updateDoc(ref('a'),step(3,2,4,'turn')));
 await deny(updateDoc(ref('a'),{...step(3,1,4,'turn'),'sceneControl.activeUid':'b'}));
 await deny(updateDoc(ref('a'),{...step(3,1,4,'turn'),'grid.tokens.s_a_s1.x':7}));
 await updateDoc(ref('a'),step(3,1,4,'turn'));
 await deny(updateDoc(ref('b'),step(4,1,4,'turn')));
 await updateDoc(ref('b'),step(3,2,5,'round'));
 await updateDoc(ref('gm'),{'sceneControl.activeSummonKey':'s_a_s1'});
 await deny(updateDoc(ref('a'),step(4,2,6,'turn')));
 await deny(updateDoc(ref('b'),step(3,3,6,'round')));
 await deny(updateDoc(ref('a'),{sessionRoundCounter:3}));
 await updateDoc(ref('gm'),step(4,2,6,'turn'));
 await updateDoc(ref('gm'),{status:'closed'});
 await deny(updateDoc(ref('a'),step(5,2,7,'turn')));
 const d=(await getDocFromServer(ref('gm'))).data();
 assert.deepEqual([d.sessionTurnCounter,d.sessionRoundCounter,d.sessionTickCounter],[4,2,6]);
});
