'use strict';
const assert=require('node:assert/strict');
const {opener,run}=require('./site.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scenario(browser){
 const errors=[],gm=await opener(await browser.newContext(),errors)('gm.html');
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());
 await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')), open=opener(browser,errors);
 const [p,q]=await Promise.all([open('index.html'),open('index.html')]);
 const ids=await Promise.all([p,q].map(async (pc,i)=>{
  await pc.waitForFunction(()=>CloudSync.isDataReady());
  const id=await pc.evaluate(i=>{
    document.getElementById('char-name').value='Маг цепи '+i;finishCreation();learnSpellIntoBook('destr','Нестабильное напряжение');updateAll();saveLocalStorage(true);
    return customSpells.find(s=>s.name==='Нестабильное напряжение').id;
  },i);
  await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));return id;
 }));
 for(const pc of [p,q]){await pc.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await pc.waitForFunction(()=>CloudSync.getSessionData()?.status==='active');}
 const uid=await Promise.all([p,q].map(pc=>pc.evaluate(()=>firebase.auth().currentUser.uid)));
 const session='sessions/'+code,read=()=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),session);
 await gm.evaluate(([session,uid])=>{
  const grid={w:20,h:20,cells:{},tokens:{},runes:{},zones:{}};
  uid.forEach((id,i)=>grid.tokens['p_'+GridCore.safe(id)]={kind:'p',ref:id,x:1,y:2+i,size:1});
  ['a','b','c','far'].forEach((id,i)=>grid.tokens['e_'+id]={kind:'e',ref:id,x:[3,6,9,13][i],y:3,size:1});
  return firebase.firestore().doc(session).update({grid,enemies:['a','b','c','far'].map(id=>({id,name:id,curHp:id==='c'?30:200,maxHp:200,curMp:100,maxMp:100,weaponDmg:1,resist:id==='b'?{shock:50}:{}}))});
 },[session,uid]);
 await Promise.all([p,q].map(pc=>pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===4)));
 await Promise.all([p,q].map((pc,i)=>pc.evaluate(id=>{
  document.getElementById('cur-mp').value=350;renderAttackTargetSelect();renderAttackActionSelect();
  document.getElementById('attack-target-select').value='a';document.getElementById('attack-action-select').value='spell:'+id;
  const r=Math.random,dice=[.99,0];Math.random=()=>dice.length?dice.shift():r();try{rollPlayerAttack();}finally{Math.random=r;}
  if(!pendingPlayerAttack)throw Error('промах в контрольной атаке');attackStepNext();applyPlayerAttackDamage();applyPlayerAttackDamage();
 },ids[i])));
 const stop=Date.now()+25000;
 for(;;){
   const data=await read(),e=Object.fromEntries(data.enemies.map(x=>[x.id,x]));
   if(e.a.curHp===150&&e.a.curMp===50&&e.b.curHp===174&&e.b.curMp===50&&e.c.curHp===0&&e.c.curMp===50&&e.c.deathSeq===1&&e.far.curHp===200&&e.far.curMp===100){
    assert.equal(data.combatLog.filter(l=>l.text.includes('Цепь:')).length,2);break;
   }
   if(Date.now()>stop)assert.fail(JSON.stringify(e));await sleep(250);
 }
 await Promise.all([p,q].map(pc=>pc.waitForFunction(()=>pendingPlayerAttack===null)));
 assert.deepEqual(errors,[]);
 console.log('OK: две одновременные цепи по настоящей базе, точные ХП/МП всех целей, одна смерть, дальняя цель не затронута');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
