// Shared setup: GM creates session, player creates character and joins.
const H = require('./lib');
const wait = ms => new Promise(r => setTimeout(r, ms));

async function until(label, condition, timeout = 20000) {
  const end = Date.now() + timeout;
  while (!await condition()) {
    if (Date.now() >= end) throw new Error('Не дождались состояния: ' + label);
    await wait(100);
  }
}

async function setupSession(opts = {}) {
  await H.launch();
  const gm = await H.openPage('gm.html', { uid: 'gm1', email: 'gm@x', displayName: 'Мастер' }, { ...opts.screen, tag: 'GM' });
  await gm.evaluate(mode => {if(mode)document.getElementById('gm-world-mode').value=mode;window.createSession();},opts.worldMode||null);
  await gm.waitForFunction(() => !!localStorage.getItem('ttrpg_gm_session_code'));
  const code = await gm.evaluate(() => localStorage.getItem('ttrpg_gm_session_code'));
  const players = [];
  for (const p of (opts.players || [{ uid: 'p1', name: 'Бьорн', race: 'nord', sign: 'warrior', stats: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 } }])) {
    const pg = await H.openPage('index.html', { uid: p.uid, email: p.uid + '@x', displayName: p.name }, { ...opts.screen, tag: p.uid });
    await pg.evaluate((p) => {
      try { window.dismissOnboarding && window.dismissOnboarding(); } catch (e) {}
      document.getElementById('char-name').value = p.name;
      const r = document.getElementById('char-race'); r.value = p.race; window.onRaceChanged();
      const s = document.getElementById('char-sign'); s.value = p.sign; window.onSignChanged();
      for (const k in p.stats) { const el = document.getElementById('stat-' + k); el.setAttribute('data-raw-stat', p.stats[k]); }
      updateAll(); saveLocalStorage(true);
    }, p);
    await until('лист ' + p.uid, () => H.store['characters/' + p.uid]?.doc.name === p.name);
    await pg.evaluate((code) => { document.getElementById('session-code-input').value = code; window.joinSession(); }, code);
    await pg.waitForFunction(uid => CloudSync.getSessionData()?.participants?.[uid]?.name, p.uid);
    await gm.waitForFunction(name => document.getElementById('gm-party-list').textContent.includes(name), p.name);
    players.push(pg);
  }
  return { gm, players, code, H, wait };
}

// Snapshot of player sheet computed values
async function sheet(pg) {
  return pg.evaluate(() => {
    const v = id => { const e = document.getElementById(id); return e ? (e.value !== undefined && e.tagName !== 'SPAN' && e.tagName !== 'DIV' ? e.value : e.innerText) : null; };
    return {
      lvl: characterLevel, str: v('stat-str'), dex: v('stat-dex'), con: v('stat-con'), int: v('stat-int'), wis: v('stat-wis'), cha: v('stat-cha'),
      maxHp: v('max-hp'), curHp: v('cur-hp'), maxMp: v('max-mp'), curMp: v('cur-mp'), armor: v('armor-total'), speed: v('val-speed'),
      maxW: v('weight-max-display'), curW: v('weight-current'), dmg: v('main-panel-dmg'), res: v('resistances-display'),
      calc: window.lastWeaponCombatCalc
    };
  });
}

module.exports = { setupSession, sheet, wait, until };

