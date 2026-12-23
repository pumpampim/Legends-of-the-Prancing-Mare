const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
    const { gm, players: [pc], H } = await S.setupSession();
    try {
        await pc.evaluate(() => {
            finishCreation();
            const inventory = [
                { itemId: 'sword', name: 'Железный меч', slot: 'melee', weaponType: 'onehand:меч', weaponDmg: 12 },
                { itemId: 'other', name: 'Стальной меч', slot: 'melee', weaponType: 'onehand:меч', weaponDmg: 16 },
                { itemId: 'bow', name: 'Длинный лук', slot: 'ranged', weaponType: 'ranged:лук', weaponDmg: 12 },
                { itemId: 'great', name: 'Железный двуручный меч', slot: 'melee', weaponType: 'twohand_sword', weaponDmg: 20 },
                { itemId: 's1', name: 'Ножны для меча', sheathKind: 'sword' },
                { itemId: 's2', name: 'Вторые ножны для меча', sheathKind: 'sword' },
                { itemId: 's3', name: 'Чехол для лука', sheathKind: 'bow' },
                { itemId: 's4', name: 'Ножны для двуручного меча', sheathKind: 'greatsword' }
            ];
            playerInventory = inventory.map(i => ({ ...i, count: 1, weight: 1 }));
            // Формат старого листа: ссылки инвентаря и прежние четыре слота.
            sheathSlots = normalizeSheathSlots({ belt1: { id: 's1' }, belt2: { id: 's2' },
                back1: { id: 's3', holds: 'bow' }, back2: { id: 's4', holds: 'great' } });
            applyItemToSlot(playerInventory[0], 'melee');
            applyItemToSlot(playerInventory[1], 'melee_offhand');
            learnSpellIntoBook('alter', 'Свет свечи');
            saveLocalStorage(true);
        });
        const saved = () => H.store['characters/p1'].doc;
        await S.until('старый лист сохранён', () => saved().sheathSlots?.back2?.holds === 'great');
        await pc.reload();
        await pc.waitForFunction(() => CloudSync.isDataReady() && equippedSlots.meleeWeaponOffhand === 'other');
        await S.gmAddEnemy(gm, 'Волк');
        await pc.waitForFunction(() => inCombatNow());
        const panel = async () => {
            await pc.evaluate(() => {
                document.querySelector('.nav-tabs button[onclick*=tab6]').click();
                document.getElementById('weapon-swap-box').open = true;
                renderWeaponSwapBox();
            });
        };
        await panel();
        const actions = pc.locator('#hands-sheath-actions');
        const click = async label => {
            const button = actions.getByRole('button', { name: label });
            // Фиксированный боевой док перекрывает нижний край окна.
            await button.evaluate(elem => elem.scrollIntoView({ block: 'center', behavior: 'instant' }));
            await button.click({ timeout: 5000 });
        };
        const turn = async () => {
            const step = await pc.evaluate(async () => CloudSync.advanceSessionTurn('turn', 'Игрок'));
            assert.equal(step.skipped, false);
            await pc.waitForFunction(n => gameTurn === n, step.turn);
        };
        const hands = () => pc.evaluate(() => playerHandsState().free);
        assert.equal(await hands(), 0);
        await click(/Убрать «Железный меч»/);
        assert.equal(await hands(), 1);
        assert.equal(await actions.getByRole('button', { name: /Убрать «Стальной меч»/ }).isDisabled(), true);
        assert.deepEqual(await pc.evaluate(() => [equippedSlots.meleeWeaponOffhand, sheathSlots.belt1.holds, combatActionReason('cast'), castBlockReason()]),
            ['other', 'sword', '', '']);
        const spell = await pc.evaluate(() => {
            const sp = customSpells.find(s => s.name === 'Свет свечи');
            if (!sp) return { found: false };
            document.getElementById('cur-mp').value = 100;
            castCustomSpell(sp.id, false);
            return { found: true, used: combatMarks.attack === turnKeyNow(), mp: Number(document.getElementById('cur-mp').value) };
        });
        assert.ok(spell.found && spell.used && spell.mp < 100, JSON.stringify(spell));
        await S.until('ножны и бонус записаны', () => saved().sheathSlots.belt1.holds === 'sword' && !!saved().combatMarks.bonus);
        await pc.reload();
        await pc.waitForFunction(() => CloudSync.isDataReady() && inCombatNow() && sheathSlots.belt1.holds === 'sword');
        await panel();
        assert.equal(await actions.getByRole('button', { name: /Убрать «Стальной меч»/ }).isDisabled(), true);
        assert.equal(await pc.evaluate(() => playerInventory.find(i => i.itemId === 'sword').count), 1);

        await turn();
        await pc.evaluate(() => { sheathSlots.belt2.id = null; renderWeaponSwapBox(); });
        assert.match(await actions.textContent(), /Подходящие ножны заняты/);
        assert.equal(await pc.evaluate(() => stowWeaponInSheath('left')), false);
        await pc.evaluate(() => {
            sheathSlots.belt1.id = null;
            sheathSlots.belt1.holds = null;
            renderWeaponSwapBox();
        });
        assert.match(await actions.textContent(), /Нет подходящих ножен/);
        assert.equal(await pc.evaluate(() => stowWeaponInSheath('left')), false);
        await pc.evaluate(() => { sheathEquip('belt2', 's2'); });
        await click(/Убрать «Стальной меч»/);
        assert.equal(await hands(), 2);

        for (const [name, slot] of [['Длинный лук', 'back1'], ['Железный двуручный меч', 'back2']]) {
            await turn();
            await click(new RegExp('Достать «' + name + '»'));
            assert.equal(await hands(), 0);
            assert.equal(await pc.evaluate(key => sheathSlots[key].holds, slot), null);
            await turn();
            await click(new RegExp('Убрать «' + name + '»'));
            assert.equal(await hands(), 2);
            assert.equal(await pc.evaluate(n => playerInventory.find(i => i.name === n).count, name), 1);
        }
        await turn();
        assert.match(await pc.locator('#swap-note').textContent(), /рюкзак стоит 1 основное/);
        await pc.locator('#swap-main-select').selectOption('sword');
        await pc.getByRole('button', { name: 'Сменить через рюкзак' }).click();
        assert.equal(await hands(), 1);
        assert.equal(await pc.evaluate(() => combatMarks.swap === turnKeyNow() && combatMarks.bonus !== turnKeyNow()), true);
        assert.deepEqual(H.issues, []);
        console.log('OK sheath actions, one bonus, spell, legacy reload, occupied and incompatible sheaths, two-handed and backpack');
    } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
