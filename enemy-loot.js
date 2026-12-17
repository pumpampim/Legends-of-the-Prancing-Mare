// ============================================================================
// ENEMY-LOOT.JS — лут с трупов ЛЮБЫХ врагов + генераторы драугров и изгоев.
//
// 1) EnemyLoot.rollFromText(text, ctx)  — превращает «вики-текст» дропа из enemies-data.js
//    («Шкура медведя, Медвежьи когти», «золото (до 10)», «Костная мука 1-2», «маленький шанс
//    на до 15 монет» …) в конкретную добычу: { gold, items:[…] }. Предметы ищутся в базе
//    предметов по названию (с поиском по основе слов — «шкуру/шкура»), общие слова вроде
//    «драг. камень», «яды», «свитки заклинаний» заменяются случайным предметом нужной категории.
//    Если предмета нет в базе, он всё равно выдаётся (имя из текста, без цены) — ничего не теряется.
// 2) EnemyGear.generate(dbEnemy, ctx) — как генератор бандитов: случайное оружие и броня
//    по типу врага (драугры — древненордское, возможно зачарованное; изгои — оружие и броня
//    изгоев), плюс остальной лут из текста. Заклинания и крики берутся из записи врага.
//
// ctx = { pool: [предметы базы (gmAllItems)], level: N } — модуль сам ничего не грузит.
// Файл подключается ДО gm.js и не зависит от Firebase/DOM.
// ============================================================================
(function (root) {
    'use strict';

    const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"“”()\[\]{}.,;:!?\/\\*]/g, ' ').replace(/\s+/g, ' ').trim();
    const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

    // ---------- общий формат предмета-добычи (совместим с lootItems бандитов) ----------
    function toLoot(db, qty) {
        const o = { name: db.name, price: db.price || 0, weight: db.weight || 0, category: db.category || '' };
        if (typeof db.dmg === 'number') o.dmg = db.dmg; else if (typeof db.damage === 'number') o.dmg = db.damage;
        if (typeof db.armor === 'number') o.armor = db.armor; else if (typeof db.resistance === 'number') o.armor = db.resistance;
        if (db.slot) o.slot = db.slot;
        if (db.effect) o.effect = db.effect;
        if (Array.isArray(db.alchemyEffects)) o.alchemyEffects = JSON.parse(JSON.stringify(db.alchemyEffects)); // зелья с трупа сохраняют настоящий эффект
        if (db.enchantment) o.enchantment = JSON.parse(JSON.stringify(db.enchantment));
        if (qty && qty > 1) o.qty = qty;
        return o;
    }

    // ---------- пулы предметов из базы ----------
    function isUnique(i) { return !!i.unique || /^Уникальн/.test(i.category || '') || /Даэдрическ|Азидал|Маски жрецов|Мораг/.test(i.category || ''); }
    // Прогрессия снаряжения по уровню — низкоуровневые бандиты в тряпье/железе, кап (50) — стекло/
    // эбонит ("полуэбонитовый сет" по просьбе, т.е. до эбонита включительно, не выше). Каждый порог
    // даёт доступ к материалам ЭТОГО и предыдущих порогов (не заменяет, а расширяет пул) — так
    // высокоуровневый бандит может выпасть в чём угодно от железа до своего максимума, а не
    // гарантированно в топе.
    const BANDIT_TIER_THRESHOLDS = [
        { minLevel: 1, weaponMat: /^(Меховые|Сыромятные|Железн)/i, armorMat: /^(Мехов|Сыромятн|Железн)/i, bows: ['Длинный лук', 'Охотничий лук'] },
        { minLevel: 8, weaponMat: /^Стальн/i, armorMat: /^Стальн/i, bows: ['Имперский лук', 'Древний нордский лук'] },
        { minLevel: 16, weaponMat: /^(Орочь|Орочий|Двемерск)/i, armorMat: /^(Орочь|Орочий|Двемерск)/i, bows: ['Орочий лук', 'Лук Изгоев'] },
        { minLevel: 26, weaponMat: /^(Эльфийск|Нордск)/i, armorMat: /^(Эльфийск|Нордск)/i, bows: ['Эльфийский лук', 'Фалмерский лук', 'Стальной арбалет'] },
        { minLevel: 38, weaponMat: /^Стеклянн/i, armorMat: /^Стеклянн/i, bows: ['Стеклянный лук', 'Лук бич магов', 'Двемерский арбалет', 'Орочий арбалет'] },
        { minLevel: 50, weaponMat: /^Эбонитов/i, armorMat: /^Эбонитов/i, bows: ['Эбонитовый лук', 'Фалмерский гибкий лук', 'Эльфийский арбалет', 'Стеклянный арбалет'] }
    ];

    function getBanditTierRegexes(level) {
        const unlocked = BANDIT_TIER_THRESHOLDS.filter(t => t.minLevel <= level);
        return {
            weaponMats: unlocked.map(t => t.weaponMat),
            armorMats: unlocked.map(t => t.armorMat),
            bows: unlocked.reduce((acc, t) => acc.concat(t.bows), [])
        };
    }

    function getBanditGearPool(level) {
        const tiers = getBanditTierRegexes(level);
        // Ближний бой: без луков, арбалетов и боеприпасов (стрелы/болты раньше попадали сюда как «оружие»).
        const weapons = (root.weaponRecipes || []).concat(root.weaponsNonCraftable || []).filter(w =>
            !w.isAmmo && !/лук|арбалет|стрел|болт/i.test(w.name) && tiers.weaponMats.some(re => re.test(w.name)));
        const armors = (root.armorRecipes || []).concat(root.armorNonCraftable || []).filter(a =>
            tiers.armorMats.some(re => re.test(a.name)));
        const bowNames = tiers.bows;
        const bows = (root.weaponRecipes || []).concat(root.weaponsNonCraftable || []).filter(w => bowNames.includes(w.name));
        return { weapons: weapons.filter(ordinary), armors: armors.filter(ordinary), bows: bows.filter(ordinary) };
    }


    function ordinary(i) {
        return !isUnique(i) && !/гильдий|Соратников|Амулеты богов/.test(i.category || '') &&
            i.name !== 'Лук бич магов' && !(root.uniqueWeaponsData || []).some(w => w.name === i.name);
    }
    function banditRobe(i, level) {
        return ordinary(i) && i.category === 'Магические одеяния' && i.price <= 50 + level * 15 &&
            /^(Синее одеяние мага с капюшоном|Одеяние (мага( с капюшоном)?|некроманта|перезарядки)|(Одеяние|Капюшон) (новичка|ученика|адепта|эксперта|мастера)( \(.+\))?)$/i.test(i.name);
    }
    // Один бросок на весь случайный трофей, включая украшения и камни.
    // Сохранённые corpseLoot, ручная выдача и сундуки сюда не попадают.
    function rareBanditItem(i) {
        return i.price >= 500 || /безупреч/i.test(i.name);
    }
    function rareBanditRoll(level) {
        return level >= 38 && Math.random() < 0.02;
    }
    function banditDrops(items, level, rareAllowed) {
        const common = [], rare = [];
        for (const i of items) {
            if (!ordinary(i)) continue;
            (rareBanditItem(i) ? rare : common).push(i);
        }
        if (rare.length && (rareAllowed ?? rareBanditRoll(level))) {
            // У стрелка оружие обязательно остаётся в паре с боезапасом.
            const bow = rare.find(i => i.slot === 'ranged');
            common.push({ ...(bow || pick(rare)), qty: 1 });
        }
        return common;
    }
    function banditRole(enemy) {
        const m = /^бандит(-маг)?(?:$|\s*[(#№]|\s+\d)/i.exec(enemy?.name || '');
        return m ? (m[1] ? 'mage' : 'fighter') : null;
    }

    function byCat(pool, re) { return pool.filter(i => re.test(i.category || '')); }
    function isAmmoName(n) { return /стрел|болт/i.test(n); }
    function weaponsOf(pool, nameRe) {
        return pool.filter(i => typeof i.dmg === 'number' && (i.slot === 'melee' || i.slot === 'ranged') && !isAmmoName(i.name) &&
            !isUnique(i) && !/\[.*\]/.test(i.name) && nameRe.test(i.name));
    }
    const SLOT_RU = { 'Шлема': 'helmet', 'Доспехи': 'chest', 'Наручи и перчатки': 'gloves', 'Сапоги и ботинки': 'boots', 'Щиты': 'shield' };
    function armorSlot(i) { return SLOT_RU[i.slot] || i.slot; }
    function armorsOf(pool, nameRe) {
        const out = {};
        pool.filter(i => typeof i.armor === 'number' && i.slot && !isUnique(i) && !/\[.*\]/.test(i.name) && nameRe.test(i.name)).forEach(i => {
            const k = armorSlot(i);
            if (['helmet', 'chest', 'gloves', 'boots', 'shield'].includes(k)) (out[k] = out[k] || []).push(i);
        });
        return out;
    }


    // ---------- боеприпасы стрелков: стрелы/болты под материал лука или арбалета ----------
    // Раньше лучники-бандиты носили лук без стрел (в добыче — безымянная «Стрела»), а у драугров/изгоев
    // стрелы были только в добыче. Теперь у каждого стрелка есть колчан: выстрел тратит одну стрелу,
    // пустой колчан — бьёт луком врукопашную, остаток стрел попадает в добычу с трупа.
    const ARROW_BY_MAT = [[/изгое/i, 'Стрела Изгоев'], [/фалмер/i, 'Фалмерская стрела'], [/древн[а-яё]*\s+нордск|древненордск/i, 'Древняя нордская стрела'],
        [/эбонит|даэдрическ/i, 'Эбонитовая стрела'], [/стеклянн/i, 'Стеклянная стрела'], [/эльфийск|бич магов/i, 'Эльфийская стрела'],
        [/нордск/i, 'Нордская стрела'], [/двемерск/i, 'Двемерская стрела'], [/орочи|орочь/i, 'Орочья стрела'], [/стальн|имперск/i, 'Стальная стрела']];
    const BOLT_BY_MAT = [[/эбонит/i, 'Эбонитовый болт'], [/стеклянн/i, 'Стеклянный болт'], [/орочи/i, 'Орочий болт'], [/эльфийск/i, 'Эльфийский болт'],
        [/двемерск|балист/i, 'Двемерский болт'], [/серебр/i, 'Серебрянный болт']];
    function ammoNameFor(weaponName) {
        const n = String(weaponName || '');
        if (/арбалет|балист/i.test(n)) { const m = BOLT_BY_MAT.find(([re]) => re.test(n)); return m ? m[1] : 'Стальной болт'; }
        if (/(^|[^а-яё])лук([^а-яё]|$)/i.test(n)) { const m = ARROW_BY_MAT.find(([re]) => re.test(n)); return m ? m[1] : 'Железная стрела'; }
        return null;
    }
    // Предмет-боеприпас по имени: из пула предметов мастера, иначе из таблиц кузницы.
    function ammoItem(name, pool) {
        const all = (pool || []).concat(root.weaponRecipes || [], root.weaponsNonCraftable || []);
        const db = all.find(i => i && i.name === name);
        const o = db ? toLoot(db) : { name, price: 1, weight: /болт/i.test(name) ? 0.1 : 0.04, category: '' };
        o.category = o.category || (/болт/i.test(name) ? 'Болты' : 'Стрелы');
        delete o.slot;
        return o;
    }
    // Колчан стрелка: { name, qty, max, bolt } — qty стрел/болтов в бою, max — полный колчан (для заготовок встреч).
    // Колчан экипирован как у игрока: стрелы/болты — в слоте боеприпасов, сам колчан («Колчан для стрел/болтов») — на поясе
    // (стрелять без действия «достать стрелу из рюкзака»). У балисты вместо колчана — встроенный магазин (не выпадает).
    function quiverFor(weaponName, qty) {
        const name = ammoNameFor(weaponName);
        const n = Math.max(0, qty | 0);
        if (!name) return null;
        const bolt = /болт/i.test(name);
        const builtin = /балист/i.test(String(weaponName || ''));
        const db = (root.weaponRecipes || []).concat(root.weaponsNonCraftable || []).find(i => i && i.name === name);
        return { name, dmg: db && typeof db.damage === 'number' ? db.damage : 0, qty: n, max: n, bolt, quiver: builtin ? null : (bolt ? 'Колчан для болтов' : 'Колчан для стрел'), where: builtin ? 'встроенный магазин' : 'пояс', weapon: String(weaponName || '') };
    }
    // Экипировка врага (что надето и в руках) — для карточки мастера и генераторов.
    function describeEquip(eq, ammo) {
        const parts = [];
        if (eq && eq.hands && eq.hands.length) parts.push('в руках — ' + eq.hands.join(' + '));
        if (eq && eq.worn && eq.worn.length) parts.push('надето — ' + eq.worn.join(', '));
        if (ammo) parts.push(ammo.quiver ? `на поясе — ${ammo.quiver}: ${ammo.name} ×${ammo.qty} (экипированы)` : `${ammo.where || 'магазин'}: ${ammo.name} ×${ammo.qty}`);
        return parts.join('; ');
    }
    // Остаток колчана — в добычу с трупа (стрелы того же имени из готового лута убираются: иначе был бы второй колчан).
    function withQuiver(loot, enemy, pool) {
        const q = enemy && enemy.ammo;
        if (!q || !q.name) return loot;
        const items = ((loot && loot.items) || []).filter(i => i && i.name !== q.name);
        if ((q.qty || 0) > 0) { const it = ammoItem(q.name, pool); it.qty = q.qty; items.push(it); }
        if (q.quiver && !items.some(i => i && i.name === q.quiver)) { // сам колчан снимается с трупа вместе со стрелами
            const db = (pool || []).concat(root.allItems || []).find(i => i && i.name === q.quiver);
            items.push(db ? Object.assign(toLoot(db), { category: db.category || 'Ножны и колчаны' }) : { name: q.quiver, price: 50, weight: 0.2, category: 'Ножны и колчаны' });
        }
        return Object.assign({ gold: 0 }, loot || {}, { items });
    }

    // ---------- зачарование: тот же формат, что у игрока (index.html → enchantItem) ----------
    // обруч (circlet) носят на голове — в enchant-data для него нет своих эффектов, берём эффекты для шлема
    const ENCH_SLOT = { chest: 'armor', gloves: 'gauntlets', neck: 'amulet', circlet: 'helmet' };
    function makeEnchantment(slot, level, prefer) {
        const isWeapon = slot === 'melee' || slot === 'ranged';
        let effects = isWeapon ? (root.enchantWeaponEffects || []) : (root.enchantArmorEffects || []).filter(e => e.slots.includes(ENCH_SLOT[slot] || slot));
        if (!effects.length) return null;
        let ef = null;
        if (prefer && prefer.length) { const pf = effects.filter(e => prefer.includes(e.name)); if (pf.length) ef = pickWeighted(pf, prefer); }
        if (!ef) ef = pick(effects);
        const lvl = Math.max(0, Math.min(1, (level || 1) / 30));
        let value = null, desc;
        if (ef.maxValue === null || ef.maxValue === undefined) { desc = ef.description; }
        else if (ef.maxValue <= 1) { value = ef.maxValue; desc = ef.name + ': ' + value + (ef.unit ? ' ' + ef.unit : ''); }
        else {
            // сила: 35%…100% от максимума в зависимости от уровня врага, ±15% разброс
            value = Math.max(1, Math.round(ef.maxValue * (0.35 + 0.65 * lvl) * (0.85 + Math.random() * 0.3) * 10) / 10);
            value = Math.min(ef.maxValue, value);
            desc = ef.name + ': ' + value + (ef.unit ? ' ' + ef.unit : '');
        }
        return { name: ef.name, value, unit: ef.unit || '', description: desc };
    }
    // prefer — список имён эффектов; ближе к началу списка = вероятнее (первый ~60%)
    function pickWeighted(effects, prefer) {
        // indexOf даёт -1 для «непредпочитаемых» — их надо отправлять В КОНЕЦ, а не в начало
        const rank = n => { const i = prefer.indexOf(n); return i === -1 ? 9999 : i; };
        const sorted = effects.slice().sort((a, b) => rank(a.name) - rank(b.name));
        return Math.random() < 0.6 ? sorted[0] : pick(sorted);
    }
    // Превращает обычный предмет-добычу в зачарованный: «Имя [Эффект]», цена как у игрока (×1.5 + 50).
    function enchantLoot(loot, level, prefer) {
        const ench = makeEnchantment(loot.slot, level, prefer);
        if (!ench) return loot;
        loot.name = loot.name + ' [' + ench.name + ']';
        loot.enchantment = ench;
        loot.effect = ench.description;
        loot.price = Math.round((loot.price || 0) * 1.5) + 50;
        if (loot.slot === 'melee' || loot.slot === 'ranged') loot.chargeDaysLeft = rnd(2, 5);
        return loot;
    }

    // ---------- поиск предмета по названию (с учётом падежей) ----------
    const _wordsCache = new Map();
    function wordsOf(s) {
        let w = _wordsCache.get(s);
        if (!w) { w = norm(s).split(' ').filter(x => x.length >= 3); _wordsCache.set(s, w); }
        return w;
    }
    function wordMatch(a, b) {
        if (a === b) return true;
        const m = Math.min(a.length, b.length);
        let k = 0; while (k < m && a[k] === b[k]) k++;
        return k >= Math.max(3, m - 2);
    }
    function findByName(pool, token, includeUnique) {
        const tw = wordsOf(token);
        if (!tw.length) return null;
        let best = null, bestScore = 0;
        for (const it of pool) {
            if (/\[.*\]/.test(it.name)) continue;
            const iw = wordsOf(it.name);
            if (!iw.length) continue;
            let common = 0;
            tw.forEach(w => { if (iw.some(x => wordMatch(w, x))) common++; });
            const score = common / Math.max(tw.length, iw.length);
            if (isUnique(it) && !includeUnique) continue;   // уникальное в автолут не попадает (мастер выдаёт его вручную)
            if (isUnique(it) && score < 1) continue;
            if (score > bestScore || (score === bestScore && best && it.name.length < best.name.length)) { best = it; bestScore = score; }
        }
        return bestScore >= 0.67 ? best : null;
    }

    // ---------- разбор текста ----------
    function expandAbbr(t) {
        t = t.replace(/\s+и\/или\s+/gi, ', ');
        t = t.replace(/(\S+)\/(\S+)(\s+кам(?:ен|н)\S*\s+душ)/gi, (m, a, b, c) => (Math.random() < 0.5 ? a : b) + c);
        return t.replace(/пещ\./gi, 'пещерного ').replace(/снеж\./gi, 'снежного ').replace(/гр\./gi, 'грязевого ')
            .replace(/драг\./gi, 'драгоценный ').replace(/\u00a0/g, ' ');
    }
    function splitTopLevel(str, seps) {
        const out = []; let depth = 0, cur = '';
        for (const ch of str) {
            if (ch === '(') depth++; else if (ch === ')') depth = Math.max(0, depth - 1);
            if (depth === 0 && seps.includes(ch)) { out.push(cur); cur = ''; } else cur += ch;
        }
        out.push(cur);
        return out.map(s => s.trim()).filter(Boolean);
    }
    function chanceOf(str) {
        if (/маленьк\S*\s+шанс|небольш\S*\s+шанс|редко/i.test(str)) return 0.25;
        if (/больш\S*\s+шанс|часто/i.test(str)) return 0.75;
        if (/иногда/i.test(str)) return 0.35;
        if (/шанс|возможно/i.test(str)) return 0.5;
        return 1;
    }
    function stripChanceWords(str) {
        return str.replace(/(маленьк\S*|небольш\S*|больш\S*)\s+шанс\s+(на\s+)?/ig, '').replace(/(^|\s)шанс\s+(на\s+)?/ig, ' ')
            .replace(/(^|\s)(иногда|редко|возможно|часто)(?=\s|$)/ig, ' ').replace(/\s+/g, ' ').trim();
    }
    function qtyOf(str) {
        // «Костная мука 1-2», «2 яд обморожения», «(12 шт)», «по 2-3»
        let m = str.match(/\((\d+)\s*шт\.?\)/i);
        if (m) return { qty: [+m[1], +m[1]], text: str.replace(m[0], '').trim() };
        m = str.match(/^\s*(\d+)\s*[-–—]\s*(\d+)\s+(?=\D)/);
        if (m) return { qty: [+m[1], +m[2]], text: str.slice(m[0].length).trim() };
        m = str.match(/^\s*(\d+)\s+(?=[^\d%\s])/);
        if (m && !/^\s*\d+\s*%/.test(str)) return { qty: [+m[1], +m[1]], text: str.slice(m[0].length).trim() };
        m = str.match(/\s+(\d+)\s*[-–—]\s*(\d+)(?:\s*шт\.?)?\s*$/);
        if (m) return { qty: [+m[1], +m[2]], text: str.slice(0, m.index).trim() };
        m = str.match(/\s+(\d+)\s*шт\.?\s*$/i);
        if (m) return { qty: [+m[1], +m[1]], text: str.slice(0, m.index).trim() };
        return { qty: null, text: str.trim() };
    }
    function goldAmount(str, level) {
        const lvl = Math.max(1, level || 1);
        let m = str.match(/(\d+)\s*[-–—]\s*(\d+)/);
        if (m) return rnd(+m[1], +m[2]);
        m = str.match(/до\s*(\d+)/i);
        if (m) return rnd(1, +m[1]);
        m = str.match(/(\d+)/);
        if (m) return +m[1];
        if (/пар[уы]/i.test(str)) return rnd(2, 8);
        return Math.max(2, Math.round(rnd(3, 12) * (1 + lvl * 0.08)));
    }
    const GOLD_RE = /(?:^|\s)(?:уровнев\S*\s+)?(?:сумм\S*\s+денег|золот\S*|монет\S*|септим\S*|денег|денежк\S*)/i;
    const JEWEL_RE = /(колец|кольц|обруч|ожерель|амулет)/i;

    function jewelryOf(pool, word, wantEnchant, level) {
        const kind = /обруч/i.test(word) ? /обруч/i : /ожерель|амулет/i.test(word) ? /ожерель|амулет/i : /кольц|колец/i;
        const list = byCat(pool, /^Ювелирн/).filter(i => kind.test(i.name));
        if (!list.length) return null;
        const loot = toLoot(pick(list));
        return wantEnchant ? enchantLoot(loot, level) : loot;
    }

    // Общие слова → случайный предмет категории. Срабатывают, только если токен целиком — «общее слово».
    function genericItem(token, ctx) {
        const t = norm(token), pool = ctx.pool || [], lvl = ctx.level || 1;
        let m;
        if (/^(драг\S*\s+)?кам(?:ен|н)\S*$|^драг\S*(\s+кам(?:ен|н)\S*)?$/.test(t) && !/душ/.test(t)) {
            const l = byCat(pool, /^Драгоценные камни/); return l.length ? { it: toLoot(pick(l)) } : null;
        }
        if (/кам(?:ен|н)\S*\s+душ|душ\S*\s+камн/.test(t)) {
            let l = byCat(pool, /^Камни душ/).filter(i => !/Заполненн|Чёрн|Черн/i.test(i.name));
            const sizes = [['крохотн', /крохотн/i], ['маленьк', /маленьк/i], ['обычн', /обычн/i], ['больш', /больш/i], ['велик', /велик/i]];
            const named = sizes.filter(s => s[0] && t.indexOf(s[0]) !== -1).map(s => s[1]);
            if (named.length) l = l.filter(i => named.some(re => re.test(i.name)));
            else if (/разн/.test(t)) l = l.slice(0, Math.max(2, Math.min(l.length, 1 + Math.floor(lvl / 8))));
            return l.length ? { it: toLoot(pick(l)) } : null;
        }
        if (/^свитк\S*(\s+заклинани\S*)?$/.test(t)) {
            const l = byCat(pool, /^Свитки/); return l.length ? { it: toLoot(pick(l)) } : null;
        }
        if (/^яд(ы|а)?$/.test(t)) {
            const l = (root.alchemyPremadePotions || []).filter(p => /^Яд/.test(p.name));
            if (!l.length) return null;
            const pz = pick(l);
            return { it: toLoot({ name: pz.name, category: pz.category, weight: pz.weight, price: pz.price, effect: pz.effect, alchemyEffects: pz.alchemyEffects }) };
        }
        if (/^зель[яеи]$/.test(t)) {
            // готовые зелья живут в alchemyPremadePotions (alchemy-data.js), в пуле мастера их нет — берём оттуда, как и яды
            const l = (root.alchemyPremadePotions || []).filter(p => /^Зелье/.test(p.name)).concat(pool.filter(i => /^Зелье \(лут\)/.test(i.category || '')));
            if (!l.length) return null;
            const pz = pick(l);
            return { it: toLoot({ name: pz.name, category: pz.category, weight: pz.weight, price: pz.price, effect: pz.effect, alchemyEffects: pz.alchemyEffects }) };
        }
        if (/^книг[аи]?$/.test(t)) {
            const l = byCat(pool, /^Книга умения/); return l.length ? { it: toLoot(pick(l)) } : null;
        }
        if (/^шкур[аы]?$/.test(t)) {
            // «Шкуры» (великан и др.): случайная звериная шкура из базы
            const l = byCat(pool, /^Шкуры/); return l.length ? { it: toLoot(pick(l)) } : null;
        }
        if (/^украшени\S*$/.test(t)) {
            const l = byCat(pool, /^Ювелирн/); return l.length ? { it: toLoot(pick(l)) } : null;
        }
        if (/^(случайн\S*\s+(кол-?во|количество)\s+)?руд\S*$/.test(t)) {
            // руда по уровню: чем выше уровень, тем дороже металл; количество 1-3
            const l = pool.filter(i => /руда$/i.test(i.name) && /^Кузнечные/.test(i.category || '')).sort((a, b) => (a.price || 0) - (b.price || 0));
            if (!l.length) return null;
            const upto = Math.max(2, Math.min(l.length, Math.ceil(l.length * Math.min(1, lvl / 30))));
            const it = toLoot(pick(l.slice(0, upto))); it.qty = rnd(1, 3);
            return { it };
        }
        if (/^(случайн\S*\s+)?ингредиент\S*$/.test(t)) {
            const l = byCat(pool, /^Ингредиенты для алхимии/); return l.length ? { it: toLoot(pick(l)) } : null;
        }
        if (/^(немного\s+)?(еда|еды|пища|пищи|провизи\S*|продукт\S*)$/.test(t)) {
            const l = byCat(pool, /^(Готовые продукты|Сырые продукты)/); return l.length ? { it: toLoot(pick(l)) } : null;
        }
        // «оружие с тела», «броня» (бандиты и др. люди): случайная обычная вещь по уровню врага
        if (/^оружи\S*(\s+с\s+тел\S*)?$/.test(t) || /^брон\S*(\s+с\s+тел\S*)?$/.test(t)) {
            const isW = /^оружи/.test(t);
            const gp = typeof ctx.gearPool === 'function' ? ctx.gearPool(lvl) : null;
            let list = gp ? (isW ? gp.weapons : gp.armors) : null;
            if (ctx.bandit && !list?.length) return null;
            if (ctx.bandit && !isW && list[0].category === 'Магические одеяния') return { it: toLoot(pick(list)) };
            if (!list || !list.length) {
                const FACTION = /древн|фалмер|изгое|двемер|даэдр|драконь|нордск|небесн/i;
                list = isW ? weaponsOf(pool, /./).filter(i => !FACTION.test(i.name) && i.dmg <= 7 + lvl * 0.6)
                           : pool.filter(i => typeof i.armor === 'number' && i.slot && !isUnique(i) && !/\[.*\]/.test(i.name) && !FACTION.test(i.name) && i.armor <= 10 + lvl * 1.1);
            }
            if (!list.length) return null;
            const src = pick(list);
            const it = toLoot({ name: src.name, price: src.price, weight: src.weight, dmg: src.damage !== undefined ? src.damage : src.dmg,
                armor: src.resistance !== undefined ? src.resistance : src.armor, slot: isW ? src.slot : armorSlot(src), category: isW ? 'Оружие (с трупа)' : 'Броня (с трупа)' });
            return { it };
        }
        // оружие фракций одним словом: «древне нордское оружие», «фалмерское оружие», «оружие изгоев»
        if ((m = t.match(/оружи/))) {
            const re = /древн\S*\s+норд|нордск\S*\s+древн/.test(t) ? /древн/i : /фалмер/.test(t) ? /фалмер/i : /изгое/.test(t) ? /изгое/i : null;
            if (re) {
                const l = weaponsOf(pool, re); if (l.length) return { it: toLoot(pickByLevel(l, lvl)) };
            }
        }
        return null;
    }
    // Более сильное оружие чаще выпадает у более высокоуровневых врагов
    function pickByLevel(list, lvl) {
        const ok = list.filter(i => (i.dmg || 0) <= 8 + lvl * 0.9);
        return pick(ok.length ? ok : list.slice().sort((a, b) => a.dmg - b.dmg).slice(0, 2));
    }

    // Один токен → { gold } или { items:[…] } (с шансом выпадения и количеством)
    function resolveToken(raw, ctx, opts) {
        let tok = raw.trim();
        if (!tok) return null;
        const p = chanceOf(tok);
        tok = stripChanceWords(tok);
        const q = qtyOf(tok);
        tok = q.text.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();   // пояснения в скобках («20 урона ядом») — не предмет
        tok = tok.replace(/^(?:ее|её|его|их)\s+/i, '').replace(/^а также\s+/i, '').replace(/^также\s+/i, '').trim();
        if (!tok) return null;
        if (GOLD_RE.test(tok) && !/кам(?:ен|н)/i.test(tok)) return { chance: p, gold: goldAmount(raw, ctx.level) };
        // оружие/броня фракции в генераторе берутся из экипировки врага
        if (opts && opts.skipGear && /оружи|кинжал|щит(?![а-яё])|брон[яи]|шлем|топор|меч(?![а-яё])|лук(?![а-яё])|стрел[аыу]\s+(?:изгое|древн|нордск)/i.test(tok) && /изгое|древн|нордск|фалмер|железн/i.test(tok)) return null;
        if (JEWEL_RE.test(tok)) {
            const enchant = /(^|\s)зачарован/i.test(tok) && !/незачарован/i.test(tok);
            const it = jewelryOf(ctx.pool || [], tok, enchant, ctx.level);
            if (it) return { chance: p, items: [it] };
        }
        const g = genericItem(tok, ctx);
        if (g) {
            const plural = /^драг\S*\s+камни$|^драгоценные$/.test(norm(tok));
            const n = q.qty ? rnd(q.qty[0], q.qty[1]) : (plural ? rnd(1, 2) : 1);
            if (n > 1) g.it.qty = n;
            return { chance: p, items: [g.it] };
        }
        // Название уникальной вещи в тексте дропа (маска жреца и т.п.) — не автолут: пропускаем, мастер выдаст её вручную.
        if (/^маск\S*\s+жрец/.test(norm(tok))) return null;   // маски жрецов Солстхейма — уникальные, в базе названы иначе; не заглушка, а пропуск
        const anyMatch = findByName(ctx.pool || [], tok, true);
        if (anyMatch && isUnique(anyMatch)) return null;
        const found = findByName(ctx.pool || [], tok);
        let item;
        if (found) item = toLoot(found);
        else {
            // Описание эффекта (не предмет) пропускаем; всё остальное выдаём как есть из текста.
            if (tok.length > 48 || /\d+\s*%|нейтрализ|действует|доказывает|что это/i.test(tok)) return null;
            item = { name: cap(tok), price: 0, weight: 0.5, category: 'Добыча (с трупа)' };
        }
        let n = q.qty ? rnd(q.qty[0], q.qty[1]) : 1;
        if (!q.qty && isAmmoName(item.name)) n = rnd(4, 12);
        if (n > 1) item.qty = n;
        return { chance: p, items: [item] };
    }

    function rollFromText(text, ctx, opts) {
        ctx = ctx || {}; opts = opts || {};
        const result = { gold: 0, items: [] };
        if (!text || !String(text).trim()) return result;
        const role = banditRole(ctx.enemy);
        if (role) {
            const pool = (ctx.pool || []).filter(ordinary);
            ctx = { ...ctx, pool, gearPool(level) {
                const gear = getBanditGearPool(level);
                if (role === 'mage') gear.armors = pool.filter(i => banditRobe(i, level));
                return gear;
            }, bandit: true };
        }
        const t = expandAbbr(String(text));
        const clauses = t.split(/;|\n|\.(?=\s*[А-ЯЁA-Z])/).map(s => s.trim()).filter(Boolean);
        let last = [];
        const add = (r) => {
            if (!r || Math.random() >= r.chance) return;
            if (r.gold) result.gold += r.gold;
            (r.items || []).forEach(it => { result.items.push(it); last.push(it); });
        };
        clauses.forEach(clause => {
            // «Обычно встречаются по 2-3» — уточнение количества к предыдущим предметам
            const mq = clause.match(/^(?:обычно\s+)?(?:встречаются\s+)?по\s+(\d+)\s*[-–—]\s*(\d+)/i);
            if (mq) { last.forEach(it => { it.qty = rnd(+mq[1], +mq[2]); }); return; }
            last = [];
            // «50 % шанс на каждый предмет из списка: a, b, c, что доказывает …» / «20 % шанс получения …»
            let m = clause.match(/^\s*(\d+)\s*%\s*шанс[^:]*:\s*(.*)$/i);
            if (m) {
                const list = m[2].split(/\s+что\s+/i)[0];
                splitTopLevel(list, [',']).forEach(part => splitOr(part).forEach(tk => {
                    const r = resolveToken(tk, ctx, opts); if (r) { r.chance = +m[1] / 100; add(r); }
                }));
                return;
            }
            m = clause.match(/^\s*(\d+)\s*%\s*шанс\s+(?:получения\s+|на\s+)?(.*)$/i);
            if (m) { const r = resolveToken(m[2], ctx, opts); if (r) { r.chance = +m[1] / 100; add(r); } return; }
            // «1 зачарованное ожерелье, кольцо или обруч» — один предмет из перечисленных
            m = clause.match(/^\s*(\d+)\s+зачарованн\S*\s+(.*)$/i);
            if (m) {
                const kinds = m[2].split(/,|\s+или\s+/).map(s => s.trim()).filter(Boolean);
                for (let i = 0; i < +m[1]; i++) {
                    const it = jewelryOf(ctx.pool || [], pick(kinds), true, ctx.level);
                    if (it) add({ chance: 1, items: [it] });
                }
                return;
            }
            splitTopLevel(clause, [',', '/']).forEach(part => {
                splitAnd(part).forEach(tk => add(resolveToken(tk, ctx, opts)));
            });
        });
        if (role) result.items = banditDrops(result.items, ctx.level);
        return result;
    }
    function splitAnd(s) { return s.split(/\s+и\s+|\s+а также\s+/i).map(x => x.trim()).filter(Boolean); }
    function splitOr(s) { return s.split(/\s+или\s+/i).map(x => x.trim()).filter(Boolean); }

    // Лут конкретного врага (по текстовому полю loot), с учётом его уровня.
    // Метательное оружие с трупа: бандиты, Клинки Забвения, Предавшие клятву — 15–25% шанс на 2–6 ножей/топориков/дротиков
    // материала по уровню; копья только у элиты (опция spear), 1–2 шт. Нежить не носит.
    const THROWN_TIERS = ['Желез', 'Стальн', 'Двемер', 'Стеклян', 'Эбонит'];
    function thrownTierIndex(lvl) { return lvl >= 40 ? 4 : lvl >= 30 ? 3 : lvl >= 20 ? 2 : lvl >= 10 ? 1 : 0; }
    function rollThrownLoot(level, opts) {
        opts = opts || {};
        const recs = (typeof window !== 'undefined' && window.thrownRecipes) || [];
        if (!recs.length) return null;
        const chance = 0.15 + Math.min(0.10, (level || 1) * 0.0025);
        if (Math.random() >= chance) return null;
        const mat = THROWN_TIERS[thrownTierIndex(level || 1)];
        const kinds = ['knife', 'axe', 'dart'];
        const wantSpear = opts.spear && Math.random() < 0.3;
        const kind = wantSpear ? 'spear' : kinds[Math.floor(Math.random() * kinds.length)];
        const rec = recs.find(r => r.throwKind === kind && r.name.indexOf(mat) === 0) || recs.find(r => r.throwKind === kind && r.name.indexOf(mat.slice(0, 4)) === 0);
        if (!rec) return null;
        const qty = kind === 'spear' ? rnd(1, 2) : rnd(2, 6);
        return { name: rec.name, price: rec.price || 0, weight: rec.weight, dmg: rec.damage, weaponDmg: rec.damage, category: 'Метательное', thrown: true, throwKind: kind, qty };
    }

    function rollForEnemy(enemy, pool) {
        const r = rollFromText(enemy && enemy.loot, { enemy, pool: pool || [], level: (enemy && enemy.level) || 1 });
        if (enemy && /бандит|клинк|предавш/i.test(enemy.name || '') && !/драугр|нежит/i.test(enemy.name || '')) {
            const t = rollThrownLoot(enemy.level || 1, { spear: /элит|легенд|главар|предводител/i.test(enemy.name || '') });
            if (t && r && r.items) r.items.push(t);
        }
        return r;
    }

    // ===========================================================================
    // Генератор снаряжения: драугры и изгои
    // ===========================================================================
    const DRAUGR_RE = /драугр/i;
    const FORSWORN_RE = /^изгой/i;
    function familyOf(name) { return DRAUGR_RE.test(name || '') ? 'draugr' : FORSWORN_RE.test(name || '') ? 'forsworn' : null; }

    function cleanOptionName(o) { return String(o).replace(/^Зачарованн\S*\s+/i, '').trim(); }

    // Подбор допустимого оружия: по списку из записи врага, иначе по «окну» урона от уровня.
    function allowedWeapons(pool, enemy, rx) {
        const all = weaponsOf(pool, rx);
        const opts = (enemy.weaponOptions || []);
        let force = false;
        const matched = [];
        opts.forEach(o => {
            if (/щит/i.test(o)) return;
            if (/^Зачарованн/i.test(o)) force = true;
            const f = findByName(all, cleanOptionName(o));
            if (f && !matched.includes(f)) matched.push(f);
        });
        if (matched.length) return { list: matched, forceEnchant: force };
        const lvl = enemy.level || 1;
        const win = all.filter(i => i.dmg <= 8 + lvl * 0.9);
        return { list: win.length ? win : all.slice().sort((a, b) => a.dmg - b.dmg).slice(0, 2), forceEnchant: force };
    }

    const CAN_SHIELD = e => (e.weaponOptions || []).some(o => /щит/i.test(o));

    function generate(enemy, ctx) {
        ctx = ctx || {};
        const pool = ctx.pool || [];
        const fam = familyOf(enemy.name);
        if (!fam) return null;
        const level = enemy.level || 1;
        const isDraugr = fam === 'draugr';
        const rx = isDraugr ? /древн/i : /изгое/i;

        // --- оружие ---
        const unarmed = /безоруж/i.test(enemy.weaponNote || '');
        let weapon = null, forceEnchant = false, weaponNames = [];
        if (!unarmed) {
            const aw = allowedWeapons(pool, enemy, rx);
            forceEnchant = aw.forceEnchant;
            let list = aw.list;
            // у Изгоя-шамана по записи — кинжал; кинжала изгоев в базе нет, делаем «по образцу» их топора (половина урона)
            if (!isDraugr && /кинжал/i.test((enemy.weaponNote || '') + ' ' + (enemy.loot || ''))) {
                const realK = weaponsOf(pool, /^кинжал изгоев$/i)[0];
                const axe = weaponsOf(pool, /изгое/i).find(i => i.slot === 'melee');
                if (realK) list = [realK];
                else if (axe) list = [{ name: 'Кинжал изгоев', slot: 'melee', category: 'Оружие (с трупа)', dmg: Math.max(3, Math.round(axe.dmg * 0.5)), weight: Math.max(1, Math.round((axe.weight || 4) * 0.25)), price: Math.round((axe.price || 20) * 0.5) }];
            }
            if (list.length) weapon = pick(list);
        }

        // --- броня ---
        // Драугры носят только древненордскую броню: /древн/ цеплял и «Древнюю броню теней» (броня гильдии воров).
        const armorBy = armorsOf(pool.filter(i => !/гильди/i.test(i.category || "") && !/теней/i.test(i.name || "")), isDraugr ? /древн[а-яё]* нордск|древненордск/i : rx);
        const worn = {}, wornEnch = {};
        let totalArmor = 0;
        const armorMult = /×\s*2|x\s*2/i.test(enemy.weaponNote || '') && /брон/i.test(enemy.weaponNote || '') ? 2 : 1;
        ['helmet', 'chest', 'gloves', 'boots'].forEach(k => {
            if (armorBy[k] && armorBy[k].length && Math.random() < 0.85) { worn[k] = pick(armorBy[k]); }
        });
        let shield = null;
        if (CAN_SHIELD(enemy) && !(weapon && weapon.slot === 'ranged') && Math.random() < 0.7) { // лучник щит не носит (лук — двуручный)
            const sh = findByName(pool.filter(i => typeof i.armor === 'number' && armorSlot(i) === 'shield'), (enemy.weaponOptions.find(o => /щит/i.test(o)) || 'щит'));
            if (sh) shield = sh;
        }
        const armorEnchChance = isDraugr ? (forceEnchant ? 0.3 : Math.min(0.2, Math.max(0, (level - 4) * 0.015))) : 0;

        // --- сборка добычи и характеристик ---
        const lootItems = [];
        let weaponLoot = null, enchBonus = 0, enchText = '';
        if (weapon) {
            weaponLoot = toLoot(weapon);
            if (weaponLoot.category === '' || !weaponLoot.category) weaponLoot.category = 'Оружие (с трупа)';
            const wChance = isDraugr ? (forceEnchant ? 1 : Math.min(0.5, Math.max(0, (level - 4) * 0.03))) : 0;
            if (Math.random() < wChance) {
                enchantLoot(weaponLoot, level, ['Урон холодом', 'Урон огнем', 'Урон электричеством', 'Паралич', 'Страх']);
                const e = weaponLoot.enchantment;
                if (e && /урон/i.test(e.name) && typeof e.value === 'number') enchBonus = Math.round(e.value);
                enchText = e ? ' [' + e.name + (typeof e.value === 'number' ? ' ' + e.value : '') + ']' : '';
            }
            if (weapon.slot === 'ranged' || Math.random() < 0.8) lootItems.push(weaponLoot); // лук стрелка выпадает всегда: стрелы из колчана без лука не нужны
        }
        Object.keys(worn).forEach(k => {
            const it = worn[k];
            totalArmor += (it.armor || 0) * armorMult;
            const l = toLoot(it); l.category = 'Броня (с трупа)';
            if (Math.random() < armorEnchChance) enchantLoot(l, level);
            if (Math.random() < 0.6) lootItems.push(l);
        });
        if (shield) { totalArmor += shield.armor || 0; const l = toLoot(shield); l.category = 'Броня (с трупа)'; if (Math.random() < 0.6) lootItems.push(l); }
        // Стрелы — в колчане (ammo), тратятся в бою; остаток кладётся в добычу при обыске трупа.
        const ammo = weapon && weapon.slot === 'ranged'
            ? (quiverFor(weapon.name, rnd(8, 16)) || Object.assign(quiverFor('лук', rnd(8, 16)), { name: isDraugr ? 'Древняя нордская стрела' : 'Стрела Изгоев', dmg: 9 })) : null;

        // --- остальной лут (золото, костная мука, камни, свитки…) — из текста вики, без оружия/брони ---
        const rest = rollFromText(enemy.loot, { pool, level }, { skipGear: true });
        rest.items.forEach(i => lootItems.push(i));

        // --- урон: базовый урон записи × отношение урона выбранного оружия к среднему по допустимым ---
        let dmg = enemy.weaponDmg || 0;
        if (weapon && enemy.weaponDmg) {
            const aw = unarmed ? { list: [weapon] } : allowedWeapons(pool, enemy, rx);
            const ref = aw.list.reduce((s, i) => s + (i.dmg || 0), 0) / aw.list.length || weapon.dmg || 1;
            const factor = Math.max(0.75, Math.min(1.25, (weapon.dmg || ref) / ref));
            dmg = Math.round(enemy.weaponDmg * factor);
        }
        // Тип врага, у которого оружие зачаровано «по записи» (Главный палач, Повелитель), уже имеет урон с учётом зачарования —
        // сверху не прибавляем. У остальных бонус от случайного зачарования ограничен 30% базового урона.
        if (enchBonus) enchBonus = forceEnchant ? 0 : Math.min(enchBonus, Math.max(1, Math.round((enemy.weaponDmg || 0) * 0.3)));
        dmg += enchBonus;
        // Баланс: урон драугров ×2, обычных Изгоев ×3 (шаман и Вересковое сердце — без множителя).
        const dmgMult = isDraugr ? 2 : (enemy.name === 'Изгой' ? 3 : 1);
        dmg = Math.round(dmg * dmgMult);
        // Характеристики как у бандитов (gm.js generateBandit): урон оружием = база + СИЛ/ЛОВ.
        const jit = () => Math.floor(Math.random() * 3);
        const con = 14 + Math.floor(level * 0.3) + jit();
        const str = 12 + Math.floor(level * 0.24) + jit();
        const dex = 11 + Math.floor(level * 0.2) + jit();

        const gearNames = [];
        if (weapon) gearNames.push((weaponLoot ? weaponLoot.name : weapon.name));
        if (shield) gearNames.push(shield.name);
        // Из заметки записи оставляем только особые свойства (похищение хп/мп и т.п.) — перечень брони/оружия там дублировал бы подбор.
        const dbNote = (enemy.weaponNote || '').split(/\.\s+(?=[А-ЯЁ])/).filter(x => /похищает|крад|вытягив|отравл/i.test(x)).join('. ');
        const weaponNote = (gearNames.join(' + ') || (unarmed ? 'Безоружный — только крики' : ''))
            + (armorMult > 1 ? ' · броня изгоев ×' + armorMult : '')
            + (dbNote ? ' · ' + dbNote : '')
            + (enchBonus ? ' (в уроне +' + enchBonus + ' от зачарования)' : '');

        const resist = Object.assign({}, enemy.resist || {});
        resist.physical = Math.min(85, Math.max(resist.physical || 0, Math.round(totalArmor / 10)));
        let spells = (enemy.spells || []).map(s => { const c = Object.assign({}, s); if (isDraugr && typeof c.dmg === 'number') c.dmg = Math.round(c.dmg * 2); return c; });
        // Перки по уровню (enemy-perks.js) — у изгоев (драугры — без перков): ветка оружия, лёгкая броня, щит, скрытность лучника, разрушение шамана.
        let perks = [], perkAtk = 0;
        if (!isDraugr && root.EnemyPerks) {
            perks = root.EnemyPerks.roll({ level, weaponName: weapon ? weapon.name : '', isRanged: !!(weapon && weapon.slot === 'ranged'), armor: Object.keys(worn).length ? 'light' : null, shield: !!shield, sneak: !!(weapon && weapon.slot === 'ranged'), spells });
            const pr = root.EnemyPerks.apply({ weaponDmg: dmg, physResist: resist.physical, spells }, perks);
            dmg = pr.weaponDmg || dmg; resist.physical = pr.physResist; spells = pr.spells; perkAtk = pr.perkAtk || 0;
            perks = root.EnemyPerks.forStore(perks);
        }

        return {
            family: fam,
            name: enemy.name, level, hp: enemy.hp || 0, mp: enemy.mana || 0,
            weaponDmg: dmg, weaponNote, isRanged: !!(weapon && weapon.slot === 'ranged'),
            ammo,
            equip: { hands: [weaponLoot ? weaponLoot.name : (weapon ? weapon.name : null), shield ? shield.name : null].filter(Boolean), worn: Object.keys(worn).map(k => worn[k].name) },
            armor: totalArmor, resist,
            str, dex, con,
            spells, perks, perkAtk,
            shouts: (enemy.shouts || []).map(s => Object.assign({}, s)),
            soul: enemy.soul || null, kind: enemy.kind || (isDraugr ? 'undead' : 'people'),
            gold: rest.gold, lootItems,
            gear: { weapon: weaponLoot ? weaponLoot.name : null, shield: shield ? shield.name : null, worn: Object.keys(worn).map(k => worn[k].name) }
        };
    }

    // Вещи, которых нет в items-data.js: броня/оружие/украшения из smithing-data.js, блюда, готовые зелья, свитки.
    // Общий список для мастера (база предметов) и для добычи на листе игрока — чтобы с трупа выпадало одно и то же.
    const SMITH_SLOT_MAP = { 'Шлема': 'helmet', 'Доспехи': 'chest', 'Наручи и перчатки': 'gloves', 'Сапоги и ботинки': 'boots', 'Щиты': 'shield' };
    function extraItems() {
        const out = [];
        (root.armorRecipes || []).forEach(r => {
            out.push({
                name: r.name, category: r.armorType || 'Броня',
                weight: r.weight, price: r.price, armor: r.resistance, dmg: null,
                effect: r.perkHint ? ('Обычно требует перк: ' + r.perkHint) : '',
                slot: SMITH_SLOT_MAP[r.slot] || null
            });
        });
        (root.jewelryRecipes || []).forEach(r => {
            out.push({
                name: r.name, category: 'Ювелирное изделие',
                weight: r.weight || 0.1, price: r.price || 0, armor: null, dmg: null, effect: '',
                slot: r.name.includes('кольцо') ? 'ring' : 'amulet'
            });
        });
        (root.weaponRecipes || []).forEach(r => {
            const wt = !r.isAmmo && root.SMITH_SUBCAT_TO_WEAPON_TYPE ? root.SMITH_SUBCAT_TO_WEAPON_TYPE[r.subcat] : null;
            const o = {
                name: r.name, category: (r.category || 'Оружие') + (r.subcat ? ' — ' + r.subcat : ''),
                weight: r.weight, price: r.price, armor: null,
                dmg: r.damage, effect: r.perkHint ? ('Обычно требует перк: ' + r.perkHint) : '',
                slot: r.isAmmo ? null : r.slot
            };
            if (wt) o.weaponType = wt; // тип оружия едет с вещью (иначе у игрока при экипировке «залипал» прошлый тип)
            out.push(o);
        });
        (root.armorNonCraftable || []).forEach(a => {
            out.push({
                name: a.name, category: (a.armorType || 'Броня') + ' (лут)',
                weight: a.weight, price: a.price, armor: a.resistance, dmg: null,
                effect: 'Не куётся — только лут/покупка/квест', slot: a.slot
            });
        });
        (root.weaponsNonCraftable || []).forEach(w => {
            out.push({
                name: w.name, category: (w.category || 'Оружие') + (w.subcat ? ' — ' + w.subcat : '') + ' (лут)',
                weight: w.weight, price: w.price, armor: null,
                dmg: w.damage, effect: 'Не куётся — только лут/покупка/квест',
                slot: w.isAmmo ? null : w.slot
            });
        });
        (root.recipes || []).forEach(r => {
            out.push({
                name: r.name, category: 'Блюдо (кулинария)',
                weight: r.weight || 0.5, price: r.price || 0, armor: null, dmg: null,
                effect: r.effect || '', slot: null
            });
        });
        if (root.failedDish) {
            out.push({
                name: root.failedDish.name, category: 'Блюдо (кулинария)',
                weight: root.failedDish.weight || 1, price: root.failedDish.price || 0,
                armor: null, dmg: null, effect: root.failedDish.effect || '', slot: null
            });
        }
        (root.alchemyPremadePotions || []).forEach(p => {
            out.push({
                name: p.name, category: p.category, weight: p.weight, price: p.price,
                armor: null, dmg: null, effect: p.effect, slot: null, alchemyEffects: p.alchemyEffects
            });
        });
        // Крафтящиеся свитки — все заклинания, которые игрок может выучить и записать сам.
        const TIER_PRICE = { 1: 15, 2: 30, 3: 45, 4: 60 };
        if (root.spellsData) {
            Object.keys(root.spellsData).forEach(school => {
                [1, 2, 3, 4].forEach(tier => {
                    (root.spellsData[school][tier] || []).forEach(sp => {
                        if (root.isSustainSpell && root.isSustainSpell(sp.desc)) return; // свитков заклинаний «на поддержании» нет
                        out.push({
                            name: 'Свиток: ' + sp.name, category: 'Свитки (крафтящиеся)',
                            weight: 0.1, price: TIER_PRICE[tier], armor: null, dmg: null,
                            effect: sp.desc || '', slot: null
                        });
                    });
                });
            });
        }
        return out;
    }

    const api = { rareBanditItem, rareBanditRoll, ordinary, banditDrops, banditRobe, getBanditGearPool, rollFromText, extraItems, rollForEnemy, generate, familyOf, makeEnchantment, enchantLoot, findByName, toLoot, rollThrownLoot, ammoNameFor, ammoItem, quiverFor, withQuiver, describeEquip };
    root.EnemyLoot = api;
    root.EnemyGear = { generate, familyOf };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
