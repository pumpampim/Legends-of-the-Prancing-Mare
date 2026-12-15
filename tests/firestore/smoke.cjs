const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { collection, addDoc, doc, setDoc, getDoc, updateDoc, serverTimestamp } = require('firebase/firestore');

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

test('Два владельца сохраняют отдельные листы при смене сессии', async () => {
  const sheets = ['first', 'second'].map(uid =>
    doc(env.authenticatedContext(uid).firestore(), 'characters', uid));
  await Promise.all(sheets.map((sheet, i) =>
    setDoc(sheet, { name: ['Липа', 'Сосна'][i], sessionCode: '010101' })));
  await updateDoc(sheets[0], { sessionCode: '020202' });
  assert.deepEqual((await getDoc(sheets[0])).data(), { name: 'Липа', sessionCode: '020202' });
  assert.deepEqual((await getDoc(sheets[1])).data(), { name: 'Сосна', sessionCode: '010101' });
});

test('Закрытие одной партии сохраняет состояние другой у второго мастера', async () => {
  const sessions = ['010101', '020202'].map(code =>
    doc(env.authenticatedContext('gm-' + code).firestore(), 'sessions', code));
  await Promise.all(sessions.map((session, i) => setDoc(session, {
    gmUid: 'gm-' + session.id, status: 'active', createdAt: serverTimestamp(),
    participants: {}, enemies: [], initiative: [], combatLog: [], partyGold: i + 1
  })));
  const before = (await getDoc(sessions[1])).data();
  await updateDoc(sessions[0], { status: 'closed', closedAt: serverTimestamp() });
  assert.equal((await getDoc(sessions[0])).data().status, 'closed');
  assert.deepEqual((await getDoc(sessions[1])).data(), before);
});

test('Мастер сохраняет пресеты питомцев без замены подземелий', async () => {
  const presets = doc(env.authenticatedContext('keeper').firestore(), 'gmPresets', 'keeper');
  await setDoc(presets, { dungeons: [{ id: 'cave' }] });
  await setDoc(presets, { pets: [{ id: 'fox' }] }, { merge: true });
  assert.deepEqual((await getDoc(presets)).data(), {
    dungeons: [{ id: 'cave' }], pets: [{ id: 'fox' }]
  });
});

test('Игрок отправляет синтетическое сообщение об ошибке', async () => {
  const db = env.authenticatedContext('reporter').firestore();
  const entry = await addDoc(collection(db, 'errors'), {
    uid: 'reporter', kind: 'manual', msg: 'demo', page: 'index.html', ts: serverTimestamp()
  });
  assert.equal(entry.parent.id, 'errors');
});

const roles = [
  ['Мастер', 'party-gm'],
  ['Участник', 'party-member'],
  ['Посторонний', 'party-other'],
  ['Исключённый', 'party-former']
];

for (const [role, uid] of roles) {
  test(role + ' сохраняет собственный лист и личные шаблоны', async () => {
    const gm = env.authenticatedContext('party-gm').firestore();
    const session = doc(gm, 'sessions', '030303');
    await setDoc(session, {
      gmUid: 'party-gm', status: 'active', createdAt: serverTimestamp(),
      participants: { 'party-member': { name: 'Ива' } },
      kicked: { 'party-former': { name: 'Сосна' } },
      enemies: [], initiative: [], combatLog: [], partyGold: 0
    });
    const db = env.authenticatedContext(uid).firestore();
    const sheet = doc(db, 'characters', uid);
    const presets = doc(db, 'gmPresets', uid);
    await setDoc(sheet, { name: 'Липа' });
    await updateDoc(sheet, { name: 'Ясень' });
    assert.equal((await getDoc(sheet)).data().name, 'Ясень');
    const pets = [{ id: 'hare' }];
    await setDoc(presets, { pets });
    assert.deepEqual((await getDoc(presets)).data().pets, pets);
  });
}
