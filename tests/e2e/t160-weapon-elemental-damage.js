const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const session = () => H.store['sessions/' + code].doc;
    const cases = [
        { id: 'star', name: 'Кулак Северной Звезды(кожа)', base: 10, type: 'frost', raw: 20, physical: 50, element: 25 },
        { id: 'bracers-miss', name: 'Боевые Наручи Разорителя', miss: true },
        { id: 'bracers', name: 'Боевые Наручи Разорителя', base: 13, type: 'fire', raw: 8, physical: 100, element: 50, loss: 4, retry: true },
        { id: 'aegis', name: 'Проклятие Эгиды', base: 19, type: 'frost', raw: 20, physical: 50, element: 100 },
        { id: 'untrained', name: 'Кулак Северной Звезды(кожа)', untrained: true, loss: 2 },
        { id: 'offhand', name: 'Кулак Северной Звезды(кожа)', offhand: true, type: 'frost', raw: 20, physical: 100, element: 25, loss: 15 }
    ];
    try {
        await pc.evaluate(names => {
            finishCreation();
            playerInventory.push({ itemId: 'iron-sword', name: 'Железный меч', count: 1,
                weight: 1, slot: 'melee', weaponType: 'onehand', weaponDmg: 10 });
            for (const name of names) {
                const proto = window.uniqueWeaponsData.find(i => i.name === name);
                // Инвентарь старого листа, с необязательным устаревшим текстом эффекта.
                playerInventory.push({ itemId: name, name, count: 1, weight: proto.weight, slot: 'melee',
                    weaponDmg: proto.damage, weaponType: proto.weaponType,
                    effect: name.startsWith('Кулак') ? '20 ед. урона холодом' : proto.effect });
            }
        }, [...new Set(cases.map(c => c.name))]);
        await gm.evaluate(([code, cases]) => firebase.firestore().doc('sessions/' + code).update({
            enemies: cases.map(c => ({ id: c.id, name: c.id, curHp: 100, maxHp: 100,
                resist: c.type ? { physical: c.physical, [c.type]: c.element } : {} }))
        }), [code, cases]);
        await pc.waitForFunction(n => CloudSync.getSessionData()?.enemies?.length === n, cases.length);
        const turn = async () => {
            const result = await gm.evaluate(() => gmAdvanceTurn('turn'));
            assert.equal(result.skipped, false);
            await pc.waitForFunction(n => gameTurn === n, result.turn);
            await S.until('эффекты врагов обработаны', () => session().enemyTickDone === session().sessionTickCounter);
        };
        for (const [i, c] of cases.entries()) {
            if (i) await turn();
            await pc.evaluate(c => {
                document.querySelector('.perk-checkbox[data-skillidx="0"][data-perkidx="2"]').checked = !c.untrained;
                applyPerks();
                const equip = (name, slot) => {
                    if (!applyItemToSlot(playerInventory.find(item => item.name === name), slot)) throw Error('Нет оружия: ' + name);
                };
                equip(c.offhand ? 'Железный меч' : c.name, 'melee');
                saveLocalStorage(true);
            }, c);
            await turn();
            if (c.offhand) {
                assert.equal(await pc.evaluate(name =>
                    applyItemToSlot(playerInventory.find(item => item.name === name), 'melee_offhand'), c.name), true);
                await turn();
            }
            const result = await pc.evaluate(c => {
                renderAttackTargetSelect();
                document.getElementById('attack-target-select').value = c.id;
                document.getElementById('attack-action-select').value = 'melee';
                const random = Math.random;
                const dice = c.miss ? [0, 0.99] : [0.99, 0, 0.2, 0.99];
                Math.random = () => dice.length ? dice.shift() : random();
                window.originalElementalRoll = rollNd;
                window.elementalRolls = [];
                rollNd = (n, sides) => {
                    window.elementalRolls.push([n, sides]);
                    return window.originalElementalRoll(n, sides);
                };
                try { rollPlayerAttack(); } finally { Math.random = random; }
                if (!pendingPlayerAttack) return null;
                attackStepNext();
                return { damage: pendingPlayerAttack.dmg, parts: pendingPlayerAttack.intrinsicHit?.components || [],
                    preview: document.getElementById('attack-preview-line').textContent };
            }, c);
            if (c.miss) {
                assert.equal(result, null);
                assert.deepEqual(await pc.evaluate(() => window.elementalRolls), []);
                await pc.evaluate(() => { rollNd = window.originalElementalRoll; });
                assert.equal(session().enemies[i].curHp, 100);
                continue;
            }

            assert.ok(result, c.id + ': ' + (result ? '' : await pc.locator('#attack-roll-text').textContent()));
            assert.deepEqual(result.parts, c.type ? [{ type: c.type, dmg: c.raw }] : [], c.id);
            if (c.base) {
                assert.equal(await pc.evaluate(name => playerInventory.find(i => i.name === name).weaponDmg, c.name), c.base);
            }
            const label = c.type === 'frost' ? 'холод' : 'огонь';
            const loss = c.loss ?? (Math.round(result.damage * (100 - c.physical) / 100) +
                Math.round(c.raw * (100 - c.element) / 100));
            c.hp = 100 - loss;
            assert.match(result.preview, new RegExp('останется ~' + c.hp + '/'));
            await pc.evaluate(([c, code]) => {
                if (c.retry) {
                    const fsCall = window.__fsCall;
                    window.originalFsCall = fsCall;
                    window.damageAttempts = 0;
                    window.__fsCall = async (op, args) => {
                        if (op === 'commit' && args.ops.some(([, entry]) => entry.data?.enemies && entry.data.combatLog)) {
                            window.damageAttempts++;
                            if (window.damageAttempts === 1) {
                                // Поднять версию прочитанного документа перед commit, как запись из другой вкладки.
                                await firebase.firestore().doc('sessions/' + code).update({ testConflict: true });
                            }
                        }
                        return fsCall(op, args);
                    };
                }
                applyPlayerAttackDamage();
                if (c.type) applyPlayerAttackDamage();
            }, [c, code]);
            await pc.waitForFunction(() => pendingPlayerAttack === null);
            assert.deepEqual(await pc.evaluate(() => window.elementalRolls), c.retry ? [[2, 6]] : []);
            if (c.retry) assert.equal(await pc.evaluate(() => window.damageAttempts), 2);
            await pc.evaluate(c => {
                rollNd = window.originalElementalRoll;
                if (c.retry) window.__fsCall = window.originalFsCall;
            }, c);
            assert.equal(session().enemies[i].curHp, c.hp);
            const logs = session().combatLog.filter(e => e.text.includes('по «' + c.id + '»') && e.text.includes('ПОПАДАНИЕ'));
            assert.equal(logs.length, 1);
            assert.match(logs[0].text, new RegExp('урон ' + loss + '(?: |\\.)'));
            if (c.type) assert.match(logs[0].text, new RegExp(label + ': ' + c.raw + ' → ' + Math.round(c.raw * (100 - c.element) / 100)));
        }
        await Promise.all([pc.reload(), gm.reload()]);
        await pc.waitForFunction(expected => CloudSync.isDataReady() &&
            expected.every(([id, hp]) => CloudSync.getSessionData()?.enemies?.find(e => e.id === id)?.curHp === hp),
        cases.map(c => [c.id, c.hp ?? 100]));
        await gm.waitForFunction(() => document.getElementById('gm-session-code')?.textContent.trim());
        for (const [i, c] of cases.entries()) assert.equal(session().enemies[i].curHp, c.hp ?? 100, c.id);
        assert.deepEqual(H.issues, []);
        console.log('OK: elemental defenses, old inventory, both hands, miss, one dice roll under transaction conflict, reload');
    } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
