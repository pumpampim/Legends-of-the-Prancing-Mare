// Ответ предыдущей транзакции задержан, пока мастер наносит урон.
const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
  const { gm, players: [pl], H, code } = await S.setupSession();
  const sheet = () => H.store['characters/p1'].doc;
  const party = () => H.store['sessions/' + code].doc;
  try {
    await pl.evaluate(() => {
      window.confirm = () => true;
      const call = window.__fsCall;
      window.__fsCall = async (op, args) => {
        const result = await call(op, args);
        if (op === 'commit' && result && args.ops.some(([, a]) =>
          a.path === 'characters/p1' && a.data?.creationState?.done)) {
          window.__fsCall = call;
          await new Promise(resolve => { window.releaseSave = resolve; });
        }
        return result;
      };
      finishCreation();
    });
    await pl.waitForFunction(() => typeof window.releaseSave === 'function');
    await S.gmAddEnemy(gm, 'Бандит');
    const before = Number(sheet().vitals[0]);
    assert.ok(before > 100);
    await pl.evaluate(() => {
      document.getElementById('cur-hp').value = 3;
      updateAll();
      saveLocalStorage(true);
    });
    assert.equal(Number(sheet().vitals[0]), before);
    assert.equal(await pl.inputValue('#cur-hp'), '3');
    const rolls = await S.gmAttack(gm, party().enemies[0].id, 'p1', 'weapon', { tries: 20 });
    assert.ok(rolls.at(-1).hit);
    await S.until('удар по прежней версии листа', () => Number(sheet().vitals[0]) < before);
    assert.ok(Number(sheet().vitals[0]) > 0);
    await pl.waitForFunction(() => deathState.fallen && document.getElementById('cur-hp').value === '0');
    await pl.evaluate(() => window.releaseSave());
    await S.until('падение в листе и отряде', () => sheet().deathState.fallen &&
      Number(sheet().vitals[0]) === 0 && party().participants.p1.curHp === 0 && party().participants.p1.fallen);
    await pl.reload();
    await pl.waitForFunction(() => CloudSync.isDataReady() && deathState.fallen);
    assert.equal(await pl.inputValue('#cur-hp'), '0');
    assert.equal(party().combatLog.filter(e => e.text.includes('падает без сил')).length, 1);
    assert.deepEqual(H.issues, []);
    console.log('OK delayed save, fall and reload');
  } finally { await H.close(); }
})();
