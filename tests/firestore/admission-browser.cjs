'use strict';
// Run with firebase.admission.json. Serve all app files from this checkout only.
const assert = require('node:assert/strict');
const { opener, run, endpoint, origin } = require('./site.cjs');
async function scenario(browser) {
  const errors = [];
  const open = opener(browser, errors);
  const gm = await open('gm.html');
  const player = await open('index.html');
  const join = code => player.evaluate(code => {
    document.getElementById('session-code-input').value = code;
    return window.joinSession();
  }, code);
  const message = text => player.waitForFunction(text =>
    document.getElementById('session-join-error').textContent.includes(text), text);
  const connected = () => player.waitForFunction(() => CloudSync.isInSession() && CloudSync.getSessionData()?.status === 'active');
  async function create(mode) {
    await gm.waitForSelector('#no-session-block');
    if (!await gm.isVisible('#gm-create')) await gm.click('#no-session-block h2');
    await gm.waitForSelector('#gm-create');
    if (mode) await gm.selectOption('#gm-join-mode', mode);
    else assert.equal(await gm.inputValue('#gm-join-mode'), 'approval');
    await gm.click('#gm-create');
    await gm.waitForSelector('#gm-active-mode');
    const code = await gm.textContent('#gm-session-code');
    assert.match(code, /^\d{6}$/);
    return code;
  }
  const code = await create();
  // One deliberately unavailable HTTP response. No write should be issued or
  // automatically repeated by the client when the service is unavailable.
  let calls = 0;
  const outage = async route => {
    calls++;
    await route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': origin } });
  };
  await player.route(endpoint, outage);
  await join(code);
  await message('Проверь сеть');
  assert.equal(calls, 1);
  assert.equal(await player.isEnabled('#join-session-btn'), true);
  assert.equal(await player.evaluate(() => CloudSync.isInSession() || CloudSync.getSessionData() !== null), false);
  await player.unroute(endpoint, outage);
  console.log('OK service unavailable, no partial membership');
  await join(code);
  await message('Ждём');
  await player.reload();
  await message('Ждём');
  assert.equal(await player.evaluate(() => CloudSync.getSessionData()), null);
  await gm.reload();
  await gm.getByRole('button', { name: 'Отклонить', exact: true }).click();
  await message('отклонил');
  await player.reload();
  await message('отклонил');
  console.log('OK pending and rejection survive reload');
  await gm.getByRole('button', { name: 'Разрешить новую заявку' }).click();
  await message('разрешил');
  await join(code);
  await gm.locator('#gm-requests').getByText('Принять', { exact: true }).click();
  await connected();
  await player.reload();
  await connected();
  await gm.selectOption('#gm-active-mode', 'open');
  await player.waitForFunction(() => CloudSync.getSessionData()?.joinMode === 'open');
  const uid = await player.evaluate(() => firebase.auth().currentUser.uid);
  await gm.evaluate(id => window.gmKickPlayer(id), uid);
  await player.waitForFunction(() => !CloudSync.isInSession() && !CloudSync.getSessionData());
  await join(code);
  await message('Вернуться можно');
  assert.equal(await player.evaluate(() => CloudSync.isInSession()), false);
  console.log('OK approval, rejoin and removal');
  await gm.evaluate(() => window.closeSession());
  const openCode = await create('open');
  await join(code);
  await message('Сессия недоступна');
  assert.equal(await player.evaluate(() => CloudSync.getSessionData()), null);
  await join(openCode);
  await connected();
  assert.equal(await player.textContent('#session-code-display'), openCode);
  assert.deepEqual(errors, []);
  await player.reload();
  await connected();
  assert.equal(await player.textContent('#session-code-display'), openCode);
  assert.deepEqual(errors, []);
  console.log('OK free entry');
}

run(scenario, true).catch(err => { console.error(err); process.exitCode = 1; });
