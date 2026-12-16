// Покупки проходят через интерфейс. Задерживаем только запись листа, не склад.
const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
  const { gm, players: [pl], H, code } = await S.setupSession();
  const sheet = () => H.store['characters/p1'].doc;
  const balance = async () => Number(await pl.inputValue('#char-gold'));
  const saved = async expected => {
    await pl.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
    assert.equal(sheet().gold, expected, 'баланс в хранилище');
    assert.equal(await balance(), expected, 'баланс в форме');
  };
  async function delayWrite(amount) {
    await pl.evaluate(amount => {
      const call = window.__fsCall;
      delete window.releaseGold;
      window.__fsCall = async (op, args) => {
        if (op === 'commit' && args.ops.some(([, a]) => a.path === 'characters/p1' && a.data?.gold === amount)) {
          window.__fsCall = call;
          await new Promise(resolve => { window.releaseGold = resolve; });
        }
        return call(op, args);
      };
    }, amount);
  }
  const held = () => pl.waitForFunction(() => typeof window.releaseGold === 'function');
  const release = () => pl.evaluate(() => window.releaseGold());
  try {
    await gm.evaluate(() => {
      document.getElementById('gm-estate-preset').value = 'lakeview';
      gmEstateCreate();
    });
    await pl.waitForFunction(() => Object.keys(CloudSync.getSessionData()?.estates || {}).length);
    const id = await pl.evaluate(() => {
      document.getElementById('tab17-btn').click();
      Estate.enter();
      return Object.keys(CloudSync.getSessionData().estates)[0];
    });
    await pl.waitForFunction(() => /Ты на клетке/.test(document.getElementById('estate-info').textContent));
    async function buy(mat, shop, total = 60, quantity = 60) {
      await pl.evaluate(([mat, shop, quantity]) => {
        const input = document.getElementById('estbuy-' + shop + '-' + mat);
        input.value = quantity;
        Estate.buyMat(mat, input.id);
      }, [mat, shop, quantity]);
      await pl.waitForFunction(([id, mat, total]) =>
        CloudSync.getSessionData().estates[id].stock[mat] === total, [id, mat, total]);
    }
    // Снимок исходных 20000 приходит уже после оплаты досок.
    await delayWrite(20000);
    await pl.evaluate(() => { document.getElementById('char-gold').value = 20000; stForceSave(); });
    await held();
    await buy('plank', 'sawmill');
    assert.equal(await balance(), 19520);
    await release();
    await saved(19520);
    console.log('OK доски');
    // Уже подтверждённый баланс. До ответа на новую запись оплачены ещё две покупки.
    await gm.evaluate(() => gmAddGold('p1', 480));
    await pl.waitForFunction(() => document.getElementById('char-gold').value === '20000');
    await delayWrite(19520);
    await buy('plank', 'sawmill', 120);
    await held();
    await buy('nails', 'sawmill');
    await buy('stone', 'quarry');
    await release();
    await saved(19040);
    await buy('iron', 'general');
    await buy('glass', 'general');
    await saved(16640);
    console.log('OK закупка всех пяти материалов');
    assert.equal(H.store['sessions/' + code].doc.estates[id].stock.plank, 120);
    for (const mat of ['nails', 'stone', 'iron', 'glass'])
      assert.equal(H.store['sessions/' + code].doc.estates[id].stock[mat], 60);
    await pl.reload();
    await pl.waitForFunction(() => CloudSync.isDataReady() && CloudSync.getSessionData()?.status === 'active');
    assert.equal(await balance(), 16640);
    // Мастер меняет золото между чтением и фиксацией транзакции игрока.
    await pl.evaluate(() => { document.getElementById('tab17-btn').click(); Estate.render(); });
    let count = 120;
    for (const delta of [50, -30]) {
      const expected = await balance() - 8;
      await delayWrite(expected);
      await buy('plank', 'sawmill', ++count, 1);
      await held();
      await gm.evaluate(delta => gmAddGold('p1', delta), delta);
      await pl.waitForFunction(n => Number(document.getElementById('char-gold').value) === n, expected + delta);
      await release();
      await saved(expected + delta);
      console.log('OK мастер', delta, await balance());
    }
    await pl.reload();
    await pl.waitForFunction(() => CloudSync.isDataReady());
    assert.equal(await balance(), 16644);
    assert.deepEqual(H.issues, []);
    console.log('OK покупки, выдача и списание мастером, повторное открытие листа');
  } finally { await H.close(); }
})();
