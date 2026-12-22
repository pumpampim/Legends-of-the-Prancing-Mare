'use strict';
const assert = require('node:assert/strict');
const { test, after } = require('node:test');
const { createRequire } = require('node:module');
const { randomUUID } = require('node:crypto');
const server = createRequire(require.resolve('../../admission/index.js'));
const { initializeApp, deleteApp } = server('firebase-admin/app');
const { getFirestore } = server('firebase-admin/firestore');
const { admission } = server('./service');

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8181');
const app = initializeApp({ projectId: 'demo-mare-local' });
const db = getFirestore(app);
after(() => deleteApp(app));
const session = code => db.collection('sessions').doc(code);
const data = async code => (await session(code).get()).data();
const join = (uid, code) => admission(db, uid, { action: 'join', name: 'Ива', code });

test('Подтверждение, одновременные повторы и одно решение', async () => {
  const gm = randomUUID(), player = randomUUID();
  const create = { action: 'create', requestId: randomUUID() };
  const { code } = await admission(db, gm, create);
  assert.equal((await admission(db, gm, create)).code, code);
  assert.match(code, /^\d{6}$/);
  assert.equal((await data(code)).joinMode, 'approval');
  const [a, b] = await Promise.all([join(player, code), join(player, code)]);
  assert.equal(a.status, 'pending');
  assert.deepEqual(a, b);
  assert.deepEqual((await data(code)).participants, {});
  const decide = action => admission(db, gm, { action, code, target: player, requestId: a.requestId });
  const results = await Promise.all([decide('accept'), decide('reject')]);
  assert.equal(results.filter(r => r.status === 'unavailable').length, 1);
  const state = (await join(player, code)).status;
  assert.ok(['accepted', 'rejected'].includes(state));
  assert.equal(!!(await data(code)).participants[player], state === 'accepted');
});

test('Свободное подключение нескольких игроков, исключение и разрешение мастера', async () => {
  const gm = randomUUID(), a = randomUUID(), b = randomUUID();
  const { code } = await admission(db, gm, { action: 'create', requestId: randomUUID(), joinMode: 'open' });
  const queuePath = 'joinQueues/' + code;
  let queueWrites = 0;
  const observed = {
    collection: name => db.collection(name),
    runTransaction: fn => db.runTransaction(tx => fn({
      get: tx.get.bind(tx),
      getAll: tx.getAll.bind(tx),
      set(ref, values) {
        if (ref.path === queuePath) queueWrites++;
        return tx.set(ref, values);
      },
      update: tx.update.bind(tx)
    }))
  };
  const statuses = await Promise.all([a, b].map(uid =>
    admission(observed, uid, { action: 'join', name: 'Ива', code })));
  assert.ok(statuses.every(r => r.status === 'accepted'));
  assert.deepEqual(Object.keys((await data(code)).participants).sort(), [a, b].sort());
  assert.equal(queueWrites, 0, 'Прямое подключение без заявки не записывает очередь');
  await session(code).update({ kicked: { [a]: { name: 'Ива' } }, participants: { [b]: { name: 'Липа' } } });
  assert.equal((await join(a, code)).status, 'kicked');
  await session(code).update({ kicked: {} });
  assert.equal((await join(a, code)).status, 'accepted');
  assert.equal((await data(code)).participants[b].name, 'Липа');
});

