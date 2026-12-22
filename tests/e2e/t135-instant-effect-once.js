const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const sheet = () => H.store['characters/p1'].doc;
    const player = () => H.store['sessions/' + code].doc.participants.p1;
    const hp = () => Number(sheet().vitals[0]);
    try {
        await pc.evaluate(() => {
            finishCreation(); updateAll();
            document.getElementById('cur-hp').value = 10;
            document.getElementById('cur-mp').value = 10;
            saveLocalStorage(true);
        });
        await S.until('исходные ХП', () => hp() === 10 && player().curHp === 10);
        // Старый обработчик несколько раз получает тот же снимок, пока запись
        // arrayRemove задержана. Новый обработчик не зависит от очистки вне транзакции.
        await pc.evaluate(() => {
            const proto = Object.getPrototypeOf(firebase.firestore().doc('sessions/test'));
            const orig = proto.update;
            proto.update = function (patch, ...args) {
                if (Object.keys(patch).some(k => k.endsWith('.pendingStatusEffects')))
                    return new Promise(resolve => setTimeout(resolve, 2000)).then(() => orig.call(this, patch, ...args));
                return orig.call(this, patch, ...args);
            };
        });
        const effect = { id: 'heal-once', instant: true, hp: 20, effectName: 'Исцеляющие руки' };
        async function send(e) {
            await gm.evaluate(([code, e]) => firebase.firestore().doc('sessions/' + code).update({
                'participants.p1.pendingStatusEffects': firebase.firestore.FieldValue.arrayUnion(e)
            }), [code, e]);
        }
        await send(effect);
        for (let i = 0; i < 5; i++) {
            await gm.evaluate(([code, n]) => firebase.firestore().doc('sessions/' + code).update({partyGold: n}), [code, i]);
            await S.wait(175);
        }
        await S.until('очередь очищена', () => !(player().pendingStatusEffects || []).length);
        await S.wait(1500);
        assert.equal(hp(), 30, 'один эффект +20 при повторных снимках');
        await S.until('ХП мастера и листа', () => player().curHp === 30);
        assert.equal(await pc.inputValue('#cur-hp'), '30');

        // Повторная доставка ID после очистки и новое лечение с тем же описанием.
        await send(effect);
        await send({ ...effect, id: 'heal-new', hp: 15, mp: 10 });
        await S.until('новое лечение', () => hp() === 45 && !(player().pendingStatusEffects || []).length);
        assert.equal(Number(sheet().vitals[1]), 20);
        assert.equal(player().curHp, 45);
        assert.equal(player().curMp, 20);
        await pc.reload();
        await pc.waitForFunction(() => CloudSync.isDataReady() && document.getElementById('cur-hp').value === '45');
        assert.equal(await pc.inputValue('#cur-mp'), '20');
        // Частое законное лечение не должно включить предохранитель
        // против перекидывания устаревшего листа между устройствами.
        for (let i = 1; i <= 10; i++) {
            await send({ ...effect, id: 'small-' + i, hp: 1 });
            await S.until('малое лечение ' + i, () => hp() === 45 + i && !(player().pendingStatusEffects || []).length);
        }
        await pc.waitForFunction(() => document.getElementById('cur-hp').value === '55');
        assert.equal(await pc.locator('#stale-sheet-banner').count(), 0);
        await pc.evaluate(path => {
            const call = window.__fsCall;
            window.__fsCall = async (op, args) => {
                const write = op === 'update' ? args :
                    op === 'commit' ? args.ops.find(([, entry]) => entry.path === path && entry.data?.['participants.p1.name'])?.[1] : null;
                if (!window.finishHeldVitals && write?.path === path && write.data['participants.p1.curHp'] === 55) {
                    await new Promise(resolve => { window.finishHeldVitals = resolve; });
                    const result = await call(op, args);
                    window.heldVitalsFinished = true;
                    return result;
                }
                return call(op, args);
            };
            document.getElementById('char-notes').value = 'После частого лечения';
            saveLocalStorage(true);
        }, 'sessions/' + code);
        await S.until('лист не заблокирован', () => sheet().notes === 'После частого лечения');
        await pc.waitForFunction(() => typeof window.finishHeldVitals === 'function');
        await send({ ...effect, id: 'heal-before-vitals-mirror', hp: 5 });
        await S.until('лечение записано до отложенной сводки', () => hp() === 60 && player().curHp === 60);
        await pc.evaluate(() => window.finishHeldVitals());
        await pc.waitForFunction(() => window.heldVitalsFinished);
        assert.equal(hp(), 60);
        assert.equal(player().curHp, 60, 'отложенная сводка не отменяет лечение в отряде');
        console.log('OK: один эффект, повторные снимки и ID, новая доза, ХП/МП, перезагрузка, частое лечение');
    } finally { await H.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
