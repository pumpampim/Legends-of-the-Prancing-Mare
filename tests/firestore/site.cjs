'use strict';
// Shared loopback server for Auth and Firestore emulator scenarios.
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

function opener(browser, errors, primary=false) {
  return async function open(path, id = randomUUID(), existing = false, options = {}) {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(90000);
    if(path==='index.html'&&!primary)await page.addInitScript(()=>{if(window===window.top)localStorage.setItem('mare_scene_start','sheet');});
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', route => {
      const host = new URL(route.request().url()).origin;
      return [origin, 'http://127.0.0.1:5001', 'http://127.0.0.1:9099', 'http://127.0.0.1:8181'].includes(host)
        ? route.continue() : route.abort();
    });
    await page.goto(origin + '/' + path);
    await page.evaluate(async ([id, existing]) => {
      // null — вторая вкладка в уже авторизованном контексте.
      if (id !== null) await firebase.auth()[existing ? "signInWithEmailAndPassword" : "createUserWithEmailAndPassword"](id + '@example.test', id);
      window.dismissOnboarding?.();
    }, [id, existing]);
    await page.waitForFunction(() => !!firebase.auth().currentUser);
    return page;
  }
}
async function run(scenario, admission = false) {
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
    if (admission && path === '/session-admission.js') return res.end(readFileSync(file, 'utf8')
      .replace(/const endpoint = '[^']*'/, "const endpoint = '" + endpoint + "'"));
    res.end(readFileSync(file));
  });
  const browser = await chromium.launch({ ...(process.env.MARE_CHROMIUM_PATH ? { executablePath: process.env.MARE_CHROMIUM_PATH } : {}), args: ['--no-sandbox'] });
  try {
    await new Promise(resolve => site.listen(8768, '127.0.0.1', resolve));
    await scenario(browser);
  } finally { site.close(); await browser.close(); }
}
module.exports = { opener, run, endpoint, origin };
