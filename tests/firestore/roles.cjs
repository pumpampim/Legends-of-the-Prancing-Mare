'use strict';
// Exercise the rules already loaded by firebase.admission.json. Only fixture setup
// uses the privileged context. All assertions use ordinary Firestore clients.
const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, getDocFromServer, setDoc, updateDoc, deleteField } = require('firebase/firestore');

let env;
const projectId = 'demo-mare-local';
const partyA = 'sessions/010203', partyB = 'sessions/ZYX987';
const sheet = 'characters/member';
const read = async (client, path) => {
  const snapshot = await getDocFromServer(doc(client, path));
  assert.equal(snapshot.exists(), true, path);
  return snapshot.data();
};
// Network errors, missing documents and timeouts must never satisfy a denial.
const denied = promise => assert.rejects(promise, { code: 'permission-denied' });
const as = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

before(async () => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8181');
  env = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8181 } });
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, partyA), {
      gmUid: 'host', status: 'active', joinMode: 'approval', partyGold: 17,
      participants: { member: { name: 'Ива', curHp: 40 } }, kicked: { former: { name: 'Липа' } }
    });
    await setDoc(doc(db, partyB), {
      gmUid: 'other', status: 'active', partyGold: 29,
      participants: { former: { name: 'Липа' } }
    });
    await setDoc(doc(db, sheet), { name: 'Ива', sessionCode: '010203', inventory: [{ name: 'Книга', count: 2 }] });
    await setDoc(doc(db, 'joinQueues/010203'), { requests: { other: { status: 'pending' } } });
    await setDoc(doc(db, 'joinResults/other/codes/010203'), { status: 'pending' });
  });
});
after(async () => { if (env) await env.cleanup(); });

const roles = [
  // Actor, role in A, read A, read B, read linked sheet
  ['host', 'Мастер', true, false, true],
  ['member', 'Участник', true, false, true],
  ['other', 'Посторонний с заявкой', false, true, false],
  ['former', 'Исключённый', false, true, false],
  [null, 'Без авторизации', false, false, false]
];
for (const [uid, label, inA, inB, seesSheet] of roles) {
  test(label + ' · границы партий, листа и очереди', async () => {
    const client = as(uid);
    for (const [path, allowed, gold] of [[partyA, inA, 17], [partyB, inB, 29]]) {
      if (allowed) assert.equal((await read(client, path)).partyGold, gold);
      else await denied(read(client, path));
    }
    if (seesSheet) assert.equal((await read(client, sheet)).inventory[0].count, 2);
    else await denied(read(client, sheet));
    const queue = 'joinQueues/010203', ticket = 'joinResults/other/codes/010203';
    if (uid === 'host') assert.equal((await read(client, queue)).requests.other.status, 'pending');
    else await denied(read(client, queue));
    if (uid === 'other') assert.equal((await read(client, ticket)).status, 'pending');
    else await denied(read(client, ticket));
    const preset = doc(client, 'gmPresets', uid || 'guest');
    if (uid) {
      await setDoc(preset, { pets: [{ name: 'Лис' }] });
      assert.equal((await read(client, preset.path)).pets[0].name, 'Лис');
    } else await denied(setDoc(preset, { pets: [] }));
    const mode = updateDoc(doc(client, partyA), { joinMode: 'open' });
    if (uid === 'host') {
      await mode;
      assert.equal((await read(client, partyA)).joinMode, 'open');
      await updateDoc(doc(client, partyA), { joinMode: 'approval' });
    } else await denied(mode);
  });
}

test('Выход из партии отзывает доступ обеих сторон и сохраняет лист', async () => {
  const gm = as('host'), player = as('member'), second = as('other');
  const before = await read(player, sheet);
  const otherParty = await read(second, partyB);
  await updateDoc(doc(player, partyA), { 'participants.member.curHp': 38 });
  assert.equal((await read(gm, partyA)).participants.member.curHp, 38);
  assert.deepEqual(await read(gm, sheet), before);
  await updateDoc(doc(player, partyA), { 'participants.member': deleteField() });
  await denied(read(player, partyA));
  await denied(read(gm, sheet));
  await denied(updateDoc(doc(player, partyA), { 'participants.member.curHp': 39 }));
  assert.deepEqual(await read(as('member'), sheet), before);
  assert.deepEqual(await read(second, partyB), otherParty);
  assert.deepEqual((await read(gm, partyA)).participants, {});
});
