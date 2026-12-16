'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, writeFileSync, readFileSync, copyFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');

function harness(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mare-run-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  copyFileSync(join(__dirname, 'e2e/run.js'), join(dir, 'run.js'));
  return {
    add(name, source) { writeFileSync(join(dir, name), source); },
    read(name) { return readFileSync(join(dir, name), 'utf8'); },
    run(shard = 1, total = 1, args = [], env = {}) {
      const result = spawnSync(process.execPath, ['run.js', ...args], {
        cwd: dir, encoding: 'utf8', env: { ...process.env, SHARD: shard, SHARDS: total, PAR: '1', ...env }
      });
      if (result.error) throw result.error;
      return result;
    }
  };
}

test('Первая ошибка останавливает проверку без повторного запуска сценария', t => {
  const h = harness(t);
  h.add('t1.js', `
    const fs = require('node:fs');
    fs.appendFileSync('attempts', 'x');
    console.log(fs.readFileSync('attempts', 'utf8') === 'x' ? 'FAIL original' : 'OK');
  `);
  h.add('t2.js', "console.log('started'); process.exitCode = 2;");
  const result = h.run();
  assert.equal(result.status, 1);
  assert.equal(h.read('attempts'), 'x');
  assert.match(h.read('out/t1.js.log'), /^FAIL original/);
  assert.match(result.stdout, /0\/2 /);
});

test('Каждый сценарий попадает ровно в одну группу CI', t => {
  const h = harness(t);
  const names = Array.from({ length: 9 }, (_, i) => 't' + i + '.js');
  for (const name of names) h.add(name, "console.log('OK');");
  const seen = [];
  for (let shard = 1; shard <= 4; shard++) {
    const result = h.run(shard, 4);
    assert.equal(result.status, 0, result.stderr);
    seen.push(...result.stdout.match(/t\d+\.js/g));
  }
  assert.deepEqual(seen.sort(), names);
});

test('Конфликт транзакций ограничен пятью попытками, исключение передаётся сразу', async () => {
  const { runInNewContext } = require('node:vm');
  const delays = [];
  let commits = 0;
  const window = { __fsCall(op) { assert.equal(op, 'commit'); commits++; return false; } };
  runInNewContext(readFileSync(join(__dirname, 'e2e/fake-firebase.js'), 'utf8'), {
    window, setTimeout(fn, ms) { delays.push(ms); fn(); }
  });
  const db = window.firebase.firestore();
  await assert.rejects(db.runTransaction(() => {}), /transaction contention/);
  assert.equal(commits, 5);
  assert.deepEqual(delays, [50, 100, 200, 400]);
  let calls = 0;
  await assert.rejects(db.runTransaction(() => { calls++; throw Error('write failed'); }), /write failed/);
  assert.equal(calls, 1);
  assert.equal(commits, 5);
});

test('Длительный сценарий получает отдельный лимит, TIMEOUT сохраняет приоритет', t => {
  const h = harness(t);
  h.add('t1.js', "console.log('OK');");
  h.add('t52-fuzz.js', "console.log('OK');");
  // Наблюдаем реальный таймер родительского процесса без ожидания таймаута.
  h.add('observe.cjs', `
    if (process.argv[1].endsWith('run.js')) {
      const timer = global.setTimeout;
      global.setTimeout = (fn, ms, ...args) => {
        console.log('timer', ms);
        return timer(fn, ms, ...args);
      };
    }
  `);
  for (const [TIMEOUT, expected] of [['', [240000, 1200000]], ['9', [9000, 9000]]]) {
    const result = h.run(1, 1, ['--slow'], { NODE_OPTIONS: '--require ./observe.cjs', TIMEOUT });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(Array.from(result.stdout.matchAll(/^timer (\d+)$/gm), m => Number(m[1])), expected);
  }
});
