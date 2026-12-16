// Проверяем второй порядок доставки: транзакция увидела удар раньше подписки.
const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
  const { gm, players: [pl], H, code } = await S.setupSession();
  const sheet = () => H.store['characters/p1'].doc;
  const party = () => H.store['sessions/' + code].doc;
  try {
    await pl.evaluate(() => { window.confirm = () => true; finishCreation(); });
    await S.until('персонаж создан', () => sheet().creationState.done);
    await S.gmAddEnemy(gm, 'Бандит');
    await pl.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
    const before = Number(sheet().vitals[0]);
    H.sleep(pl);
    const rolls = await S.gmAttack(gm, party().enemies[0].id, 'p1', 'weapon', { tries: 20 });
    assert.ok(rolls.at(-1).hit);
    await S.until('удар мастера', () => Number(sheet().vitals[0]) < before &&
      party().participants.p1.curHp === Number(sheet().vitals[0]));
    const damage = before - Number(sheet().vitals[0]);
    const expected = 120 - damage;
    assert.ok(expected > 0);
    assert.equal(Number(await pl.inputValue('#cur-hp')), before);
    await pl.evaluate(() => {
      document.getElementById('cur-hp').value = 120;
      saveLocalStorage(true);
    });
    await S.until('урон поверх правки', () => Number(sheet().vitals[0]) === expected &&
      party().participants.p1.curHp === expected);
    H.wake(pl);
    await pl.waitForFunction(hp => Number(document.getElementById('cur-hp').value) === hp, expected);
    await pl.evaluate(() => { document.getElementById('char-notes').value = 'после удара'; saveLocalStorage(true); });
    await S.until('следующая запись', () => sheet().notes === 'после удара');
    assert.equal(Number(sheet().vitals[0]), expected);
    assert.deepEqual(H.issues, []);
    console.log('OK damage applied once before snapshot');
  } finally { await H.close(); }
})();
