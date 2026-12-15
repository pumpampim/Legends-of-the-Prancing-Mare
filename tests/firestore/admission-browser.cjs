'use strict';
// Run with firebase.admission.json. Serve all app files from this checkout only.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { readFileSync, existsSync } = require('node:fs');
const { resolve, sep } = require('node:path');
const { randomUUID } = require('node:crypto');
const root = resolve(__dirname, '../..');
const origin = 'http://127.0.0.1:8768';
const endpoint = 'http://127.0.0.1:5001/demo-mare-local/us-central1/sessionAdmission';
const config = `
firebase.initializeApp({ projectId: 'demo-mare-local', apiKey: 'demo', appId: 'demo' });
firebase.auth().useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
firebase.firestore().useEmulator('127.0.0.1', 8181);
window.FIREBASE_CONFIGURED = true;
`;

async function scenario(browser) {
  const errors = [];
  async function open(path) {
    const page = await browser.newPage();
    page.setDefaultTimeout(90000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', route => {
      const host = new URL(route.request().url()).origin;
      return [origin, 'http://127.0.0.1:5001', 'http://127.0.0.1:9099', 'http://127.0.0.1:8181'].includes(host)
        ? route.continue() : route.abort();
    });
    await page.goto(origin + '/' + path);
    await page.evaluate(async id => {
      await firebase.auth().createUserWithEmailAndPassword(id + '@example.test', id);
      window.dismissOnboarding?.();
    }, randomUUID());
    await page.waitForFunction(() => !!firebase.auth().currentUser);
    return page;
  }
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

(async () => {
  const site = require('node:http').createServer((req, res) => {
    const path = new URL(req.url, origin).pathname;
    const file = resolve(root, '.' + decodeURIComponent(path));
    if (!file.startsWith(root + sep) || !existsSync(file) || !/\.(html|js|css|webp|jpg|png|woff2|woff|svg)$/.test(file)) {
      res.writeHead(404).end();
      return;
    }
    const mime = { html: 'text/html', js: 'application/javascript', css: 'text/css' };
    res.setHeader('Content-Type', mime[file.split('.').pop()] || 'application/octet-stream');
    if (path === '/firebase-config.js') return res.end(config);
    if (path === '/session-admission.js') return res.end(readFileSync(file, 'utf8')
      .replace(/const endpoint = '[^']*'/, "const endpoint = '" + endpoint + "'"));
    res.end(readFileSync(file));
  });
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    await new Promise(resolve => site.listen(8768, '127.0.0.1', resolve));
    await scenario(browser);
  } finally { site.close(); await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