test('Старый код и участники, явный вход после смены режима, закрытие', async () => {
  const gm = randomUUID(), old = randomUUID(), player = randomUUID(), waiting = randomUUID();
  const code = 'ABC2XY';
  const legacy = {
    gmUid: gm, status: 'active', partyGold: 17,
    partyStash: [{ name: 'Книга', count: 2 }],
    combatLog: [{ ts: 1, text: 'Начало' }], gameDayByUid: { [old]: 8 },
    kicked: { retired: { name: 'Сосна', ts: 1 } },
    participants: { [old]: { name: 'Ясень', curHp: 45, pendingStatusEffects: [{ id: 'effect' }] } }
  };
  await session(code).create(legacy);
  assert.equal((await join(old, code)).status, 'accepted');
  assert.equal((await join(player, code)).status, 'pending');
  assert.equal((await join(waiting, code)).status, 'pending');
  assert.deepEqual(await data(code), legacy);
  await session(code).update({ joinMode: 'open' });
  assert.equal((await join(player, code)).status, 'accepted');
  const requests = (await db.doc('joinQueues/' + code).get()).data().requests;
  assert.equal(requests[player], undefined);
  assert.equal(requests[waiting].status, 'pending');
  await admission(db, gm, { action: 'close', code });
  const saved = await data(code);
  assert.equal(saved.status, 'closed');
  for (const field of ['partyGold', 'partyStash', 'combatLog', 'gameDayByUid', 'kicked', 'gmUid']) {
    assert.deepEqual(saved[field], legacy[field], field);
  }
  assert.deepEqual(saved.participants[old], legacy.participants[old]);
  assert.equal(saved.participants[waiting], undefined);
  const result = await db.doc('joinResults/' + waiting + '/codes/' + code).get();
  assert.equal(result.data().status, 'closed');
  assert.equal((await join(waiting, code)).status, 'unavailable');
  assert.deepEqual(await data(code), saved);
});

test('Синтетический счётчик попыток и код с ведущими нулями', async () => {
  const uid = randomUUID(), gm = randomUUID(), code = '001234';
  const now = Date.now();
  await session(code).set({ status: 'active', gmUid: gm, participants: {}, joinMode: 'open' });
  await db.doc('joinLimits/' + uid).set({ attempts: Array(5).fill(now) });
  assert.equal((await join(uid, code)).status, 'limited');
  assert.equal((await admission(db, uid, { action: 'join', code }, now + 61000)).status, 'accepted');
});

test('Запоздалый ответ не заменяет новую заявку после разрешения мастера', async () => {
  const gm = randomUUID(), player = randomUUID();
  const { code } = await admission(db, gm, { action: 'create', requestId: randomUUID() });
  const first = await join(player, code);
  const decide = (action, requestId) => admission(db, gm, { action, requestId, code, target: player });
  assert.equal((await decide('reject', first.requestId)).status, 'rejected');
  assert.equal((await join(player, code)).status, 'rejected');
  assert.equal((await decide('reset', first.requestId)).status, 'reset');
  const second = await join(player, code);
  assert.notEqual(second.requestId, first.requestId);
  assert.equal((await decide('accept', first.requestId)).status, 'unavailable');
  assert.deepEqual((await data(code)).participants, {});
  assert.equal((await decide('accept', second.requestId)).status, 'accepted');
  assert.deepEqual(Object.keys((await data(code)).participants), [player]);
});

test('Некорректный формат и ошибка при записи не приводят к частичному входу', async () => {
  const gm = randomUUID(), player = randomUUID();
  const { code } = await admission(db, gm, { action: 'create', requestId: randomUUID() });
  const initial = await data(code);
  assert.equal((await join(player, '123')).status, 'unavailable');
  assert.equal((await join(player, 123456)).status, 'unavailable');
  // Throw once the transaction has staged writes, before Firestore commits them.
  const interrupted = {
    collection: name => db.collection(name),
    runTransaction: fn => db.runTransaction(async tx => {
      const result = await fn(tx);
      if (result?.status === 'pending') throw new Error('test interruption');
      return result;
    })
  };
  await assert.rejects(admission(interrupted, player, { action: 'join', code }), /test interruption/);
  assert.deepEqual(await data(code), initial);
  assert.deepEqual((await db.doc('joinQueues/' + code).get()).data().requests, {});
  assert.equal((await db.doc('joinResults/' + player + '/codes/' + code).get()).exists, false);
  assert.equal((await join(player, code)).status, 'pending');
});
