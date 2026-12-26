'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { opener, run } = require('./site.cjs');

async function scenario(browser) {
  const errors = [], open = opener(browser, errors);
  const openGM = opener(await browser.newContext(), errors);
  const gm = await openGM('gm.html');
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
  const pc = await join('Бьорн', id);
  const second = await join('Лидия');
  const uid = p => p.evaluate(() => firebase.auth().currentUser.uid);
  const firstPath = 'characters/' + await uid(pc), secondPath = 'characters/' + await uid(second);
  const session = 'sessions/' + code;
  const read = path => gm.evaluate(async path =>
    (await firebase.firestore().doc(path).get({ source: 'server' })).data(), path);
  async function anotherDevice() {
    const page = await open('index.html', id, true);
    await page.waitForFunction(() => CloudSync.isDataReady() && document.getElementById('char-name').value === 'Бьорн');
    await page.evaluate(code => {
      document.getElementById('session-code-input').value = code;
      joinSession();
    }, code);
    await ready(page);
    return page;
  }
  const phone = await anotherDevice();
  await pc.evaluate(() => firebase.firestore().disableNetwork());
  const marks = [{ id: 'm1', name: 'Мост', x: 30, y: 40 }];
  const initiative = [{ name: 'Лидия', roll: 19 }, { name: 'Бьорн', roll: 12 }];
  const before = (await read(session)).partyGold || 0;
  console.log('Connected', code);
  await Promise.all([
    gm.evaluate(([path, mapMarks, initiative]) => firebase.firestore().doc(path).update({ mapMarks, initiative }),
      [session, marks, initiative]),
    phone.evaluate(() => {
      for (const [key, value] of Object.entries({ 'cur-hp': 21, 'cur-mp': 13, 'char-gold': 87, 'char-notes': 'Телефон' }))
        document.getElementById(key).value = value;
      addToInventory('Лаванда', 'Лаванда', 2, 0.1, 'Ингредиенты для алхимии');
      saveLocalStorage(true);
    }),
    second.evaluate(() => {
      document.getElementById('party-stash-gold-input').value = 17;
      partyStashGold(1);
    })
  ]);
  // Playwright 1.66 проверяет сам Promise до его разрешения. Ждём результата
  // серверных чтений в Node. Действия игроков не повторяем, ошибки чтения не ловим.
  const deadline = Date.now() + 20000;
  for (;;) {
    const [a, b, s] = await Promise.all([firstPath, secondPath, session].map(read));
    if (a.notes === 'Телефон' && b.gold === 83 && s.partyGold === before + 17) break;
    if (Date.now() >= deadline) {
      assert.fail('Не подтверждено сохранение ' + JSON.stringify({
        notes: a.notes, gold: b.gold, partyGold: s.partyGold, expectedPartyGold: before + 17
      }));
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  function checkSheet(d) {
    assert.equal(d.creationState.done, true);
    assert.equal(d.notes, 'Телефон');
    assert.deepEqual(d.vitals.slice(0, 2).map(Number), [21, 13]);
    assert.equal(d.gold, 87);
    assert.equal(d.inventory.find(i => i.name === 'Лаванда')?.count, 2);
  }
  function checkSession(s) {
    assert.deepEqual(s.mapMarks, marks);
    assert.deepEqual(s.initiative, initiative);
    assert.equal(s.partyGold, before + 17);
    assert.equal(s.combatLog.filter(e => e.text.includes('кладёт в сундук 17 зол.')).length, 1);
  }
  checkSheet(await read(firstPath));
  checkSession(await read(session));
  console.log('Saved before reconnect');
  await pc.evaluate(() => firebase.firestore().enableNetwork());
  const synced = p => p.waitForFunction(() => document.getElementById('char-notes').value === 'Телефон'
    && CloudSync.getSessionData()?.initiative?.[0]?.roll === 19, null, { timeout: 20000 });
  await synced(pc);
  await pc.evaluate(() => saveLocalStorage(true));
  await pc.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
  await Promise.all([gm, pc, second, phone].map(p => p.reload()));
  await gm.waitForFunction(() => document.getElementById('gm-party-list').textContent.includes('Лидия'));
  const fresh = await anotherDevice();
  for (const p of [pc, phone, fresh, second]) {
    await ready(p);
    checkSession(await p.evaluate(() => CloudSync.getSessionData()));
    if (p === second) assert.equal(await p.inputValue('#char-gold'), '83');
    else checkSheet(await p.evaluate(() => stBuildSheet()));
  }
  checkSheet(await read(firstPath));
  assert.equal((await read(secondPath)).gold, 83);
  checkSession(await read(session));
  // Мастер выдаёт ровно цену досок. Прежняя сумма в форме не должна
  // помешать записи покупки обратно в Firestore.
  await gm.evaluate(() => {
    document.getElementById('gm-estate-preset').value = 'lakeview';
    gmEstateCreate();
  });
  await second.waitForFunction(() => Object.keys(CloudSync.getSessionData().estates || {}).length > 0);
  await second.evaluate(() => { document.getElementById('tab17-btn').click(); Estate.enter(); });
  await second.waitForFunction(() => /Ты на клетке/.test(document.getElementById('estate-info').textContent));
  const buyer = await uid(second);
  await gm.evaluate(uid => gmAddGold(uid, 480), buyer);
  await second.waitForFunction(() => document.getElementById('char-gold').value === '563');
  // Закрываем страницу между подготовкой обеих записей и фиксацией SDK.
  // В этот момент покупка не должна изменить ни лист, ни склад.
  await second.evaluate(() => {
    const db = firebase.firestore(), run = db.runTransaction;
    db.runTransaction = function (fn) {
      return run.call(db, async tx => {
        const paths = [];
        let estatePurchase = false;
        const update = tx.update.bind(tx);
        tx.update = (ref, ...args) => {
          paths.push(ref.path);
          // Ignore unrelated session-only background writes (position, clock,
          // heartbeat). Interrupt the exact estate stock purchase, then
          // assert that both the character debit and stock update were staged.
          if (ref.path.startsWith('sessions/') && args[0] && typeof args[0] === 'object' && Object.keys(args[0]).some(k => /^estates\.[^.]+\.stock$/.test(k))) estatePurchase = true;
          return update(ref, ...args);
        };
        const result = await fn(tx);
        if (estatePurchase) {
          window.purchasePaths = paths;
          await new Promise(() => {});
        }
        return result;
      });
    };
    const input = document.getElementById('estbuy-sawmill-plank');
    input.value = 60;
    Estate.buyMat('plank', input.id);
  });
  await second.waitForFunction(() => window.purchasePaths);
  assert.deepEqual((await second.evaluate(() => window.purchasePaths)).sort(), [secondPath, session]);
  await second.reload();
  await ready(second);
  assert.equal((await read(secondPath)).gold, 563);
  assert.equal(await second.inputValue('#char-gold'), '563');
  assert.equal(Object.values((await read(session)).estates)[0].stock.plank || 0, 0);
  console.log('OK interrupted purchase, no debit or delivery');
  await second.evaluate(() => { document.getElementById('tab17-btn').click(); Estate.render(); });
  await second.waitForSelector('#estbuy-sawmill-plank', { state: 'attached' });
  await second.evaluate(() => {
    const input = document.getElementById('estbuy-sawmill-plank');
    input.value = 60;
    Estate.buyMat('plank', input.id);
  });
  const end = Date.now() + 20000;
  for (;;) {
    const [buyerSheet, party] = await Promise.all([read(secondPath), read(session)]);
    if (buyerSheet.gold === 83 && Object.values(party.estates)[0].stock.plank === 60) break;
    if (Date.now() >= end) assert.fail('Покупка не подтверждена в листе и на складе');
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  await second.reload();
  await ready(second);
  assert.equal(await second.inputValue('#char-gold'), '83');
  assert.equal(Object.values((await read(session)).estates)[0].stock.plank, 60);
  console.log('OK 480 gold granted and spent, 60 planks after reload');
  // Остановить отправку уже собранного листа до чтения в транзакции.
  // В это время мастер добавляет ещё две единицы в ту же стопку.
  await second.evaluate(() => {
    const db = firebase.firestore(), run = db.runTransaction;
    db.runTransaction = async function (...args) {
      db.runTransaction = run;
      await new Promise(resolve => { window.sendSheet = resolve; });
      return run.apply(db, args);
    };
    addToInventory('Лаванда', 'Лаванда', 3, 0.1, 'Ингредиенты для алхимии');
    stForceSave();
  });
  await second.waitForFunction(() => typeof window.sendSheet === 'function');
  await gm.evaluate(async path => {
    const db = firebase.firestore(), ref = db.doc(path);
    await db.runTransaction(async tx => {
      const inventory = (await tx.get(ref)).data().inventory || [];
      inventory.push({ itemId: 'Лаванда', name: 'Лаванда', count: 2, weight: 0.1, category: 'Ингредиенты для алхимии' });
      tx.update(ref, { inventory });
    });
  }, secondPath);
  const checkStack = n => second.waitForFunction(n => playerInventory.some(i => i.itemId === 'Лаванда' && i.count === n), n);
  await checkStack(2);
  await second.evaluate(() => window.sendSheet());
  await checkStack(5);
  await second.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
  assert.deepEqual((await read(secondPath)).inventory.filter(i => i.itemId === 'Лаванда').map(i => i.count), [5]);
  await second.reload();
  await ready(second);
  await checkStack(5);
  console.log('OK inventory 3 + 2, one stack after reload');
  await fresh.close();
  await require('./clock.cjs')({ gm, pc, phone, second, firstPath, secondPath, session, read });
  await require('./holidays.cjs')({ gm, second, session, read });
  await require('./turns.cjs')({ gm, pc, second, session, read, ready, openGM });
  await require('./sheaths.cjs')({ gm, pc, firstPath, session, ready, read });
  await require('./hold-merchants.cjs')({ gm, pc, session, ready, openGM });
  const masterTab = await openGM('gm.html', null);
  try {
    await require('../weapon-slow.cjs')({ gm, pc, observer: second, tab: masterTab, session, ready,
      read: path => gm.evaluate(path => {
        const db = firebase.firestore();
        return db.runTransaction(async tx => (await tx.get(db.doc(path))).data());
      }, path)
    });
  } finally { await masterTab.close(); }
  assert.deepEqual(errors, []);
  console.log('OK reconnect, fresh device, vitals, inventory, gold, stash, map, initiative and combat log');
}
run(scenario).catch(e => { console.error(e); process.exitCode = 1; });
