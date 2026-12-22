const assert = require('node:assert/strict');
const S = require('./setup');
const weaponSlow = require('../weapon-slow.cjs');

(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    try {
        await weaponSlow({
            gm, pc, session: 'sessions/' + code,
            read: path => H.store[path].doc,
            ready: page => page.waitForFunction(() => CloudSync.isDataReady() && CloudSync.getSessionData()?.status === 'active')
        });
        assert.deepEqual(H.issues, []);
    } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
