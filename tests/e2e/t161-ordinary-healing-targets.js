const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const sheet = () => H.store['characters/p1'].doc;
    try {
        const ids = await pc.evaluate(() => {
            finishCreation();
            for (const name of ['Лечение', 'Исцеляющие руки', 'Некромантское лечение', 'Лечение нежити']) learnSpellIntoBook('restor', name);
            const skill = 'Восстановление';
            const perk = fullPerksManifest[skill].findIndex(p => p.name === 'Двойное восстановление');
            document.querySelector('#perk-' + skillNames.indexOf(skill) + '-' + perk + '-1').checked = true;
            applyPerks();
            activeSummons.push(
                { id: 'tank', category: 'skeleton', name: 'Скелет-танк', curHp: 170, maxHp: 190, permanent: true },
                { id: 'healer', category: 'skeleton', name: 'Хранитель', curHp: 10, maxHp: 100, permanent: true },
                { id: 'raised', category: 'corpse', name: 'Тельдрен (поднят)', curHp: 10, maxHp: 100, turnsRemaining: 15 },
                { id: 'old', kind: 'undead', name: 'Часовой', curHp: 10, maxHp: 100, permanent: true },
                { id: 'living', category: 'pet', kind: 'animal', name: 'Волк', curHp: 10, maxHp: 100, permanent: true }
            );
            for (const [id, name] of [['ordinary', 'Лечение'], ['necromantic', 'Некромантское лечение']]) {
                const spell = customSpells.find(s => s.name === name);
                // Старый свиток и посох хранят имя и описание самого предмета.
                addToInventory(id + '-scroll', 'Свиток: ' + name, 1, 0.1, 'Свиток', spell.desc, { scrollSchool: 'restor' });
                addToInventory(id + '-staff', 'Посох-заклинатель: ' + name, 1, 8, 'Посох', spell.desc,
                    { isMagicStaff: true, usesLeft: 3, maxUses: 3, slot: 'ranged' });
            }
            updateAll();
            saveLocalStorage(true);
            return Object.fromEntries(customSpells.map(s => [s.name, s.id]));
        });
        await S.until('старый набор призывов в сохранении', () => sheet().activeSummons?.length === 5);
        await pc.reload();
        await pc.waitForFunction(() => CloudSync.isDataReady() && activeSummons.length === 5);
        await gm.evaluate(code => firebase.firestore().doc('sessions/' + code).update({
            enemies: [{ id: 'enemy', name: 'Бандит', curHp: 100, maxHp: 100 }]
        }), code);
        await pc.waitForFunction(() => inCombatNow());
        const turn = async () => {
            const result = await gm.evaluate(() => gmAdvanceTurn('turn'));
            assert.equal(result.skipped, false);
            await pc.waitForFunction(n => gameTurn === n, result.turn);
            await S.until('эффекты врагов обработаны', () =>
                H.store['sessions/' + code].doc.enemyTickDone === H.store['sessions/' + code].doc.sessionTickCounter);
        };
        const cast = (name, target, enhanced = false) => pc.evaluate(([id, target, enhanced]) => {
            const select = document.querySelector('#card-' + id + ' .spell-target-select');
            populateSpellTargetSelect(select);
            const value='summon:'+target,option=[...select.options].find(o=>o.value===value);
            const listed = !!option && !option.disabled;
            if(!option)select.add(new Option('Устаревшая цель',value));
            select.value = value; // проверяем также устаревший или программно выбранный вариант
            document.getElementById('cur-mp').value = 250;
            const state = () => ({
                hp: activeSummons.find(s => s.id === target).curHp,
                mp: Number(document.getElementById('cur-mp').value),
                action: combatMarks.attack,
                progress: skillProgress[skillNames.indexOf('Восстановление')] || 0
            });
            const before = state();
            castCustomSpell(id, enhanced);
            return { before, after: state(), listed };
        }, [ids[name], target, enhanced]);
        for (const [target, enhanced] of [['tank', false], ['healer', true], ['raised', false], ['old', true]]) {
            const result = await cast('Исцеляющие руки', target, enhanced);
            assert.deepEqual(result.after, result.before, 'Запрещённое лечение оставляет ХП, МП, действие и опыт: ' + target);
            assert.equal(result.listed, false);
        }
        let result = await cast('Некромантское лечение', 'tank');
        assert.equal(result.before.hp, 170);
        assert.equal(result.after.hp, 190);
        assert.equal(result.before.mp - result.after.mp, 70);
        await turn();
        result = await cast('Лечение нежити', 'raised', true);
        assert.equal(result.after.hp, 100);
        await turn();
        result = await cast('Лечение', 'living');
        assert.equal(result.listed,false);assert.deepEqual(result.after,result.before);
        result = await cast('Исцеляющие руки', 'living');
        assert.equal(result.after.hp, 30);
        await turn();
        result = await cast('Исцеляющие руки', 'living', true);
        assert.equal(result.after.hp, 63);

        const useItem = (type, id) => pc.evaluate(([type, id]) => {
            const state = () => ({
                hp: Number(document.getElementById('cur-hp').value),
                mp: Number(document.getElementById('cur-mp').value),
                action: combatMarks.attack,
                progress: skillProgress[skillNames.indexOf('Восстановление')] || 0,
                uses: playerInventory.find(i => i.itemId === id)?.[type === 'scroll' ? 'count' : 'usesLeft'] || 0
            });
            const before = state();
            if (type === 'scroll') useScrollItem(id);
            else useMagicStaff(id);
            return { before, after: state() };
        }, [type, id]);

        await turn();
        result = await useItem('scroll', 'necromantic-scroll');
        assert.deepEqual(result.after, result.before, 'Некромантский свиток не действует на живого владельца');
        result = await useItem('staff', 'necromantic-staff');
        assert.deepEqual(result.after, result.before, 'Некромантский посох не расходуется на живого владельца');

        await gm.evaluate(() => firebase.firestore().doc('characters/p1').update({
            supernaturalState: { vampirism: false, lich: { stage: 1, perks: {} } }
        }));
        await pc.waitForFunction(() => lichStage() === 1);
        await pc.evaluate(() => { document.getElementById('cur-hp').value = 10; saveLocalStorage(true); });
        await S.until('ХП лича сохранены', () => Number(sheet().vitals[0]) === 10);
        result = await useItem('scroll', 'ordinary-scroll');
        assert.deepEqual(result.after, result.before, 'Обычный свиток не расходуется на лича');
        result = await useItem('staff', 'ordinary-staff');
        assert.deepEqual(result.after, result.before, 'Обычный посох не расходуется на лича');
        result = await useItem('staff', 'necromantic-staff');
        assert.equal(result.after.hp, 30);
        assert.equal(result.after.uses, 2);
        await S.until('некромантское лечение лича сохранено', () => Number(sheet().vitals[0]) === 30);
        await turn();
        await gm.evaluate(() => firebase.firestore().doc('characters/p1').update({
            supernaturalState: { vampirism: true, lich: null }
        }));
        await pc.waitForFunction(() => playerSupernaturalState.vampirism && lichStage() === 0);
        await pc.evaluate(id => {
            const select = document.querySelector('#card-' + id + ' .spell-target-select');
            populateSpellTargetSelect(select);
            select.value = 'self';
            document.getElementById('cur-hp').value = 10;
            document.getElementById('cur-mp').value = 250;
            castCustomSpell(id, true);
        }, ids['Лечение']);
        assert.equal(Number(await pc.inputValue('#cur-hp')), 58, 'Вампир восстанавливает 48 ХП усиленным «Лечением»');
        await S.until('усиленное лечение вампира сохранено', () => Number(sheet().vitals[0]) === 58);
        assert.deepEqual(H.issues, []);
        console.log('OK: old summons, ordinary and enhanced healing, no cost, living and undead targets, scroll and staff');
    } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
