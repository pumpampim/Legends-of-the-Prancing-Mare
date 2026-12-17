const assert = require('node:assert/strict');
const { setupSession, until } = require('./setup');

(async () => {
  const { gm, players, code, H } = await setupSession({ players: ['Ада', 'Бьорн'].map((name, i) =>
    ({ name, uid: 'p' + i, race: 'nord', sign: 'warrior', stats: {} })) });
  const [a, b] = players;
  const session = () => H.store['sessions/' + code].doc;
  const wolf = () => H.store['characters/p0'].doc.supernaturalState?.werewolf;
  async function check(label, day) {
    await gm.waitForFunction(t => document.getElementById('gm-clock').textContent === t, label);
    for (const p of players) await p.waitForFunction(([t, n]) =>
      document.getElementById('weather-display').textContent.includes(t) &&
      (CloudSync.getSessionData()?.gameDayCounter || 0) === n, [label, day]);
    assert.equal(session().gameDayCounter || 0, day);
  }
  try {
    await gm.click('button[data-gm-tab="scene"]');
    await gm.evaluate(code => firebase.firestore().collection('sessions').doc(code).update({ timePeriod: 'Вечер' }), code);
    await gm.waitForFunction(() => document.getElementById('clock-start').value === '18:00');
    assert.equal(session().clockMinute, undefined);
    await gm.evaluate(() => firebase.firestore().collection('characters').doc('p1').update({
      supernaturalState: { lycanthropy: true, werewolf: { isTransformed: true, hoursLeft: 2 } }
    }));
    await b.waitForFunction(() => snWerewolfForm());
    await b.evaluate(() => applyGmCmds([{ type: 'hourPassed', hours: 1, id: 'legacy-before' }]));
    await until('старый учёт часов', () => H.store['characters/p1'].doc.supernaturalState.werewolf.hoursLeft === 1);
    await b.evaluate(() => playerRevertWerewolf());
    await until('ручное снятие', () => H.store['characters/p1'].doc.supernaturalState.werewolf.isTransformed === false);
    await gm.evaluate(() => { document.getElementById('gm-estate-name').value = 'Дом'; gmEstateCreate(); });
    await until('поместье', () => Object.keys(session().estates || {}).length);
    const estate = () => Object.values(session().estates)[0];
    if (!await gm.isVisible('#clock-start')) await gm.locator('h2').filter({ hasText: 'Время суток и погода' }).click();
    await gm.fill('#clock-start', '23:50');
    await gm.click('[onclick="gmStartClock()"]');
    await check('23:50 · Ночь', 0);
    await gm.selectOption('#weather-region-select', 'Горы');
    await gm.click('[onclick="setSessionTimeWeather()"]');
    await until('регион', () => session().currentRegion === 'Горы');
    await check('23:50 · Ночь', 0);
    await a.evaluate(() => { finishCreation(); document.getElementById('cur-hp').value = 7; saveLocalStorage(true); });
    const personal = () => a.evaluate(() => [gameDayNum, document.getElementById('cur-hp').value]);
    const before = await personal();
    await gm.check('#weather-auto-day');
    const proposals = () => gm.__dialogs.filter(t => t.includes('перебросить') || t.includes('сегодня:')).length;
    await gm.fill('#clock-minutes', '20');
    await gm.click('[onclick="gmSkipTime()"]');
    await check('00:10 · Ночь', 1);
    await until('один день поместья', () => estate().day === 1);
    await until('одна погода на день', () => proposals() === 1);
    await gm.click('[onclick="gmAdvanceClock(60)"]');
    await check('01:10 · Ночь', 1);
    await gm.fill('#clock-hours', '48');
    await gm.fill('#clock-minutes', '0');
    await gm.click('[onclick="gmSkipTime()"]');
    await check('01:10 · Ночь', 3);
    await until('три дня поместья', () => estate().day === 3);
    await until('предложение на день прибытия', () => proposals() === 2);
    assert.deepEqual(await personal(), before);
    for (const p of players) await p.evaluate(() => nextDay());
    await until('оба отдохнули', () => session().gameDayByUid.p0 === 1 && session().gameDayByUid.p1 === 1);
    await until('сохранение личного отдыха', () => players.every((_, i) =>
      H.store['characters/p' + i].doc.gameDayNum === before[0] + 1));
    await check('01:10 · Ночь', 3);
    assert.equal(proposals(), 2);
    await gm.uncheck('#weather-auto-day');
    await gm.evaluate(() => gmNewGameDay());
    await check('01:10 · Ночь', 4);
    for (const p of [gm, ...players]) await p.reload();
    await check('01:10 · Ночь', 4);
    await gm.evaluate(() => firebase.firestore().collection('characters').doc('p0').update({
      supernaturalState: { lycanthropy: true, werewolf: { isTransformed: false } }
    }));
    await a.waitForFunction(() => playerSupernaturalState?.lycanthropy && !CloudSync.clockPending());
    const sheet = () => H.store['characters/p0'].doc;
    await until('вера после получения ликантропии', () => sheet().faithGod === 'hircine' && +sheet().faithRank === 2);
    const maxHp = () => a.evaluate(() => +document.getElementById('max-hp').value);
    const base = await maxHp();
    await a.evaluate(() => playerTransformWerewolf());
    await until('срок', () => wolf()?.endsAtMinute === 4 * 1440 + 70 + 240);
    assert.equal(await maxHp(), base + 50);
    await a.evaluate(() => applyGmCmds([{ type: 'hourPassed', hours: 2, id: 'legacy' }]));
    assert.equal(await a.evaluate(() => playerSupernaturalState.werewolf.hoursLeft), 4);
    await gm.evaluate(() => gmAdvanceClock(239));
    await check('05:09 · Ночь', 4);
    await until('подтверждение команды', () => sheet().gmCmdsApplied?.includes('legacy'));
    // В прерванном сохранении срок и faithShift уже записаны, а поля листа
    // ещё содержат прежнюю веру. Восстановление не должно терять её бонус.
    const shift = sheet().supernaturalState.faithShift;
    assert.equal(shift.god, 'hircine');
    await gm.evaluate(shift => firebase.firestore().collection('characters').doc('p0').update({
      faithGod: shift.prevGod, faithRank: String(shift.prevRank)
    }), shift);
    await a.reload();
    await a.waitForFunction(() => CloudSync.isDataReady() && snWerewolfForm() && document.getElementById('supernatural-status-player').textContent.includes('0 ч 1 мин'));
    assert.equal(await a.inputValue('#faith-rank'), '2');
    assert.equal(await maxHp(), base + 50);
    await gm.evaluate(() => gmAdvanceClock(1));
    await until('конец формы', () => wolf().isTransformed === false);
    await a.waitForFunction(() => !snWerewolfForm() && !document.querySelector('option[value="claw"]'));
    assert.equal(await maxHp(), base);
    for (const [minutes, label] of [[50, '06:00 · Утро'], [360, '12:00 · День'], [360, '18:00 · Вечер'], [240, '22:00 · Ночь']]) {
      await gm.evaluate(n => gmAdvanceClock(n), minutes);
      await check(label, 4);
    }
    assert.deepEqual(H.issues, []);
    console.log('OK часы партии, погода, дни, форма и восстановление');
  } finally { await H.close(); }
})();
