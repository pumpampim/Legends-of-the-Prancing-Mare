'use strict';
const assert=require('node:assert/strict'),{test,before,after}=require('node:test'),{initializeTestEnvironment}=require('@firebase/rules-unit-testing'),{doc,setDoc,getDocFromServer,updateDoc}=require('firebase/firestore');
let env;const code='story-state-role-test',path='sessions/'+code,npcId='npc-editor',optionId='opt-story-community-inn-tables',key=npcId+'|'+optionId,canonical='opt-story-ordinary-canonical',canonicalKey=npcId+'|'+canonical,other='opt-story-other',otherKey=npcId+'|'+other,db=u=>env.authenticatedContext(u).firestore(),ref=u=>doc(db(u),path),denied=p=>assert.rejects(p,{code:'permission-denied'}),open={state:'available',npcId,optionId,openedMinute:630},claim=(uid,option=optionId)=>({state:'claimed',uid,npcId,optionId:option,questId:'npcquest:'+code+':'+npcId+':'+option,...(option===optionId?{openedMinute:630}:{})}),patch=(row,k=key)=>({npcStoryMutationKey:k,['npcStoryState.'+k]:row});
before(async()=>{const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');env=await initializeTestEnvironment({projectId:'demo-mare-local',firestore:{host,port:Number(port)}});await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),path),{gmUid:'master',status:'active',worldMode:'individual',joinMode:'approval',participants:{a:{name:'A'},b:{name:'B'},k:{name:'K'}},kicked:{k:true},npcStoryState:{[otherKey]:{state:'available',npcId,optionId:other}}}));});after(async()=>{if(env)await env.cleanup();});
test('master opens/closes civic offers, member only self-claim/release one reservation (classic and individual)',async()=>{
 for(const mode of ['individual','classic']){
  await updateDoc(ref('master'),{worldMode:mode,npcStoryState:{[otherKey]:{state:'available',npcId,optionId:other}}});
  // New community options cannot be forged even by an existing member.
  await denied(updateDoc(ref('a'),patch(claim('a'))));await denied(updateDoc(ref('a'),patch(open)));
  await updateDoc(ref('master'),{['npcStoryState.'+key]:open});
  for(const uid of ['outside','k'])await denied(updateDoc(ref(uid),patch(claim(uid))));
  for(const row of [{...claim('a'),uid:'b'},{...claim('a'),openedMinute:1},{...claim('a'),questId:'fake'}, {...claim('a'),state:'closed'}, {...open,state:'done'}, {...claim('a'),reward:100}])await denied(updateDoc(ref('a'),patch(row)));
  await denied(updateDoc(ref('a'),{'npcStoryMutationKey':key,'npcStoryState':{[key]:claim('a')}})); // would delete unrelated reservation
  await updateDoc(ref('a'),patch(claim('a')));
  await denied(updateDoc(ref('b'),patch(claim('b'))));await denied(updateDoc(ref('b'),patch(open)));await denied(updateDoc(ref('a'),patch({...open,state:'done'})));
  await denied(updateDoc(ref('a'),{...patch(open),['npcStoryState.'+otherKey]:claim('a',other)}));
  await updateDoc(ref('a'),patch(open));await updateDoc(ref('b'),patch(claim('b')));
  await updateDoc(ref('master'),{['npcStoryState.'+key]:{...claim('b'),state:'done'}});await denied(updateDoc(ref('b'),patch(open)));
  // Canonical/custom built-in shared story without an existing master record
  // remains claimable. This matches all pre-12.1 story transaction states.
  await updateDoc(ref('a'),patch(claim('a',canonical),canonicalKey));
  await denied(updateDoc(ref('b'),patch(claim('b',canonical),canonicalKey)));
  await updateDoc(ref('a'),patch({state:'available',npcId,optionId:canonical},canonicalKey));
  await updateDoc(ref('master'),{['npcStoryState.'+canonicalKey]:{state:'closed',npcId,optionId:canonical}});
  await denied(updateDoc(ref('a'),patch(claim('a',canonical),canonicalKey)));
  const data=(await getDocFromServer(ref('master'))).data();assert.equal(data.npcStoryState[key].state,'done');assert.equal(data.npcStoryState[canonicalKey].state,'closed');assert.equal(data.npcStoryState[otherKey].state,'available');
 }
});
