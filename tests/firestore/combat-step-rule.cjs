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
test('individual split battle: city player cannot advance, scoped history is immutable and bounded',async()=>{
 const path='sessions/combat-step-split',ref=uid=>doc(as(uid),path);
 const scope={roster:['a'],tokens:['p_a','e_bandit'],city:['a','b'],road:[]};
 await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),path),{
  gmUid:'gm',status:'active',joinMode:'approval',worldMode:'individual',participants:{a:{name:'A'},b:{name:'B'}},
  cityAssignments:{a:{cityId:'whiterun',rev:1},b:{cityId:'falkreath',rev:1}},
  sceneControl:{enabled:true,mode:'battle',activeUid:'a',entryRoster:['a']},sessionTurnCounter:0,sessionRoundCounter:0,sessionTickCounter:0,
  combatLog:[],grid:{w:16,h:16,cells:{},tokens:{p_a:{kind:'p',ref:'a',x:3,y:3},e_bandit:{kind:'e',ref:'bandit',x:4,y:3}}}
 }));
 const one={tick:1,kind:'turn',scope},run={from:1,to:1,kind:'turn',scope},first={...step(1,0,1,'turn'),combatStepHistory:[one],combatScopeRuns:[run]};
 await deny(updateDoc(ref('b'),first));
 await deny(updateDoc(ref('b'),step(1,0,1,'turn')));
 await deny(updateDoc(ref('a'),{...first,combatStepHistory:[{...one,scope:null}]}));
 await deny(updateDoc(ref('a'),{...first,combatStepHistory:[{...one,scope:{...scope,roster:['a','b']}}]}));
 await deny(updateDoc(ref('a'),{...first,combatStepHistory:[{...one,scope:{...scope,tokens:['p_a','e_bandit','p_b']}}]}));
 await deny(updateDoc(ref('a'),{...first,combatStepHistory:[{...one,scope:{...scope,tokens:['p_a','e_bandit','p_a']}}]}));
 await deny(updateDoc(ref('a'),{...first,combatScopeRuns:[{...run,from:0}]}));
 await deny(updateDoc(ref('a'),{...first,combatScopeRuns:[{...run,scope:{...scope,roster:['a','b']}}]}));
 await updateDoc(ref('a'),first);
 await deny(updateDoc(ref('a'),{combatStepHistory:[]}));
 await deny(updateDoc(ref('a'),{combatScopeRuns:[]}));
 let history=[one];
 for(let i=2;i<=12;i++){
  const next={tick:i,kind:'turn',scope},valid=history.slice(-9).concat(next);
  if(i===2)await deny(updateDoc(ref('a'),{...step(i,0,i,'turn'),combatStepHistory:[{...one,kind:'round'},next]}));
  await updateDoc(ref('a'),{...step(i,0,i,'turn'),combatStepHistory:valid,combatScopeRuns:[{...run,to:i}]});history=valid;
 }
 const saved=(await getDocFromServer(ref('gm'))).data();assert.equal(saved.combatStepHistory.length,10);assert.equal(saved.combatStepHistory[0].tick,3);assert.equal(saved.combatStepHistory.at(-1).tick,12);assert.deepEqual(saved.combatScopeRuns,[{...run,to:12}]);
});
