const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const pairs = [
        ['Стальная булава', 'Хладная Погибель', 'onehand:булава', 8, 2, false],
        ['Стальное копье', 'Серебристая пыль', 'onehand:копьё', 6, 2, false],
        ['Стальной меч', 'Клинок Болара', 'onehand:меч', 4, 2, true],
        ['Стальной боевой топор', 'Окин', 'onehand:топор', 7, 2, false]
    ];
    try {
        await pc.evaluate(pairs => {
            finishCreation();
            const inventory = [...pairs.flatMap(row => row.slice(0, 2)), 'Белый Хлад', 'Рукавицы Мастера'];
            for (const [index, name] of inventory.entries()) {
                const proto = [...window.uniqueWeaponsData, ...window.weaponRecipes, ...window.weaponsNonCraftable].find(i => i.name === name);
                if (!proto) throw new Error('В справочнике отсутствует ' + name);
                // Старый лист хранит оба варианта: только режим или вообще без weaponType.
                const weapon = { itemId: name, name, count: 1, weight: 1, slot: 'melee', weaponDmg: 12, category: 'Оружие' };
                if (index % 2 === 0) weapon.weaponType = 'onehand';
                playerInventory.push(weapon);
            }
            playerInventory.push({ itemId: 'control', name: 'Меч-булава-топор', count: 1, weight: 1, slot: 'melee', weaponDmg: 12, weaponType: 'dagger' });
            saveLocalStorage(true);
        }, pairs);
        await S.until('старый лист в хранилище', () => H.store['characters/p1'].doc.inventory?.some(i => i.itemId === 'Хладная Погибель' && !i.weaponType));
        await pc.reload();
        await pc.waitForFunction(() => CloudSync.isDataReady() && playerInventory.some(i => i.name === 'Хладная Погибель'));
        const checks = await pc.evaluate(pairs => {
            const ck = (skill, perk, rank) => {
                for (const box of document.querySelectorAll(`.perk-checkbox[data-skillidx="${skill}"][data-perkidx="${perk}"]`)) {
                    box.checked = +box.dataset.step === rank;
                }
                applyPerks();
            };
            const markPower = power => { document.getElementById('chk-power-attack').checked = power; };
            const equip = (id, slot) => {
                if (!applyItemToSlot(playerInventory.find(i => i.itemId === id), slot)) throw new Error(id + ' не экипирован');
            };
            const snapshot = () => {
                const input = collectPlayerAttackInput(10, 10);
                const r = StBonuses.computePlayerWeaponAttack(input);
                return { main: input.melee.weaponType, left: input.melee.offhandWeaponType,
                    mode: input.melee.type, damage: r.totalDmg, trueDmg: r.trueDmg, hit: r.hitModifier, bypass: r.armorIgnore };
            };
            const effect = (before, after) => [after.damage - before.damage, after.trueDmg - before.trueDmg, after.hit - before.hit, after.bypass - before.bypass];
            const results = [];
            for (const [plain, unique, type, perk, rank, power] of pairs) {
                markPower(power);
                for (const [hand, slot] of [['main', 'melee'], ['left', 'melee_offhand']]) {
                    const byName = [plain, unique].map(id => {
                        if (hand === 'left') equip('control', 'melee');
                        equip(id, slot);
                        ck(0, perk, 0);
                        const before = snapshot();
                        ck(0, perk, rank);
                        const after = snapshot();
                        ck(0, perk, 0);
                        return { type: after[hand], gain: effect(before, after) };
                    });
                    results.push([type, hand, byName]);
                    unequipSlot('meleeWeaponOffhand');
                }
            }

            // Вывеска не меняет тип кинжала. Ни один из четырёх перков ему не подходит.
            equip('control', 'melee');
            const controlBefore = snapshot();
            for (const perk of [4, 6, 7, 8]) ck(0, perk, 2);
            const controlGain = effect(controlBefore, snapshot());
            for (const perk of [4, 6, 7, 8]) ck(0, perk, 0);
            markPower(false);
            equip('Белый Хлад', 'melee');
            const pikeBefore = snapshot();
            ck(1, 2, 1);
            const pike = snapshot();
            ck(1, 2, 0);
            unequipSlot('meleeWeapon');
            const fists = snapshot();
            equip('Рукавицы Мастера', 'melee');
            const gauntlet = snapshot();

            equip('Хладная Погибель', 'melee');
            const armor = { helmet: 'Капюшон Мораг Тонг', gloves: 'Наручи Мораг Тонг',
                chest: 'Броня Мораг Тонг', boots: 'Сапоги Мораг Тонг' };
            const withoutSet = snapshot();
            for (const [slot, name] of Object.entries(armor)) {
                playerInventory.push({ itemId: name, name, count: 1, slot, weight: 1 });
                equip(name, slot);
            }
            const withSet = snapshot();
            unequipSlot('boots');
            const brokenSet = snapshot();
            ck(0, 8, 2);
            saveLocalStorage(true);
            return { results, controlGain, pike, pikeGain: effect(pikeBefore, pike), fists, gauntlet, withoutSet, withSet, brokenSet };
        }, pairs);
        const expected = {
            'onehand:булава': [0, 0, 0, 0.3],
            'onehand:копьё': [10, 10, 0, 0],
            'onehand:меч': [0, 0, 2, 0],
            'onehand:топор': [10, 0, 0, 0]
        };
        for (const [type, hand, byName] of checks.results) {
            assert.deepEqual(byName[0], byName[1], type + ' ' + hand);
            assert.equal(byName[0].type, type);
            assert.deepEqual(byName[0].gain, hand === 'left' && type === 'onehand:меч' ? [0, 0, 0, 0] : expected[type]);
        }
        assert.deepEqual(checks.controlGain, [0, 0, 0, 0]);
        assert.equal(checks.pike.mode, 'twohand_pike');
        assert.deepEqual(checks.pikeGain, [8, 8, 0, 0]);
        assert.deepEqual([checks.fists.main, checks.fists.mode, checks.gauntlet.main, checks.gauntlet.mode],
            [null, 'unarmed', 'onehand:кастет', 'unarmed']);
        assert.ok(checks.withSet.damage > checks.withoutSet.damage);
        assert.equal(checks.brokenSet.damage, checks.withoutSet.damage);
        assert.equal(checks.withSet.main, checks.withoutSet.main);

        await gm.evaluate(async ([code, names]) => firebase.firestore().collection('sessions').doc(code).update({
            enemies: names.map((name, i) => ({ id: 'target-' + i, name, curHp: 100, maxHp: 100, resist: { physical: 50 } }))
        }), [code, pairs.map((_, i) => 'Мишень ' + i)]);
        await pc.waitForFunction(() => CloudSync.getSessionData()?.enemies?.length === 4);
        const session = () => H.store['sessions/' + code].doc;
        const turn = async () => {
            const result = await gm.evaluate(() => gmAdvanceTurn('turn'));
            assert.equal(result.skipped, false);
            await pc.waitForFunction(n => gameTurn === n, result.turn);
            await S.until('эффекты врагов применены', () => session().enemyTickDone === session().sessionTickCounter);
        };
        for (const [i, [, name, , perk, rank, power]] of pairs.entries()) {
            if (i) {
                await turn();
                await pc.evaluate(([name, perk, rank, power]) => {
                    for (const box of document.querySelectorAll('.perk-checkbox[data-skillidx="0"]')) {
                        box.checked = +box.dataset.perkidx === perk && +box.dataset.step === rank;
                    }
                    applyPerks();
                    if (!applyItemToSlot(playerInventory.find(item => item.name === name), 'melee')) throw new Error(name + ' не экипирован');
                    document.getElementById('chk-power-attack').checked = power;
                }, [name, perk, rank, power]);
                await turn();
            }
            const attack = await pc.evaluate(i => {
                renderAttackTargetSelect();
                document.getElementById('attack-target-select').value = 'target-' + i;
                document.getElementById('attack-action-select').value = 'melee';
                const original = Math.random, dice = [0.99, 0];
                Math.random = () => dice.length ? dice.shift() : original();
                try { rollPlayerAttack(); } finally { Math.random = original; }
                if (!pendingPlayerAttack) return null;
                attackStepNext();
                return { raw: pendingPlayerAttack.dmg, pen: pendingPlayerAttack.penetrationPct,
                    pierce: pendingPlayerAttack.trueDmg, parts: pendingPlayerAttack.intrinsicHit?.components || [], preview: document.getElementById('attack-preview-line').textContent };
            }, i);
            assert.ok(attack, 'Ожидалось попадание: ' + name);
            assert.equal(attack.pen, i === 0 ? 15 : 0);
            assert.equal(attack.pierce, i === 1 ? 10 : 0);
            const resist = 50 - attack.pen;
            const baseLoss = Math.round(attack.raw * (1 - resist / 100));
            const totalLoss = baseLoss + attack.pierce + attack.parts.reduce((n,p)=>n+(p.type==='physical'?Math.round(p.dmg*(1-resist/100)):p.dmg),0);
            assert.match(attack.preview, totalLoss >= 100 ? /падает/ : new RegExp('останется ~' + (100 - totalLoss) + '/100 HP'));
            await pc.evaluate(() => applyPlayerAttackDamage());
            await S.until('урон сохранён: ' + name, () => session().enemies[i].curHp === Math.max(0, 100 - totalLoss));
            await pc.waitForFunction(() => pendingPlayerAttack === null);
            const logs = session().combatLog.filter(e => e.text.includes('Мишень ' + i) && e.text.includes('ПОПАДАНИЕ'));
            assert.equal(logs.length, 1);
            assert.ok(logs[0].text.includes('урон ' + (totalLoss - attack.pierce)));
            if (attack.pierce) assert.ok(session().combatLog.some(e => e.text.includes('Сквозь сопротивление') && e.text.includes('урон 10')));
        }
        assert.deepEqual(H.issues, []);
        console.log('OK named and ordinary types, both hands, one roll, old sheet, set change and actual damage');
    } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
