'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { opener, run } = require('./site.cjs');
const sleep = n => new Promise(r => setTimeout(r, n));
async function scenario(browser) {
    const errors = [], gm = await opener(await browser.newContext(), errors)('gm.html');
    await gm.waitForSelector('#no-session-block');
    await gm.evaluate(() => createSession());
    await gm.waitForFunction(() => localStorage.getItem('ttrpg_gm_session_code'));
    const code = await gm.evaluate(() => localStorage.getItem('ttrpg_gm_session_code'));
    const id = randomUUID(), open = opener(browser, errors), pc = await open('index.html', id);
    const ready = p => p.waitForFunction(() => CloudSync.isDataReady() && CloudSync.getSessionData()?.status === 'active');
    await pc.waitForFunction(() => CloudSync.isDataReady());
    await pc.evaluate(() => {
        document.getElementById('char-name').value = 'Цель';
        finishCreation(); updateAll();
        document.getElementById('cur-hp').value = 10;
        document.getElementById('cur-mp').value = 10;
        saveLocalStorage(true);
    });
    await pc.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
    const join = async p => {
        await p.evaluate(code => {
            document.getElementById('session-code-input').value = code;
            joinSession();
        }, code);
        await ready(p);
    };
    await join(pc);
    const uid = await pc.evaluate(() => firebase.auth().currentUser.uid);
    const charPath = 'characters/' + uid, session = 'sessions/' + code;
    const read = path => gm.evaluate(async path => (await firebase.firestore().doc(path).get({source:'server'})).data(), path);
    const send = async e => gm.evaluate(([session, uid, e]) => firebase.firestore().doc(session).update({
        ['participants.' + uid + '.pendingStatusEffects']: firebase.firestore.FieldValue.arrayUnion(e)
    }), [session, uid, e]);
    const assertState = async (hp, mp) => {
        const deadline = Date.now() + 25000;
        for (;;) {
            const [d,s] = await Promise.all([read(charPath),read(session)]);
            const p = s.participants[uid];
            if (Number(d.vitals[0]) === hp && Number(d.vitals[1]) === mp &&
                p.curHp === hp && p.curMp === mp && !p.pendingStatusEffects?.length) return;
            if(Date.now()>deadline) assert.fail(JSON.stringify({expected:[hp,mp], sheet:d.vitals, party:[p.curHp,p.curMp], pending:p.pendingStatusEffects}));
            await sleep(250);
        }
    };
    await assertState(10,10);
    // Pause the queue-consuming transaction after both writes are prepared:
    // close the only online target before it commits; the queued effect must survive.
    await pc.evaluate(() => {
        const db = firebase.firestore(), orig = db.runTransaction;
        db.runTransaction = function (fn) {
            return orig.call(this, async tx => {
                const update = tx.update.bind(tx);
                let isEffect = false;
                tx.update = (ref, patch, ...args) => {
                    if (Object.keys(patch).some(k => k.endsWith('.instantEffectReceipts'))) isEffect = true;
                    return update(ref, patch, ...args);
                };
                const result = await fn(tx);
                if (isEffect) { window.effectPrepared = true; await new Promise(() => {}); }
                return result;
            });
        };
    });
    const heal = {id:'heal-once',instant:true,hp:20,effectName:'Исцеляющие руки'};
    await send(heal);
    await pc.waitForFunction(() => window.effectPrepared === true);
    await pc.close();
    assert.equal(Number((await read(charPath)).vitals[0]), 10);
    assert.equal((await read(session)).participants[uid].pendingStatusEffects.length, 1);
    // Two simultaneous independent tabs receive the same queue.
    const [a,b] = await Promise.all([open('index.html',id,true),open('index.html',id,true)]);
    await Promise.all([a,b].map(p=>p.waitForFunction(()=>CloudSync.isDataReady())));
    await Promise.all([a,b].map(join));
    // Unrelated changes and repeated delivery must not repeat the same effect.
    for(let i=0;i<5;i++){
        await gm.evaluate(([session,i])=>firebase.firestore().doc(session).update({partyGold:i}),[session,i]);
        await sleep(100);
    }
    await assertState(30,10);
    await send(heal);
    await send({...heal,id:'heal-new',hp:15,mp:10});
    await assertState(45,20);
    await Promise.all([a,b].map(p=>p.reload()));
    for (const p of [a,b]) {
        await ready(p);
        await p.waitForFunction(()=>document.getElementById('cur-hp').value==='45'&&document.getElementById('cur-mp').value==='20');
    }
    await assertState(45,20);
    // Входной путь игрока: настоящее заклинание, а не только тестовая очередь.
    const mage = await open('index.html');
    await mage.waitForFunction(() => CloudSync.isDataReady());
    await mage.evaluate(() => {
        document.getElementById('char-name').value = 'Целитель';
        finishCreation(); updateAll();
        learnSpellIntoBook('restor','Исцеляющие руки');
        document.getElementById('cur-mp').value = 100;
        saveLocalStorage(true);
    });
    await mage.waitForFunction(() => document.querySelector('#st-save-badge.st-save-saved'));
    await join(mage);
    await mage.evaluate(uid => {
        const spell = customSpells.find(s => s.name === 'Исцеляющие руки');
        const sel = document.querySelector('#card-' + spell.id + ' .spell-target-select');
        populateSpellTargetSelect(sel);
        sel.value = 'ally:' + uid;
        if (sel.value !== 'ally:' + uid) throw Error('Нет цели');
        castCustomSpell(spell.id, false);
    }, uid);
    await assertState(65,20);
    await mage.waitForFunction(() => document.getElementById('cur-mp').value === '75');
    const magePath = 'characters/' + await mage.evaluate(() => firebase.auth().currentUser.uid);
    // Значок может ещё показывать подтверждение предыдущей записи: новая
    // правка ждёт локальный таймер. Проверяем фактическую запись маны сервера.
    const manaDeadline=Date.now()+15000;
    while(Number((await read(magePath)).vitals[1])!==75){
        if(Date.now()>manaDeadline)assert.fail('Мана целителя не списалась в облаке: '+(await read(magePath)).vitals[1]);
        await sleep(250);
    }
    // Параллельная локальная правка листа (не HP) не должна потеряться.
    await Promise.all([
        a.evaluate(() => {
            document.getElementById('char-notes').value = 'Заметка в момент лечения';
            saveLocalStorage(true);
        }),
        send({...heal,id:'heal-concurrent',hp:5})
    ]);
    await assertState(70,20);
    const noteDeadline = Date.now() + 15000;
    while ((await read(charPath)).notes !== 'Заметка в момент лечения') {
        if (Date.now() > noteDeadline) assert.fail('Потеря заметки при лечении');
        await sleep(250);
    }
    await Promise.all([a,b].map(p=>p.reload()));
    for (const p of [a,b]) {
        await ready(p);
        await p.waitForFunction(()=>document.getElementById('cur-hp').value==='70' && document.getElementById('char-notes').value==='Заметка в момент лечения');
    }
    await assertState(70,20);
    // Свежая проверка выбранного союзника до траты маны на некромантию.
    await mage.evaluate(() => {
        learnSpellIntoBook('restor','Некромантское лечение');
        document.getElementById('cur-mp').value=100;saveLocalStorage(true);
    });
    await mage.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
    const castNecro = () => mage.evaluate(async uid => {
        const spell=customSpells.find(s=>s.name==='Некромантское лечение');
        const sel=document.querySelector('#card-'+spell.id+' .spell-target-select');
        populateSpellTargetSelect(sel);sel.value='ally:'+uid;
        await castCustomSpell(spell.id,false);
        return Number(document.getElementById('cur-mp').value);
    },uid);
    assert.equal(await castNecro(),100,'Живой союзник отклонён до списания');
    await assertState(70,20);
    await gm.evaluate(charPath=>firebase.firestore().doc(charPath).update({supernaturalState:{vampirism:false,lich:{stage:1,perks:{}}}}),charPath);
    await a.waitForFunction(()=>lichStage()>=1);
    await a.evaluate(()=>{document.getElementById('cur-hp').value=10;document.getElementById('cur-mp').value=20;saveLocalStorage(true);});
    await assertState(10,20);
    const ordinaryLich = await mage.evaluate(async uid => {
        const spell = customSpells.find(s => s.name === 'Исцеляющие руки');
        const sel = document.querySelector('#card-' + spell.id + ' .spell-target-select');
        populateSpellTargetSelect(sel);
        sel.value = 'ally:' + uid;
        await castCustomSpell(spell.id, false);
        return Number(document.getElementById('cur-mp').value);
    }, uid);
    assert.equal(ordinaryLich, 100, 'Обычное восстановление лича отклонено до списания');
    await assertState(10,20);
    assert.equal(await castNecro(),30,'Лич — допустимая цель');
    await assertState(30,20);
    await b.reload();await ready(b);
    await b.waitForFunction(()=>lichStage()>=1&&document.getElementById('cur-hp').value==='30');
    assert.deepEqual(errors,[]);
    console.log('OK: crash before commit; two devices; повтор ID; вторая доза; сохранение ХП/МП и мастер после перезагрузки');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
