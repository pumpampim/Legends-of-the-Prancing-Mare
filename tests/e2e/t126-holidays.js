const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
    const { gm, code, H } = await S.setupSession();
    const session = () => H.store['sessions/' + code].doc;
    const badge = gm.locator('#gm-holiday-badge');
    const goToDate = async (date, month) => {
        await gm.click('button[data-gm-tab="scene"]');
        if (!await gm.isVisible('#party-date-editor')) {
            await gm.locator('h2').filter({ hasText: 'Время суток и погода' }).click();
        }
        if (!await gm.isVisible('#party-date-day')) await gm.click('#party-date-editor summary');
        await gm.fill('#party-date-day', String(date));
        await gm.selectOption('#party-date-month', String(month));
        await gm.fill('#party-date-year', '201');
        await gm.click('#party-date-form button');
        await gm.waitForFunction(([date, month]) =>
            document.getElementById('gm-party-date').textContent === date + ' ' + GameClock.months[month] + ', 4Э 201',
            [date, month]);
    };
    try {
        assert.equal(await badge.isVisible(), false);
        assert.equal(await gm.locator('#holiday-months details').count(), 12);
        await goToDate(30, 11);
        assert.match(await gm.textContent('#holiday-next'), /1 Утренней звезды, 4Э 202.*Новой жизни.*Клаваикуса/);
        await goToDate(1, 0);
        assert.match(await badge.textContent(), /Праздник Новой жизни.*Призыв Клаваикуса Вайла/);
        assert.match(await gm.textContent('#holiday-next'), /2 Утренней звезды/);
        await goToDate(16, 0);
        assert.equal((await badge.textContent()).match(/День Огней/g).length, 1);
        await badge.click();
        await gm.waitForSelector('#holiday-calendar:visible');
        const month = gm.locator('#holiday-months details').first();
        const text = await month.innerText();
        const descriptions = await gm.evaluate(() =>
            holidaysData.filter(h => h.month === 0 && h.day === 16).map(h => h.desc));
        assert.equal(new Set(descriptions).size, 2);
        for (const desc of descriptions) assert.ok(text.includes(desc));
        await goToDate(3, 8);
        await badge.click();
        await gm.waitForSelector('#holiday-months details:nth-child(9)[open] p:visible');
        assert.match(await gm.textContent('#holiday-today'), /День Сказки.*Скидка 50% у алхимика/);
        assert.equal(session().activeHoliday, undefined);
        await goToDate(4, 8);
        assert.equal(await badge.isVisible(), false);
        assert.equal(session().activeHoliday, undefined);
        assert.deepEqual(H.issues, []);
        console.log('Календарь, две даты января, переход года и справочник праздников проверены');
    } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