async function gmAddEnemy(gm, name, overrides) {
  const selected = await gm.evaluate(([name, ov]) => {
    const idx = window.enemiesData.findIndex(e => e.name === name);
    window.gmSelectEnemyDb(idx);
    if (ov) for (const k in ov) { const el = document.getElementById(k); if (el) el.value = ov[k]; }
    window.addEnemy();
    return idx;
  }, [name, overrides || null]);
  // addEnemy очищает форму после записи. До этого следующая запись может потерять выбор из базы.
  await gm.waitForFunction(() => document.getElementById('enemy-name-input').value === '', null,
    { polling: 100, timeout: 15000 });
  return selected;
}
async function gmGive(gm, itemName, count, opts = {}) {
  gm.__answers = ['1', String(count || 1)];
  gm.__confirms = [!!opts.stolen, !!opts.enchant];
  return gm.evaluate(async (n) => {
    if (!window.__itemsLoaded) { window.loadGmItems(); await new Promise(r => setTimeout(r, 800)); window.__itemsLoaded = true; }
    window.gmGiveItemFromTable(n);
    await new Promise(r => setTimeout(r, 700));
  }, itemName);
}
async function plEquip(pl, itemName, slot) {
  return pl.evaluate(([n, slot]) => { const it = playerInventory.find(i => i.name === n); if (!it) return 'NOITEM ' + n; return applyItemToSlot(it, slot); }, [itemName, slot]);
}
module.exports.gmAddEnemy = gmAddEnemy; module.exports.gmGive = gmGive; module.exports.plEquip = plEquip;
// Player attack helper: tries up to N turns until hit; applies damage. Returns log.
async function plAttack(pl, targetId, action, opts = {}) {
  const out = [];
  for (let i = 0; i < (opts.tries || 8); i++) {
    const r = await pl.evaluate(([eid, action, opts]) => {
      window.renderAttackTargetSelect();
      document.getElementById('attack-target-select').value = eid;
      const sel = document.getElementById('attack-action-select');
      sel.value = action;
      if (sel.value !== action) return { err: 'no action ' + action, opts: Array.from(sel.options).map(o => o.value + '=' + o.text) };
      if (opts.power !== undefined) document.getElementById('chk-power-attack').checked = !!opts.power;
      if (opts.sneak !== undefined) document.getElementById('chk-sneak-attack').checked = !!opts.sneak;
      if (opts.enhanced !== undefined) document.getElementById('chk-enhanced-cast').checked = !!opts.enhanced;
      const before = (window.__dlgCount || 0);
      window.rollPlayerAttack();
      const t = document.getElementById('attack-roll-text').innerText.replace(/\n/g, ' ');
      const pa = pendingPlayerAttack;
      if (pa) { window.attackStepNext(); const prev = document.getElementById('attack-preview-line').textContent; return { hit: true, t, dmg: pa.dmg, dmgType: pa.dmgType, pen: pa.penetrationPct, trueDmg: pa.trueDmg, prev, log: pa.logText }; }
      return { hit: false, t };
    }, [targetId, action, { power: opts.power, sneak: opts.sneak, enhanced: opts.enhanced }]);
    out.push(r);
    if (r.err) break;
    if (r.hit) {
      if (opts.apply !== false) { await pl.evaluate(() => window.applyPlayerAttackDamage()); await wait(700); }
      break;
    }
    await pl.evaluate(() => { const b = document.getElementById('attack-step-btn'); if (b && b.style.display !== 'none') window.attackStepNext(); });
    if (opts.nextTurn) await opts.nextTurn();
    else await gmNextTurn(pl);
  }
  return out;
}
async function gmNextTurn(pl) {
  const expected = await pl.evaluate(() => {
    const n = (CloudSync.getSessionData().sessionTickCounter || 0) + 1;
    window.nextTurn();
    return n;
  });
  await pl.waitForFunction(n => CloudSync.getSessionData().enemyTickDone === n &&
    sessionTurnSync.tick === n && !document.querySelector('[data-combat-step]:disabled'), expected);
}
module.exports.plAttack = plAttack; module.exports.gmNextTurn = gmNextTurn;
async function gmAttack(gm, enemyId, targetUid, action, opts = {}) {
  const out = [];
  for (let i = 0; i < (opts.tries || 10); i++) {
    const r = await gm.evaluate(async ([eid, uid, action, opts]) => {
      if (typeof populateGmAttackSelects === "function") populateGmAttackSelects();
      document.getElementById('gm-attack-attacker-select').value = eid; window.onGmAttackAttackerPicked();
      document.getElementById('gm-attack-target-select').value = uid;
      const as = document.getElementById('gm-attack-action-select'); as.value = action;
      if (as.value !== action) return { err: 'no action', opts: Array.from(as.options).map(o => o.value + '=' + o.text) };
      if (opts.status !== undefined) document.getElementById('gm-attack-status-select').value = opts.status;
      if (opts.shield !== undefined) { const c = document.getElementById('gm-attack-shield-block'); if (c) c.checked = !!opts.shield; }
      window.rollGmAttack();
      const t = document.getElementById('gm-attack-roll-text').innerText.replace(/\n/g, ' ');
      await new Promise(r => setTimeout(r, 300));
      const prev = (document.getElementById('gm-attack-preview') || {}).textContent;
      const hit = /Попадание/.test(t);
      if (hit || opts.applyMiss) { window.applyGmAttackDamage(); await new Promise(r => setTimeout(r, 700)); }
      return { hit, t, prev };
    }, [enemyId, targetUid, action, opts]);
    out.push(r);
    if (r.err || r.hit || opts.once) break;
  }
  return out;
}
module.exports.gmAttack = gmAttack;
