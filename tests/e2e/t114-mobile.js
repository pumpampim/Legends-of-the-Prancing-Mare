const assert = require('node:assert/strict');
const H = require('./lib');

async function tap(p, selector) {
  const target = typeof selector === 'string' ? p.locator(selector) : selector;
  await target.waitFor({ timeout: 15000 });
  await target.evaluate(e => e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
  await target.tap({ timeout: 15000 });
}

async function bounds(p, screen) {
  const widths = await p.evaluate(async () => {
    await document.fonts.ready;
    return [innerWidth, document.documentElement.scrollWidth, document.body.scrollWidth];
  });
  assert.equal(Math.max(...widths), p.viewportSize().width, screen + ' ' + widths);
}

(async () => {
  await H.launch();
  try {
    const open = (file, uid) => H.openPage(file + '.html', { uid, email: uid + '@x', displayName: uid },
      { viewport: { width: 320, height: 640 }, touch: true });
    const p = await open('index', 'p1'), gm = await open('gm', 'gm');
    await p.evaluate(() => { dismissOnboarding(); finishCreation(); });
    await tap(gm, '#no-session-block h2');
    await tap(gm, '#gm-create');
    await gm.waitForFunction(() => localStorage.getItem('ttrpg_gm_session_code'));
    const code = await gm.evaluate(() => localStorage.getItem('ttrpg_gm_session_code'));
    const tab = g => tap(p, '.st-tb[data-g=' + g + ']');
    const pill = name => tap(p, p.getByRole('button', { name, exact: true }));
    await tab('fight');
    await pill('Сессия');
    await bounds(p, 'Вход');
    await tap(p, '#session-code-input');
    await p.fill('#session-code-input', code);
    await tap(p, '#join-session-btn');
    await p.waitForFunction(c => localStorage.getItem('ttrpg_session_code') === c, code);
    for (const [width, height] of [[740,360], [320,640], [360,740], [390,844], [430,932], [768,1024]]) {
      console.log(width, height);
      for (const page of [p, gm]) await page.setViewportSize({ width, height });
      await tab('hero');
      if (await p.locator('#st-hero-edit').isVisible() && !await p.locator('#char-name').isVisible()) await tap(p, '#st-hero-edit');
      await tap(p, '#char-name');
      await tap(p, '#stat-dex');
      await bounds(p, 'Лист');
      await tab('more');
      await tap(p, '.st-more-tile[data-i="1"]');
      await p.locator('#player-map svg').first().waitFor({ timeout: 15000 });
      await bounds(p, 'Карта');
      if (width === 390) {
        await tap(p, p.locator('#player-map polygon[data-hold]').first());
        await tap(p, '#player-map-back');
      }
      await tab('bag');
      if (!await p.locator('#inv-search').isVisible()) await pill('Инвентарь');
      await tap(p, '#inv-search');
      await tap(p, p.locator('.st-bag-chip').last());
      await bounds(p, 'Сумка');
      await pill('Торговля');
      await tap(p, '#sell-merchant-type');
      assert.ok((await p.locator('#sell-charm-active').boundingBox()).width >= 24);
      await tap(p, '#in-town-check');
      await tap(p, '#in-town-check');
      await bounds(p, 'Торговля');
      for (const section of ['scene', 'world', 'rewards', 'refs', 'combat']) {
        await tap(gm, '#gm-dashboard [data-gm-tab=' + section + ']');
        await bounds(gm, section);
      }
    }
    assert.deepEqual(H.issues, []);
    console.log('PASS mobile');
  } finally { await H.close(); }
})();
