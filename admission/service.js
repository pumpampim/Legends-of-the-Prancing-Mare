'use strict';
const { randomInt, randomUUID } = require('node:crypto');
const { FieldValue } = require('firebase-admin/firestore');

const unavailable = { status: 'unavailable' };
const validCode = code => typeof code === 'string' && /^(?:[0-9]{6}|[A-HJ-NP-Z2-9]{6})$/.test(code);
const modeOf = d => d.joinMode === 'open' ? 'open' : 'approval';
const own = (map, key) => Object.hasOwn(map || {}, key);

// Charge attempts in a separate transaction, including misses and concurrent requests.
// A retry of the session transaction never charges the account a second time.
async function charge(db, uid, now) {
  const ref = db.collection('joinLimits').doc(uid);
  return db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data() || {};
    const attempts = (data.attempts || []).filter(t => t > now - 86400000);
    if (attempts.length >= 30 || attempts.filter(t => t > now - 60000).length >= 5) return false;
    tx.set(ref, { attempts: [...attempts, now] });
    return true;
  });
}

async function createSession(db, uid, mode, requestId) {
  const receipt = db.collection('joinCreates').doc(uid);
  for (let i = 0; i < 10; i++) {
    const code = String(randomInt(1000000)).padStart(6, '0');
    const session = db.collection('sessions').doc(code);
    const queue = db.collection('joinQueues').doc(code);
    const created = await db.runTransaction(async tx => {
      const prior = (await tx.get(receipt)).data();
      if (prior?.requestId === requestId) return prior.code;
      // Keep a reservation after archive cleanup, so old tickets never apply to a new party.
      if ((await tx.get(session)).exists || (await tx.get(queue)).exists) return false;
      tx.create(session, {
        gmUid: uid, status: 'active', joinMode: mode, createdAt: FieldValue.serverTimestamp(),
        participants: {}, enemies: [], initiative: [], combatLog: []
      });
      tx.create(queue, { requests: {} });
      tx.set(receipt, { requestId, code });
      return code;
    });
    if (created) return { status: 'created', code: created };
  }
  return unavailable;
}

async function admission(db, uid, input, now = Date.now()) {
  const { action, code, target, requestId } = input;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return unavailable;
  if (action === 'create' || action === 'join') {
    if (!(await charge(db, uid, now))) return { status: 'limited' };
  }
  if (action === 'create') {
    if (typeof requestId !== 'string' || !/^[0-9a-f-]{36}$/.test(requestId)) return unavailable;
    return createSession(db, uid, modeOf(input), requestId);
  }
  if (!validCode(code)) return unavailable;
  const session = db.collection('sessions').doc(code);
  const queue = db.collection('joinQueues').doc(code);
  const result = id => db.collection('joinResults').doc(id).collection('codes').doc(code);
  return db.runTransaction(async tx => {
    // Read both documents when starting the transaction. A second BatchGet
    // after contention can replay a transaction ID already closed by Firestore.
    const [sessionDoc, queueDoc] = await tx.getAll(session, queue);
    const data = sessionDoc.data();
    if (!data || data.status !== 'active') return unavailable;
    const owner = uid === data.gmUid;
    if (action !== 'join' && !owner) return unavailable;
    const requests = queueDoc.data()?.requests || {};
    function finish(id, status, entry) {
      tx.set(result(id), { status, requestId: entry.requestId });
      if (status === 'accepted') {
        const removeRequest = own(requests, id);
        delete requests[id];
        if (removeRequest || !queueDoc.exists) tx.set(queue, { requests });
        tx.update(session, { ['participants.' + id]: { name: entry.name } });
      } else {
        requests[id] = { ...entry, status };
        tx.set(queue, { requests });
      }
      return { status, requestId: entry.requestId };
    }
    if (action === 'close') {
      for (const [id, entry] of Object.entries(requests)) {
        if (entry.status === 'pending') tx.set(result(id), { status: 'closed', requestId: entry.requestId });
      }
      tx.set(queue, { requests: {} });
      tx.update(session, { status: 'closed', closedAt: FieldValue.serverTimestamp(), currentDungeon: null });
      return { status: 'closed' };
    }
    if (action === 'join') {
      if (own(data.kicked, uid)) return { status: 'kicked' };
      if (own(data.participants, uid)) return { status: 'accepted' };
      const prior = own(requests, uid) && requests[uid];
      if (prior && (prior.status === 'rejected' || modeOf(data) === 'approval')) {
        return { status: prior.status, requestId: prior.requestId };
      }
      const entry = prior || {
        name: String(input.name || '').trim().slice(0, 60) || 'Без имени',
        requestId: randomUUID(), at: now
      };
      if (modeOf(data) === 'open' || owner) return finish(uid, 'accepted', entry);
      if (Object.keys(requests).length >= 100) return { status: 'full' };
      return finish(uid, 'pending', entry);
    }
    if (!['accept', 'reject', 'reset'].includes(action) || typeof target !== 'string' ||
        !own(requests, target) || own(data.kicked, target) || own(data.participants, target)) return unavailable;
    const entry = requests[target];
    if (entry.requestId !== requestId) return unavailable;
    if (action === 'reset' && entry.status === 'rejected') {
      delete requests[target];
      tx.set(queue, { requests });
      tx.set(result(target), { requestId, status: 'reset' });
      return { status: 'reset' };
    }
    if (entry.status !== 'pending' || action === 'reset') return unavailable;
    return finish(target, action === 'accept' ? 'accepted' : 'rejected', entry);
  });
}
module.exports = { admission };
