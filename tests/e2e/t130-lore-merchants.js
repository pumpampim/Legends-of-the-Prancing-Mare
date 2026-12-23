const assert = require('node:assert/strict');
const S = require('./setup');

(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const stocks = () => H.store['sessions/' + code].doc.merchantStocks || {};
    const chooseHold = hold => gm.evaluate(hold => {
        const input = document.getElementById('merchant-hold-select');
        input.value = hold;
        input.dispatchEvent(new Event('change'));
        return Array.from(document.getElementById('merchant-type-select').options, option => option.value);
    }, hold);
    const open = async (type, hold) => {
        const keys = await chooseHold(hold);
        assert.ok(keys.includes(type), type + '@' + hold);
        await gm.evaluate(type => {
            document.getElementById('merchant-type-select').value = type;
            return refreshMerchantStock();
        }, type);
        const shop = stocks()[type + '@' + hold];
        assert.ok(shop?.items.length);
        return shop;
    };
    try {
        const inn = await open('innkeeper', 'Вайтран');
        const market = await open('foodVendor', 'Вайтран');
        const general = await open('pawnbrokerLive', 'Вайтран');
        assert.match(inn.label, /Хульда.*Гарцующая кобыла/);
        assert.match(market.label, /Карлотта Валентии.*Рынок и площадь/);
        assert.match(general.label, /Белетор.*Товары Белетора/);
        assert.deepEqual([...new Set(inn.items.map(i => i.category))].sort(), ['Блюдо (кулинария)', 'Готовые продукты', 'Напитки']);
        const recipes = await gm.evaluate(()=>window.recipes);
        assert.ok(inn.items.filter(i=>i.category==='Блюдо (кулинария)').every(i=>recipes.some(r=>r.name===i.name&&r.effect===i.effect&&r.price===i.price)));
        assert.ok(!inn.items.some(i=>i.name==='Миска мамонтового сыра'));
        assert.deepEqual([...new Set(market.items.map(i => i.category))], ['Сырые продукты']);
        assert.ok(general.items.some(i => i.category === 'Бытовые предметы'));
        assert.ok(general.items.every(i => !['Сырые продукты', 'Готовые продукты', 'Напитки', 'Блюдо (кулинария)', 'Ювелирные изделия'].includes(i.category)));
        const village = await open('pawnbrokerLive', 'Схолстейм');
        assert.match(village.label, /Эдла.*Дом Эдлы.*Деревня Скаалов/);
        const available = await chooseHold('Хьялмарк');
        assert.ok(!available.includes('foodVendor') && !available.includes('pawnbrokerLive') && !available.includes('grocer'));
        assert.ok(!Object.keys(stocks()).some(k => k.endsWith('@Хьялмарк')));

        // Старый ключ остаётся доступен, а второй экземпляр общей лавки не предлагается.
        await gm.evaluate(async ([code, shop]) => {
            await firebase.firestore().collection('sessions').doc(code).update({
                'merchantStocks.grocer@Фолкрит': { ...shop, label: 'Бакалейщик', hold: 'Фолкрит', disposition: 2, investors: ['p1'] }
            });
        }, [code, general]);
        await gm.waitForFunction(() => document.getElementById('merchant-staleness-list').textContent.includes('Солаф'));
        const legacyOptions = await chooseHold('Фолкрит');
        assert.ok(legacyOptions.includes('grocer') && !legacyOptions.includes('pawnbrokerLive'));
        const legacy = await open('grocer', 'Фолкрит');
        assert.equal(legacy.disposition, 2);
        assert.deepEqual(legacy.investors, ['p1']);
        assert.match(legacy.label, /Солаф.*Серые сосны/);
        await pc.waitForFunction(() => {
            renderBuyMerchantTypeSelect();
            const select = document.getElementById('buy-merchant-type');
            return select.textContent.includes('Хульда') && select.textContent.includes('Деревня Скаалов') &&
                select.textContent.includes('Солаф');
        });
        assert.deepEqual(H.issues, []);
        console.log('OK Whiterun, Skaal Village, distinct stock, unavailable roles and legacy key');
    } finally { await H.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
