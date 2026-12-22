const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const session = () => H.store['sessions/' + code].doc;
    const target = id => session().enemies.find(e => e.id === id);
    const cases = [
        { id:'neutral', name:'Neutral', resist:{}, expected:20 },
        { id:'armored', name:'Armored', resist:{physical:50,poison:100,magic:100}, expected:5 },
        { id:'enhanced', name:'Enhanced', resist:{physical:0,poison:50}, expected:35, enhanced:true },
        { id:'miss', name:'Miss', resist:{}, expected:0, miss:true },
        { id:'scroll', name:'Scroll', resist:{physical:100}, expected:10, source:'scroll:swarm-scroll' },
        { id:'staff', name:'Staff', resist:{poison:50}, expected:15, source:'mstaff:swarm-staff' }
    ];
    try {
        const spellId = await pc.evaluate(() => {
            finishCreation(); learnSpellIntoBook('conj','Вызов роя');
            const si = skillNames.indexOf('Колдовство');
            const pi = fullPerksManifest['Колдовство'].findIndex(p=>p.name==='Двойное колдовство');
            document.querySelector('#perk-' + si + '-' + pi + '-1').checked = true;
            applyPerks(); updateAll();
            const spell = customSpells.find(s => s.name === 'Вызов роя');
            addToInventory('swarm-scroll','Свиток: Вызов роя',1,0.1,'Свиток',spell.desc,{scrollSpellName:spell.name, scrollSchool:'conj'});
            addToInventory('swarm-staff','Посох-заклинатель: Вызов роя',1,8,'Посох',spell.desc,{isMagicStaff:true,spellName:spell.name,usesLeft:5,maxUses:5,slot:'ranged'});
            saveLocalStorage(true);
            return spell.id;
        });
        await gm.evaluate(([code,cases])=>firebase.firestore().doc('sessions/'+code).update({
            enemies: cases.map(c=>({id:c.id,name:c.name,curHp:100,maxHp:100,resist:c.resist}))
        }),[code,cases]);
        await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===6);
        for (const [i,c] of cases.entries()) {
            if(i){
                const result=await gm.evaluate(()=>gmAdvanceTurn('turn'));
                await pc.waitForFunction(n=>gameTurn===n,result.turn);
                await S.until('эффекты врагов обработаны',()=>session().enemyTickDone===session().sessionTickCounter);
            }
            const result=await pc.evaluate(([spellId,c])=>{
                renderAttackTargetSelect();
                const target=document.getElementById('attack-target-select');target.value=c.id;
                const action=document.getElementById('attack-action-select');action.value=c.source||'spell:'+spellId;
                if(action.value!==(c.source||'spell:'+spellId))throw Error('Заклинание недоступно');
                document.getElementById('chk-enhanced-cast').checked=!!c.enhanced;
                updateAttackActionInfo();
                const optionText = action.selectedOptions[0].textContent;
                const info = document.getElementById('attack-action-info').textContent;
                document.getElementById('cur-mp').value=100;
                const r=Math.random, dice=c.miss?[0,0.99]:[0.99,0];
                Math.random=()=>dice.length?dice.shift():r();
                try{rollPlayerAttack();}finally{Math.random=r;}
                if(pendingPlayerAttack)attackStepNext();
                return {optionText, info, hit:!!pendingPlayerAttack, preview:document.getElementById('attack-preview-line').textContent, mp:Number(document.getElementById('cur-mp').value)};
            },[spellId,c]);
            assert.match(result.optionText, /~20 урона/);
            if(!c.source) {
                assert.match(result.optionText, /усиленно ~45/);
                assert.match(result.info, c.enhanced ? /25 физ\. \+ 20 ядом/ : /10 физ\. \+ 10 ядом/);
            }
            assert.equal(result.mp,c.source?100:c.enhanced?50:75);
            assert.equal(result.hit,!c.miss);
            if(!c.miss){
                assert.match(result.preview,new RegExp('останется ~'+(100-c.expected)+'/'));
                await pc.evaluate(()=>{applyPlayerAttackDamage();applyPlayerAttackDamage();});
                await S.until('урон '+c.id,()=>target(c.id).curHp===100-c.expected);
                await pc.waitForFunction(()=>pendingPlayerAttack===null);
                const logs=session().combatLog.filter(e=>e.text.includes('по «'+c.name+'»')&&e.text.includes('ПОПАДАНИЕ'));
                assert.equal(logs.length,1);
                assert.match(logs[0].text,new RegExp('урон '+c.expected+'(?: |\\.)'));
                assert.match(logs[0].text,/яд/);
            }
            assert.equal(target(c.id).curHp,100-c.expected);
        }
        assert.equal(await pc.evaluate(()=>countInInventory('swarm-scroll')),0);
        assert.equal(await pc.evaluate(()=>playerInventory.find(i=>i.itemId==='swarm-staff').usesLeft),4);
        await pc.reload();
        await pc.waitForFunction(()=>CloudSync.isDataReady());
        for (const c of cases) assert.equal(target(c.id).curHp,100-c.expected);
        console.log('OK: Вызов роя, два типа урона, раздельные сопротивления, усиление, промах, двойное применение, журнал');
    } finally {await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
