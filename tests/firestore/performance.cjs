'use strict';
const assert = require('node:assert/strict');
const { origin, opener, run } = require('./site.cjs');
const median = values => values.slice().sort((a,b) => a-b)[Math.floor(values.length/2)];

async function measure(page, path) {
  const cdp = await page.context().newCDPSession(page);
  // Одинаковый профиль сети для обеих версий, пропускная способность в байтах/с.
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {offline:false, latency:20, downloadThroughput:2500000, uploadThroughput:1250000});
  let requests = 0;
  page.on('request', r => {
    if (['8181','9099'].includes(new URL(r.url()).port)) requests++;
  });
  const samples = [];
  for (let i = 0; i < 5; i++) {
    requests = 0;
    await page.reload({waitUntil:'load'});
    if (path === 'index') await page.waitForFunction(() => CloudSync.isDataReady() && CloudSync.getSessionData()?.status === 'active');
    if (path === 'gm') await page.waitForFunction(() => document.getElementById('gm-party-list').textContent.includes('Бьорн'));
    await page.waitForTimeout(1000); // фиксированное окно учёта запросов после готовности
    const network = requests;
    await cdp.send('HeapProfiler.collectGarbage');
    const {usedSize} = await cdp.send('Runtime.getHeapUsage');
    const stats = await page.evaluate(path => {
      const nav = performance.getEntriesByType('navigation')[0];
      const files = [nav,...performance.getEntriesByType('resource')].filter(e => e.name.startsWith(location.origin + '/'));
      const map = [];
      for (let i = 0; i < 9; i++) {
        const start = performance.now();
        if (path === 'holds') mapRefresh(mapCurrent);
        else if (path === 'gm') renderGmMap(true);
        else renderPlayerMap(true);
        void document.body.offsetHeight;
        map.push(performance.now()-start);
      }
      const root = path === 'holds' ? '#holds-container' : path === 'gm' ? '#gm-map' : '#player-map';
      if (!document.querySelector(root + ' svg')) throw Error('Нет карты ' + path);
      const largest = files.sort((a,b) => b.encodedBodySize-a.encodedBodySize)[0];
      return { load: nav.loadEventEnd, bytes: files.reduce((n,f)=>n+f.encodedBodySize,0),
        files: files.length, map, largest: [new URL(largest.name).pathname, largest.encodedBodySize] };
    },path);
    samples.push({...stats, map:median(stats.map), heap:usedSize, requests:network});
  }
  const summary = Object.fromEntries(['load','bytes','files','map','heap','requests'].map(k=>[k,median(samples.map(s=>s[k]))]));
  console.log(path,JSON.stringify({summary,samples}));
}

run(async browser => {
  const errors = [], open = opener(browser,errors);
  console.log('Chromium', browser.version());
  const gm = await open('gm.html');
  await gm.waitForSelector('#no-session-block');
  await gm.evaluate(() => createSession());
  await gm.waitForFunction(() => localStorage.getItem('ttrpg_gm_session_code'));
  const player = await open('index.html');
  await player.waitForFunction(() => CloudSync.isDataReady());
  await player.evaluate(() => {
    document.getElementById('char-name').value = 'Бьорн';
    finishCreation();
  });
  await player.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
  await player.evaluate(code => {
    document.getElementById('session-code-input').value = code;
    joinSession();
  }, await gm.evaluate(() => localStorage.getItem('ttrpg_gm_session_code')));
  await player.waitForFunction(() => CloudSync.getSessionData()?.status === 'active');
  await measure(player,'index');
  await measure(gm,'gm');
  const holds = await browser.newPage();
  holds.on('pageerror', e => errors.push(e.message));
  await holds.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
  await holds.goto(origin+'/holds.html');
  await measure(holds,'holds');
  assert.deepEqual(errors,[]);
}).catch(e => { console.error(e); process.exitCode = 1; });
