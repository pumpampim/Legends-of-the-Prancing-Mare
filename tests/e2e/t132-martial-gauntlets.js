const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const names = ['Рукавицы Мастера', 'Шипованные перчатки(сыромят)', 'Медвежьи Когти'];
    const stored = () => H.store['sessions/' + code].doc;
    const target = id => stored().enemies.find(e => e.id === id);
    const configure = async (name, trained) => pc.evaluate(([name, trained]) => {
        const enable = document.querySelector('.perk-checkbox[data-skillidx="0"][data-perkidx="2"]');
        enable.checked = trained;
        applyPerks();
        const item = playerInventory.find(i => i.name === name);
        if (!applyItemToSlot(item, 'melee')) throw new Error('Вещь не экипирована: ' + name);
        saveLocalStorage(true);
    }, [name, trained]);
    const turn = async () => {
        const result = await gm.evaluate(() => gmAdvanceTurn('turn'));
        assert.equal(result.skipped, false);
        await pc.waitForFunction(n => gameTurn === n, result.turn);
        await S.until('эффекты врагов обработаны', () => stored().enemyTickDone === stored().sessionTickCounter);
    };
    const roll = async (id, hit) => pc.evaluate(([id, hit]) => {
        renderAttackTargetSelect();
        document.getElementById('attack-target-select').value = id;
        document.getElementById('attack-action-select').value = 'melee';
        const random = Math.random;
        const dice = hit ? [0.99, 0] : [0, 0.99];
        Math.random = () => dice.length ? dice.shift() : random();
        try { rollPlayerAttack(); } finally { Math.random = random; }
        if (!pendingPlayerAttack) return null;
        attackStepNext();
        return {
            damage: pendingPlayerAttack.dmg, intrinsic: pendingPlayerAttack.intrinsicHit,
            preview: document.getElementById('attack-preview-line').textContent
        };
    }, [id, hit]);
    const strike = async (id, hp, expected, note) => {
        const attack = await roll(id, true);
        assert.ok(attack, 'Ожидалось попадание');
        assert.match(attack.preview, new RegExp('останется ~' + (hp - expected) + '/'));
        if (note) assert.match(attack.preview, note);
        await pc.evaluate(() => {
            const intrinsic = pendingPlayerAttack.intrinsicHit;
            applyPlayerAttackDamage();
            if (intrinsic) applyPlayerAttackDamage();
        });
        await S.until('урон по ' + id, () => target(id).curHp === hp - expected);
        await pc.waitForFunction(() => pendingPlayerAttack === null);
        const entries = stored().combatLog.filter(e => e.text.includes('по «' + id + '»') && e.text.includes('ПОПАДАНИЕ'));
        assert.equal(entries.length, 1);
        assert.match(entries[0].text, new RegExp('урон ' + expected + '(?: |\\.)'));
        if (note) assert.match(entries[0].text, note);
        return attack;
    };
    try {
        await pc.evaluate(names => {
            finishCreation();
            playerInventory.push({ itemId: 'iron-sword', name: 'Железный меч', count: 1,
                weight: 1, slot: 'melee', weaponType: 'onehand', weaponDmg: 10 });
            for (const name of names) {
                const proto = window.uniqueWeaponsData.find(i => i.name === name);
                // Старый инвентарь не содержит новых свойств справочника.
                playerInventory.push({
                    itemId: name, name, count: 1, weight: proto.weight, slot: 'melee',
                    weaponDmg: proto.damage, weaponType: proto.weaponType, effect: proto.effect,
                    ...(name === 'Рукавицы Мастера' ? { chargeDaysLeft: 0 } : {})
                });
            }
        }, names);
        await configure(names[0], true);
        await gm.evaluate(code => firebase.firestore().collection('sessions').doc(code).update({
            enemies: [
                { id: 'armor', name: 'armor', curHp: 100, maxHp: 100, resist: { physical: 80 } },
                { id: 'paired', name: 'paired', curHp: 100, maxHp: 100, resist: { physical: 80 } },
                { id: 'ward', name: 'ward', curHp: 100, maxHp: 100, resist: { physical: 80 },
                    statusEffects: [{ name: 'Защита', res: { physical: 40 } }] },
                { id: 'untrained', name: 'untrained', curHp: 100, maxHp: 100, resist: { physical: 0 } },
                { id: 'spikes', name: 'spikes', curHp: 100, maxHp: 100 },
                { id: 'claws', name: 'claws', curHp: 100, maxHp: 100 }
            ]
        }), code);
        await pc.waitForFunction(() => CloudSync.getSessionData()?.enemies?.length === 6);
        const str = await pc.evaluate(() => collectPlayerAttackInput().str);
        assert.equal((await strike('armor', 100, 15 + Math.round(str * 0.2), /сквозь броню/)).damage, 15 + str);
        await turn();
        await strike('ward', 100, 9, /остальная защита 40%/);
        assert.equal(await pc.evaluate(name => playerInventory.find(i => i.name === name).chargeDaysLeft, names[0]), 0);
        await turn();
        await configure(names[0], false);
        await turn();
        assert.equal((await strike('untrained', 100, 2)).intrinsic, null);

        await turn();
        await configure('Железный меч', true);
        await turn();
        assert.equal(await pc.evaluate(name =>
            applyItemToSlot(playerInventory.find(i => i.name === name), 'melee_offhand'), names[0]), true);
        await turn();
        const paired = await roll('paired', true);
        assert.equal(paired.intrinsic.armorBypass, 15);
        const pairedLoss = 15 + Math.round((paired.damage - 15) * 0.2);
        assert.ok(paired.damage > pairedLoss);
        assert.match(paired.preview, new RegExp('останется ~' + (100 - pairedLoss) + '/'));
        await pc.evaluate(() => applyPlayerAttackDamage());
        await S.until('броня режет часть урона от меча', () => target('paired').curHp === 100 - pairedLoss);
        await pc.waitForFunction(() => pendingPlayerAttack === null);
        await turn();
        assert.equal(await pc.evaluate(() => unequipSlot('meleeWeaponOffhand') || !equippedSlots.meleeWeaponOffhand), true);

        for (const [id, name, base] of [['spikes', names[1], 6], ['claws', names[2], 14]]) {
            await turn();
            await configure(name, true);
            await turn();
            assert.equal(await roll(id, false), null);
            assert.equal(target(id).curHp, 100);
            await turn();
            const attack = await strike(id, 100, base + str + 12, /кровотечение сразу: \+12/);
            assert.equal(attack.damage, base + str);
            await turn();
            assert.equal(target(id).curHp, 100 - base - str - 12);
            assert.deepEqual(target(id).statusEffects || [], []);
            await pc.reload();
            await pc.waitForFunction(([id, hp]) => CloudSync.isDataReady() &&
                CloudSync.getSessionData()?.enemies?.find(e => e.id === id)?.curHp === hp, [id, 100 - base - str - 12]);
            assert.equal(target(id).curHp, 100 - base - str - 12);
        }
        assert.deepEqual(H.issues, []);
        console.log('OK armor bypass, status defense, trained and untrained, immediate bleed hit/miss/turn/reload');
    } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
