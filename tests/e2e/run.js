// Прогон всех сценариев стенда: node tests/e2e/run.js [фильтр] [--slow]
// Каждый t*.js запускается отдельным процессом на своём порту (по 3 параллельно).
// Сценарий не прошёл, если: код выхода не 0, таймаут, или в выводе есть строка, начинающаяся с FAIL.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const SLOW = new Set(['t52-fuzz.js']); // долгие: только с --slow
const args = process.argv.slice(2);
const slow = args.includes('--slow');
const filter = args.find(a => !a.startsWith('--'));
const all = fs.readdirSync(__dirname).filter(f => /^t\d.*\.js$/.test(f))
  .filter(f => !filter || f.includes(filter)).filter(f => slow || !SLOW.has(f)).sort();
const PAR = +(process.env.PAR || 3);
const shard = Number(process.env.SHARD || 1), total = Number(process.env.SHARDS || 1);
if (![PAR, shard, total].every(n => Number.isSafeInteger(n) && n > 0) || shard > total) throw Error('Invalid parallelism or shard');
const files = all.filter((_, i) => i % total === shard - 1);
if (!files.length) throw Error('No matching scenarios');
const outDir = path.join(__dirname, 'out'); fs.mkdirSync(outDir, { recursive: true }); // сюда же пишут скриншоты сценариев
let next = 0; const results = [];
function runOne(f) {
  // Только 1866 пауз мастера в t52 занимают 280 с, затем идёт лист игрока.
  const seconds = Number(process.env.TIMEOUT || (SLOW.has(f) ? 1200 : 240));
  const log = path.join(outDir, f + '.log');
  return new Promise(res => {
    const p = spawn(process.execPath, [path.join(__dirname, f)], { env: { ...process.env, PORT: '0' } });
    let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    const t = setTimeout(() => { p.kill('SIGKILL'); out += '\nFAIL timeout ' + seconds + 's'; }, seconds * 1000);
    p.on('close', code => {
      clearTimeout(t); fs.writeFileSync(log, out);
      const failLine = out.split('\n').find(l => /^FAIL/.test(l));
      const ok = code === 0 && !failLine && out.trim().length > 0;
      console.log((ok ? 'ok   ' : 'FAIL ') + f + (ok ? '' : '  — ' + (failLine || 'exit ' + code)));
      if(!ok){
        // Keep actionable failure details in Actions output; the complete
        // per-scenario log remains in the artifact.
        const lines=out.trim().split(/\r?\n/),first=lines.findIndex(l=>/AssertionError|TimeoutError|Error:|exceeded|^FAIL/.test(l));
        const detail=(first<0?lines.slice(-12):lines.slice(first,first+12)).join('\n').slice(0,2000);
        if(detail)console.log(detail);
      }
      results.push({ f, ok }); res();
    });
  });
}
(async () => {
  await Promise.all(Array.from({ length: PAR }, async () => { while (next < files.length) await runOne(files[next++]); }));
  const bad = results.filter(r => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} сценариев прошли. Логи: tests/e2e/out/`);
  process.exit(bad.length ? 1 : 0);
})();
