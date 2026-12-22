'use strict';

const assert = require('node:assert/strict');

module.exports = async function sheaths({ gm, pc, firstPath, session, ready, read }) {
  await pc.evaluate(() => {
    const sword = { itemId: 'test-sword', name: 'Железный меч', slot: 'melee', weaponType: 'onehand', weaponDmg: 12, count: 1, weight: 1 };
    const sheath = { itemId: 'test-sheath', name: 'Ножны для меча', sheathKind: 'sword', count: 1, weight: 1 };
    playerInventory.push(sword, sheath);
    sheathSlots.belt1 = { id: sheath.itemId, holds: null };
    if (!applyItemToSlot(sword, 'melee')) throw new Error('Не удалось подготовить меч');
    saveLocalStorage(true);
  });
  const persisted = async expected => {
    const want = expected ? 'test-sword' : null;
    const deadline = Date.now() + 15000;
    let data;
    do {
      data = await gm.evaluate(path => {
        const db = firebase.firestore();
        return db.runTransaction(async tx => (await tx.get(db.doc(path))).data());
      }, firstPath);
      if (data.sheathSlots?.belt1.holds === want &&
          data.equippedSlots?.meleeWeapon === (expected ? null : 'test-sword')) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    } while (Date.now() < deadline);
    assert.equal(data.sheathSlots.belt1.holds, expected ? 'test-sword' : null);
    assert.equal(data.equippedSlots.meleeWeapon, expected ? null : 'test-sword');
    assert.equal(data.inventory.filter(i => i.itemId === 'test-sword').reduce((n, i) => n + i.count, 0), 1);
    return data;
  };
  await pc.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
  await persisted(false);
  assert.equal(await pc.evaluate(() => stowWeaponInSheath('right')), true);
  assert.equal(await pc.evaluate(() => drawWeaponFromSheath('belt1', 'right')), false);
  await pc.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
  const stowed = await persisted(true);
  assert.ok(stowed.combatMarks.bonus);
  await pc.reload();
  await ready(pc);
  await pc.waitForFunction(() => inCombatNow() && sheathSlots.belt1.holds === 'test-sword' && combatMarks.bonus === turnKeyNow());
  assert.equal(await pc.evaluate(() => drawWeaponFromSheath('belt1', 'right')), false);
  const oldTurn = (await read(session)).sessionTurnCounter;
  await gm.evaluate(() => gmAdvanceTurn('turn'));
  await pc.waitForFunction(n => gameTurn === n, oldTurn + 1);
  assert.equal(await pc.evaluate(() => drawWeaponFromSheath('belt1', 'right')), true);
  await pc.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
  const drawn = await persisted(false);
  assert.notEqual(drawn.combatMarks.bonus, stowed.combatMarks.bonus);
  console.log('OK sheath save and reload, no duplicate, shared turn restores bonus');
};
