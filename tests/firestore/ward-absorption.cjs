'use strict';
const assert = require('node:assert/strict');
const {opener,run}=require('./site.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scenario(browser){
    const errors=[],gmContext=await browser.newContext(),openGM=opener(gmContext,errors);
    const gm=await openGM('gm.html');await gm.waitForSelector('#no-session-block');
    await gm.evaluate(()=>createSession());await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
    const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code'));
    const pc=await opener(browser,errors)('index.html');
    await pc.waitForFunction(()=>CloudSync.isDataReady());
    await pc.evaluate(()=>{
        document.getElementById('char-name').value='Маг оберега';finishCreation();learnSpellIntoBook('restor','Малый оберег');
        const i=skillNames.indexOf('Восстановление'),j=fullPerksManifest['Восстановление'].findIndex(p=>p.name==='Двойное восстановление');
        document.querySelector('#perk-'+i+'-'+j+'-1').checked=true;document.getElementById('perk-11-7-1').checked=true;
        applyPerks();updateAll();saveLocalStorage(true);
    });
    await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
    await pc.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);
    await pc.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');
    const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid), char='characters/'+uid,session='sessions/'+code;
    const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
    await gm.evaluate(session=>firebase.firestore().doc(session).update({enemies:['m1','m2'].map(id=>({id,name:id,curHp:200,maxHp:200,curMp:1000,maxMp:1000,spells:[{name:'Молния',dmg:60,cost:10}]}))}),session);
    await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===2);
    const initial=await pc.evaluate(()=>{
        document.getElementById('cur-mp').value=100;
        castCustomSpell(customSpells.find(s=>s.name==='Малый оберег').id,true);
        const w=activeTimedEffects.find(e=>e.ward);
        document.getElementById('cur-mp').value=20;saveLocalStorage(true);
        return {cap:w.ward.left,hp:Number(document.getElementById('cur-hp').value),res:StCombat.playerIncomingResist(computeTotalResistances(),'shock'),maxMp:Number(document.getElementById('max-mp').value)};
    });
    assert.equal(initial.cap,88);
    await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
    // The test is about two masters consuming an already committed ward,
    // not a race against the asynchronous initial cast/sheet save. The
    // badge may still reflect an earlier save under a heavily loaded VM.
    const committed=Date.now()+25000;for(;;){const c=await read(char);if(c.activeTimedEffects?.some(e=>e.ward?.left===88)&&Number(c.vitals[1])===20)break;if(Date.now()>committed)assert.fail('Initial ward and mana never committed');await sleep(100);}
    const gm2=await openGM('gm.html',null);
    await Promise.all([gm,gm2].map(p=>p.waitForFunction(()=>document.getElementById('gm-party-list').textContent.includes('Маг оберега')&&document.querySelector('#gm-attack-attacker-select option[value="m2"]'))));
    // Both masters prepare and apply different spells at the same time; one
    // old snapshot of 88 capacity must not absorb more than 88 in total.
    await Promise.all([gm,gm2].map((p,i)=>p.evaluate(([id,uid])=>{
        populateGmAttackSelects();document.getElementById('gm-attack-attacker-select').value=id;onGmAttackAttackerPicked();
        document.getElementById('gm-attack-target-select').value=uid;document.getElementById('gm-attack-action-select').value='spell:0';
        const r=Math.random,dice=[.99,0];Math.random=()=>dice.length?dice.shift():r();
        try{rollGmAttack();}finally{Math.random=r;}
        applyGmAttackDamage();applyGmAttackDamage();
    },['m'+(i+1),uid])));
    const perHit=Math.round(60*(1-initial.res/100));
    const expHP=initial.hp-Math.max(0,2*perHit-initial.cap);
    const firstAbsorb=Math.min(perHit,initial.cap), secondAbsorb=Math.min(perHit,initial.cap-firstAbsorb);
    const expMP=Math.min(initial.maxMp,20+Math.floor(firstAbsorb*.75)+Math.floor(secondAbsorb*.75));
    const deadline=Date.now()+25000;
    for(;;){
        const [c,s]=await Promise.all([read(char),read(session)]);
        const left=c.activeTimedEffects?.find(e=>e.ward)?.ward.left||0,p=s.participants[uid];
        if(Number(c.vitals[0])===expHP&&Number(c.vitals[1])===expMP&&left===0&&p.curHp===expHP&&p.curMp===expMP)break;
        if(Date.now()>deadline)assert.fail(JSON.stringify({expected:[expHP,expMP],vitals:c.vitals,left,party:[p.curHp,p.curMp],logs:s.combatLog?.slice(-4)}));
        await sleep(250);
    }
    await pc.reload();await pc.waitForFunction(([hp,mp])=>CloudSync.isDataReady()&&Number(document.getElementById('cur-hp').value)===hp&&Number(document.getElementById('cur-mp').value)===mp,[expHP,expMP]);
    assert.deepEqual(errors,[]);
    console.log('OK: два мастера, два удара, единый запас 88, остаточный урон и мана, повторное применение, перезагрузка');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
