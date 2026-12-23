const assert = require('node:assert/strict');
const { setupSession } = require('./setup');
(async () => {
  const { players: [pc], H } = await setupSession();
  try {
    const report = await pc.evaluate(() => {
      const added = [...uniqueWeaponsData.filter(i => i.sourceCell), ...uniqueGearData];
      const items = [...allItems, ...uniqueWeaponsData];
      if (added.length !== 109) throw Error('Ожидалось 109 записей каталога');
      if (!added.some(item => item.sourceCell === 'F29' && item.damage === 21 && item.weaponType === 'twohand_greatsword')) throw Error('Нет табличного Бладскала');
      for (const item of added) {
        if (!item.location || !item.price || !item.slot) throw Error('Неполная запись: ' + item.name);
        const variants = items.filter(other => other.name === item.name);
        if (variants.length === 1) continue;
        const ids = variants.map(variant => variant.id);
        if (ids.some(id => !id) || new Set(ids).size !== variants.length) throw Error('Неразличимые записи: ' + item.name);
      }
      const fists = added.filter(i => isKastetItem(i));
      if (fists.length !== 5 || fists.some(i => weaponTypeToSelectValue(i.weaponType) !== 'unarmed')) throw Error('Кастеты');
      const put = name => {
        const proto = allItems.find(i => i.name === name);
        if (!proto) throw Error(name);
        const item = { ...proto, itemId: name, location: 'Север' };
        playerInventory.push(item);
        equippedSlots[item.slot === 'amulet' ? 'neck' : item.slot] = name;
        return item;
      };
      const get = getEquipmentEnchantBonuses;
      const helm = put('Шлем ветров');
      put('Броня мороза'); put('Сапоги буранов'); put('Наручи могильщика');
      if (gearFullSetOn(helm)) throw Error('Чужие наручи дали комплект');
      const cold = get().resistFrost;
      put('Перчатки метели');
      const frost = get().resistFrost - cold;
      equippedSlots.gloves = null;
      const after = get().resistFrost - cold;
      put('Кольцо охотника');
      const poison = get().resistPoison;
      put('Амулет Кин');
      const pair = get().resistPoison - poison;
      renderGearSets();
      if (!document.getElementById('active-gear-sets').textContent.includes('Кин')) throw Error('Нет бонуса пары');
      equippedSlots.ring = null;
      const single = get().resistPoison - poison;
      renderGearSets();
      if (document.getElementById('active-gear-sets').textContent.includes('Кин')) throw Error('Бонус остался');
      put('Азидалова броня возмездия'); put('Азидаловы перчатки оберега'); put('Азидаловы сапоги хождения по воде');
      const skill = gearSkillPoints('Зачарование');
      put('Азидалово кольцо некромантии');
      const relics = gearSkillPoints('Зачарование') - skill;
      for (const [id, parts] of Object.entries(GEAR_SETS)) {
        for (const [slot, names] of Object.entries(parts)) {
          const item = put(names[0]);
          if (equippedSlots[slot] !== item.itemId) throw Error(id + slot);
        }
        if (!gearSetActive(id)) throw Error(id);
        if (id === 'azidal') equippedSlots.ring = null;
        for (const slot of Object.keys(parts)) {
          if (!equippedSlots[slot]) continue;
          const old = equippedSlots[slot];
          equippedSlots[slot] = null;
          if (gearSetActive(id) !== (id === 'дезертира Стражи Рассвета')) throw Error(id + slot);
          equippedSlots[slot] = old;
        }
      }
      return { frost, after, pair, single, relics };
    });
    assert.deepEqual(report, { frost: 40, after: 0, pair: 25, single: 0, relics: 10 });
    assert.deepEqual(H.issues, []);
    console.log('Проверены комплекты', report);
  } finally { await H.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
