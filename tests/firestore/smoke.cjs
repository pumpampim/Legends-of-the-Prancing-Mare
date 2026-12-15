const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, serverTimestamp } = require('firebase/firestore');

let env;
before(async () => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8180');
  env = await initializeTestEnvironment({
    projectId: 'demo-mare-local',
    firestore: {
      host: '127.0.0.1', port: 8180,
      rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8')
    }
  });
});
after(async () => { if (env) await env.cleanup(); });

test('Игрок сохраняет и перечитывает свой лист', async () => {
  const db = env.authenticatedContext('player-test').firestore();
  const sheet = doc(db, 'characters', 'player-test');
  await setDoc(sheet, { name: 'Ива' });
  await updateDoc(sheet, { name: 'Ольха' });
  assert.equal((await getDoc(sheet)).data().name, 'Ольха');
});

test('Мастер создаёт сессию и закрывает её с сохранением сундука', async () => {
  const db = env.authenticatedContext('gm-test').firestore();
  const session = doc(db, 'sessions', '012345');
  await setDoc(session, {
    gmUid: 'gm-test', status: 'active', createdAt: serverTimestamp(),
    participants: {}, enemies: [], initiative: [], combatLog: [], partyGold: 12
  });
  assert.equal((await getDoc(session)).data().status, 'active');
  await updateDoc(session, { status: 'closed' });
  const saved = (await getDoc(session)).data();
  assert.equal(saved.status, 'closed');
  assert.equal(saved.partyGold, 12);
});
