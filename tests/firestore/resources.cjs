'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { opener, run } = require('./site.cjs');

async function scenario(browser) {
  const errors = [], open = opener(browser, errors);
  const gm = await open('gm.html');
  await gm.waitForSelector('#no-session-block');
  await gm.evaluate(() => createSession());
  await gm.waitForFunction(() => localStorage.getItem('ttrpg_gm_session_code'));
  const code = await gm.evaluate(() => localStorage.getItem('ttrpg_gm_session_code'));
  const id = randomUUID();
  const ready = p => p.waitForFunction(() => CloudSync.isDataReady() && CloudSync.getSessionData()?.status === 'active');
  async function join(name, login) {
    const p = await open('index.html', login);
    await p.waitForFunction(() => CloudSync.isDataReady());
    await p.evaluate(name => {
      document.getElementById('char-name').value = name;
      document.getElementById('char-gold').value = 100;
      // В режиме создания updateAll() восстанавливает HP и MP до максимума.
      finishCreation();
      updateAll();
      saveLocalStorage(true);
    }, name);
    await p.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
    await p.evaluate(code => {
      document.getElementById('session-code-input').value = code;
      joinSession();
    }, code);
    await ready(p);
    return p;
  }

  const other = await join('Тест2', randomUUID());
  const second = await join('Тест', id);
  const uid = await second.evaluate(() => firebase.auth().currentUser.uid);
  const read = path => gm.evaluate(async path =>
    (await firebase.firestore().doc(path).get({ source: 'server' })).data(), path);
  await gm.evaluate(() => {
    document.getElementById('gm-estate-preset').value = 'lakeview';
    gmEstateCreate();
  });
  await second.waitForFunction(() => Object.keys(CloudSync.getSessionData().estates || {}).length > 0);
  await second.evaluate(() => { document.getElementById('tab17-btn').click(); Estate.enter(); });
  await second.waitForFunction(() => /Ты на клетке/.test(document.getElementById('estate-info').textContent));

  await gm.evaluate(code => firebase.firestore().doc('sessions/' + code).update({
    'merchantStocks.general': { gold: 50, label: 'Лавка', items: [{ name: 'Хлеб', price: 5, qty: 1, category: 'Еда' }] }
  }), code);
  await second.waitForFunction(() => CloudSync.getSessionData()?.merchantStocks?.general);
  await second.evaluate(() => {
    for (const n of ['Лаванда', 'Мёд']) addToInventory(n, n, 1, 0.1, 'Ингредиенты для алхимии');
    saveLocalStorage(true);
  });
  const sheet = () => read('characters/' + uid);
  const session = () => read('sessions/' + code);
  const count = (inv, name) => inv.filter(i => i.name === name).reduce((n,i) => n + i.count, 0);
  const has = (page, name, n) => page.waitForFunction(([name,n]) =>
    playerInventory.filter(i => i.name === name).reduce((sum,i) => sum + i.count, 0) === n, [name,n], { timeout: 15000 });
  const money = (page, n) => page.waitForFunction(n => Number(document.getElementById('char-gold').value) === n, n, { timeout: 15000 });
  const reload = async page => { await page.reload(); await ready(page); };
  await second.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
  assert.equal(count((await sheet()).inventory, 'Мёд'), 1);
  // Приостановить реальные транзакции перед фиксацией, после подготовки обеих сторон.
  await second.evaluate(() => {
    const db = firebase.firestore(), run = db.runTransaction;
    window.held = [];
    db.runTransaction = function (fn) {
      return run.call(db, async tx => {
        const paths = [], update = tx.update.bind(tx);
        tx.update = (ref, ...args) => { paths.push(ref.path); return update(ref, ...args); };
        const value = await fn(tx);
        if (paths.some(p => p.startsWith('sessions/'))) {
          window.held.push(paths);
          await new Promise(() => {});
        }
        return value;
      });
    };
    Estate.render();
    document.getElementById('est-put-item').value = 'Мёд';
    Estate.putItem();
    partyStashPut('Лаванда');
    renderTradeSelects();
    document.getElementById('trade-gold-amount').value = 10;
    sendTradeOffer();
    buyFromMerchant('general', 0, 1);
  });
  await second.waitForFunction(() => held.length === 4, null, {timeout: 15000});
  for (const paths of await second.evaluate(() => held)) assert.deepEqual(paths.sort(), ['characters/' + uid, 'sessions/' + code]);
  await reload(second);
  const initial = await sheet(), party = await session();
  assert.equal(initial.gold, 100);
  assert.equal(count(initial.inventory, 'Мёд'), 1);
  assert.equal(count(initial.inventory, 'Лаванда'), 1);
  assert.equal(party.merchantStocks.general.items.length, 1);
  assert.equal((party.partyStash || []).length, 0);
  assert.deepEqual(Object.keys(party.trades || {}), []);
  assert.equal(Object.values(party.estates)[0].store['Мёд'], undefined);
  console.log('OK interrupted transfers');
  await second.evaluate(() => {
    document.getElementById('tab17-btn').click();
    Estate.render();
    document.getElementById('est-put-item').value = 'Мёд';
    Estate.putItem();
  });
  await has(second,'Мёд',0);
  await second.waitForFunction(() => Object.values(CloudSync.getSessionData().estates)[0].store['Мёд']?.count === 1);
  await second.evaluate(() => {
    const prompt = window.prompt;
    window.prompt = () => '1';
    try { Estate.takeItem('Мёд'); } finally { window.prompt = prompt; }
  });
  await has(second,'Мёд',1);
  assert.equal(Object.values((await session()).estates)[0].store['Мёд'], undefined);
  console.log('OK storage');
  await second.evaluate(() => partyStashPut('Лаванда'));
  await has(second,'Лаванда',0);
  await second.waitForFunction(() => CloudSync.getSessionData().partyStash?.length === 1);
  await second.evaluate(() => partyStashTake('Лаванда'));
  await has(second,'Лаванда',1);
  assert.equal((await session()).partyStash.length, 0);
  console.log('OK chest');
  await second.evaluate(() => buyFromMerchant('general',0,1));
  await has(second,'Хлеб',1);
  const afterBuy = await sheet();
  assert.ok(afterBuy.gold < 100);
  assert.equal((await session()).merchantStocks.general.gold + afterBuy.gold, 150);
  await second.waitForFunction(() => !CloudSync.getSessionData().merchantStocks.general.items.length);
  await second.evaluate(() => {
    document.getElementById('sell-merchant-type').value = 'stock:general';
    renderSellList();
    if (!getSellTarget().stock) throw Error('Нет лавки');
    sellItem('Хлеб');
  });
  await has(second,'Хлеб',0);
  await reload(second);
  const afterSale = await sheet(), shop = (await session()).merchantStocks.general;
  assert.ok(afterSale.gold > afterBuy.gold);
  assert.equal(afterSale.gold + shop.gold, 150);
  assert.equal(shop.items[0].qty, 1);
  assert.equal(count(afterSale.inventory,'Хлеб'),0);
  console.log('OK shop');
  for (const action of ['cancelTrade', 'declineTrade', 'acceptTrade']) {
    await second.evaluate(() => {
      renderTradeSelects();
      tradeItemToPlayer('Лаванда', 1);
      document.getElementById('trade-gold-amount').value = 10;
      document.getElementById('trade-want-gold').value = 3;
      sendTradeOffer();
    });
    await has(second,'Лаванда',0);
    await money(second,afterSale.gold - 10);
    const offer = Object.values((await session()).trades).find(t => t.status === 'pending');
    const page = action === 'cancelTrade' ? second : other;
    await page.waitForFunction(id => CloudSync.getSessionData().trades?.[id]?.status === 'pending',offer.id);
    const accept = action === 'acceptTrade';
    if (accept) await second.evaluate(() => firebase.firestore().disableNetwork());
    await page.evaluate(([action,id]) => window[action](id), [action,offer.id]);
    if (accept) {
      await money(other,107);
      await has(other,'Лаванда',1);
      const pending = (await session()).trades[offer.id];
      assert.equal(pending.toApplied, true);
      assert.ok(!pending.fromApplied);
      await second.evaluate(() => firebase.firestore().enableNetwork());
    }
    await money(second,afterSale.gold - (accept ? 7 : 0));
    await has(second,'Лаванда',accept ? 0 : 1);
    await has(other,'Лаванда',accept ? 1 : 0);
    await second.waitForFunction(id => !CloudSync.getSessionData().trades?.[id],offer.id);
    // Повторная доставка старого события после уборки не выдаёт ресурсы повторно.
    await Promise.all([second, other].map(p => p.evaluate(id => CloudSync.settleTrade(id), offer.id)));
    await Promise.all([reload(second),reload(other)]);
    await money(other,accept ? 107 : 100);
    await has(other,'Лаванда',accept ? 1 : 0);
    await money(second,afterSale.gold - (accept ? 7 : 0));
    assert.equal(count((await sheet()).inventory,'Лаванда'),accept ? 0 : 1);
    console.log('OK',action);
  }
  assert.deepEqual(errors, []);
}
run(scenario).catch(e => { console.error(e); process.exitCode = 1; });
