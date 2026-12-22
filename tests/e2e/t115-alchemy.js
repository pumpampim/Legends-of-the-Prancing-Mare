const assert = require('node:assert/strict');
const H = require('./lib');
const { until } = require('./setup');

(async () => {
  await H.launch();
  try {
    const p = await H.openPage('index.html', { uid: 'alch', email: 'alch@x', displayName: 'Алхимик' });
    p.setDefaultTimeout(15000);
    const trio = ['Белянка', 'Вересковое сердце', 'Ветка чертополоха'];
    const [a, b, c] = trio;
    const fish = 'Абесинский окунь', horns = 'Маленькие рога';
    const key = trio.slice().sort().join('|');
    const doc = () => H.store['characters/alch'].doc;
    const preview = p.locator('#alch-brew-preview'), result = p.locator('#alch-brew-result');
    const mode = p.locator('#alch-brew-mode'), brew = p.locator('button[onclick="brewPotion()"]');
    const open = async () => {
      await p.waitForFunction(() => CloudSync.isDataReady());
      await p.evaluate(() => {
        dismissOnboarding();
        document.querySelector(".tab-link[onclick*='tab7']").click();
      });
      await p.locator('[onclick="toggleProfession(\'alchemy\')"]').click();
      await brew.waitFor();
    };
    const choose = async (...names) => {
      for (let i = 0; i < 3; i++) await p.selectOption('#alch-ing-' + i, names[i] || '');
    };
    const unknown = async () => {
      assert.equal(await preview.innerText(), 'Результат станет известен после варки');
      assert.equal(await result.textContent(), '');
      assert.equal(await mode.isEnabled(), true);
      assert.equal(await brew.isEnabled(), true);
      assert.equal(await brew.textContent(), 'Сварить');
    };
    const state = () => p.evaluate(() => ({
      items: playerInventory.map(i => [i.itemId, i.count]), props: knownIngredientProps,
      recipes: knownBrewRecipes, skill: getAlchemySkillValue(), progress: skillProgress, level: levelUpProgress
    }));
    const saved = () => p.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
    await p.evaluate(() => {
      // У подготовленного алхимика есть имя. Отложенное окно знакомства
      // проверяет именно имя, поэтому не оставляем значение нового листа.
      document.getElementById('char-name').value = 'Алхимик';
      dismissOnboarding();
      finishCreation();
    });
    await until('создание персонажа', () => H.store['characters/alch']?.doc.creationState?.done);
    await saved();
    await p.evaluate(names => {
      for (const n of names) addToInventory(n, n, 8, 0.1, 'Ингредиенты для алхимии');
      renderAlchIngredientSelects();
      saveLocalStorage(true);
    }, [...trio, fish, horns, 'Лаванда']);
    await saved();
    await open();
    await choose(a, b, c);
    await unknown();
    await mode.selectOption('poison');
    await unknown();
    await brew.click();
    assert.match(await result.innerText(), /Получилось.*Зелье/);
    await saved();
    await p.locator('#alch-recipes-box summary').first().click();
    await p.selectOption('#alch-recipe-group', 'list');
    const star = p.locator('#alch-known-recipes [aria-pressed]').first();
    await star.click();
    await until('избранное в сохранении', () => doc().knownBrewRecipes[key]?.favorite);
    await p.reload();
    await open();
    const before = await state();
    assert.equal(before.recipes[key].favorite, true);
    assert.deepEqual(before.recipes[key].ingredients, trio);
    assert.ok(before.props[a].some(Boolean));
    await choose(b, a, c);
    assert.match(await preview.innerText(), /Восстановление магии/);
    assert.equal(await mode.isDisabled(), true);
    await choose(a, c, b);
    await unknown();
    await choose(b, c, a);
    await unknown();
    await brew.click();
    assert.match(await result.innerText(), /первых двух.*общих свойств/);
    await saved();
    const expected = structuredClone(before);
    for (const item of expected.items) if (trio.includes(item[0])) item[1]--;
    assert.deepEqual(await state(), expected);
    await p.reload();
    await open();
    assert.deepEqual(await state(), expected);
    await p.locator('#alch-recipes-box summary').first().click();
    await p.selectOption('#alch-recipe-group', 'list');
    assert.equal(await star.getAttribute('aria-pressed'), 'true');
    await p.locator('#alch-known-recipes button[onclick^="loadBrewRecipe"]').click();
    assert.match(await preview.innerText(), /Восстановление магии/);
    await brew.click();
    await saved();
    assert.equal(doc().knownBrewRecipes[key].favorite, true);
    console.log('OK раскладка, избранное, расход и знания после перезагрузки');

    // Даже пустых записей об изучении ингредиентов не появляется.
    await choose('Лаванда', fish);
    await unknown();
    const untouched = await state();
    await brew.click();
    assert.match(await result.innerText(), /первых двух.*общих свойств/);
    await saved();
    for (const item of untouched.items) if (['Лаванда', fish].includes(item[0])) item[1]--;
    assert.deepEqual(await state(), untouched);
    assert.deepEqual(doc().knownIngredientProps, untouched.props);
    await choose(fish, horns);
    await unknown();
    await mode.selectOption('poison');
    await brew.click();
    assert.match(await result.innerText(), /Получилось.*Яд/);
    assert.equal(await mode.isEnabled(), true);
    await mode.selectOption('potion');
    await brew.click();
    assert.match(await result.innerText(), /Получилось.*Зелье/);
    await choose(fish, a);
    await unknown();
    await mode.selectOption('potion');
    await unknown();
    await brew.click();
    assert.match(await result.innerText(), /Получилось.*Яд/);
    await saved();
    console.log('OK выбор типа и однозначные результаты');

    const queue = p.locator('button[onclick="queueBrew()"]');
    const evening = await state();
    const counts = names => p.evaluate(ns => ns.map(n => countInInventory(n)), names);
    const stock = await counts(trio);
    const products = () => p.evaluate(() => playerInventory.filter(i => i.craftKind === 'alch').flatMap(i => Array(i.count).fill(i.name)));
    const prior = await products();
    await choose(...trio);
    await queue.click();
    await choose(b, c, a);
    await queue.click();
    await choose(fish, horns);
    await mode.selectOption('poison');
    await queue.click();
    await mode.selectOption('potion');
    await until('очередь сохранена', () => doc().craftQueue?.length === 3);
    await p.selectOption('#alch-prop-filter', 'Восстановление магии');
    assert.equal(await p.locator(`#alch-ing-2 option[value="${c}"]`).count(), 0);
    await p.evaluate(() => document.querySelector(".tab-link[onclick*='tab1']").click());
    await p.locator('button[onclick="nextDay()"]').click();
    await until('отчёт за ночь', () => p.__dialogs.some(t => t.includes('За ночь:')));
    assert.match(p.__dialogs.find(t => t.includes('За ночь:')), /сварено 2, провалилось 1/);
    await until('очередь очищена', () => doc().craftQueue?.length === 0);
    await p.reload();
    await open();
    assert.deepEqual(await counts(trio), stock.map(n => n - 2));
    const morning = await state();
    assert.deepEqual(Object.keys(morning.recipes).sort(), Object.keys(evening.recipes).sort());
    assert.deepEqual(morning.recipes[key], evening.recipes[key]);
    const poison = prior.find(n => n.startsWith('Яд:') && n.includes('Повышение навыка: Восстановление'));
    assert.ok(poison);
    assert.deepEqual((await products()).sort(), [...prior, evening.recipes[key].itemName, poison].sort());
    console.log('OK ночная очередь с фильтром и перезагрузкой');

    for (const [names, msg] of [[[a], /минимум/], [[a,a], /дважды/], [[a,b,b], /дважды/]]) {
      await choose(...names);
      const old = await state();
      await brew.click();
      assert.match(await result.innerText(), msg);
      assert.deepEqual(await state(), old);
    }
    await choose(a, b, c);
    // Инвентарь изменился между выбором третьего ингредиента и нажатием кнопки.
    await p.evaluate(n => { playerInventory = playerInventory.filter(i => i.itemId !== n); }, c);
    const old = await state();
    await brew.click();
    assert.match(await result.innerText(), /не хватает/);
    assert.deepEqual(await state(), old);
    console.log('OK недостаток, дубли и неполный выбор');

    const taste = async () => {
      await p.selectOption('#alch-eat-select', 'Лаванда');
      await p.locator('button[onclick="eatIngredient()"]').click();
      return (await state()).props['Лаванда'];
    };
    assert.deepEqual(await taste(), [true, false, false, false]);
    assert.deepEqual(await taste(), [true, false, false, false]);
    await p.evaluate(() => {
      for (let rank = 1; rank <= 3; rank++) document.getElementById('perk-15-4-' + rank).checked = true;
      updateAll();
    });
    assert.equal(await p.evaluate(() => getAlchemyPerkState().experimentatorRank), 3);
    assert.deepEqual(await taste(), [true, true, true, true]);
    const known = await p.evaluate(() => getKnownPropNames('Лаванда'));
    const label = await p.locator('#alch-ing-0 option[value="Лаванда"]').textContent();
    for (const effect of known) assert.ok(label.includes(effect));
    assert.deepEqual(H.issues, []);
    console.log('OK проба без перка и с тремя рангами');
  } finally { await H.close(); }
})();
