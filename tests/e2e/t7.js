const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
  const { gm, players, H } = await S.setupSession();
  const pl = players[0];
  await pl.evaluate(() => {
    skillNames.forEach((n, i) => document.getElementById('skill-' + i).setAttribute('data-raw-val', 100));
    characterLevel = 80; perkPointsAvailable = 200; updateAll();
    window.__take = (perkName) => { for (let si = 0; si < skillNames.length; si++) { const L = fullPerksManifest[skillNames[si]] || []; const pi = L.findIndex(p => p.name === perkName);
        if (pi >= 0) { for (let s = 1; s <= L[pi].steps; s++) { const c = document.getElementById(`perk-${si}-${pi}-${s}`); if (!c.checked) { c.checked = true; validatePerkCheck(c); } } return true; } } return false; };
    ['Джаггернаут','Хорошая экипировка','Рыцарь','Вооружение'].forEach(n => __take(n));
    updateAll();
  });
  const items = ['Стальная броня', 'Стальной меч', 'Стальной щит'];
  for (const name of items) {
    await S.gmGive(gm, name, 1);
    await pl.waitForFunction(name => playerInventory.some(i => i.name === name && i.count === 1), name);
  }
  for (const name of items) assert.equal(await S.plEquip(pl, name), true, name);
  await pl.evaluate(() => { document.getElementById('cur-hp').value = 37; document.getElementById('char-gold').value = 1234; updateAll(); saveLocalStorage(true); });
  const saved = () => H.store['characters/p1'].doc;
  await S.until('сохранение листа', () => saved().gold === 1234 && Number(saved().vitals[0]) === 37);
  await pl.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
  const snap = async () => pl.evaluate(() => ({ lvl: characterLevel, pp: perkPointsAvailable, perks: document.querySelectorAll('input[id^="perk-"]:checked').length,
    skills: skillNames.map((n,i)=>document.getElementById('skill-'+i).getAttribute('data-raw-val')).join(','),
    hp: document.getElementById('cur-hp').value + '/' + document.getElementById('max-hp').value, mp: document.getElementById('cur-mp').value + '/' + document.getElementById('max-mp').value,
    gold: document.getElementById('char-gold').value, armor: document.getElementById('armor-total').innerText, dmg: document.getElementById('wep-melee-dmg').value,
    inv: playerInventory.map(i => i.name + 'x' + i.count).join('|'), slots: [equippedSlots.chest, equippedSlots.meleeWeapon, equippedSlots.shield],
    race: document.getElementById('char-race').value, str: document.getElementById('stat-str').value, prog: JSON.stringify(window.levelUpProgress||null) }));
  const a = await snap(); console.log('BEFORE', JSON.stringify(a));
  assert.deepEqual(a.slots, items);
  await pl.reload({ waitUntil: 'load' });
  await pl.waitForFunction(() => CloudSync.isDataReady() && CloudSync.getSessionData()?.status === 'active');
  const b = await snap(); console.log('AFTER ', JSON.stringify(b));
  assert.deepEqual(b, a, 'лист после перезагрузки');
  // GM give race: player autosaves while GM gives
  await pl.evaluate(() => { document.getElementById('char-gold').value = 2000; });
  const p1 = S.gmGive(gm, 'Железный кинжал', 1);
  await pl.evaluate(() => { updateAll(); saveLocalStorage(true); });
  await p1;
  await S.until('выдача и сохранение', () => saved().gold === 2000 && saved().inventory.some(i => i.name === 'Железный кинжал'));
  await pl.waitForFunction(() => playerInventory.some(i => i.name === 'Железный кинжал'));
  const stacks = inv => inv.map(i => [i.itemId, i.count]).sort();
  const expected = [...items, 'Железный кинжал'].map(name => [name, 1]).sort();
  assert.deepEqual(stacks(saved().inventory), expected);
  assert.deepEqual(stacks(await pl.evaluate(() => playerInventory)), expected);
  console.log('after race inv', await pl.evaluate(() => playerInventory.map(i => i.name + 'x' + i.count).join('|')));
  assert.deepEqual(H.issues, []);
  await H.close();
})();
