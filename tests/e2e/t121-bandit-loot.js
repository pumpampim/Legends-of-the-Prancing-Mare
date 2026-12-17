const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = (f) => fs.readFileSync(require('node:path').resolve(__dirname, '../..', f + '.js'), 'utf8');
let level, seed;
const math = Object.create(Math);
math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const ctx = vm.createContext({
  Math: math,
  calcAbilityMod: (x) => Math.floor((x - 10) / 2),
  console,
  el: () => ({ value: level }),
  escapeHtml: String,
  stripUndefinedDeep: (x) => x,
  genId: () => 1,
});
ctx.window = ctx;
for (const file of [
  'items-data',
  'smithing-data',
  'unique-weapons-data',
  'spell-data',
  'enemies-data',
  'combat-bonuses',
  'enemy-perks',
  'enemy-loot',
])
  vm.runInContext(read(file), ctx, { filename: file });
const run = (s) => vm.runInContext(s, ctx);
const src = read('gm-src/08-attacks-loot-gens');
const pool = [...ctx.allItems, ...ctx.EnemyLoot.extraItems(), ...ctx.uniqueWeaponsData];
ctx.gmAllItems = pool;
run(src);
const make = run(
  'mage => { if (mage) { generateMageBandit(); return lastGeneratedMageBandit; } generateBandit(); return lastGeneratedBandit; }',
);
const db = run('enemiesData');
const issues = new Set();
const sample = process.env.BANDIT_SERIES === '1' ? 300 : 12;
const named = new Set(
  pool
    .filter(
      (i) =>
        i.unique ||
        /^Уникальн|Азидал|Маски жрецов|Даэдрические артефакты|Броня гильдий|Оружие гильдий|Броня Соратников|Броня Мораг/.test(
          i.category,
        ),
    )
    .map((i) => i.name),
);
const magic = new Set(pool.filter((i) => i.category === 'Магические одеяния').map((i) => i.name));
for (level of [3, 20, 50])
  for (const mage of [false, true]) {
    const e = { ...db.find((i) => i.name === (mage ? 'Бандит-маг' : 'Бандит')), level };
    for (const mode of ['equip', 'kit', 'gm', 'player']) {
      seed = 271828 + level + Number(mage);
      const hits = [0, 0, 0, 0];
      for (let n = 0; n < sample; n++) {
        let items;
        if (mode === 'gm') items = ctx.rollEnemyCorpseLoot(e).items;
        else if (mode === 'player')
          items = ctx.EnemyLoot.rollFromText(e.loot, { pool, level, enemy: e }).items;
        else {
          const b = make(mage);
          items =
            mode === 'kit'
              ? b.lootItems
              : (mage ? [b.weaponNote] : [...b.equip.hands, ...b.equip.worn]).map(
                  (name) => pool.find((i) => i.name === name) || { name },
                );
        }
        for (const [j, test] of [
          (i) => named.has(i.name),
          (i) => magic.has(i.name),
          (i) => i.price >= 500,
          (i) => /безупреч/i.test(i.name),
        ].entries()) {
          const hit = items.find(test);
          if (hit) {
            hits[j]++;
            if (!j || (j === 1 && !mage)) issues.add(hit.name);
          }
        }
      }
      assert.equal(hits[0], 0, [...issues].join(', '));
      if (mage && mode === 'equip') assert.equal(hits[1], sample);
      if (!mage) assert.equal(hits[1], 0, 'Магическая одежда у воина');
      if (mode !== 'equip') {
        if (level < 38) assert.equal(hits[2] + hits[3], 0, 'Дорогая добыча у рядового');
        else if (sample === 300) assert.ok(hits[2] <= 15 && hits[3] <= 15, 'Слишком частая редкая добыча');
      }
      console.log(level, mage ? 'маг' : 'воин', mode, hits.join('/'));
    }
  }
// Оба пути обыска и кража должны передавать имя, а не только уровень.
assert.equal(
  (read('cloud').match(/rollFromText\(enemies\[idx\].loot, .*enemy: enemies\[idx\]/g) || []).length,
  2,
);
const api = ctx.EnemyLoot;
assert.equal(
  api.banditRobe({ name: 'Капюшон эксперта', category: 'Магические одеяния', price: 641 }, 3),
  false,
);
assert.equal(api.ordinary({ name: 'Лук Фроки' }), false);
assert.equal(api.ordinary({ name: 'Лук бич магов' }), false);
const fixed = { name: 'Бандит', corpseLoot: { items: [{ name: 'Лук Фроки' }] }, level: 3, hp: 1 };
assert.equal(
  ctx.banditEnemyObj({ ...fixed, lootItems: fixed.corpseLoot.items }).corpseLoot.items[0].name,
  'Лук Фроки',
);
for (const enemy of [undefined, { name: 'Драугр' }]) {
  const gems = [{ category: 'Драгоценные камни', name: 'Безупречный рубин', price: 350 }];
  assert.equal(api.rollFromText('драг. камни', { pool: gems, level: 3, enemy }).items[0].name, gems[0].name);
}
const expensiveBow = { name: 'Стеклянный лук', slot: 'ranged', price: 820 };
const gem = { name: 'Безупречный гранат', price: 150 };
const rare = api.banditDrops([gem, expensiveBow], 50, true);
assert.equal(rare.length, 1);
assert.equal(rare[0].name, expensiveBow.name);
