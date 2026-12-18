const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const S = require('./setup');

async function exported(page, exportFn) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(exportFn)]);
    return fs.readFile(await download.path(), 'utf8');
}
async function sizeFits(locator, width) {
    const [scroll, client] = await locator.evaluate(el => [el.scrollWidth, el.clientWidth]);
    assert.ok(client > 0 && scroll <= client + 1, width + ' px ' + scroll + '/' + client);
}
(async () => {
    const { gm, players: [pc, other], code, H } = await S.setupSession({
        screen: { touch: true, viewport: { width: 320, height: 900 } },
        players: ['Ада', 'Бьорн'].map((name, i) => ({ name, uid: 'p' + i, race: 'nord', sign: 'warrior', stats: {} }))
    });
    try {
        await pc.evaluate(() => {
            finishCreation();
            activeTimedEffects.push({ id: 'history-effect', name: 'Пробный эффект', turnsRemaining: 3, mp: 2 });
            updateAll();
            saveLocalStorage(true);
        });
        await S.until('эффект на листе', () => H.store['characters/p0'].doc.activeTimedEffects.some(e => e.id === 'history-effect'));
        await pc.waitForSelector('#st-save-badge.st-save-saved', { state: 'attached' });
        await pc.evaluate(() => {
            for (let i = 0; i < 32; i++) SheetInsight.record('Старая строка ' + i);
        });
        await other.evaluate(() => SheetInsight.record('История Бьорна'));
        const snapshot = () => pc.evaluate(() => ({
            vitals: ['cur-hp','max-hp','cur-mp','max-mp'].map(id => document.getElementById(id).value),
            effects: activeTimedEffects, summary: document.getElementById('stat-reasons').textContent
        }));
        const before = await snapshot();
        const playerExport = JSON.parse(await exported(pc, () => exportCharacterToFile()));
        assert.equal(await pc.textContent('#sheet-history-count'), '(30)');
        assert.equal(await pc.locator('#sheet-recent').evaluate(e => e.open), false);
        const summary = pc.locator('#sheet-history > summary');
        await summary.press('Enter');
        await pc.locator('#sheet-recent > summary').press('Enter');
        await sizeFits(pc.locator('#sheet-history'), 320);
        await pc.locator('#sheet-history-clear').press('Enter');
        assert.equal(await pc.textContent('#sheet-history-count'), '(0)');
        assert.equal(await pc.locator('#reasons li').count(), 0);
        assert.deepEqual(await snapshot(), before);
        const afterExport = JSON.parse(await exported(pc, () => exportCharacterToFile()));
        assert.deepEqual(afterExport.character.activeTimedEffects, playerExport.character.activeTimedEffects);
        assert.deepEqual(afterExport.character.vitals, playerExport.character.vitals);
        assert.doesNotMatch(JSON.stringify(afterExport), /Старая строка/);

        // Первая запись после очистки использует прежний подтверждённый снимок.
        const data = H.store['characters/p0'].doc;
        await pc.evaluate(data => SheetInsight.confirmed(data, 'p0'), { ...data, gold: (data.gold || 0) + 1 });
        assert.match(await pc.textContent('#reasons'), /Золото .* → /);
        await pc.locator('#sheet-history-clear').press('Enter');
        await pc.reload();
        await pc.waitForFunction(() => CloudSync.isDataReady());
        assert.equal(await pc.textContent('#sheet-history-count'), '(0)');
        assert.equal(await pc.locator('#sheet-recent').evaluate(e => e.open), false);
        assert.match(await other.textContent('#reasons'), /История Бьорна/);
        await pc.setViewportSize({ width: 390, height: 900 });
        await summary.tap();
        await pc.locator('#sheet-recent > summary').tap();
        await sizeFits(pc.locator('#sheet-history'), 390);

        const post = (ts, text) => gm.evaluate(([code, ts, text]) =>
            firebase.firestore().collection('sessions').doc(code).update({
                combatLog: firebase.firestore.FieldValue.arrayUnion({ ts, author: 'Мастер', text })
            }), [code, ts, text]);
        await post(50, 'Старый общий бой');
        await gm.waitForFunction(() => document.getElementById('gm-now-log').textContent.includes('Старый общий бой'));
        assert.equal(await gm.locator('#gm-recent-events').evaluate(e => e.open), false);
        const journal = () => exported(gm, () => exportCombatLogToFile());
        const original = await journal();
        assert.match(original, /Старый общий бой/);
        const deskSummary = gm.locator('#gm-recent-events > summary');
        await deskSummary.press('Enter');
        await sizeFits(gm.locator('#gm-recent-events'), 320);
        const shared = structuredClone(H.store['sessions/' + code].doc.combatLog);
        await gm.locator('#gm-clear-view').press('Enter');
        assert.equal(await gm.textContent('#gm-recent-count'), '(0)');
        assert.deepEqual(H.store['sessions/' + code].doc.combatLog, shared);
        assert.equal(await journal(), original);
        await gm.reload();
        await gm.waitForSelector('#gm-now:visible');
        assert.equal(await gm.locator('#gm-recent-events').evaluate(e => e.open), false);
        assert.equal(await gm.textContent('#gm-recent-count'), '(0)');
        await post(49, 'Новый общий бой');
        await gm.waitForFunction(() => document.getElementById('gm-now-log').textContent.includes('Новый общий бой'));
        assert.doesNotMatch(await gm.textContent('#gm-now-log'), /Старый общий бой/);
        await gm.setViewportSize({ width: 390, height: 900 });
        await deskSummary.tap();
        await sizeFits(gm.locator('#gm-recent-events'), 390);
        assert.match(await journal(), /Старый общий бой[\s\S]*Новый общий бой/);
        assert.equal(await gm.getByRole('button', { name: 'Очистить журнал всей сессии', includeHidden: true }).count(), 1);
        assert.deepEqual(H.issues, []);
        console.log('Локальная очистка, перезагрузка, экспорт, два игрока и экраны 320/390 px проверены');
    } finally { await H.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
