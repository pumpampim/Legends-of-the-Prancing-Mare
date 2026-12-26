'use strict';
const assert=require('node:assert/strict');
const {opener,run}=require('./site.cjs');
async function scenario(browser){
 const errors=[],ctx=await browser.newContext(),gm=await opener(ctx,errors)('gm.html');
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')),path='sessions/'+code;
 const read=()=>gm.evaluate(async p=>(await firebase.firestore().doc(p).get({source:'server'})).data(),path);
 await gm.evaluate(async path=>{const pick=(name,id,hp)=>{const s=enemiesData.find(e=>e.name===name);return GmBridge.strip({id,name,maxHp:s.hp,curHp:hp,maxMp:s.mana,curMp:s.mana,...gmEnemyExtraFromDb(s)});};await firebase.firestore().doc(path).update({enemies:[pick('Фалмер (боевой маг)','falmer',50),pick('Сприган','spriggan',200),{id:'undead-test',name:'Скелет',kind:'undead',curHp:10,maxHp:50,curMp:50,maxMp:50,spells:[{name:'Лечение',dmg:20,cost:10}]}]});},path);
 await gm.waitForFunction(()=>GmBridge.data().enemies?.length===3);
 const cast=(id,action,duplicate=false)=>gm.evaluate(async([id,action,duplicate])=>{populateGmAttackSelects();document.getElementById('gm-attack-attacker-select').value=id;onGmAttackAttackerPicked();document.getElementById('gm-attack-target-select').value='';document.getElementById('gm-attack-action-select').value=action;if(duplicate)return Promise.all([rollGmAttack(),rollGmAttack()]);return rollGmAttack();},[id,action,duplicate]);
 const a=await cast('falmer','spell:1',true);assert.equal(a.filter(Boolean).length,1);let state=await read();assert.deepEqual([state.enemies[0].curHp,state.enemies[0].curMp],[70,170]);assert.equal(state.combatLog.filter(e=>e.text.includes('Лечение')&&e.text.includes('Фалмер')).length,1);
 const b=await cast('spriggan','spell:0',true);assert.equal(b.filter(Boolean).length,1);state=await read();assert.equal(state.enemies[1].curMp,120);assert(state.enemies[1].statusEffects.some(e=>e.name==='Невидимость'&&e.turns===3));assert.equal(state.combatLog.filter(e=>e.text.includes('Невидимость')&&e.text.includes('Сприган')).length,1);
 await gm.evaluate(()=>window.alert=()=>{});assert(!await cast('undead-test','spell:0'));state=await read();assert.deepEqual([state.enemies[2].curHp,state.enemies[2].curMp],[10,50]);assert.equal(state.combatLog.filter(e=>e.text.includes('Лечение')&&e.text.includes('Скелет')).length,0);
 await gm.reload();await gm.waitForFunction(()=>GmBridge.data()?.enemies?.length===3);const resumed=await read();assert.deepEqual(resumed.enemies,state.enemies);assert.deepEqual(resumed.combatLog,state.combatLog);assert.deepEqual(errors,[]);console.log('PASS real Firebase GM self healing/invisibility, one atomic payment/receipt, duplicate click, undead rejection and reload');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
