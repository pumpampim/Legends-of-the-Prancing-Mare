'use strict';

const assert = require('node:assert/strict');
const {opener, run} = require('./site.cjs');

async function scenario(browser) {
    const errors = [];
    const open = opener(browser, errors);
    const gm = await open('gm.html');
    await gm.waitForSelector('#no-session-block');
    const code = 'COOK01';
    await gm.evaluate(async code => {
        await firebase.firestore().collection('sessions').doc(code).set({
            gmUid: firebase.auth().currentUser.uid, status: 'active', participants: {},
            enemies: [], initiative: [], combatLog: [],
        });
        localStorage.setItem('ttrpg_gm_session_code', code);
    }, code);
    await gm.reload();
    await gm.waitForSelector('#session-block');

    async function join(name) {
        const page = await open('index.html');
        await page.waitForFunction(() => CloudSync.isDataReady());
        await page.evaluate(name => {
            document.getElementById('char-name').value = name;
            finishCreation();
            for (const {name, qty} of window.recipes[0].ingredients) addToInventory(name, name, qty, 0.1, 'Еда (сырое)', '');
            saveLocalStorage(true);
        }, name);
        await page.waitForSelector('#st-save-badge.st-save-saved');
        await page.evaluate(code => {
            document.getElementById('session-code-input').value = code;
            joinSession();
        }, code);
        await page.waitForFunction(() => CloudSync.getSessionData()?.status === 'active');
        const uid = await page.evaluate(() => firebase.auth().currentUser.uid);
        return {page, uid};
    }

    const first = await join('Бьорн');
    const second = await join('Лидия');
    const sheet = uid => gm.evaluate(async uid =>
        (await firebase.firestore().collection('characters').doc(uid).get({source:'server'})).data(), uid);
    const deadline = Date.now() + 20000;
    while ((await sheet(first.uid)).sessionCode !== code) {
        assert.ok(Date.now() < deadline, 'Лист героя привязан к сессии');
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    const before = await sheet(first.uid);
    const otherBefore = await sheet(second.uid);
    const recipe = await gm.evaluate(() => window.recipes[0]);
    await gm.evaluate(() => openGmTab('rewards'));
    await gm.getByRole('button', {name:'Обучить кулинарному рецепту'}).click();
    const playerSelect = gm.locator('#cook-teach-player');
    await playerSelect.selectOption(first.uid);
    await gm.locator('#cook-teach-search').fill(recipe.name);
    await gm.locator('#cook-teach-recipe').selectOption(recipe.name);
    const teach = async expected => {
        await gm.locator('#cook-teach-submit').click();
        await gm.waitForFunction(expected => document.querySelector('#cook-teach-result').textContent.includes(expected), expected);
    };
    await teach('рецепт сохранён');
    const learned = first.page.locator('#kitchen-known-recipes .party-row').filter({hasText: recipe.name});
    await first.page.waitForFunction(() => document.getElementById('kitchen-known-recipes').textContent.includes('Получен от мастера'));
    assert.equal(await learned.count(), 1);
    const after = await sheet(first.uid);
    for (const key of ['knownCookRecipes','inventory','skillProgress','powersUsedToday','characterLevel','gold']) {
        assert.deepEqual(after[key], before[key], key);
    }
    await first.page.reload();
    await first.page.waitForFunction(() => CloudSync.isDataReady() &&
        document.getElementById('kitchen-known-recipes').textContent.includes('Получен от мастера'));
    await first.page.evaluate(() => {
        document.querySelector('.tab-link[onclick*="\'tab7\'"]').click();
        toggleProfession('cooking');
        document.getElementById('kitchen-recipes-box').open = true;
    });
    await learned.getByRole('button', {name:'В котёл'}).click();
    assert.deepEqual(await first.page.evaluate(() => potSelections), Object.fromEntries(recipe.ingredients.map(i => [i.name,i.qty])));

    // Удачная вариация из старого листа должна пережить повторную выдачу.
    const variant = {ingredients: [{name:'Морковь', qty: 1}], effect: recipe.effect};
    await first.page.evaluate(([name, variant]) => {
        knownCookRecipes[name] = variant;
        renderKnownRecipes();
        saveLocalStorage(true);
    }, [recipe.name, variant]);
    await first.page.waitForFunction(name => document.getElementById('kitchen-known-recipes').textContent.includes(name), recipe.name);
    await first.page.waitForSelector('#st-save-badge.st-save-saved');
    await teach('уже получен');
    const repeated = await sheet(first.uid);
    assert.deepEqual(repeated.taughtCookRecipes, [recipe.name]);
    assert.deepEqual(repeated.knownCookRecipes[recipe.name], variant);
    assert.equal(await learned.count(), 1);
    assert.match(await learned.textContent(), /Морковь ×1/);
    const otherAfter = await sheet(second.uid);
    assert.deepEqual(otherAfter.taughtCookRecipes, otherBefore.taughtCookRecipes);
    assert.deepEqual(otherAfter.knownCookRecipes, otherBefore.knownCookRecipes);
    assert.doesNotMatch(await second.page.locator('#kitchen-known-recipes').textContent(), /Получен от мастера/);
    // Actual cooking and eating, not just knowledge. Master reads the committed
    // effect, and a fresh player tab sees exactly the same remaining duration.
    await first.page.evaluate(name => {
        const rec = window.recipes.find(r=>r.name===name);
        potSelections = Object.fromEntries(rec.ingredients.map(i=>[i.name,i.qty]));
        cookFood();
        const dish = playerInventory.find(i=>i.name===name);
        if (!dish) throw new Error('Recipe did not cook');
        eatAnyFood(dish.itemId);
        saveLocalStorage(true);
    }, recipe.name);
    await first.page.waitForSelector('#st-save-badge.st-save-saved');
    const meal = await sheet(first.uid);
    assert.ok(meal.activeTimedEffects.some(e=>e.fromFood && e.name===recipe.name && e.hp===24 && e.turnsRemaining===75));
    assert.ok(!meal.inventory.some(i=>i.name===recipe.name));
    await first.page.reload();
    await first.page.waitForFunction(name=>CloudSync.isDataReady() && activeTimedEffects.some(e=>e.fromFood && e.name===name && e.hp===24 && e.turnsRemaining===75), recipe.name);
    assert.deepEqual(errors, []);
    console.log('OK cooking recipe recipient, reload, pot, repeat, preserved variation and consumed dish effect');
}

run(scenario).catch(error => { console.error(error); process.exitCode = 1; });
