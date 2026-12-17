// Ответ на слияние приходит после следующего отдыха. Даты и голод не должны
// откатываться к отправленной версии, а заметка со второго устройства остаётся.
const assert = require('node:assert/strict');
const { setupSession, until } = require('./setup');

(async () => {
  const { gm, players: [pc], H, code } = await setupSession();
  const sheet = () => H.store['characters/p1'].doc;
  const party = () => H.store['sessions/' + code].doc;
  try {
    await pc.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
    const start = sheet().gameDayNum, hunger = sheet().daysWithoutFood;
    H.sleep(pc);
    await gm.evaluate(() => firebase.firestore().collection('characters').doc('p1').update({
      notes: 'Телефон', saveBy: 'phone', saveSeq: 20, saveHash: 'phone-note'
    }));
    await pc.evaluate(day => {
      const call = window.__fsCall;
      window.__fsCall = async (op, args) => {
        const result = await call(op, args);
        if (op === 'commit' && result && args.ops.some(([, a]) => a.path === 'characters/p1' && a.data?.gameDayNum === day)) {
          window.__fsCall = call;
          await new Promise(resolve => { window.releaseDay = resolve; });
        }
        return result;
      };
      nextDay();
      nextDay();
      saveLocalStorage(true);
    }, start + 2);
    await pc.waitForFunction(() => typeof window.releaseDay === 'function');
    assert.equal(sheet().gameDayNum, start + 2);
    await pc.evaluate(() => { nextDay(); window.releaseDay(); });
    await pc.waitForFunction(() => document.getElementById('char-notes').value === 'Телефон');
    assert.deepEqual(await pc.evaluate(() => [gameDayNum, daysWithoutFood]), [start + 3, hunger + 3]);
    await until('три дня в листе и партии', () => sheet().gameDayNum === start + 3 && party().gameDayCounter === 3);
    H.wake(pc);
    await pc.reload();
    await pc.waitForFunction(() => CloudSync.isDataReady() && CloudSync.getSessionData()?.gameDayCounter === 3);
    assert.deepEqual(await pc.evaluate(() => [gameDayNum, daysWithoutFood, document.getElementById('char-notes').value]),
      [start + 3, hunger + 3, 'Телефон']);
    // Чужой снимок приходит между чтением и фиксацией нашей транзакции.
    // Дата на телефоне старая. Его новая заметка должна сохраниться.
    H.sleep(pc);
    await gm.evaluate(() => firebase.firestore().collection('characters').doc('p1').update({
      notes: 'Телефон 2', saveBy: 'phone', saveSeq: 40, saveHash: 'phone-note-2'
    }));
    await pc.evaluate(day => {
      const call = window.__fsCall, apply = window.applyGmControlledFields;
      window.applyGmControlledFields = data => {
        apply(data);
        if (data.saveHash === 'phone-note-2') window.seenNote = true;
      };
      window.__fsCall = async (op, args) => {
        if (op === 'commit' && args.ops.some(([, a]) => a.path === 'characters/p1' && a.data?.gameDayNum === day)) {
          window.__fsCall = call;
          await new Promise(resolve => { window.commitDay = resolve; });
        }
        return call(op, args);
      };
      nextDay();
      saveLocalStorage(true);
    }, start + 4);
    await pc.waitForFunction(() => typeof window.commitDay === 'function');
    H.wake(pc);
    await pc.waitForFunction(() => window.seenNote);
    const during = await pc.evaluate(() => { const day = gameDayNum; window.commitDay(); return day; });
    assert.equal(during, start + 4);
    await pc.waitForFunction(() => document.getElementById('char-notes').value === 'Телефон 2'
      && document.querySelector('#st-save-badge.st-save-saved'));
    assert.equal(sheet().gameDayNum, start + 4);
    assert.equal(sheet().notes, 'Телефон 2');
    assert.equal(await pc.evaluate(() => gameDayNum), start + 4);
    // Более новая запись телефона после фиксации, но до ответа ПК, не теряется.
    await pc.evaluate(day => {
      const call = window.__fsCall, apply = window.applyGmControlledFields;
      window.applyGmControlledFields = data => {
        apply(data);
        if (data.saveHash === 'phone-note-3') window.seenNewer = true;
      };
      window.__fsCall = async (op, args) => {
        const result = await call(op, args);
        if (op === 'commit' && result && args.ops.some(([, a]) => a.path === 'characters/p1' && a.data?.gameDayNum === day)) {
          window.__fsCall = call;
          await new Promise(resolve => { window.confirmDay = resolve; });
        }
        return result;
      };
      nextDay();
      saveLocalStorage(true);
    }, start + 5);
    await pc.waitForFunction(() => typeof window.confirmDay === 'function');
    await gm.evaluate(seq => firebase.firestore().collection('characters').doc('p1').update({
      notes: 'Телефон 3', saveBy: 'phone', saveSeq: seq, saveHash: 'phone-note-3'
    }), sheet().saveSeq + 1);
    await pc.waitForFunction(() => window.seenNewer);
    await pc.evaluate(() => window.confirmDay());
    await pc.waitForFunction(() => document.getElementById('char-notes').value === 'Телефон 3');
    assert.equal(sheet().gameDayNum, start + 5);
    assert.equal(await pc.evaluate(() => gameDayNum), start + 5);
    assert.deepEqual(H.issues, []);
    console.log('OK переход во время слияния листа');
  } finally { await H.close(); }
})();
