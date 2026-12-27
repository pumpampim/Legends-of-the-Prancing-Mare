'use strict';
const assert=require('node:assert/strict'),{opener,run}=require('./site.cjs');
run(async browser=>{
 const errors=[],open=opener(browser,errors),gm=await open('gm.html');
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>{document.getElementById('gm-world-mode').value='individual';createSession();});
 await gm.waitForFunction(()=>window.GmBridge?.data()?.worldMode==='individual');
 const code=await gm.evaluate(()=>GmBridge.code()),ref='sessions/'+code,read=p=>gm.evaluate(async p=>(await firebase.firestore().doc(p).get({source:'server'})).data(),p);
 const wait=async(label,check)=>{const end=Date.now()+60000;for(;;){if(await check())return;if(Date.now()>end)assert.fail(label);await new Promise(r=>setTimeout(r,150));}};
 const a=await open('index.html'),b=await open('index.html');
 b.on('console',m=>{if(/Сильда|permission|error/i.test(m.text())&&m.type()!=='log')console.log('B',m.type(),m.text().slice(0,300));});
 const join=async(q,name,gear=false)=>{await q.waitForFunction(()=>CloudSync.isDataReady());await q.evaluate(([name,gear])=>{document.getElementById('char-name').value=name;finishCreation();if(gear){learnSpellIntoBook('restor','Малый оберег');const ring=allItems.find(i=>i.name==='Вампирическое кольцо Сильда');addToInventory(ring.name,ring.name,1,ring.weight,ring.category,ring.effect,{...ring});applyItemToSlot(playerInventory.find(i=>i.name===ring.name));}updateAll();if(gear){document.getElementById('cur-hp').value=20;document.getElementById('cur-mp').value=200;}saveLocalStorage(true);},[name,gear]);await q.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));await q.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await q.waitForFunction(()=>CloudSync.getSessionData()?.status==='active');return q.evaluate(()=>CloudSync.getCurrentUid());};
 const uid=await join(a,'Боец'),other=await join(b,'Маг',true),sheet='characters/'+other;
 await b.evaluate(()=>{const n='Вампирическое кольцо Сильда',ring=allItems.find(i=>i.name===n);if(!playerInventory.some(i=>i.name===n))addToInventory(n,n,1,ring.weight,ring.category,ring.effect,{...ring});applyItemToSlot(playerInventory.find(i=>i.name===n));if(!customSpells.some(s=>s.name==='Малый оберег'))learnSpellIntoBook('restor','Малый оберег');document.getElementById('cur-hp').value=20;saveLocalStorage(true);});
 await wait('ring equipped on server',async()=>{const d=await read(sheet);return d.equippedSlots?.ring&&d.inventory.some(i=>i.itemId===d.equippedSlots.ring&&i.name==='Вампирическое кольцо Сильда')&&+d.vitals[0]===20;});

 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
 await b.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='whiterun');
 const grid=await gm.evaluate(([uid,other])=>({w:10,h:10,cells:{},runes:{},zones:{},tokens:{[GridCore.tokenKey('p',uid)]:{kind:'p',ref:uid,x:2,y:2,size:1},[GridCore.tokenKey('p',other)]:{kind:'p',ref:other,x:3,y:3,size:1},e_m:{kind:'e',ref:'m',x:4,y:3,size:1}}}),[uid,other]);
 const setBattle=async (name,roster,g)=>gm.evaluate(([ref,name,roster,g])=>firebase.firestore().doc(ref).update({grid:g,sceneControl:{enabled:true,mode:'battle',id:name,templateId:'',activeUid:roster.at(-1),rev:0,fog:false,entryRoster:roster}}),[ref,name,roster,g]);
 await gm.evaluate(ref=>firebase.firestore().doc(ref).update({enemies:[{id:'m',name:'Враг',curHp:100,maxHp:100,curMp:1000,maxMp:1000,spells:[{name:'Молния',dmg:40,cost:10}]}]}),ref);
 await setBattle('scope-both',[uid,other],grid);
 await b.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove&&inCombatNow());
 const step=async()=>{const t=((await read(ref)).sessionTickCounter||0)+1;await gm.evaluate(()=>gmAdvanceTurn('turn'));await wait('step '+t,async()=>(await read(ref)).enemyTickDone===t);return t;};
 for(let i=1;i<=2;i++){const t=await step();try{await wait('ring '+i,async()=>(await read(ref)).participants[other].sildRingTick?.tick===t);}catch(e){console.error('ring diagnostic',await b.evaluate(()=>({tick:sessionTurnSync.tick,gear:equippedSlots.ring,item:playerInventory.find(i=>i.itemId===equippedSlots.ring),name:gearPartName(playerInventory.find(i=>i.itemId===equippedSlots.ring)),current:CloudSync.getSessionData()?.sessionTickCounter,history:CloudSync.getSessionData()?.combatStepHistory,runs:CloudSync.getSessionData()?.combatScopeRuns,outside:MareSceneSession.outsideBattle(CloudSync.getSessionData(),CloudSync.getCurrentUid())})),(await read(sheet)).equippedSlots,(await read(ref)).participants[other].sildRingTick,errors);throw e;}}
 console.log('Two applicable ring ticks confirmed');const pre=await read(ref),start=pre.sessionTickCounter;assert.equal(pre.participants[other].sildRingTick.count,2);assert.equal(pre.enemies[0].curHp,100);
 const away=structuredClone(grid);delete away.tokens[await gm.evaluate(other=>GridCore.tokenKey('p',other),other)];
 await setBattle('scope-away',[uid],away);
 await b.waitForFunction(()=>CloudSync.sceneSnapshot()?.mode==='city'&&!inCombatNow());
 await b.evaluate(()=>{const id=customSpells.find(s=>s.name==='Малый оберег').id,sel=document.querySelector('#card-'+id+' .spell-target-select');populateSpellTargetSelect(sel);sel.value='self';const i=skillNames.indexOf('Восстановление'),j=fullPerksManifest['Восстановление'].findIndex(p=>p.name==='Двойное восстановление');document.querySelector('#perk-'+i+'-'+j+'-1').checked=true;applyPerks();updateAll();document.getElementById('cur-mp').value=200;castCustomSpell(id,true);combatMarks.power=gameTurn;combatMarks.powerTick=combatClockStamp();saveLocalStorage(true);});
 await wait('ward saved',async()=>(await read(sheet)).activeTimedEffects.some(e=>e.ward?.left===88));console.log('Ward saved before remote combat');
 await b.evaluate(()=>firebase.firestore().disableNetwork());
 for(let i=0;i<12;i++)await step();
 console.log('Twelve remote steps completed');const remote=await read(ref);assert.equal(remote.sessionTickCounter,start+12);assert.equal(remote.combatStepHistory.length,10);
 assert.equal(remote.combatScopeRuns.length,2);assert.equal(remote.combatScopeRuns.at(-1).from,start+1);assert.equal(remote.combatScopeRuns.at(-1).to,start+12);
 assert.equal(remote.participants[other].sildRingTick.count,2);
 const ward=(await read(sheet)).activeTimedEffects.find(e=>e.ward);
 assert.equal(await gm.evaluate(([w,code,d,other])=>StCombat.wardExpired(w,code,d.sessionTickCounter,d,other),[ward.ward,code,remote,other]),false);
 // Bring the mage back before the next applicable step, while their client
 // is still offline; the actual master's attack must consume the ward.
 await setBattle('scope-return',[uid,other],grid);
 await gm.waitForFunction(other=>GmBridge.data()?.sceneControl?.activeUid===other,other);
 await gm.evaluate(other=>{
  populateGmAttackSelects();document.getElementById('gm-attack-attacker-select').value='m';onGmAttackAttackerPicked();document.getElementById('gm-attack-target-select').value=other;document.getElementById('gm-attack-action-select').value='spell:0';
  const r=Math.random,dice=[.99,0];Math.random=()=>dice.length?dice.shift():r();try{rollGmAttack();}finally{Math.random=r;}
  if(!/Попадание/.test(document.getElementById('gm-attack-roll-text').innerText))throw Error('Промах контрольной атаки');const roll=document.getElementById('gm-attack-roll-text').innerText;applyGmAttackDamage();return roll;
 },other).then(roll=>console.log('Attack roll:',roll));
 await new Promise(r=>setTimeout(r,1500));console.log('Ward after attack:',JSON.stringify((await read(sheet)).activeTimedEffects.filter(e=>e.ward)), 'vitals:',(await read(sheet)).vitals,'enemy:',(await read(ref)).enemies[0].curMp,'gm:',await gm.evaluate(()=>document.getElementById('gm-attack-roll-text').innerText));
 // The default hero has 10% resistance: 40 raw -> 36 absorbed.
 await wait('ward absorbs 36 after resistance while offline',async()=>(await read(sheet)).activeTimedEffects.some(e=>e.ward?.left===52));
 assert.equal(+(await read(sheet)).vitals[0],20);
 await b.evaluate(()=>firebase.firestore().enableNetwork());
 await b.waitForFunction(t=>sessionTurnSync.tick===t&&activeTimedEffects.some(e=>e.ward?.left===52),start+12);
 assert.equal(await b.evaluate(()=>personalCombatTurnDistance(combatMarks.power,combatMarks.powerTick)),0);
 const t=await step();await wait('ring third own tick',async()=>(await read(ref)).participants[other].sildRingTick?.tick===t&&(await read(ref)).enemies[0].curHp===95);
 await wait('ward expired',async()=>!(await read(sheet)).activeTimedEffects.some(e=>e.ward));
 assert.equal(await b.evaluate(()=>personalCombatTurnDistance(combatMarks.power,combatMarks.powerTick)),1);
 await b.evaluate(t=>CloudSync.applySildRingTick(t),t);assert.equal((await read(ref)).enemies[0].curHp,95);
 await step();await b.waitForFunction(()=>personalCombatTurnDistance(combatMarks.power,combatMarks.powerTick)===2);
 assert.deepEqual(errors,[]);
 console.log('PASS real Firebase long offline split: 12 remote ticks, compact history, GM ward absorption, own tick expiry, Sild third applicable pulse once, power cooldown remains two applicable turns');
}).catch(e=>{console.error(e);process.exitCode=1;});
