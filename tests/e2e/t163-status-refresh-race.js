const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const sheetPath = 'characters/p1', sessionPath = 'sessions/' + code;
    const sheet = () => H.store[sheetPath].doc;
    const session = () => H.store[sessionPath].doc;
    const effect = { id: 'slow-first', effectName: 'Замедление', name: 'Мастер', speed: -10, turnsRemaining: 3, fromGm: true };
    const turns = () => sheet().activeTimedEffects.find(e => e.effectName === effect.effectName)?.turnsRemaining;
    const deliver = async e => {
        await gm.evaluate(([path, e]) => firebase.firestore().doc(path).update({
            'participants.p1.pendingStatusEffects': firebase.firestore.FieldValue.arrayUnion(e)
        }), [sessionPath, e]);
        await S.until('квитанция ' + e.id, () => session().participants.p1.instantEffectReceipts?.includes(e.id));
    };
    let release;
    try {
        await pc.evaluate(() => { finishCreation(); updateAll(); saveLocalStorage(true); });
        await deliver(effect);
        assert.equal(turns(), 3);
        const old = await H.openPage('index.html', { uid: 'p1', displayName: 'Бьорн' }, { tag: 'старая вкладка' });
        await old.evaluate(code => {
            if (CloudSync.getSessionData()?.status === 'active') return;
            document.getElementById('session-code-input').value = code;
            joinSession();
        }, code);
        await old.waitForFunction(() => CloudSync.getSessionData()?.status === 'active' &&
            activeTimedEffects.some(e => e.effectName === 'Замедление' && e.turnsRemaining === 3));
        await old.waitForFunction(() => document.getElementById('st-save-badge')?.classList.contains('st-save-saved'));
        await old.evaluate(() => {
            const notify = window.__fsNotify;
            window.__fsNotify = (id, doc) => {
                if (doc?.activeTimedEffects) return; // задержать свой документ, пропустив снимки сессии
                return notify(id, doc);
            };
        });
        release = H.holdReads(old, sheetPath);
        const tick = await gm.evaluate(() => gmAdvanceTurn('turn'));
        assert.equal(tick.skipped, false);
        await old.waitForFunction(n => gameTurn === n &&
            activeTimedEffects.some(e => e.effectName === 'Замедление' && e.turnsRemaining === 2), tick.turn);
        await old.waitForFunction(() => document.getElementById('st-save-badge')?.classList.contains('st-save-saving'));
        await S.until('ход сохранён другой вкладкой', () => turns() === 2);

        await deliver({ ...effect, id: 'slow-refreshed' });
        assert.equal(turns(), 3);
        release();
        release = null;
        await old.waitForFunction(() => document.getElementById('st-save-badge')?.classList.contains('st-save-saved'));
        assert.equal(turns(), 3, 'Запоздалая запись длительности не должна затереть новую выдачу статуса');
        await old.reload();
        await old.waitForFunction(() => CloudSync.isDataReady() &&
            activeTimedEffects.some(e => e.effectName === 'Замедление' && e.turnsRemaining === 3));
        assert.deepEqual(H.issues, []);
        console.log('OK: fresh status survives a delayed character save from the previous effect');
    } finally { release?.(); await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
