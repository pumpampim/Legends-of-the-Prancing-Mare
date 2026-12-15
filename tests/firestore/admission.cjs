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
  const statuses = await Promise.all([join(a, code), join(b, code)]);
  assert.ok(statuses.every(r => r.status === 'accepted'));
  assert.deepEqual(Object.keys((await data(code)).participants).sort(), [a, b].sort());
  await session(code).update({ kicked: { [a]: { name: 'Ива' } }, participants: { [b]: { name: 'Липа' } } });
  assert.equal((await join(a, code)).status, 'kicked');
  await session(code).update({ kicked: {} });
  assert.equal((await join(a, code)).status, 'accepted');
  assert.equal((await data(code)).participants[b].name, 'Липа');
});

test('Старый код и участники, явный вход после смены режима, закрытие', async () => {
  const gm = randomUUID(), old = randomUUID(), player = randomUUID(), waiting = randomUUID();
  const code = 'A' + randomUUID().replace(/[^a-f]/g, '').toUpperCase().padEnd(5, 'X').slice(0, 5);
  const legacy = { gmUid: gm, status: 'active', partyGold: 17, participants: { [old]: { name: 'Ясень', curHp: 45 } } };
  await session(code).create(legacy);
  assert.equal((await join(old, code)).status, 'accepted');
  assert.equal((await join(player, code)).status, 'pending');
  assert.equal((await join(waiting, code)).status, 'pending');
  assert.deepEqual(await data(code), legacy);
  await session(code).update({ joinMode: 'open' });
  assert.equal((await join(player, code)).status, 'accepted');
  await admission(db, gm, { action: 'close', code });
  const saved = await data(code);
  assert.equal(saved.status, 'closed');
  assert.equal(saved.partyGold, 17);
  assert.deepEqual(saved.participants[old], legacy.participants[old]);
  assert.equal(saved.participants[waiting], undefined);
  const result = await db.doc('joinResults/' + waiting + '/codes/' + code).get();
  assert.equal(result.data().status, 'closed');
});

test('Синтетический счётчик попыток и код с ведущими нулями', async () => {
  const uid = randomUUID(), gm = randomUUID(), code = '001234';
  const now = Date.now();
  await session(code).set({ status: 'active', gmUid: gm, participants: {}, joinMode: 'open' });
  await db.doc('joinLimits/' + uid).set({ attempts: Array(5).fill(now) });
  assert.equal((await join(uid, code)).status, 'limited');
  assert.equal((await admission(db, uid, { action: 'join', code }, now + 61000)).status, 'accepted');
});
