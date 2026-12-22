const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
    const { gm, players: [pc], H } = await S.setupSession({
        players: [
            { uid: 'p1', name: 'Маг', race: 'nord', sign: 'warrior', stats: { str: 10, dex: 12, con: 14, int: 16, wis: 14, cha: 10 } },
            { uid: 'p2', name: 'Союзник', race: 'nord', sign: 'warrior', stats: { str: 10, dex: 12, con: 14, int: 10, wis: 10, cha: 10 } }
        ]
    });
    try {
        const ids = await pc.evaluate(() => {
            finishCreation();
            for (const [school, name] of [
                ['restor', 'Исцеляющие руки'], ['destr', 'Дух огня'],
                ['conj', 'Призванный меч'], ['conj', 'Вызов питомца']
            ]) learnSpellIntoBook(school, name);
            playerInventory.push({ itemId: 'sword', name: 'Железный меч', category: 'Одноручное', count: 1, weight: 1,
                slot: 'melee', weaponType: 'onehand:меч', weaponDmg: 12 });
            applyItemToSlot(playerInventory.find(i => i.itemId === 'sword'), 'melee');
            updateAll();
            return Object.fromEntries(customSpells.map(s => [s.name, s.id]));
        });

        const positive = await pc.evaluate(ids => {
            const h = document.querySelector('#card-' + ids['Исцеляющие руки'] + ' .spell-target-select');
            const spirit = document.querySelector('#card-' + ids['Дух огня'] + ' .spell-target-select');
            populateSpellTargetSelect(h); populateSpellTargetSelect(spirit);
            const healOptions = Array.from(h.options, x => x.value);
            const spiritOptions = Array.from(spirit.options, x => x.value);
            spirit.value = 'weapon:melee';
            document.getElementById('cur-mp').value = 900;
            castCustomSpell(ids['Дух огня'], false);
            const spiritApplied = activeTimedEffects.some(e => e.weaponSpirit?.type === 'fire' && e.weaponSpirit.weaponName === 'Железный меч');
            // Отдельно создаём настоящий призыв: цель должна исходить из игрового состояния.
            unequipSlot('meleeWeapon');
            document.getElementById('cur-mp').value = 900;
            castCustomSpell(ids['Призванный меч'], false);
            document.getElementById('cur-mp').value = 900;
            castCustomSpell(ids['Вызов питомца'], false);
            const sword = activeSummons.find(s => s.category === 'weapon');
            const pet = activeSummons.find(s => s.category === 'pet');
            if (!sword || !pet) throw Error('Не удалось создать призывы');
            pet.curHp = 10;
            // Устаревший лист с записью призванного снаряжения иной категории.
            activeSummons.push({ id: 'legacy-armor', category: 'armor', name: 'Призванная броня', turnsRemaining: 3 });
            populateSpellTargetSelect(h);
            saveLocalStorage(true);
            return { healOptions, spiritOptions, spiritApplied, sword: sword.id, pet: pet.id, targets: Array.from(h.options, x => x.value) };
        }, ids);
        assert.ok(!positive.healOptions.includes('weapon:melee'));
        assert.ok(positive.healOptions.includes('self') && positive.healOptions.includes('ally:p2'));
        assert.ok(positive.spiritOptions.includes('weapon:melee') && positive.spiritApplied);
        assert.ok(!positive.targets.includes('summon:' + positive.sword) && !positive.targets.includes('summon:legacy-armor'));
        assert.ok(positive.targets.includes('summon:' + positive.pet));

        await S.gmAddEnemy(gm, 'Мамонт');
        await pc.waitForFunction(() => inCombatNow());
        const rejected = await pc.evaluate(([ids, positive]) => {
            const id = ids['Исцеляющие руки'];
            const sel = document.querySelector('#card-' + id + ' .spell-target-select');
            const state = () => ({
                mp: Number(document.getElementById('cur-mp').value),
                action: combatMarks.attack,
                skill: getOwnSkillValue('Восстановление'),
                xp: skillProgress[skillNames.indexOf('Восстановление')] || 0
            });
            const rows = [];
            for (const target of ['weapon:melee', 'summon:' + positive.sword, 'summon:legacy-armor', 'summon:vanished']) {
                // Симулируется устаревший список в открытой вкладке, до обновления вариантов.
                populateSpellTargetSelect(sel);
                sel.add(new Option('Устаревшая цель', target));
                sel.value = target;
                document.getElementById('cur-mp').value = 100;
                const before = state();
                castCustomSpell(id, false);
                rows.push({ target, before, after: state() });
            }
            return rows;
        }, [ids, positive]);
        for (const row of rejected) assert.deepEqual(row.after, row.before, row.target);

        const pet = await pc.evaluate(([id, petId]) => {
            const sel = document.querySelector('#card-' + id + ' .spell-target-select');
            populateSpellTargetSelect(sel);
            sel.value = 'summon:' + petId;
            document.getElementById('cur-mp').value = 100;
            castCustomSpell(id, false);
            return {
                hp: activeSummons.find(s => s.id === petId).curHp,
                mana: Number(document.getElementById('cur-mp').value),
                used: combatMarks.attack === turnKeyNow()
            };
        }, [ids['Исцеляющие руки'], positive.pet]);
        assert.deepEqual(pet, { hp: 30, mana: 75, used: true });
        await S.until('сохранены лечение питомца и мана', () => {
            const saved = H.store['characters/p1'].doc;
            return saved.activeSummons?.find(s => s.id === positive.pet)?.curHp === 30 &&
                Number(saved.vitals?.[1]) === 75;
        });
        await pc.reload();
        await pc.waitForFunction(() => CloudSync.isDataReady() && inCombatNow());
        const reloaded = await pc.evaluate(([id, petId, swordId]) => {
            const sel = document.querySelector('#card-' + id + ' .spell-target-select');
            populateSpellTargetSelect(sel);
            return {
                hp: activeSummons.find(s => s.id === petId)?.curHp,
                mana: Number(document.getElementById('cur-mp').value),
                used: combatMarks.attack === turnKeyNow(),
                validPet: Array.from(sel.options).some(o => o.value === 'summon:' + petId),
                invalidWeapon: Array.from(sel.options).some(o => o.value === 'summon:' + swordId || o.value === 'weapon:melee')
            };
        }, [ids['Исцеляющие руки'], positive.pet, positive.sword]);
        assert.deepEqual(reloaded, { hp: 30, mana: 75, used: true, validPet: true, invalidWeapon: false });
        assert.deepEqual(H.issues, []);
        console.log('OK: невалидные цели не видны и не расходуют ману, действие или опыт; дух оружия и лечение существа работают.');
    } finally { await H.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
