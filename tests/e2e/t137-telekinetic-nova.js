const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const session = () => H.store['sessions/' + code].doc;
    const target = id => session().enemies.find(e => e.id === id);
    const cases = [
        { id:'s1', name:'Скелет 1', x:4,y:3,expected:160 },
        { id:'b1', name:'Бандит 1', x:5,y:3,expected:80 },
        { id:'out', name:'Скелет вне зоны', x:7,y:3,expected:0 },
        { id:'b2', name:'Бандит 2', x:10,y:3,expected:80 },
        { id:'s2', name:'Скелет 2', x:11,y:3,expected:160 },
        { id:'scroll', name:'Скелет свиток', x:4,y:9,expected:160 },
        { id:'scroll-b', name:'Бандит свиток', x:5,y:9,expected:80 },
        { id:'staff', name:'Бандит посох', x:10,y:9,expected:80 },
        { id:'staff-s', name:'Скелет посох', x:11,y:9,expected:160 },
        { id:'enh-s', name:'Скелет усиленный', x:4,y:15,expected:240 },
        { id:'enh-b', name:'Бандит усиленный', x:5,y:15,expected:120 }
    ];
    try {
        const spellId = await pc.evaluate(() => {
            finishCreation(); learnSpellIntoBook('alter','Телекенитичекая нова');
            const spell = customSpells.find(s => s.name === 'Телекенитичекая нова');
            const i = skillNames.indexOf('Изменение'), j = fullPerksManifest['Изменение'].findIndex(p=>p.name==='Двойное изменение');
            document.querySelector('#perk-' + i + '-' + j + '-1').checked = true;
            applyPerks();
            addToInventory('nova-scroll','Свиток: '+spell.name,1,0.1,'Свиток',spell.desc,{scrollSpellName:spell.name,scrollSchool:'alter'});
            addToInventory('nova-staff','Посох-заклинатель: '+spell.name,1,8,'Посох',spell.desc,{isMagicStaff:true,spellName:spell.name,usesLeft:5,maxUses:5,slot:'ranged'});
            updateAll(); saveLocalStorage(true);
            return spell.id;
        });
        await gm.evaluate(([code,cases])=>{
            const grid={w:20,h:20,cells:{},runes:{},zones:{},tokens:{}};
            grid.tokens.p_p1={kind:'p',ref:'p1',x:1,y:3,size:1};
            for(const e of cases)grid.tokens['e_'+e.id]={kind:'e',ref:e.id,x:e.x,y:e.y,size:1};
            return firebase.firestore().doc('sessions/'+code).update({
                grid,enemies:cases.map(c=>({id:c.id,name:c.name,curHp:350,maxHp:350,weaponDmg:10,resist:{}}))
            });
        },[code,cases]);
        await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===11);
        async function cast(id,expected,source,enhanced=false) {
            const result=await pc.evaluate(([spellId,id,source,enhanced])=>{
                renderAttackTargetSelect();
                const target=document.getElementById('attack-target-select');target.value=id;
                const action=document.getElementById('attack-action-select');action.value=source||'spell:'+spellId;
                if(action.value!==(source||'spell:'+spellId))throw Error('Заклинание недоступно');
                document.getElementById('chk-enhanced-cast').checked=enhanced;
                document.getElementById('cur-mp').value=enhanced?500:350;
                const r=Math.random, dice=[0.99,0];
                Math.random=()=>dice.length?dice.shift():r();
                try{rollPlayerAttack();}finally{Math.random=r;}
                if(pendingPlayerAttack)attackStepNext();
                return {hit:!!pendingPlayerAttack, preview:document.getElementById('attack-preview-line').textContent, mp:Number(document.getElementById('cur-mp').value)};
            },[spellId,id,source||null,enhanced]);
            assert.equal(result.mp,source?350:enhanced?140:170);
            assert.equal(result.hit,true);
            assert.match(result.preview,new RegExp('останется ~'+(350-expected)+'/'));
            await pc.evaluate(()=>{applyPlayerAttackDamage();applyPlayerAttackDamage();});
            await S.until('урон '+id,()=>target(id).curHp===350-expected);
            await pc.waitForFunction(()=>pendingPlayerAttack===null);
        }
        await cast('s1',160);
        await S.until('обычный враг в зоне теряет 80',()=>target('b1').curHp===270);
        assert.equal(target('out').curHp,350);
        const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));
        await pc.waitForFunction(n=>gameTurn===n,t.turn);
        await S.until('эффекты врагов обработаны',()=>session().enemyTickDone===session().sessionTickCounter);
        await cast('b2',80);
        await S.until('скелет в зоне теряет 160',()=>target('s2').curHp===190);
        assert.equal(target('out').curHp,350);
        for (const [id, source, expected, other, otherHp] of [
            ['scroll','scroll:nova-scroll',160,'scroll-b',270],
            ['staff','mstaff:nova-staff',80,'staff-s',190]
        ]) {
            const next=await gm.evaluate(()=>gmAdvanceTurn('turn'));
            await pc.waitForFunction(n=>gameTurn===n,next.turn);
            await S.until('эффекты врагов обработаны',()=>session().enemyTickDone===session().sessionTickCounter);
            await cast(id,expected,source);
            await S.until('соседняя цель '+other,()=>target(other).curHp===otherHp);
        }
        const finalTurn=await gm.evaluate(()=>gmAdvanceTurn('round'));
        await pc.waitForFunction(n=>gameTurn===n,finalTurn.turn);
        await S.until('эффекты врагов обработаны',()=>session().enemyTickDone===session().sessionTickCounter);
        await cast('enh-s',240,null,true);
        await S.until('усиленный урон по соседу',()=>target('enh-b').curHp===230);
        const penalty = id => (target(id).statusEffects||[]).find(x=>x.nextOwnActionPenalty===-1);
        await S.until('штраф на всех задетых врагах',()=>cases.filter(c=>c.id!=='out').every(c=>penalty(c.id)));
        assert.equal(penalty('out'),undefined);
        for(const c of cases)assert.equal(target(c.id).curHp,350-c.expected,c.name);
        // Переходим ещё один общий ход: штраф не тикает и не исчезает.
        const turn2=await gm.evaluate(()=>gmAdvanceTurn('turn'));
        await pc.waitForFunction(n=>gameTurn===n,turn2.turn);
        await S.until('эффекты врагов обработаны',()=>session().enemyTickDone===session().sessionTickCounter);
        const firstPenaltyId=penalty('s1').id;
        // Позиция тестового игрока рядом с первым противником.
        await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({'grid.tokens.p_p1.x':3,'grid.tokens.p_p1.y':3}),code);
        await pc.waitForFunction(()=>CloudSync.getSessionData()?.grid?.tokens?.p_p1?.x===3);
        // Защита врага не использует штраф его собственного действия.
        const defense=await pc.evaluate(()=>{
            renderAttackTargetSelect();document.getElementById('attack-target-select').value='s1';
            document.getElementById('attack-action-select').value='melee';
            const r=Math.random, dice=[0,0.99];Math.random=()=>dice.length?dice.shift():r();
            try{rollPlayerAttack();}finally{Math.random=r;}
            return document.getElementById('attack-roll-text').textContent;
        });
        assert.match(defense,/ПРОМАХ|Промах/);
        assert.doesNotMatch(defense,/цель: -1 к кубам/);
        assert.equal(penalty('s1').id,firstPenaltyId);
        // Два собственных действия разных врагов: эффект расходуется у каждого только при применении.
        async function gmMiss(id) {
            const result=await gm.evaluate(id=>{
                populateGmAttackSelects();document.getElementById('gm-attack-attacker-select').value=id;onGmAttackAttackerPicked();
                document.getElementById('gm-attack-target-select').value='p1';
                document.getElementById('gm-attack-action-select').value='weapon';
                const r=Math.random,dice=[0,0.99];Math.random=()=>dice.length?dice.shift():r();
                try{rollGmAttack();}finally{Math.random=r;}
                return document.getElementById('gm-attack-roll-text').textContent;
            },id);
            assert.match(result,/Телекинетическая нова: -1 к кубам собственного действия/);
            assert.ok(penalty(id));
            await gm.evaluate(()=>applyGmAttackDamage());
            await S.until('штраф потрачен '+id,()=>!penalty(id));
        }
        // Для b1 поставим игрока в досягаемости; затем вернём рядом с s1.
        await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({'grid.tokens.p_p1.x':5,'grid.tokens.p_p1.y':4}),code);
        await pc.waitForFunction(()=>CloudSync.getSessionData()?.grid?.tokens?.p_p1?.x===5); await S.wait(250);
        await gmMiss('b1');assert.equal(penalty('s1').id,firstPenaltyId);
        await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({'grid.tokens.p_p1.x':3,'grid.tokens.p_p1.y':3}),code);
        await pc.waitForFunction(()=>CloudSync.getSessionData()?.grid?.tokens?.p_p1?.x===3); await S.wait(250);
        await gmMiss('s1');
        assert.ok(penalty('s2'));
        await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
        assert.ok(penalty('s2'));assert.equal(penalty('s1'),undefined);
        // Смена хвата — собственное действие без броска.
        await gm.evaluate(()=>gmSetEnemyHands('s2','free'));
        await S.until('штраф потрачен сменой хвата',()=>!penalty('s2')&&target('s2').hands==='free');
        assert.ok(penalty('enh-s'));
        assert.equal(await pc.evaluate(()=>countInInventory('nova-scroll')),0);
        assert.equal(await pc.evaluate(()=>playerInventory.find(i=>i.itemId==='nova-staff').usesLeft),4);
        for(const c of cases)assert.equal(target(c.id).curHp,350-c.expected,c.name);
        console.log('OK: Нова, скелеты ×2, обычные ×1, выбор обеих основных целей, вне радиуса');
    } finally {await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
