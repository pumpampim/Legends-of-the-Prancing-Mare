'use strict';
const assert = require('node:assert/strict');

module.exports = async function holidays({ gm, second, session, read }) {
    const prices = () => second.evaluate(() => {
        if (findTodayHolidays().length) throw Error('Для проверки нужен обычный личный день.');
        return ['alchemist', 'blacksmith', 'general'].map(key => computeBuyPrice(1000, 'Зелья', key));
    });
    await second.evaluate(() => {
        gameMonth = 0;
        gameDayNum = 3;
        saveLocalStorage(true);
    });
    await second.waitForSelector('#st-save-badge.st-save-saved');
    const before = await prices();
    assert.equal((await read(session)).activeHoliday, undefined);
    await gm.click('button[data-gm-tab="scene"]');
    if (!await gm.isVisible('#party-date-editor')) {
        await gm.locator('h2').filter({ hasText: 'Время суток и погода' }).click();
    }
    await gm.click('#party-date-editor summary');
    await gm.fill('#party-date-day', '3');
    await gm.selectOption('#party-date-month', '8');
    await gm.fill('#party-date-year', '202');
    await gm.click('#party-date-form button');
    await gm.waitForFunction(() => document.getElementById('gm-holiday-badge').textContent.includes('День Сказки'));
    await gm.click('#gm-holiday-badge');
    await gm.waitForSelector('#holiday-calendar:visible');
    assert.match(await gm.textContent('#holiday-today'), /Скидка 50% у алхимика/);
    await second.waitForFunction(() => document.getElementById('party-date-label').textContent === '3 Огня очага, 4Э 202');
    assert.deepEqual(await prices(), before);
    assert.equal((await read(session)).activeHoliday, undefined);
    await Promise.all([gm.reload(), second.reload()]);
    await second.waitForFunction(() => CloudSync.isDataReady() && CloudSync.getSessionData()?.status === 'active');
    await gm.waitForFunction(() => document.getElementById('gm-holiday-badge').textContent.includes('День Сказки'));
    assert.equal((await read(session)).activeHoliday, undefined);
    assert.deepEqual(await prices(), before);
    await gm.click('button[data-gm-tab="world"]');
    if (!await gm.isVisible('#holiday-manual-select')) {
        await gm.locator('h2').filter({ hasText: 'Календарь праздников' }).click();
    }
    const option = gm.locator('#holiday-manual-select option').filter({hasText:'День Сказки'});
    await gm.selectOption('#holiday-manual-select', await option.getAttribute('value'));
    await gm.click('[onclick="launchHolidayManually()"]');
    await second.waitForFunction(() => CloudSync.getSessionData()?.activeHoliday?.discountOnly === 'alchemist');
    assert.deepEqual(await prices(), [Math.round(before[0] / 2), before[1], before[2]]);
    await gm.click('[onclick="clearActiveHoliday()"]');
    await second.waitForFunction(() => CloudSync.getSessionData()?.activeHoliday === null);
    assert.deepEqual(await prices(), before);
    assert.equal((await read(session)).activeHoliday, null);
    console.log('OK calendar, reload, manual alchemist discount and stop', before);
};
