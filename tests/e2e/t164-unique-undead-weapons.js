const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const S = require('./setup');

const eagle = 'Проклятье Красного Орла';
const specs = [
    { name: 'Преданость', base: 9, undead: 20 },
    { name: 'Воздаяние', base: 12, undead: 50 },
    { name: 'Церемониальный серебряный топор', base: 13, fire: 10, undead: 30 },
    { name: eagle, id: 'red-eagle-curse-onehand', base: 12, undead: 40, weight: 5, price: 115 },
    { name: eagle, id: 'red-eagle-curse-twohand', base: 20, fire: 28, weight: 12, price: 515 }
];
const key = (item) => item.id || item.name;

(async () => {
    const source = fs.readFileSync(path.resolve(__dirname, '../../unique-weapons-data.js'), 'utf8');
    const data = { window: {} };
    vm.runInNewContext(source, data);
    const catalog = data.window.uniqueWeaponsData;
    const red = catalog.filter(i => i.name === eagle);
    assert.deepEqual(Array.from(red, i => i.id).sort(), ['red-eagle-curse-onehand', 'red-eagle-curse-twohand']);
    const { gm, players: [pc], H, code } = await S.setupSession();
    const session = () => H.store['sessions/' + code].doc;
    const byId = id => session().enemies.find(e => e.id === id);
    const cases = [
        { id: 'watcher', label: 'Переименованный дозорный', spec: 0, kind: 'undead', bonus: 20 },
        { id: 'decoy', label: 'Актёр в костюме вампира', spec: 0 },
        { id: 'mace', label: 'Переименованный мертвец', spec: 1, kind: 'undead', bonus: 50, offhand: true },
        { id: 'axe', label: 'Сторож', spec: 2, kind: 'undead', bonus: 30, fire: 10 },
        { id: 'axe-living', label: 'Сторож с прозвищем «Драугр»', spec: 2, kind: 'people', fire: 10 },
        { id: 'eagle-one', label: 'Драугр', spec: 3, bonus: 40 },
        { id: 'eagle-two', label: 'Бандит', spec: 4, fire: 28 },
        { id: 'eagle-miss', label: 'Караульный', spec: 4, miss: true }
    ];
    try {
        await pc.evaluate(specs => {
            finishCreation();
            for (const spec of specs) {
                const proto = window.uniqueWeaponsData.find(i => spec.id ? i.id === spec.id : i.name === spec.name);
                if (!proto) throw Error('Нет оружия: ' + spec.name);
                // Старые экземпляры сохраняют только имя и прежнее описание, новые мечи — разные ID.
                playerInventory.push({ itemId: spec.id || spec.name, name: proto.name, count: 1,
                    weight: proto.weight, price: proto.price, slot: 'melee', weaponDmg: proto.damage, effect: proto.effect });
            }
            playerInventory.push({ itemId: 'iron-sword', name: 'Железный меч', count: 1, weight: 1,
                slot: 'melee', weaponType: 'onehand:меч', weaponDmg: 10 });
            saveLocalStorage(true);
        }, specs);
        for (const c of cases) {
            await gm.evaluate(code => firebase.firestore().doc('sessions/' + code).update({ enemies: [] }), code);
            await pc.waitForFunction(() => !inCombatNow());
            const spec = specs[c.spec];
            const equipped = await pc.evaluate(([itemId, offhand]) => {
                if (equippedSlots.meleeWeaponOffhand) unequipSlot('meleeWeaponOffhand');
                const equip = (id, slot) => {
                    const item = playerInventory.find(i => i.itemId === id);
                    if (!applyItemToSlot(item, slot)) throw Error('Не экипировано: ' + id);
                    return { base: item.weaponDmg, weight: item.weight, price: item.price, type: item.weaponType };
                };
                if (offhand) equip('iron-sword', 'melee');
                const result = equip(itemId, offhand ? 'melee_offhand' : 'melee');
                saveLocalStorage(true);
                return result;
            }, [key(spec), !!c.offhand]);
            assert.equal(equipped.base, spec.base);
            if (spec.id) {
                assert.equal(equipped.weight, spec.weight);
                assert.equal(equipped.price, spec.price);
                assert.equal(equipped.type, c.spec === 3 ? 'onehand:меч' : 'twohand_sword');
            }
            await gm.evaluate(([code, c]) => firebase.firestore().doc('sessions/' + code).update({
                enemies: [{ id: c.id, name: c.label, ...(c.kind ? { kind: c.kind } : {}), curHp: 180, maxHp: 180,
                    resist: { physical: 50, fire: 25 } }]
            }), [code, c]);
            const turn = await gm.evaluate(() => gmAdvanceTurn('turn'));
            assert.equal(turn.skipped, false);
            await pc.waitForFunction(([id, n]) => gameTurn === n &&
                CloudSync.getSessionData()?.enemies?.[0]?.id === id, [c.id, turn.turn]);
            await S.until('эффекты обработаны', () => session().enemyTickDone === session().sessionTickCounter);
            const attack = await pc.evaluate(([id, miss]) => {
                renderAttackTargetSelect();
                document.getElementById('attack-target-select').value = id;
                document.getElementById('attack-action-select').value = 'melee';
                const random = Math.random;
                const dice = miss ? [0, 0.99] : [0.99, 0, 0.2, 0.99];
                Math.random = () => dice.length ? dice.shift() : random();
                try { rollPlayerAttack(); } finally { Math.random = random; }
                if (!pendingPlayerAttack) return null;
                attackStepNext();
                return { base: lastWeaponCombatCalc.totalDmg, raw: pendingPlayerAttack.dmg,
                    parts: pendingPlayerAttack.intrinsicHit?.components || [], diceLeft: dice.length,
                    preview: document.getElementById('attack-preview-line').textContent };
            }, [c.id, !!c.miss]);
            if (c.miss) {
                assert.equal(attack, null);
                assert.equal(byId(c.id).curHp, 180);
                continue;
            }

            assert.ok(attack, c.id);
            assert.equal(attack.raw, attack.base + (c.bonus || 0), c.id);
            assert.deepEqual(attack.parts, c.fire ? [{ type: 'fire', dmg: c.fire }] : [], c.id);
            assert.equal(attack.diceLeft, c.spec === 4 ? 0 : 2);
            const fireLoss = Math.round((c.fire || 0) * 0.75);
            const loss = Math.round(attack.raw / 2) + fireLoss;
            assert.match(attack.preview, new RegExp('останется ~' + (180 - loss) + '/'));
            await pc.evaluate(hasInnate => {
                applyPlayerAttackDamage();
                if (hasInnate) applyPlayerAttackDamage();
            }, !!(c.fire || c.bonus));
            await pc.waitForFunction(() => pendingPlayerAttack === null);
            assert.equal(byId(c.id).curHp, 180 - loss);
            const logs = session().combatLog.filter(e => e.text.includes('по «' + c.label + '»') && e.text.includes('ПОПАДАНИЕ'));
            assert.equal(logs.length, 1);
            assert.match(logs[0].text, new RegExp('урон ' + loss + '(?: |\\.)'));
            if (c.bonus) assert.match(logs[0].text, new RegExp('\\+' + c.bonus + ' по нежити'));
            if (c.fire) assert.match(logs[0].text, new RegExp('огонь: ' + c.fire + ' → ' + fireLoss));
        }
        await pc.reload();
        await pc.waitForFunction(eagle => CloudSync.isDataReady() &&
            playerInventory.filter(i => i.name === eagle && i.itemId.startsWith('red-eagle-curse-')).length === 2, eagle);
        assert.deepEqual(H.issues, []);
        console.log('OK: undead kind, legacy bestiary, renamed targets, offhand, distinct IDs, elemental dice, resists, miss and reload');
    } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
