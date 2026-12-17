'use strict';
const assert = require('node:assert/strict');

module.exports = async function clock({ gm, pc, phone, second, firstPath, secondPath, session, read }) {
  const write = (path, patch) => gm.evaluate(([path, patch]) => firebase.firestore().doc(path).update(patch), [path, patch]);
  const advance = minutes => gm.evaluate(n => gmAdvanceClock(n), minutes);
  const check = async (label, day) => {
    await gm.waitForFunction(t => document.getElementById('gm-clock').textContent === t, label);
    for (const p of [pc, phone, second]) await p.waitForFunction(([t, day]) =>
      !CloudSync.clockPending() && document.getElementById('weather-display').textContent.includes(t)
      && (CloudSync.getSessionData()?.gameDayCounter || 0) === day, [label, day]);
    const d = await read(session);
    assert.deepEqual([d.gameDayCounter || 0, d.timePeriod], [day, label.split(' · ')[1]]);
  };
  async function checkDate(label) {
    await gm.waitForFunction(t => document.getElementById('gm-party-date').textContent === t, label);
    for (const p of [pc, phone, second]) {
      await p.waitForFunction(t => !document.getElementById('party-date').hidden &&
        document.getElementById('party-date-label').textContent === t, label);
    }
  }
  await checkDate('Дата не задана');
  const beast = { lycanthropy: true, werewolf: { isTransformed: true, hoursLeft: 1, heartsEaten: 15 } };
  await write(firstPath, { supernaturalState: beast });
  await write(secondPath, { supernaturalState: beast });
  for (const p of [pc, phone, second]) await p.waitForFunction(() => snWerewolfForm());
  await gm.evaluate(() => { document.getElementById('clock-start').value = '23:50'; return gmStartClock(); });
  await check('23:50 · Ночь', 0);
  for (const p of [pc, phone, second]) await p.waitForFunction(() => playerSupernaturalState.werewolf.endsAtMinute === 1490);
  await advance(20);
  await check('00:10 · Ночь', 1);
  await second.reload();
  await second.waitForFunction(() => snWerewolfForm() && playerSupernaturalState.werewolf.endsAtMinute === 1490);
  await advance(39);
  await check('00:49 · Ночь', 1);
  for (const p of [pc, phone, second]) {
    assert.equal(await p.evaluate(() => snWerewolfForm() && wolfRemaining(playerSupernaturalState.werewolf)), '0 ч 1 мин');
    await p.evaluate(() => {
      activeSummons.push({ id: 'totem', name: 'Волк', boundToForm: 'werewolf', permanent: true });
      window.removedWolves = 0;
      const clear = snClearBoundSummons;
      snClearBoundSummons = kind => { const n = clear(kind); if (kind === 'werewolf') window.removedWolves += n; return n; };
    });
  }
  await second.evaluate(() => firebase.firestore().disableNetwork());
  await second.waitForFunction(() => CloudSync.clockPending() && !snWerewolfForm());
  await advance(1);
  const restored = p => p.waitForFunction(() => !CloudSync.clockPending() &&
    playerSupernaturalState?.werewolf?.isTransformed === false && window.removedWolves === 1);
  await Promise.all([restored(pc), restored(phone)]);
  assert.equal((await read(secondPath)).supernaturalState.werewolf.isTransformed, true);
  await second.evaluate(() => firebase.firestore().enableNetwork());
  await restored(second);
  await check('00:50 · Ночь', 1);
  for (const path of [firstPath, secondPath]) {
    await gm.waitForFunction(async path => {
      const doc = await firebase.firestore().doc(path).get({ source: 'server' });
      return doc.data().supernaturalState.werewolf.isTransformed === false;
    }, path);
    assert.equal((await read(path)).supernaturalState.werewolf.hoursLeft, 0);
  }
  // Догоняют полночь, затем два одновременных отдыха дают всего одни сутки.
  for (let i = 0; i < 2; i++) await Promise.all([pc, second].map(p => p.evaluate(() => CloudSync.bumpGameDayCounter())));
  await check('00:50 · Ночь', 2);
  await advance(2 * 1440 + 310);
  await check('06:00 · Утро', 4);
  for (const p of [pc, phone, second]) assert.equal(await p.evaluate(() => window.removedWolves), 1);
  await Promise.all([gm, pc, phone, second].map(p => p.reload()));
  await check('06:00 · Утро', 4);
  for (const p of [pc, phone, second]) await p.waitForFunction(() => CloudSync.isDataReady() && playerSupernaturalState?.werewolf?.isTransformed === false);
  // День 40 с синхронными личными отметками, за десять минут до полуночи.
  const players = [pc, second];
  const ids = await Promise.all(players.map(p => p.evaluate(() => CloudSync.getCurrentUid())));
  const marks = Object.fromEntries(ids.map(uid => [uid, 40]));
  await write(session, { gameDayCounter: 40, gameDayPlayerMax: 40, gameDayByUid: marks });
  await advance(17 * 60 + 50);
  await check('23:50 · Ночь', 40);
  await checkDate('Дата не задана');
  const personal = () => Promise.all(players.map(p => p.evaluate(() => [gameYear, gameMonth, gameDayNum])));
  const before = await personal();
  await gm.click('button[data-gm-tab="scene"]');
  if (!await gm.isVisible('#party-date-editor')) await gm.locator('h2').filter({ hasText: 'Время суток и погода' }).click();
  await gm.click('#party-date-editor summary');
  await gm.fill('#party-date-day', '30');
  await gm.selectOption('#party-date-month', '11');
  await gm.fill('#party-date-year', '201');
  // Отложенное событие раскрытия и новый снимок сессии не должны стереть ввод.
  await gm.evaluate(() => document.getElementById('party-date-editor').dispatchEvent(new Event('toggle')));
  assert.deepEqual(await gm.locator('#party-date-form input, #party-date-form select').evaluateAll(
    fields => fields.map(field => field.value)), ['30', '11', '201']);
  await gm.click('#party-date-form button');
  await gm.waitForFunction(() => {
    const result = document.getElementById('party-date-result').textContent;
    return result && result !== 'Сохраняется…';
  });
  assert.equal(await gm.textContent('#party-date-result'), 'Дата сохранена.');
  await checkDate('30 Вечерней звезды, 4Э 201');
  const anchored = await read(session);
  assert.deepEqual(anchored.partyDateAnchor, {counter:40, year:201, month:11, date:30});
  assert.deepEqual([anchored.gameDayCounter, anchored.gameDayPlayerMax, anchored.gameDayByUid, anchored.clockMinute],
    [40, 40, marks, 1430]);
  await advance(10);
  await check('00:00 · Ночь', 41);
  await checkDate('1 Утренней звезды, 4Э 202');
  for (const p of players) {
    await p.evaluate(() => CloudSync.bumpGameDayCounter());
    assert.equal((await read(session)).gameDayCounter, 41);
  }
  await Promise.all([gm, pc, phone, second].map(p => p.reload()));
  await check('00:00 · Ночь', 41);
  await checkDate('1 Утренней звезды, 4Э 202');
  for (const p of players) await p.waitForFunction(() => CloudSync.isDataReady());
  assert.deepEqual(await personal(), before);
  for (const p of players) {
    await p.evaluate(() => CloudSync.bumpGameDayCounter());
    await check('00:00 · Ночь', 42);
    await checkDate('2 Утренней звезды, 4Э 202');
  }
  const saved = await read(session);
  assert.deepEqual(saved.gameDayByUid, Object.fromEntries(ids.map(uid => [uid, 42])));
  assert.deepEqual(saved.partyDateAnchor, anchored.partyDateAnchor);
  console.log('OK Tamriel date on day 40, year boundary, reload and second player catching up');
  console.log('OK party clock, old wolf form, two tabs, offline expiry and concurrent days');
};
