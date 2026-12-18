'use strict';
const assert = require('node:assert/strict');

module.exports = async function turns({ gm, pc, second, session, read, ready, openGM }) {
  const tab = await openGM('gm.html', null);
  await tab.waitForFunction(() => document.getElementById('gm-turn-status').textContent.includes('Ход 0'));
  await gm.evaluate(async path => {
    await firebase.firestore().doc(path).update({
      placedTraps: [{ id: 'trap', type: 'fireColumn', state: 'cooldown', left: 10 }],
      enemies: [{
        id: 'target', name: 'Мишень', curHp: 100, maxHp: 100, shoutCd_test: 12,
        statusEffects: [{ name: 'Яд', turns: 12, dotHp: 2 }]
      }]
    });
    document.getElementById('gm-timer-label').value = 'Колокол';
    document.getElementById('gm-timer-turns').value = 6;
    gmAddTimer();
  }, session);
  await second.evaluate(() => {
    activeTimedEffects.push({ id: 'step', name: 'Шаг', turnsRemaining: 12 },
      { id: 'cycle', name: 'Круг', turnsRemaining: 12, perRound: true });
    saveLocalStorage(true);
  });
  await second.waitForSelector('#st-save-badge.st-save-saved', { state: 'attached' });
  async function check(turn, round) {
    const n = turn + round;
    for (const p of [pc, second]) await p.waitForFunction(n =>
      CloudSync.getSessionData()?.enemyTickDone === n && CloudSync.getSessionData().trapsTick === n && sessionTurnSync.tick === n, n);
    await gm.waitForFunction(n => {
      const timers = JSON.parse(localStorage.skyrim_gm_timers);
      return n === 6 ? !timers.length : timers[0]?.turnsLeft === 6 - n;
    }, n);
    const d = await read(session), e = d.enemies[0];
    assert.deepEqual([d.sessionTurnCounter, d.sessionRoundCounter, d.sessionTickCounter, d.enemyTickDone], [turn, round, n, n]);
    assert.equal(d.placedTraps[0].left, 10 - n);
    assert.deepEqual([e.curHp, e.statusEffects[0].turns, e.shoutCd_test], [100 - 2*n, 12 - n, 12 - n]);
    assert.deepEqual(await second.evaluate(() => ['step', 'cycle'].map(id =>
      activeTimedEffects.find(e => e.id === id)?.turnsRemaining)), [12 - n, 12 - round]);
  }
  await gm.evaluate(async () => {
    await gmAdvanceTurn('turn');
    await gmAdvanceTurn('round');
  });
  await check(1, 1);
  await pc.evaluate(async () => {
    await CloudSync.advanceSessionTurn('turn', 'Игрок');
    await CloudSync.advanceSessionTurn('turn', 'Игрок');
  });
  await check(3, 1);

  // Все три нажатия фиксируют один и тот же снимок до старта транзакций.
  for (const p of [gm, tab, pc]) await p.evaluate(() => {
    const db = firebase.firestore(), run = db.runTransaction.bind(db);
    db.runTransaction = (...args) => {
      db.runTransaction = run;
      const gate = new Promise(resolve => { window.releaseStep = resolve; });
      return gate.then(() => run(...args));
    };
    document.querySelector('[data-combat-step="turn"]').click();
  });
  for (const p of [gm, tab, pc]) {
    assert.equal(await p.locator('[data-combat-step="turn"]').first().textContent(), 'Сохраняется…');
    assert.equal(await p.locator('[data-combat-step]:enabled').count(), 0);
  }
  await Promise.all([gm, tab, pc].map(p => p.evaluate(() => releaseStep())));
  // Запись победителя видна раньше, чем SDK завершит повторное чтение
  // проигравших транзакций. Дождаться разблокировки всех трёх клиентов.
  for (const p of [gm, tab, pc]) {
    await p.waitForFunction(() => !document.querySelector('[data-combat-step]:disabled'));
  }
  await check(4, 1);
  await second.evaluate(() => firebase.firestore().disableNetwork());
  await gm.evaluate(() => {
    const b = document.querySelector('[data-combat-step="turn"]');
    if (b.disabled) throw new Error('Кнопка хода не разблокирована');
    b.click();
    b.click();
  });
  await pc.waitForFunction(() => CloudSync.getSessionData()?.enemyTickDone === 6);
  await gm.waitForFunction(() => !document.querySelector('[data-combat-step]:disabled'));
  await gm.evaluate(() => document.querySelector('[data-combat-step="turn"]')
    .dispatchEvent(new MouseEvent('click', { detail: 2 })));
  await second.evaluate(() => firebase.firestore().enableNetwork());
  await check(5, 1);
  await pc.waitForFunction(() => CloudSync.getSessionData().combatLog.some(e => e.text.includes('Колокол')));
  await second.waitForSelector('#st-save-badge.st-save-saved', { state: 'attached' });
  await tab.close();
  await Promise.all([second.reload(), gm.reload()]);
  await ready(second);
  await gm.waitForFunction(() => document.getElementById('gm-turn-status').textContent.includes('Ход 5 · Круг 1'));
  await check(5, 1);
  assert.equal((await read(session)).combatLog.filter(e => e.text.includes('Колокол')).length, 1);
  console.log('OK turn/round, fast turns, concurrent tabs, double click, reconnect, effects and timers');
};
