'use strict';

const assert = require('node:assert/strict');

module.exports = async function weaponSlow({ gm, pc, observer = pc, tab = gm, session, read, ready }) {
  await gm.evaluate(path => firebase.firestore().collection('sessions').doc(path.split('/')[1]).update({ enemies: [] }), session);
  await pc.waitForFunction(() => CloudSync.getSessionData()?.enemies?.length === 0);
  await pc.evaluate(() => {
    finishCreation();
    const bow = { itemId: 'Лук Фроки', name: 'Лук Фроки', slot: 'ranged', count: 1,
      weight: 7, price: 100, weaponDmg: 8, effect: 'Наносит 10 доп. урона выносливости цели за попадание.' };
    const arrows = { itemId: 'Стрела для теста', name: 'Стрела для теста', count: 10, ammoDmg: 1, weight: 0 };
    const quiver = { itemId: 'Колчан для стрел', name: 'Колчан для стрел', count: 1, sheathKind: 'quiverArrows' };
    playerInventory.push(bow, arrows, quiver);
    sheathEquip('belt1', quiver.itemId);
    enrichItemFromDb(bow);
    if (!applyItemToSlot(bow, 'ranged')) throw new Error('Лук не экипирован');
    equippedSlots.ammo = arrows.itemId;
    renderAttackActionSelect();
    saveLocalStorage(true);
  });
  assert.deepEqual(await pc.evaluate(() => {
    const bow = playerInventory.find(i => i.itemId === 'Лук Фроки');
    return [bow.weaponDmg, bow.weight, bow.price, bow.effect.includes('выносливости')];
  }), [11, 3, 150, false]);

  await gm.evaluate(path => firebase.firestore().collection('sessions').doc(path.split('/')[1]).update({
    enemies: ['a', 'b'].map(id => ({
      id, name: 'Мишень ' + id, curHp: 150, maxHp: 150, curMp: 20, speed: 30,
      statusEffects: id === 'b' ? [{ id: 'plain', name: 'Обычный эффект', turns: 4 }] : []
    })),
    grid: { w: 18, h: 12, tokens: {
      e_a: { kind: 'e', ref: 'a', x: 2, y: 2, size: 1 },
      e_b: { kind: 'e', ref: 'b', x: 2, y: 8, size: 1 }
    } }
  }), session);

  await pc.waitForFunction(() => CloudSync.getSessionData()?.enemies?.[0]?.id === 'a');
  const target = id => gm.locator('[data-enemy-id="' + id + '"]');
  async function check(id, feet, shown, expectedMovement = feet) {
    await gm.waitForFunction(([id, feet, expectedMovement]) =>
      document.querySelector('[data-enemy-id="' + id + '"] .gm-enemy-own-turn span')?.textContent.includes('Скорость: ' + feet + ' фт') &&
      GmGrid._moveLeft('e_' + id) === expectedMovement, [id, feet, expectedMovement]);
    for (const player of new Set([pc, observer])) await player.waitForFunction(([id, shown]) => {
      const row = document.querySelector('#attack-target-select option[value="' + id + '"]');
      return row && (shown ? row.textContent.includes(shown) : !row.textContent.includes('скорости'));
    }, [id, shown]);
  }
  async function ownTurn(id, kind) {
    const button = target(id).locator('[data-own-turn="' + kind + '"]');
    await button.waitFor({ state: 'attached' });
    assert.equal(await button.evaluate(b => gmSetEnemyOwnTurn(b)), true);
  }
  async function advance(kind) {
    const result = await gm.evaluate(kind => gmAdvanceTurn(kind), kind);
    assert.equal(result.skipped, false);
    await pc.waitForFunction(([turn, round]) =>
      CloudSync.getSessionData()?.enemyTickDone === turn + round && sessionTurnSync.tick === turn + round, [result.turn, result.round]);
  }
  async function attack(hit, mode = 'ranged') {
    const outcome = await pc.evaluate(([hit, mode]) => {
      const target = document.getElementById('attack-target-select');
      target.value = 'a';
      document.getElementById('attack-action-select').value = mode;
      const original = Math.random, dice = hit ? [0.99, 0] : [0, 0.99];
      Math.random = () => dice.length ? dice.shift() : original();
      try { rollPlayerAttack(); } finally { Math.random = original; }
      const step = document.getElementById('attack-step-btn');
      const rolled = step.style.display !== 'none';
      attackStepNext();
      return { rolled, applied: !!pendingPlayerAttack, preview: document.getElementById('attack-preview-line').textContent };
    }, [hit, mode]);
    assert.ok(outcome.rolled, 'Проверка попадания не запустилась');
    assert.equal(outcome.applied, hit);
    if (hit) {
      assert.match(outcome.preview, mode === 'ranged' ? /Лук Фроки.*−10 фт/ : /Кирка Белый Иней.*−50%/);
      await pc.evaluate(() => {
        applyPlayerAttackDamage();
        applyPlayerAttackDamage();
      });
      await pc.waitForFunction(() => pendingPlayerAttack === null);
    }
  }

  await attack(false);
  await pc.waitForFunction(() => CloudSync.getSessionData()?.combatLog?.some(log => log.text.includes('Мишень a') && log.text.includes('промах')));
  await check('a', 30);
  assert.equal((await read(session)).enemies[0].curHp, 150);
  await advance('turn');
  await attack(true);
  await check('a', 30, 'следующий ход');
  const firstHit = (await read(session)).enemies[0];
  assert.ok(firstHit.curHp < 150);
  assert.equal(firstHit.curMp, 20);
  assert.deepEqual(firstHit.weaponSlows, [{ source: 'Лук Фроки', feet: 10, turn: 1 }]);

  await ownTurn('b', 'start');
  await ownTurn('b', 'end');
  await advance('round');
  await check('b', 30);
  await check('a', 30, 'следующий ход');
  assert.equal((await read(session)).enemies[1].statusEffects[0].turns, 2);

  await ownTurn('a', 'start');
  await check('a', 20, 'этот ход');
  await Promise.all([gm.reload(), observer.reload()]);
  await ready(observer);
  await check('a', 20, 'этот ход');
  await gm.evaluate(() => GmGrid._place('e_a', 4, 2));
  await gm.waitForFunction(() => GmGrid._moveLeft('e_a') === 10);
  await pc.waitForFunction(() => CloudSync.getSessionData()?.grid?.tokens?.e_a?.mv?.ft === 10);
  await advance('turn');
  await check('a', 20, 'этот ход', 10);

  // Повторное попадание посреди замедленного хода сохраняет текущий эффект и назначает следующий.
  await attack(true);
  await pc.waitForFunction(() => CloudSync.getSessionData()?.enemies?.[0]?.weaponSlows?.length === 2);
  const end = '[data-enemy-id="a"] [data-own-turn="end"]';
  const requests = await Promise.all([gm, tab].map(page => page.locator(end).evaluateHandle(b => {
    // У каждой вкладки остаётся снимок завершения одного и того же хода.
    const actor = document.createElement('div');
    actor.dataset.enemyId = b.closest('[data-enemy-id]').dataset.enemyId;
    actor.append(b.cloneNode());
    return actor.firstChild;
  })));
  const ends = await Promise.all(requests.map(button => button.evaluate(b => gmSetEnemyOwnTurn(b))));
  assert.equal(ends.filter(Boolean).length, 1);
  await Promise.all(requests.map(button => button.dispose()));
  await check('a', 30, 'следующий ход');
  await ownTurn('a', 'start');
  await check('a', 20, 'этот ход');
  await ownTurn('a', 'end');

  await Promise.all([gm.reload(), observer.reload()]);
  await ready(observer);
  await check('a', 30);
  await check('b', 30);
  await pc.waitForFunction(() => CloudSync.getSessionData()?.combatLog?.filter(log => log.text.includes('Оружейное замедление снято')).length === 2);
  const result = await read(session);
  assert.deepEqual(result.enemies[0].weaponSlows, []);
  assert.equal(result.enemies[1].statusEffects[0].turns, 1);
  assert.equal(result.combatLog.filter(log => log.text.includes('следующий ход цели: «Лук Фроки»')).length, 2);
  assert.equal(result.combatLog.filter(log => log.text.includes('Оружейное замедление снято')).length, 2);

  await advance('turn');
  await pc.evaluate(() => {
    const source = window.uniqueWeaponsData.find(i => i.name === 'Кирка Белый Иней');
    const pickaxe = { ...source, itemId: source.name, count: 1 };
    playerInventory.push(pickaxe);
    if (!applyItemToSlot(pickaxe, 'melee')) throw new Error('Кирка не экипирована');
  });
  await advance('turn');
  await attack(true, 'melee');
  await check('a', 30, 'следующий ход');
  await ownTurn('a', 'start');
  await check('a', 15, 'этот ход');
  await ownTurn('a', 'end');
  await check('a', 30);
  console.log('OK weapon slow, confirmed hits, independent target turns, movement budget, reload and duplicate completion');
};
