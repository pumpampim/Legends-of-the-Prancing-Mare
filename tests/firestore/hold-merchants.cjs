'use strict';

const assert = require('node:assert/strict');

module.exports = async function holdMerchants({ gm, pc, session, ready, openGM }) {
  // get({ source: 'server' }) использует подписку SDK. Для проверки записи читаем
  // документ отдельной транзакцией, независимо от доставки снимков в браузеры.
  const readStocks = () => gm.evaluate(path => {
    const db = firebase.firestore();
    return db.runTransaction(async tx => (await tx.get(db.doc(path))).data().merchantStocks);
  }, session);
  const legacy = {
    label: 'Бакалейщик', hold: 'Вайтран', gold: 631, disposition: 2,
    investors: ['synthetic-investor'],
    items: [{ name: 'Чернила', category: 'Бытовые предметы', qty: 1, price: 4 }]
  };
  const other = { ...legacy, label: 'Трактирщик', hold: 'Фолкрит', gold: 71, disposition: -1 };
  await gm.evaluate(([path, legacy, other]) => firebase.firestore().doc(path).update({
    'merchantStocks.grocer@Вайтран': legacy,
    'merchantStocks.innkeeper@Фолкрит': other
  }), [session, legacy, other]);

  const chooseHold = page => page.evaluate(() => {
    const input = document.getElementById('merchant-hold-select');
    input.value = 'Вайтран';
    input.dispatchEvent(new Event('change'));
  });
  const result = '#merchant-gen-result';
  const bulk = '#merchant-open-hold';
  await gm.click('button[data-gm-tab="rewards"]');
  if (!await gm.isVisible(bulk)) await gm.locator('h2').filter({ hasText: 'Живые торговцы' }).click();
  await gm.selectOption('#merchant-hold-select', 'Вайтран');
  await gm.click(bulk);
  await gm.waitForFunction(() => document.getElementById('merchant-gen-result').textContent.includes('Добавлены:'));
  const message = await gm.locator(result).innerText();
  assert.match(message, /Добавлены:.*Хульда/);
  assert.match(message, /Пропущены:.*Белетор.*уже работает/);
  const loaded = await readStocks();
  assert.equal(loaded['innkeeper@Вайтран'].gold, 1125);
  assert.equal(loaded['alchemist2@Вайтран'].gold, 1875);
  assert.equal(loaded['stables@Вайтран'].gold, 1500);
  assert.deepEqual(loaded['grocer@Вайтран'], legacy);
  assert.deepEqual(loaded['innkeeper@Фолкрит'], other);
  assert.equal(loaded['pawnbrokerLive@Вайтран'], undefined);
  assert.equal(loaded['khajiitCaravan@Вайтран'], undefined);
  assert.equal(loaded['petTrader@Вайтран'], undefined);
  assert.deepEqual(Object.keys(loaded).sort(), [
    'alchemist2@Вайтран', 'blacksmith2@Вайтран', 'courtWizard@Вайтран', 'fletcher@Вайтран',
    'foodVendor@Вайтран', 'grocer@Вайтран', 'innkeeper@Вайтран', 'innkeeper@Фолкрит',
    'jeweler@Вайтран', 'stables@Вайтран'
  ].sort());

  await gm.click(bulk);
  await gm.waitForFunction(() => document.getElementById('merchant-gen-result').textContent.includes('Добавлены: нет'));
  assert.deepEqual(await readStocks(), loaded);

  // Две вкладки выставляют одну отсутствующую лавку на одном состоянии.
  const secondGm = await openGM('gm.html', null);
  await secondGm.waitForFunction(() => document.getElementById('merchant-staleness-list').textContent.includes('Хульда'));
  await chooseHold(secondGm);
  await gm.evaluate(path => firebase.firestore().doc(path).update({
    'merchantStocks.innkeeper@Вайтран': firebase.firestore.FieldValue.delete()
  }), session);
  try {
    await Promise.all([gm, secondGm].map(p => p.evaluate(() => openHoldMerchants())));
    const reports = await Promise.all([gm, secondGm].map(p => p.locator(result + ' > div').nth(1).textContent()));
    assert.equal(reports.filter(report => /Добавлены:.*Хульда/.test(report)).length, 1, JSON.stringify(reports));
    assert.equal(reports.filter(report => /Добавлены: нет/.test(report)).length, 1);
  } finally { await secondGm.close(); }
  const created = await readStocks();
  assert.deepEqual(Object.keys(created).sort(), Object.keys(loaded).sort());
  assert.equal(created['innkeeper@Вайтран'].gold, 1125);
  assert.deepEqual({ ...created, 'innkeeper@Вайтран': loaded['innkeeper@Вайтран'] }, loaded);
  await pc.reload();
  await ready(pc);
  await pc.waitForFunction(() =>
    CloudSync.getSessionData().merchantStocks?.['grocer@Вайтран']?.gold === 631 &&
    CloudSync.getSessionData().merchantStocks?.['innkeeper@Вайтран']?.gold === 1125);
  assert.deepEqual(await readStocks(), created);

  // Явное обновление и массовое обновление восстанавливают базу плюс прежний вклад.
  await gm.bringToFront();
  const alerts = [];
  gm.on('dialog', d => { if (d.type() === 'alert') alerts.push(d.message()); });
  await gm.selectOption('#merchant-type-select', 'grocer');
  await gm.getByRole('button', { name: '🔄 Обновить ассортимент', exact: true }).click();
  assert.deepEqual(alerts, []);
  await pc.waitForFunction(() => CloudSync.getSessionData().merchantStocks?.['grocer@Вайтран']?.gold === 2375);
  const refreshed = await readStocks();
  assert.equal(refreshed['grocer@Вайтран'].gold, 2375);
  assert.deepEqual(refreshed['grocer@Вайтран'].investors, legacy.investors);
  assert.equal(refreshed['grocer@Вайтран'].disposition, 2);
  assert.deepEqual(refreshed['innkeeper@Фолкрит'], other);
  await gm.bringToFront();
  const confirmRefresh = gm.waitForEvent('dialog', { predicate: d =>
    d.type() === 'confirm' && d.message().startsWith('Обновить ассортимент у всех')
  });
  await Promise.all([
    confirmRefresh,
    gm.getByRole('button', { name: 'Обновить ассортимент всех торговцев' }).click()
  ]);
  await gm.waitForFunction(count =>
    document.getElementById('merchant-gen-result').textContent.includes('Обновлено торговцев: ' + count + '.'),
    Object.keys(created).length);
  assert.deepEqual(alerts, []);
  await pc.waitForFunction(() => CloudSync.getSessionData().merchantStocks?.['innkeeper@Фолкрит']?.gold === 1625);
  const allRefreshed = await readStocks();
  assert.deepEqual(Object.keys(allRefreshed).sort(), Object.keys(created).sort());
  assert.equal(allRefreshed['grocer@Вайтран'].gold, 2375);
  assert.deepEqual(allRefreshed['grocer@Вайтран'].investors, legacy.investors);
  assert.equal(allRefreshed['grocer@Вайтран'].disposition, 2);
  assert.equal(allRefreshed['innkeeper@Фолкрит'].gold, 1625);
  assert.equal(allRefreshed['innkeeper@Фолкрит'].disposition, -1);
  console.log('OK hold merchants, repeat and concurrent opening, preserved stores and explicit restock');
};
