const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
  const { H, gm, code, players: [pc, other] } = await S.setupSession({ players: [
    { uid: 'p1', name: 'Бьорн', race: 'nord', sign: 'warrior', stats: {} },
    { uid: 'p2', name: 'Лидия', race: 'nord', sign: 'warrior', stats: {} }
  ] });
  const prefix = 'Сортировка ';
  const items = [
    { name: prefix + 'Б', category: 'Утварь', weight: 100, price: 100, count: 100 },
    { name: prefix + 'А', category: 'Зелья', weight: 2, price: 2, count: 2 },
    { name: prefix + 'В', category: 'Амулеты', weight: 10, price: 10, count: 10 },
    { name: prefix + 'Г', category: 'Утварь', weight: 0, price: 0, count: 1 },
    { name: prefix + 'Д', category: 'Утварь', weight: 1, price: null, count: 3 },
  ];
  try {
    for (const page of [gm, pc]) page.setDefaultTimeout(15000);
    await gm.evaluate(async items => {
      for (const { count, ...item } of items) {
        await firebase.firestore().collection('items').doc(item.name).set(item);
      }
      loadGmItems();
      document.querySelector('[data-gm-tab="refs"]').click();
    }, items);
    await gm.waitForFunction(() => document.getElementById('gm-items-table-body').textContent.includes('Сортировка Д'));
    if (!await gm.locator('#gm-item-search').isVisible()) {
      await gm.locator('h2').filter({ hasText: 'База предметов' }).click();
    }
    await gm.locator('#gm-item-search').fill(prefix);
    const gmNames = () => gm.locator('#gm-items-table-body td:first-child').allTextContents()
      .then(names => names.map(name => name.trim().slice(prefix.length)));
    const gmPrice = gm.locator('#gm-item-sort [data-sort-key="price"]');
    await gmPrice.click();
    assert.deepEqual(await gmNames(), ['Г', 'А', 'В', 'Б', 'Д']);
    await gmPrice.press('Enter');
    assert.deepEqual(await gmNames(), ['Б', 'В', 'А', 'Г', 'Д']);
    assert.equal(await gmPrice.locator('..').getAttribute('aria-sort'), 'descending');
    for (const [key, order] of [['weight', ['Г', 'Д', 'А', 'В', 'Б']], ['category', ['В', 'А', 'Б', 'Г', 'Д']], ['name', ['А', 'Б', 'В', 'Г', 'Д']]]) {
      await gm.locator('#gm-item-sort [data-sort-key="' + key + '"]').click();
      assert.deepEqual(await gmNames(), order);
    }
    await gm.locator('#gm-item-search').fill(prefix + 'В');
    gm.__answers = ['1', '1'];
    gm.__confirms = [false];
    await gm.locator('#gm-items-table-body button').click();
    await pc.waitForFunction(name => playerInventory.some(i => i.name === name && i.count === 1), prefix + 'В');

    await pc.evaluate(items => {
      getSpeechPriceMultiplier = () => 1;
      playerInventory = items.map(i => ({ ...i, itemId: i.name }));
      document.querySelector('#tab5-btn').click();
      renderInventoryList();
      saveLocalStorage(true);
    }, items);
    await S.until('исходные стопки сохранены', () => H.store['characters/p1'].doc.inventory.some(i => i.name === prefix + 'В' && i.count === 10));
    const original = await pc.evaluate(() => JSON.stringify(playerInventory));
    const pcNames = () => pc.locator('#player-inventory-list strong').allTextContents()
      .then(names => names.map(name => name.slice(prefix.length)));
    for (const [key, asc, desc] of [
      ['count', ['Г', 'А', 'Д', 'В', 'Б'], ['Б', 'В', 'Д', 'А', 'Г']],
      ['weight', ['Г', 'Д', 'А', 'В', 'Б'], ['Б', 'В', 'А', 'Д', 'Г']],
      ['price', ['Г', 'А', 'В', 'Б', 'Д'], ['Б', 'В', 'А', 'Г', 'Д']],
    ]) {
      const button = pc.locator('#inv-sort [data-sort-key="' + key + '"]');
      await button.click();
      assert.deepEqual(await pcNames(), asc);
      await button.press('Enter');
      assert.deepEqual(await pcNames(), desc);
      assert.match(await button.textContent(), /↓/);
    }
    await pc.evaluate(() => {
      getSpeechPriceMultiplier = () => 0.01;
      renderInventoryList();
    });
    assert.deepEqual(await pcNames(), ['Б', 'А', 'В', 'Г', 'Д']);
    await pc.locator('#inv-search').fill(prefix + 'В');
    assert.deepEqual(await pcNames(), ['В']);
    assert.equal(await pc.evaluate(() => JSON.stringify(playerInventory)), original);
    await pc.locator('#player-inventory-list button[onclick^="tradeItemToPlayer"]').click();
    await pc.locator('#qty-ok').click();
    assert.deepEqual(await pc.evaluate(() => tradeDraft.items), [{ itemId: prefix + 'В', qty: 1 }]);
    await pc.selectOption('#trade-target-select', 'p2');
    await pc.locator('button[onclick="sendTradeOffer()"]').click();
    await S.until('предложение передано', () =>
      Object.values(H.store['sessions/' + code].doc.trades || {}).some(t => t.to === 'p2' && t.status === 'pending'));
    const trade = Object.values(H.store['sessions/' + code].doc.trades).find(t => t.to === 'p2');
    await other.waitForFunction(id => _lastTrades[id]?.status === 'pending', trade.id);
    await other.evaluate(id => acceptTrade(id), trade.id);
    await other.waitForFunction(name => playerInventory.some(i => i.name === name && i.count === 1), prefix + 'В');
    await pc.waitForFunction(name => playerInventory.some(i => i.name === name && i.count === 9), prefix + 'В');
    assert.deepEqual(H.issues, []);
    console.log('OK numeric sorting, unknown and zero prices, search, GM grant and player transfer');
  } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
