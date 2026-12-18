const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
  const { H, gm, players: [pc], code } = await S.setupSession();
  try {
    const doc = () => H.store['sessions/' + code].doc;
    await gm.evaluate(() => gmAdvanceTurn('turn'));
    await pc.waitForFunction(() => CloudSync.getSessionData()?.sessionTickCounter === 1);
    const result = await pc.evaluate(() => CloudSync.advanceSessionTurn('round', 'Игрок'));
    assert.equal(result.skipped, false, 'Подтверждённый ход сразу допускает круг');
    await gm.waitForFunction(() => document.getElementById('gm-turn-status').textContent.includes('Круг 1'));
    await gm.evaluate(async () => {
      const first = gmAdvanceTurn('turn');
      gmAdvanceTurn('round');
      await first;
      await gmAdvanceTurn('turn');
    });
    await pc.waitForFunction(() => CloudSync.getSessionData()?.enemyTickDone === 4);
    assert.deepEqual([doc().sessionTurnCounter, doc().sessionRoundCounter, doc().sessionTickCounter], [3, 1, 4]);
    assert.deepEqual(H.issues, []);
    console.log('OK четыре подтверждённых шага, повтор во время записи отброшен');
  } finally { await H.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
