'use strict';
const { onRequest } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { admission } = require('./service');
initializeApp();

exports.sessionAdmission = onRequest({ cors: true }, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (req.method !== 'POST' || !req.is('application/json') || !req.body) return res.sendStatus(400);
  const token = /^Bearer (\S+)$/.exec(req.get('Authorization') || '');
  if (!token) return res.sendStatus(401);
  let user;
  try {
    user = await getAuth().verifyIdToken(token[1], true);
  } catch {
    return res.sendStatus(401);
  }
  if (user.firebase.sign_in_provider === 'anonymous') return res.sendStatus(403);
  try {
    res.json(await admission(getFirestore(), user.uid, req.body));
  } catch {
    res.sendStatus(503);
  }
});
