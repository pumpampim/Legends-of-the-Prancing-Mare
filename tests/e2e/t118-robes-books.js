const assert = require('node:assert/strict');
const { setupSession, until } = require('./setup');

(async () => {
  const { gm, players: [p], H, code } = await setupSession();
  const doc = () => H.store['characters/p1'].doc;
  const reload = async () => {
    await p.reload();
    await p.waitForFunction(() => CloudSync.isDataReady() && CloudSync.getSessionData()?.status === 'active');
  };
  try {
    await p.evaluate(() => finishCreation());
    await until('создание', () => doc().creationState.done);
    const local = await H.openPage('index.html', null, { tag:'table' });
    const report = await local.evaluate(() => {
      cloudContinueOffline();
      dismissOnboarding();
      finishCreation();
      const schools = ['destr','alter','illus','conj','restor'];
      const idx = ['Разрушение','Изменение','Иллюзия','Колдовство','Восстановление'];
      for (const id of schools) {
        const spell = { name: 'Проба ' + id, school: id, id, baseCost: 20, desc: '', isCustom: true };
        customSpells.push(spell);
        addCustomSpell(id, spell);
      }
      const errors = [], mp = document.getElementById('cur-mp');
      const max = () => Number(document.getElementById('max-mp').value);
      const base = max();
      const robes = allItems.filter(i => i.slot === 'robe' || i.name === 'Одеяние упокоения');
      for (const d of robes) {
        const hermit = d.name === 'Рваный Балахон отшельника';
        const bonus = hermit ? 0 : +d.effect.match(/\+(\d+) маны/i)[1];
        const tier = idx.findIndex(n => d.name.endsWith('(' + n + ')'));
        const final = ['Роба разрушения','Великий созидатель','Создатель обмана','Мастер даэдра','Великий свет'].indexOf(d.name);
        addToInventory(d.name,d.name,1,d.weight,d.category,d.effect,{slot:d.slot,armorValue:d.armor});
        equipToSlotDirect(d.slot,d.name);
        if (d.slot !== 'robe' || max() !== base + bonus) errors.push([d.name,d.slot,max()-base,bonus]);
        for (const [i,id] of schools.entries()) {
          const cut = hermit && id === 'destr' ? 25 : tier >= 0 && tier === i ? (bonus - 25) / 5 : final === i ? 25 :
            d.name.startsWith('Выпускник') || (d.name === 'Одеяние упокоения' && id === 'restor') ? 20 : 0;
          const cost = Number(document.querySelector('#card-' + id + ' .spell-final-cost').value);
          mp.value = 60;
          castCustomSpell(id, false);
          if (cost !== 20 - cut / 5 || 60 - mp.value !== cost) errors.push([d.name,id,cut,cost,60-mp.value]);
        }
        unequipSlot(d.slot);
        if (max() !== base || schools.some(id => +document.querySelector('#card-' + id + ' .spell-final-cost').value !== 20)) errors.push(d.name);
      }
      return { errors, count: robes.length, base };
    });
    await local.close();
    console.log(report.count,report.errors.slice(0,8));
    assert.deepEqual(report.errors, []);
    assert.equal(report.count, 38);
    const novice = 'Одеяние новичка (Колдовство)', rest = 'Одеяние упокоения';
    const baseMp = +await p.inputValue('#max-mp');
    await p.evaluate(([n,rest]) => {
      const spell = { name:'Проба', school:'conj', id:'conj', baseCost:20, desc:'', isCustom:true };
      customSpells.push(spell);
      addCustomSpell('conj',spell);
      for (const name of [n,rest]) addToInventory(name,name,1,1,'', '');
      equipToSlotDirect('robe',n);
      saveLocalStorage(true);
    }, [novice,rest]);
    await until('одеяние', () => doc().equippedSlots.robe === novice);
    await reload();
    assert.equal(+await p.inputValue('#max-mp'), baseMp + 50);
    assert.equal(+await p.inputValue('#card-conj .spell-final-cost'), 19);
    for (const occupied of [true,false]) {
      const state = await p.evaluate(([rest, occupied]) => {
        const d = stBuildSheet();
        if (!occupied) d.equippedSlots.robe = null;
        const it = d.inventory.find(i => i.name === rest);
        it.slot = 'chest'; it.effect = '';
        d.equippedSlots.chest = rest; d.sChest = rest;
        applyCharacterData(d);
        return [equippedSlots.chest, equippedSlots.robe, playerInventory.filter(i => i.name === rest).length, getGearSpellCostCut().restor];
      },[rest,occupied]);
      assert.deepEqual(state,[null,occupied ? novice : rest,1,occupied ? 0 : 20]);
    }
    await p.evaluate(() => { unequipSlot('robe'); saveLocalStorage(true); });
    await until('снятие', () => !doc().equippedSlots.robe);
    const books = await p.evaluate(() => [0,2,3,4].map(i => skillBooksData[i]));
    gm.__answers = ['1','2']; gm.__confirms = [false];
    await gm.evaluate(n => gmGiveItemFromTable(n),books[0].name);
    await p.waitForFunction(n => playerInventory.some(i => i.name === n),books[0].name);
    await gm.evaluate(([code,b]) => firebase.firestore().collection('sessions').doc(code).update({
      'merchantStocks.books': { gold: 100, items: [{name:b.nameEn,category:b.category,qty:2,price:1,weight:1}] }
    }),[code,books[1]]);
    await p.waitForFunction(() => CloudSync.getSessionData().merchantStocks?.books);
    await p.evaluate(() => buyFromMerchant('books',0,2));
    await p.waitForFunction(n => playerInventory.some(i => i.name === n),books[1].nameEn);
    await p.evaluate(loot => applyDungeonLoot({items:[{name:loot.name,qty:2}]}),books[2]);
    await until('добыча', () => doc().inventory.some(i => i.name === books[2].name));
    await p.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
    await gm.evaluate(old => firebase.firestore().collection('characters').doc('p1').update({
      inventory: firebase.firestore.FieldValue.arrayUnion({name:'Старинная книга', itemId:old.nameEn, count:2, weight:1})
    }),books[3]);
    await reload();
    for (const b of books) {
      const r = await p.evaluate(b => {
        const item = playerInventory.find(i => [b.name,b.nameEn].includes(i.name) || i.itemId === b.nameEn);
        const input = document.getElementById('skill-' + skillNames.indexOf(b.skill));
        const values = () => [+input.dataset.rawVal,levelUpProgress,item.count];
        function click(id) {
          renderInventoryList();
          const btn = Array.from(document.querySelectorAll('button[onclick^="readSkillBook"]')).find(el => el.dataset.skillBook === id);
          if (!btn) throw Error('Нет кнопки ' + id);
          btn.click();
        }
        const before = values();
        click(item.itemId);
        const first = values();
        const alias = item.name === b.name ? b.nameEn : b.name;
        addToInventory('copy',alias,1,1,'Книга умения');
        click('copy');
        const copy = playerInventory.find(i => i.itemId === 'copy');
        const result = [before,first,values(),copy?.count];
        removeFromInventoryByName('copy',1);
        return result;
      },b);
      const [[skill,xp,count],first,second,left] = r;
      assert.deepEqual(first,[skill+1,xp+1,count-1]);
      assert.deepEqual(second,first);
      assert.equal(left,1);
    }
    assert.deepEqual(H.issues,[]);
    console.log('OK одеяния, книги и старые экземпляры');
  } catch(e) { console.log(H.issues.slice(0,2),gm.__dialogs.slice(-3),p.__dialogs.slice(-3)); throw e; } finally { await H.close(); }
})();
