// Захват душ: метка на живом (смерть от мастера / от удара игрока / после окончания метки) и труп.
const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
  const { gm, players, code, H, wait } = await S.setupSession();
  const pl = players[0];
  const sk = 'sessions/' + code;
  for (let i = 0; i < 4; i++) await S.gmAddEnemy(gm, 'Волк');
  await S.gmGive(gm, 'Крохотный камень душ', 4);
  const ids = H.store[sk].doc.enemies.map(e => e.id);
  assert.equal(ids.length, 4);
  assert.equal(new Set(ids).size, 4);
  const poll = { polling: 100, timeout: 15000 };
  await pl.waitForFunction(ids => {
    const targets = getSoulLivingTargets().map(e => e.id);
    return ids.every(id => targets.includes(id)) &&
      playerInventory.some(i => i.name === 'Крохотный камень душ' && i.count === 4);
  }, ids, poll);
  async function nextTurn() {
    const previous = await pl.evaluate(() => {
      const key = turnKeyNow();
      window.nextTurn();
      return key;
    });
    await pl.waitForFunction(key => turnKeyNow() !== key, previous, poll);
    await waitStored('обработка хода мастером', () => {
      const session = H.store[sk].doc;
      return session.enemyTickDone === session.sessionTickCounter;
    });
  }
  const waitFilled = count => pl.waitForFunction(n => playerInventory.some(
    i => i.name === 'Заполненный крохотный камень душ' && i.count === n), count, poll);
  const enemy = id => H.store[sk].doc.enemies.find(e => e.id === id);
  async function waitStored(label, ready) {
    const deadline = Date.now() + poll.timeout;
    while (!ready()) {
      if (Date.now() >= deadline) throw new Error('Нет записи в стенде: ' + label);
      await wait(poll.polling);
    }
  }
  const inv = () => pl.evaluate(() => playerInventory.filter(i => /камень душ/.test(i.name)).map(i => i.name + '×' + i.count).join(', '));
  await pl.evaluate(() => { characterLevel = 80; document.querySelectorAll('[data-raw-val]').forEach(e => e.setAttribute('data-raw-val', 100)); updateAll(); learnSpellIntoBook('conj', 'Захват душ'); window.__al = []; window.alert = m => window.__al.push(String(m)); window.alchToast = m => window.__al.push('TOAST ' + m); });
  const cast = (eid) => pl.evaluate((eid) => {
    document.getElementById('cur-mp').value = 999; window.__al = [];
    const card = Array.from(document.querySelectorAll('.spell-card')).find(c => c.querySelector('.spell-name-select').value === 'Захват душ');
    const sel = card.querySelector('.spell-target-select'); populateSpellTargetSelect(sel);
    const opts = Array.from(sel.options).map(o => o.text);
    sel.value = 'corpse:' + eid;
    if (!sel.value) throw new Error('Нет цели ' + eid + ': ' + JSON.stringify(opts));
    castCustomSpell(card.id.replace('card-', ''), false);
    return { opts, al: window.__al.slice() };
  }, eid);
  async function mark(id) {
    const result = await cast(id);
    console.log('метка', id, result.opts.filter(o => /Волк/.test(o)), result.al);
    // castCustomSpell запускает транзакцию асинхронно. Следующая запись заменяет весь массив.
    await waitStored('метка ' + id, () => enemy(id).soulTrap?.uid === 'p1');
  }
  async function setHp(id, curHp, diedAtTurn) {
    const patch = diedAtTurn === undefined ? { curHp } : { curHp, diedAtTurn };
    const enemies = H.store[sk].doc.enemies.map(e => e.id === id ? { ...e, ...patch } : e);
    await gm.evaluate(([code, enemies]) =>
      firebase.firestore().collection('sessions').doc(code).update({ enemies }), [code, enemies]);
    await pl.waitForFunction(([id, hp]) =>
      CloudSync.getSessionData()?.enemies.find(e => e.id === id)?.curHp === hp, [id, curHp], poll);
  }
  const al = () => pl.evaluate(() => window.__al);
  let ok = true; const check = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) ok = false; };

  // 1. метка на живого, убивает мастер
  // Регрессия: раньше через 1200 мс мастер менял здоровье до сохранения метки.
  // Задерживаем одну запись, оставляя исходную транзакцию и все проверки.
  await pl.evaluate(() => {
    const original = CloudSync.markSoulTrapTarget;
    CloudSync.markSoulTrapTarget = async function (...args) {
      CloudSync.markSoulTrapTarget = original;
      await new Promise(resolve => setTimeout(resolve, 1800));
      return original.apply(this, args);
    };
  });
  await mark(ids[0]);
  check(/Крохотный камень душ×4/.test(await inv()), 'камень не тронут до смерти: ' + await inv());
  await setHp(ids[0], 0, H.store[sk].doc.sessionTurnCounter || 0);
  await waitFilled(1);
  await waitStored('soulTaken', () => enemy(ids[0]).soulTaken === true);
  console.log('  ', JSON.stringify(await al()));
  check(/Заполненный крохотный камень душ×1/.test(await inv()) && /^Крохотный камень душ×3/.test(await inv()), 'после смерти от мастера: ' + await inv());
  check(enemy(ids[0]).soulTaken === true, 'soulTaken');

  // 2. метка, игрок добивает обычным ударом
  await nextTurn();
  await mark(ids[1]);
  await setHp(ids[1], 1);
  await nextTurn();
  // Фиксируем броски одного удара: случайные промахи могли вывести цель за срок метки.
  await pl.evaluate(() => {
    const roll = window.rollPlayerAttack;
    window.rollPlayerAttack = () => {
      window.rollPlayerAttack = roll;
      const random = Math.random;
      const dice = [0.99, 0];
      Math.random = () => dice.length ? dice.shift() : random();
      try { return roll(); } finally { Math.random = random; }
    };
  });
  const [attack] = await S.plAttack(pl, ids[1], 'melee', { tries: 1 });
  if (!attack.hit) throw new Error('Волк не получил удар: ' + JSON.stringify(attack));
  await waitFilled(2);
  await waitStored('смерть от удара до окончания метки', () => {
    const wolf = enemy(ids[1]);
    return wolf.curHp === 0 && wolf.diedAtTurn <= wolf.soulTrap.until && wolf.soulTaken === true;
  });
  check(/Заполненный крохотный камень душ×2/.test(await inv()), 'после удара игрока: ' + await inv());

  // 3. метка истекла: умер через 6 ходов
  await nextTurn();
  await mark(ids[2]);
  const until = enemy(ids[2]).soulTrap.until;
  await setHp(ids[2], 0, until + 1);
  check(/Заполненный крохотный камень душ×2/.test(await inv()), 'после окончания метки камень не заполнен: ' + await inv());

  // 4. труп
  await setHp(ids[3], 0, H.store[sk].doc.sessionTurnCounter || 0);
  await nextTurn();
  const r = await cast(ids[3]); await waitFilled(3);
  console.log('  ', r.al);
  check(/Заполненный крохотный камень душ×3/.test(await inv()), 'труп: ' + await inv());

  // 5. перезагрузка — инвентарь из облака
  await waitStored('инвентарь', () => H.store['characters/p1'].doc.inventory?.some(
    i => i.name === 'Заполненный крохотный камень душ' && i.count === 3));
  await pl.reload();
  await waitFilled(3);
  check(/Заполненный крохотный камень душ×3/.test(await inv()), 'после перезагрузки: ' + await inv());
  console.log('log', JSON.stringify(H.store[sk].doc.combatLog.slice(-6).map(x => x.text)));
  check(!H.issues.length, 'ошибки стенда: ' + JSON.stringify(H.issues).slice(0, 1500));
  console.log(ok ? 'ALL OK' : 'HAS FAILS');
  await H.close();
})();
