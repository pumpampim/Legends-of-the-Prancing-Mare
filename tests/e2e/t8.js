const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
  const { gm, players, H } = await S.setupSession();
  const pl = players[0];
  await pl.evaluate(() => { skillNames.forEach((n, i) => document.getElementById('skill-' + i).setAttribute('data-raw-val', 100)); characterLevel = 80; updateAll(); });
  // Удерживаем запись листа после чтения документа, пока мастер выдаёт мечи.
  await pl.evaluate(() => {
    const call = window.__fsCall;
    window.__fsCall = async (op, args) => {
      if (op === 'commit' && args.ops.some(([, a]) => a.path === 'characters/p1' && a.data?.saveBy)) {
        window.__fsCall = call;
        await new Promise(resolve => { window.releaseSheet = resolve; });
        window.firstCommit = await call(op, args);
        return window.firstCommit;
      }
      return call(op, args);
    };
    stForceSave();
  });
  await pl.waitForFunction(() => window.releaseSheet !== undefined);
  const counts = () => Object.fromEntries(H.store['characters/p1'].doc.inventory.map(i => [i.itemId, i.count]));
  await S.gmGive(gm, 'Стальной меч', 2);
  await pl.waitForFunction(() => playerInventory.some(i => i.itemId === 'Стальной меч' && i.count === 2));
  assert.equal(counts()['Стальной меч'], 2, 'выдача мастера');
  await pl.evaluate(() => window.releaseSheet());
  await pl.waitForFunction(() => window.firstCommit === false && document.querySelector('#st-save-badge.st-save-saved'));
  assert.equal(counts()['Стальной меч'], 2, 'после автосохранения');
  await S.gmGive(gm, 'Стальной слиток', 3);
  await S.until('обычные слитки', () => counts()['Стальной слиток'] === 3);
  await S.gmGive(gm, 'Стальной слиток', 2, { stolen: true });
  const expected = { 'Стальной меч': 2, 'Стальной слиток': 3, 'Стальной слиток#stolen': 2 };
  await pl.waitForFunction(items => Object.entries(items).every(([id,n]) =>
    playerInventory.filter(i => i.itemId === id).reduce((sum,i) => sum + i.count, 0) === n), expected);
  assert.deepEqual(counts(), expected);
  console.log(await pl.evaluate(() => JSON.stringify(playerInventory.map(i => [i.itemId, i.name, i.count, i.weaponDmg, i.stolen]))));
  const eq = await pl.evaluate(() => { const it = playerInventory.find(i => i.name === 'Стальной меч'); const r = applyItemToSlot(it); updateAll(); return [r, equippedSlots.meleeWeapon, document.getElementById('wep-melee-dmg').value]; });
  assert.equal(eq[1], 'Стальной меч', 'меч экипирован');
  console.log('equip', eq);
  for (let k = 0; k < 4; k++) {
    const r = await pl.evaluate(() => { renderTemperSelect(); const it = playerInventory.find(i => /Стальной меч/.test(i.name)); document.getElementById('temper-item-select').value = it.itemId; temperItem(); updateAll();
      return [document.getElementById('temper-result').innerText, JSON.stringify(playerInventory.map(i => [i.itemId, i.name, i.count, i.weaponDmg])), equippedSlots.meleeWeapon, document.getElementById('wep-melee-dmg').value]; });
    console.log('temper', k, r);
  }
  console.log(H.issues.slice(0, 10));
  await H.close();
})();
