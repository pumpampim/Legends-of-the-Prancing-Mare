const assert = require('node:assert/strict');
const S = require('./setup');
(async()=>{
    const {gm,players:[mage,living],H,code}=await S.setupSession({players:[
        {uid:'p1',name:'Целитель',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:16,wis:14,cha:10}},
        {uid:'p2',name:'Цель',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:10,wis:10,cha:10}}
    ]});
    try{
        const ids=await mage.evaluate(()=>{
            finishCreation();for(const n of ['Некромантское лечение','Лечение нежити','Исцеляющие руки'])learnSpellIntoBook('restor',n);
            updateAll();saveLocalStorage(true);return Object.fromEntries(customSpells.map(s=>[s.name,s.id]));
        });
        await living.evaluate(()=>{finishCreation();updateAll();document.getElementById('cur-hp').value=10;saveLocalStorage(true);});
        await S.until('ХП цели',()=>Number(H.store['characters/p2'].doc.vitals[0])===10);
        await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'e1',name:'Бандит',curHp:100,maxHp:100,weaponDmg:10}]}),code);
        await mage.waitForFunction(()=>inCombatNow());
        const grantMana=async mp=>{
            // Do not change the synthetic resource while a previous cast's
            // delayed sheet save is still in flight. Otherwise that snapshot
            // can win over this test-only numeric input before the grant.
            await mage.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
            const previous=await mage.evaluate(()=>Number(document.getElementById('cur-mp').value));
            await S.until('предыдущая мана подтверждена',()=>Number(H.store['characters/p1'].doc.vitals[1])===previous);
            await mage.evaluate(mp=>{const el=document.getElementById('cur-mp');el.value=mp;el.dispatchEvent(new Event('change',{bubbles:true}));saveLocalStorage(true);},mp);
            await S.until('исходная мана '+mp+' сохранена',()=>Number(H.store['characters/p1'].doc.vitals[1])===mp);
            await mage.waitForFunction(mp=>Number(document.getElementById('cur-mp').value)===mp&&document.querySelector('#st-save-badge.st-save-saved'),mp);
        };
        await grantMana(100);
        const result=await mage.evaluate(async id=>{
            const sel=document.querySelector('#card-'+id+' .spell-target-select');populateSpellTargetSelect(sel);sel.value='ally:p2';
            const state=()=>({mp:Number(document.getElementById('cur-mp').value),action:combatMarks.attack,progress:skillProgress[skillNames.indexOf('Восстановление')]||0});
            const before=state();await castCustomSpell(id,false);return {before,after:state()};
        },ids['Некромантское лечение']);
        assert.deepEqual(result.after,result.before,'Живая цель: отказ без маны, действия и опыта');
        assert.equal(Number(H.store['characters/p2'].doc.vitals[0]),10);
        const nextTurn=async()=>{
            const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));
            await mage.waitForFunction(n=>gameTurn===n,t.turn);
            await living.waitForFunction(n=>gameTurn===n,t.turn);
        };
        async function cast(name,target,mp=200,enhanced=false){
            // A raw local test-only grant can be replaced by a pending cloud
            // snapshot, falsely reporting a rejected spell spent mana.
            await grantMana(mp);
            const result=await mage.evaluate(async ([id,target,mp,enhanced])=>{
                const sel=document.querySelector('#card-'+id+' .spell-target-select');
                populateSpellTargetSelect(sel);sel.value=target;
                const state=()=>({mp:Number(document.getElementById('cur-mp').value),action:combatMarks.attack,progress:skillProgress[skillNames.indexOf('Восстановление')]||0});
                const before=state();await castCustomSpell(id,enhanced);return {before,after:state()};
            },[ids[name],target,mp,enhanced]);
            await S.until('результат каста сохранён',()=>Number(H.store['characters/p1'].doc.vitals[1])===result.after.mp);
            await mage.waitForFunction(mp=>Number(document.getElementById('cur-mp').value)===mp&&document.querySelector('#st-save-badge.st-save-saved'),result.after.mp);
            return result;
        }
        let refused=await cast('Лечение нежити','self');
        assert.deepEqual(refused.after,refused.before,'Живой заклинатель не может лечить себя');
        await mage.evaluate(()=>{
            const t=fullPerksManifest['Восстановление'].findIndex(p=>p.name==='Двойное восстановление');
            document.querySelector('#perk-'+skillNames.indexOf('Восстановление')+'-'+t+'-1').checked=true;applyPerks();
            activeSummons.push({id:'living-pet',category:'pet',name:'Волк',maxHp:50,curHp:10,turnsRemaining:100});
            activeSummons.push({id:'skeleton',category:'skeleton',name:'Скелет',maxHp:100,curHp:10,turnsRemaining:100});
            const spell=customSpells.find(s=>s.name==='Некромантское лечение');
            addToInventory('undead-scroll','Свиток: Некромантское лечение',1,.1,'Свиток',spell.desc,{scrollSpellName:spell.name,scrollSchool:'restor'});
        });
        refused=await cast('Некромантское лечение','summon:living-pet');
        assert.deepEqual(refused.after,refused.before,'Живое призванное существо');
        refused=await cast('Лечение нежити','ally:p2',300,true);
        assert.deepEqual(refused.after,refused.before,'Усиление не лечит живого союзника');
        await mage.evaluate(()=>useScrollItem('undead-scroll'));
        assert.equal(await mage.evaluate(()=>countInInventory('undead-scroll')),1);
        assert.equal(await mage.evaluate(()=>combatMarks.attack),null);
        const sk=await cast('Некромантское лечение','summon:skeleton');
        assert.equal(sk.before.mp-sk.after.mp,70);
        assert.equal(await mage.evaluate(()=>activeSummons.find(s=>s.id==='skeleton').curHp),30);

        async function setTargetNature(state,expect){
            await gm.evaluate(state=>firebase.firestore().doc('characters/p2').update({supernaturalState:state}),state);
            await living.waitForFunction(expect=>expect==='vamp' ? !!playerSupernaturalState.vampirism : expect==='lich' ? lichStage()>=1 : !playerSupernaturalState.vampirism&&lichStage()===0,expect);
            await living.evaluate(()=>{document.getElementById('cur-hp').value=10;saveLocalStorage(true);});
            await S.until('ХП цели 10',()=>Number(H.store['characters/p2'].doc.vitals[0])===10);
        }
        await nextTurn();await setTargetNature({vampirism:true},'vamp');
        const vamp=await cast('Некромантское лечение','ally:p2');
        assert.equal(vamp.before.mp-vamp.after.mp,70);
        await S.until('вампир получает 20 ХП',()=>Number(H.store['characters/p2'].doc.vitals[0])===30);
        await nextTurn();await setTargetNature({vampirism:false,lich:{stage:1,perks:{}}},'lich');
        const lich=await cast('Лечение нежити','ally:p2');
        assert.equal(lich.before.mp-lich.after.mp,115);
        await S.until('лич получает 75 ХП',()=>Number(H.store['characters/p2'].doc.vitals[0])===85);
        await living.reload();await living.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active'&&document.getElementById('cur-hp').value==='85');
        await nextTurn();
        // The rejected cast must compare against actual persisted mana, not
        // a test-only uncommitted grant of 200 MP that a delayed snapshot can
        // overwrite. The previous successful spell spent 115 of the 200.
        await S.until('мана после лечения лича сохранена',()=>Number(H.store['characters/p1'].doc.vitals[1])===85);
        await mage.waitForFunction(()=>Number(document.getElementById('cur-mp').value)===85);
        const refusedLich = await cast('Исцеляющие руки','ally:p2',85);
        assert.deepEqual(refusedLich.after, refusedLich.before, 'Лич отклонён до списания маны, действия и опыта');
        await S.until('обычное лечение лича обработано',()=>!H.store['sessions/'+code].doc.participants.p2.pendingStatusEffects?.length);
        await S.wait(300);
        assert.equal(Number(H.store['characters/p2'].doc.vitals[0]),85,'Обычное восстановление не лечит лича');
        await nextTurn();await setTargetNature({vampirism:false,lich:null},'living');
        const normal=await cast('Исцеляющие руки','ally:p2');
        assert.equal(normal.before.mp-normal.after.mp,25);
        await S.until('обычное лечение живого',()=>Number(H.store['characters/p2'].doc.vitals[0])===30);
        await nextTurn();
        await gm.evaluate(()=>firebase.firestore().doc('characters/p1').update({supernaturalState:{vampirism:false,lich:{stage:1,perks:{}}}}));
        await mage.waitForFunction(()=>lichStage()>=1);
        await mage.evaluate(()=>{document.getElementById('cur-hp').value=10;saveLocalStorage(true);});
        await S.until('исходные ХП лича сохранены в листе и отряде',()=>
            Number(H.store['characters/p1'].doc.vitals[0])===10 &&
            H.store['sessions/'+code].doc.participants.p1.curHp===10);
        await mage.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved')&&document.getElementById('cur-hp').value==='10');
        const selfLich=await cast('Некромантское лечение','self');
        assert.equal(selfLich.before.mp-selfLich.after.mp,70);
        await S.until('самолечение лича сохранено в листе и отряде',()=>
            Number(H.store['characters/p1'].doc.vitals[0])===30 &&
            H.store['sessions/'+code].doc.participants.p1.curHp===30);
        await mage.waitForFunction(()=>document.getElementById('cur-hp').value==='30');
        assert.equal(Number(await mage.inputValue('#cur-hp')),30);
        // Старое сообщение очереди без нового флага тоже не лечит живого.
        await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({'participants.p2.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion({id:'legacy-undead',instant:true,hp:75,effectName:'Лечение нежити'})}),code);
        await S.until('старая очередь закрыта',()=>!H.store['sessions/'+code].doc.participants.p2.pendingStatusEffects?.length);
        assert.equal(Number(H.store['characters/p2'].doc.vitals[0]),30);
        console.log('OK: живые цели отклонены, нежить (скелет, вампир, лич) лечится, живой обычным лечением, старые очереди');
    }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
