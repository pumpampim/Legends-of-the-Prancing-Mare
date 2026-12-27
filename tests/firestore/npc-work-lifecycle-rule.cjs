'use strict';
const assert=require('node:assert/strict'),{test,before,after}=require('node:test'),{initializeTestEnvironment}=require('@firebase/rules-unit-testing'),{doc,setDoc,getDocFromServer,updateDoc,runTransaction}=require('firebase/firestore'),fs=require('node:fs'),vm=require('node:vm');
const box={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'../../npc-work-offers.js'),'utf8'),box);const W=box.window.MareNpcWorkOffers;
let env;const code='work-lifecycle-role',path='sessions/'+code,as=uid=>env.authenticatedContext(uid).firestore(),denied=p=>assert.rejects(p,{code:'permission-denied'});
const q={id:'quest-a',kind:'paidWork',workSessionKey:code,workNpcId:'npc-1',jobRequestId:'work-a',status:'active',workWage:10},a={id:'work-a',uid:'a',npcId:'npc-1',kind:'paidWork',status:'accepted'},b={id:'work-b',uid:'b',npcId:'npc-2',kind:'paidWork',status:'offered'},party={gmUid:'master',status:'active',worldMode:'individual',joinMode:'approval',participants:{a:{name:'A'},b:{name:'B'},k:{name:'K'}},kicked:{k:true},npcJobRequests:[a,b]};
before(async()=>{const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');env=await initializeTestEnvironment({projectId:'demo-mare-local',firestore:{host,port:Number(port)}});await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();await setDoc(doc(db,path),party);for(const uid of ['a','b','k','outside'])await setDoc(doc(db,'characters/'+uid),{sessionCode:code,gold:100,saveSeq:1,playerQuests:uid==='a'?[q]:[]});});});
after(async()=>{if(env)await env.cleanup();});
test('resident abandonment preserves another contract and exact owner receipt under active rules',async()=>{
 const attempt=(uid,id)=>{const db=as(uid);return runTransaction(db,async tx=>{
  const sr=doc(db,path),cr=doc(db,'characters/'+uid),p=(await tx.get(sr)).data(),s=(await tx.get(cr)).data();
  const result=W.abandon(p,uid,s,code,id);if(!result)return false;
  tx.update(cr,{...JSON.parse(JSON.stringify(result.patch)),saveSeq:s.saveSeq+1});if(result.partyRequests)tx.update(sr,{npcJobRequests:JSON.parse(JSON.stringify(result.partyRequests))});return true;
 });};
 // The helper rejects a copied quest id or another person's accepted receipt.
 assert.throws(()=>W.abandon(party,'b',{playerQuests:[q]},code,q.id),/Договор работы изменился/);
 assert.throws(()=>W.abandon(party,'a',{playerQuests:[{...q,status:'done'}]},code,q.id),/Работа уже обработана/);
 await assert.rejects(attempt('b',q.id),/Нет действующей работы/);
 await denied(updateDoc(doc(as('b'),'characters/a'),{playerQuests:[]}));
 for(const uid of ['k','outside'])await denied(updateDoc(doc(as(uid),path),{npcJobRequests:[{...a,status:'declined'},b]}));
 assert.equal(await attempt('a',q.id),true);assert.equal(await attempt('a',q.id),false);
 const p=(await getDocFromServer(doc(as('master'),path))).data(),s=(await getDocFromServer(doc(as('a'),'characters/a'))).data();
 assert.deepEqual(p.npcJobRequests,[{...a,status:'declined'},b]);assert.equal(s.playerQuests[0].status,'abandoned');assert.equal(s.gold,100);assert.equal(s.saveSeq,2);
});
