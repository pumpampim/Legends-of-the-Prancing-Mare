const S = require('./setup');
const assert = require('node:assert/strict');
(async()=>{
    const { gm, players:[pc], H, code } = await S.setupSession({screen:{touch:true}});
    try {
        const session = ()=>H.store['sessions/'+code].doc;
        await S.gmAddEnemy(gm,'Бандит');
        await gm.waitForSelector('.gm-guide');
        assert.equal(await gm.evaluate(()=>Object.keys(gmBestiary).length),109);
        const card = await gm.locator('.gm-guide').first().textContent();
        for (const word of ['Сайт учитывает','Мастер применяет','Тактический совет','Сильная рука']) assert.ok(card.includes(word),word);
        assert.equal(await pc.locator('.gm-guide,#gm-now').count(),0);
        await gm.evaluate(code=>firebase.firestore().collection('sessions').doc(code).update({
            groupCheck:{skill:'Взлом',dc:15,results:{}},turnOrder:[{id:'p1',name:'Бьорн'}]
        }),code);
        await gm.waitForFunction(()=>document.querySelector('#gm-now-check').textContent.includes('Бьорн'));
        await gm.click('#gm-now-check');
        await gm.waitForSelector('#group-check-skill-select:focus');
        await gm.click('#gm-now-target');
        await gm.waitForSelector('#gm-attack-attacker-select');
        await gm.evaluate(id=>{
            document.getElementById('gm-attack-attacker-select').value=id;
            onGmAttackAttackerPicked();
            document.getElementById('gm-attack-target-select').value='p1';
            rollGmAttack();
        },session().enemies[0].id);
        assert.match(await gm.textContent('#gm-preview-decision'),/Бьорн/);
        await gm.locator('#gm-now summary').filter({ hasText: 'Сцена и подробности' }).press('Enter');
        await gm.locator('#gm-now button').filter({hasText:'Общие часы партии'}).click();
        await gm.fill('#clock-start','23:50');
        await gm.click('[onclick="gmStartClock()"]');
        await gm.waitForFunction(()=>document.querySelector('#gm-last-command').textContent.includes('23:50'));
        await gm.evaluate(()=>gmAdvanceClock(20));
        assert.match(await gm.textContent('#gm-last-command'),/00:10/);
        await S.gmGive(gm,'Лук Фроки',1);
        await gm.waitForFunction(()=>document.querySelector('#gm-last-command').textContent.includes('Лук Фроки'));
        for (const width of [320,390,1280]) {
            await gm.setViewportSize({width,height:820});
            const toggle=gm.locator('#gm-now summary').filter({ hasText: 'Сцена и подробности' });
            if (width === 1280) await toggle.press('Enter');
            else await toggle.tap();
            const size=await gm.locator('#gm-now').evaluate(el=>[el.scrollWidth,el.clientWidth]);
            assert.ok(size[1]>0 && size[0]<=size[1]+1, width+' '+size);
        }
        assert.deepEqual(H.issues,[]);
        console.log('Сводка, карточка Бестиария, цель, групповые проверки и подтверждение команд');
    } finally { await H.close(); }
})().catch(e=>{ console.error(e);process.exitCode=1; });
