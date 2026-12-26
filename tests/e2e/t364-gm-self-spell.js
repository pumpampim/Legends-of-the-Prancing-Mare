const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession();const session=()=>H.store['sessions/'+code].doc;
 try{
  await gm.evaluate(async code=>{const pick=(name,id,hp)=>{const s=enemiesData.find(e=>e.name===name);return GmBridge.strip({id,name,maxHp:s.hp,curHp:hp,maxMp:s.mana,curMp:s.mana,...gmEnemyExtraFromDb(s)});};const enemies=[pick('Фалмер (боевой маг)','falmer',50),pick('Сприган','spriggan',200),{id:'undead-test',name:'Скелет',kind:'undead',curHp:10,maxHp:50,curMp:50,maxMp:50,spells:[{name:'Лечение',dmg:20,cost:10}]}];
   const grid={w:9,h:9,cells:{'3_3':'wall','3_4':'wall','3_5':'wall'},tokens:{'p_p1':{kind:'p',ref:'p1',x:1,y:4,size:1},'e_falmer':{kind:'e',ref:'falmer',x:5,y:4,size:1},'e_spriggan':{kind:'e',ref:'spriggan',x:5,y:3,size:1},'e_undead-test':{kind:'e',ref:'undead-test',x:5,y:5,size:1}}};await firebase.firestore().doc('sessions/'+code).update({enemies,grid});},code);
  await S.until('enemy rows',()=>session().enemies.length===3);await gm.waitForFunction(()=>GmBridge.data().enemies.length===3);
  const cast=(id,action,duplicate=false)=>gm.evaluate(async ([id,action,duplicate])=>{populateGmAttackSelects();document.getElementById('gm-attack-attacker-select').value=id;onGmAttackAttackerPicked();document.getElementById('gm-attack-target-select').value='';document.getElementById('gm-attack-action-select').value=action;if(duplicate){const a=rollGmAttack(),b=rollGmAttack();return Promise.all([a,b]);}return rollGmAttack();},[id,action,duplicate]);
  const heal=await cast('falmer','spell:1',true);assert.equal(heal.filter(Boolean).length,1);await S.until('healed',()=>session().enemies[0].curHp===70&&session().enemies[0].curMp===170);assert.equal(session().combatLog.filter(x=>x.text.includes('Лечение')&&x.text.includes('Фалмер')).length,1);
  const invisible=await cast('spriggan','spell:0',true);assert.equal(invisible.filter(Boolean).length,1);await S.until('invis',()=>session().enemies[1].curMp===120&&session().enemies[1].statusEffects?.some(x=>x.name==='Невидимость'&&x.turns===3));assert.equal(session().combatLog.filter(x=>x.text.includes('Невидимость')&&x.text.includes('Сприган')).length,1);
  await gm.evaluate(()=>{window.alert=()=>{};});const no=await cast('undead-test','spell:0');assert(!no);assert.deepEqual([session().enemies[2].curHp,session().enemies[2].curMp],[10,50]);assert.equal(session().combatLog.filter(x=>x.text.includes('Скелет')&&x.text.includes('Лечение')).length,0);
  assert.deepEqual(H.issues,[]);console.log('PASS normal GM self heal, invisibility, no unrelated target needed, exact HP/MP, double click, undead rejected');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
