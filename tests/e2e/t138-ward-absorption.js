const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const sheet=()=>H.store['characters/p1'].doc;
    const ward=()=>sheet().activeTimedEffects?.find(e=>e.ward);
    try {
        const spell=await pc.evaluate(()=>{
            finishCreation();learnSpellIntoBook('restor','Малый оберег');
            const i=skillNames.indexOf('Восстановление'),j=fullPerksManifest['Восстановление'].findIndex(p=>p.name==='Двойное восстановление');
            document.querySelector('#perk-'+i+'-'+j+'-1').checked=true;
            applyPerks();updateAll();saveLocalStorage(true);
            return customSpells.find(s=>s.name==='Малый оберег').id;
        });
        await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[
            {id:'mage',name:'Маг',curHp:200,maxHp:200,curMp:1000,maxMp:1000,spells:[{name:'Молния',dmg:40,cost:10}]}
        ]}),code);
        await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===1);
        await gm.evaluate(() => {
            const original = window.applyGmAttackDamage;
            window.applyGmAttackDamage = () => { original(); original(); };
        });
        for(const [idx,enhanced,perk,pct] of [[0,true,false,25],[1,true,true,75],[2,false,true,50],[3,false,false,0]]) {
            if(idx){
                const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));
                await pc.waitForFunction(n=>gameTurn===n,t.turn);
            }
            const before=await pc.evaluate(([spell,enhanced,perk])=>{
                activeTimedEffects=activeTimedEffects.filter(e=>!e.ward);
                document.getElementById('perk-11-7-1').checked=perk;
                applyPerks();updateAll();
                document.getElementById('cur-mp').value=100;
                castCustomSpell(spell,enhanced);
                const w=activeTimedEffects.find(e=>e.ward);
                if(!w)throw Error('Оберег не создан');
                document.getElementById('cur-mp').value=20;
                saveLocalStorage(true);
                return {cap:w.ward.left,hp:Number(document.getElementById('cur-hp').value)};
            },[spell,enhanced,perk]);
            assert.equal(before.cap,enhanced?88:40);
            await S.until('оберег и 20MP сохранились',()=>ward()?.ward?.left===before.cap&&Number(sheet().vitals[1])===20&&!!sheet().perkStates['skill11-perk7-step1']===perk);
            const attack=await S.gmAttack(gm,'mage','p1','spell:0',{tries:20});
            assert.ok(attack.some(x=>x.hit));
            await S.until('остаток оберега',()=>!ward()||ward().ward.left<before.cap);
            const left=ward()?.ward?.left||0, absorbed=before.cap-left;
            const expected=20+Math.floor(absorbed*pct/100);
            await S.wait(800);
            assert.equal(Number(sheet().vitals[1]),expected, 'восстановленная мана '+pct+'% от '+absorbed);
            assert.equal(Number(sheet().vitals[0]),before.hp);
            await pc.reload();
            await pc.waitForFunction(()=>CloudSync.isDataReady());
            assert.equal(Number(await pc.inputValue('#cur-mp')),expected);
        }
        const next=await gm.evaluate(()=>gmAdvanceTurn('turn'));
        await pc.waitForFunction(n=>gameTurn===n,next.turn);
        const area=await pc.evaluate(spell=>{
            activeTimedEffects=activeTimedEffects.filter(e=>!e.ward);
            document.getElementById('perk-11-7-1').checked=true;applyPerks();updateAll();
            document.getElementById('cur-mp').value=100;castCustomSpell(spell,true);
            document.getElementById('cur-mp').value=90;
            const w=activeTimedEffects.find(e=>e.ward);
            applyTrapToSelf({hits:[{dmg:20,type:'physical'}]});
            const physLeft=w.ward.left, physMp=Number(document.getElementById('cur-mp').value);
            gridAoeHit({dmg:40,dmgType:'shock',from:'Площадная молния'});
            return {physLeft,physMp,left:w.ward.left,mp:Number(document.getElementById('cur-mp').value),max:Number(document.getElementById('max-mp').value)};
        },spell);
        assert.equal(area.physLeft,88);assert.equal(area.physMp,90);
        assert.ok(area.left<88);assert.equal(area.mp,Math.min(area.max,90+Math.floor((88-area.left)*.75)));
        console.log('OK: 25%, 75%, 50%, 0%, повторная кнопка, площадной удар, физический урон, максимум маны, сохранение');
    } finally {await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
