const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
    const {players:[pc], H} = await S.setupSession();
    try {
        const result = await pc.evaluate(() => {
            const recipe = window.recipes[0];
            const name = recipe.name;
            for (const [ingredient, qty] of [['Соль', 4], ['Картофель', 6], ['Лук-порей', 4], ['Капуста', 2], ['Морковь', 2]]) {
                addToInventory(ingredient, ingredient, qty, 0.1, 'Еда (сырое)', '');
            }
            const base = Object.fromEntries(recipe.ingredients.map(i => [i.name,i.qty]));
            function read() {
                return {record: knownCookRecipes[name], text: document.getElementById('kitchen-known-recipes').textContent};
            }
            knownCookRecipes[name] = {ingredients: recipe.ingredients, effect: recipe.effect};
            renderKnownRecipes();
            const old = read().text;
            potSelections = {...base};
            cookFood();
            const regular = read();
            const first = playerInventory.find(i => i.name === name).effect;
            potSelections = {...base, Морковь: 2};
            delete potSelections.Капуста;
            const prev = window.perkBonuses;
            window.perkBonuses = {...prev, cookingIngredientSubstitution: true, cookingDurationBonus: 0.5};
            cookFood();
            window.perkBonuses = prev;
            const variant = read();
            const second = playerInventory.filter(i => i.name === name).at(-1).effect;
            loadCookRecipe(name);
            return {old, regular, first, variant, second, loaded: potSelections};
        });
        assert.match(result.old, /75 ходов \(базовый эффект\)/);
        assert.equal(result.regular.record.finalEffect, result.first);
        assert.ok(result.regular.text.includes(result.first));
        assert.equal(result.variant.record.finalEffect, result.second);
        assert.match(result.second, /113 ходов/);
        assert.match(result.variant.text, /Морковь ×2/);
        assert.ok(result.variant.text.includes(result.second));
        assert.doesNotMatch(result.variant.text, /базовый эффект/);
        // Все продукты второй варки израсходованы, подстановка не даёт их бесплатно.
        assert.deepEqual(result.loaded, {});
        assert.deepEqual(H.issues, []);
        console.log('Старый рецепт, обычная готовка, замена и длительность проверены');
    } finally { await H.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
