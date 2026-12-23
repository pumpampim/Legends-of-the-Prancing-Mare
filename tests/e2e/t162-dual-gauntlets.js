const assert = require('node:assert/strict');
const S = require('./setup');
const { computePlayerWeaponAttack } = require('../../combat-bonuses');

const gauntlet = { dmg: 15, type: 'unarmed', weaponType: 'onehand:кастет', isKastet: true };
const calc = (melee, perks = {}, isDualWield = false) => computePlayerWeaponAttack({
    mode: 'melee', str: 16, dex: 12, wis: 10, sheogorathMult: 1, melee, perks, isDualWield
});

(async () => {
    const trained = { canUseGauntlets: true };
    assert.equal(calc({ type: 'unarmed', dmg: 2 }, trained).totalDmg, 2);
    assert.equal(calc(gauntlet).totalDmg, 2);
    const maceOffhand = { offhandDmg: 22, offhandType: 'onehand', offhandWeaponType: 'onehand:булава' };
    const masterAttack = calc({ ...gauntlet, ...maceOffhand }, trained, true);
    assert.equal(masterAttack.totalDmg, 15 + 16 + 22);
    assert.equal(masterAttack.statModForFormula, 16);
    assert.equal(masterAttack.offhandDmg, 22);
    const martial = { ...trained, martialArtsHitBonus: 2, martialArtsTrueDmg: 15 };
    const mainGauntlet = calc({ ...gauntlet, ...maceOffhand }, martial, true);
    assert.equal(mainGauntlet.hitModifier, 5);
    assert.equal(mainGauntlet.trueDmg, 15);
    const mainMace = { dmg: 22, type: 'onehand', weaponType: 'onehand:булава' };
    const paired = calc({ ...mainMace, offhandDmg: 15, offhandType: 'unarmed', offhandWeaponType: 'onehand:кастет' }, martial, true);
    assert.equal(paired.totalDmg, 22 + 16 + 15);
    assert.equal(paired.hitModifier, 3, 'Бросок от основной руки');
    assert.equal(paired.trueDmg, 15, 'Сквозной урон относится к ударившему кастету');
    assert.equal(calc({ ...mainMace, ...maceOffhand }, martial, true).trueDmg, 0);
    const macePerk = { ...trained, maceArmorPenetration: 0.45, oneHandedDamage: 0.25 };
    const maceComponent = calc({ ...gauntlet, ...maceOffhand }, macePerk, true);
    assert.equal(maceComponent.totalDmg, 15 + 16 + 22 * 1.25);
    assert.equal(maceComponent.armorIgnore, 0.45);
    assert.equal(calc({ ...gauntlet, ...maceOffhand }, {}, true).totalDmg, 2 + 16 + 22);

    const { gm, players: [pc], H, code } = await S.setupSession();
    const sheet = () => H.store['characters/p1'].doc;
    const session = () => H.store['sessions/' + code].doc;
    const master = 'Рукавицы Мастера';
    const mace = 'Стеклянная булава';
    const spikes = 'Шипованные перчатки(сыромят)';
    const claws = 'Медвежьи Когти';
    const sword = 'Железный меч';
    const combos = [
        { id: 'mace-off', main: master, off: mace, base: 37, bypass: 15, loss: str => 11 + Math.round((22 + str) / 4) },
        { id: 'mace-main', main: mace, off: master, base: 37, bypass: 15, loss: str => 11 + Math.round((22 + str) / 4) },
        { id: 'two-gauntlets', main: spikes, off: claws, base: 20, bleed: 24, loss: str => 12 + Math.round((20 + str) / 4) },
        { id: 'ordinary', main: sword, off: mace, base: 32, loss: str => Math.round((32 + str) / 4) },
        { id: 'master-solo', main: master, base: 15, bypass: 15, loss: str => 11 + Math.round(str / 4) },
        { id: 'miss', main: master, off: mace, loss: () => 0, miss: true }
    ];
    try {
        const types = await pc.evaluate(([names, sword]) => {
            finishCreation();
            document.querySelector('.perk-checkbox[data-skillidx="0"][data-perkidx="2"]').checked = true;
            applyPerks();
            const catalogue = [...window.uniqueWeaponsData, ...window.weaponRecipes];
            for (const name of names) {
                const proto = catalogue.find(i => i.name === name);
                playerInventory.push({ itemId: name, name, count: 1, slot: 'melee', weight: proto.weight,
                    weaponDmg: proto.damage, weaponType: resolveWeaponType(proto), effect: proto.effect || '' });
            }
            playerInventory.push({ itemId: sword, name: sword, count: 1, weight: 1, slot: 'melee', weaponDmg: 10, weaponType: 'onehand:меч' });
            return catalogue.filter(i => resolveWeaponType(i) === 'onehand:кастет').map(i => [i.name, i.damage]);
        }, [[master, mace, spikes, claws], sword]);
        assert.ok(types.length >= 5);
        for (const [name, dmg] of types) {
            assert.equal(calc({ ...gauntlet, dmg }, trained).totalDmg, dmg + 16, name);
            assert.equal(calc({ ...gauntlet, dmg }).totalDmg, 2, name + ' без перка');
        }

        for (const c of combos) {
            await gm.evaluate(code => firebase.firestore().doc('sessions/' + code).update({ enemies: [] }), code);
            await pc.waitForFunction(() => !inCombatNow());
            await pc.evaluate(([main, off]) => {
                if (equippedSlots.meleeWeaponOffhand) unequipSlot('meleeWeaponOffhand');
                if (!applyItemToSlot(playerInventory.find(i => i.name === main), 'melee')) throw Error('Нет оружия: ' + main);
                if (off && !applyItemToSlot(playerInventory.find(i => i.name === off), 'melee_offhand')) throw Error('Нет оружия: ' + off);
                saveLocalStorage(true);
            }, [c.main, c.off ?? null]);
            await gm.evaluate(([code, id]) => firebase.firestore().doc('sessions/' + code).update({
                enemies: [{ id, name: id, curHp: 100, maxHp: 100, resist: { physical: 50, bleed: 50 },
                    statusEffects: [{ id: 'ward', name: 'Защита', res: { physical: 25 } }] }]
            }), [code, c.id]);
            const turn = await gm.evaluate(() => gmAdvanceTurn('turn'));
            assert.equal(turn.skipped, false);
            await pc.waitForFunction(([id, n]) => gameTurn === n &&
                CloudSync.getSessionData()?.enemies?.[0]?.id === id, [c.id, turn.turn]);
            await S.until('эффекты врага обработаны', () => session().enemyTickDone === session().sessionTickCounter);
            const attack = await pc.evaluate(([id, miss]) => {
                renderAttackTargetSelect();
                document.getElementById('attack-target-select').value = id;
                document.getElementById('attack-action-select').value = 'melee';
                const random = Math.random;
                const dice = miss ? [0, 0.99] : [0.99, 0];
                Math.random = () => dice.length ? dice.shift() : random();
                try { rollPlayerAttack(); } finally { Math.random = random; }
                if (!pendingPlayerAttack) return null;
                attackStepNext();
                return { str: collectPlayerAttackInput().str, raw: pendingPlayerAttack.dmg, intrinsic: pendingPlayerAttack.intrinsicHit,
                    preview: document.getElementById('attack-preview-line').textContent };
            }, [c.id, !!c.miss]);
            if (c.miss) {
                assert.equal(attack, null);
                assert.equal(session().enemies[0].curHp, 100);
                continue;
            }
            assert.ok(attack, c.id);
            assert.equal(attack.raw, c.base + attack.str, c.id);
            if (c.bypass) assert.equal(attack.intrinsic.armorBypass, c.bypass);
            if (c.bleed) assert.equal(attack.intrinsic.bleed, c.bleed);
            const loss = c.loss(attack.str);
            assert.match(attack.preview, new RegExp('останется ~' + (100 - loss) + '/'));
            await pc.evaluate(() => applyPlayerAttackDamage());
            await pc.waitForFunction(() => pendingPlayerAttack === null);
            assert.equal(session().enemies[0].curHp, 100 - loss, c.id);
            const logs = session().combatLog.filter(e => e.text.includes('по «' + c.id + '»') && e.text.includes('ПОПАДАНИЕ'));
            assert.equal(logs.length, 1);
            assert.match(logs[0].text, new RegExp('урон ' + loss + '(?: |\\.)'));
            if (c.bypass) assert.match(logs[0].text, /сквозь броню: 15 → 11 \(остальная защита 25%\)/);
        }
        await S.until('две руки сохранены', () => sheet().equippedSlots?.meleeWeapon === master &&
            sheet().equippedSlots?.meleeWeaponOffhand === mace);
        await pc.reload();
        await pc.waitForFunction(([master, mace]) => CloudSync.isDataReady() &&
            equippedSlots.meleeWeapon === master && equippedSlots.meleeWeaponOffhand === mace, [master, mace]);
        assert.deepEqual(H.issues, []);
        console.log('OK: all gauntlets, both hand orders, one Strength bonus, armor and ward, miss, switching gear and reload');
    } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
