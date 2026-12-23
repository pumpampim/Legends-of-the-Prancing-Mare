const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
    const { gm, players:[pc], H } = await S.setupSession({screen:{touch:true,viewport:{width:390,height:844}}});
    try {
        const focused = id => gm.waitForFunction(id => {
            const element = document.getElementById(id);
            return document.activeElement === element && element.getClientRects().length > 0;
        }, id);
        for (const width of [390,320,1280]) {
            for (const page of [gm,pc]) {
                await page.setViewportSize({width,height:844});
                const size = await page.locator('#route-tools').evaluate(e=>[e.scrollWidth,e.clientWidth]);
                assert.ok(size[0] <= size[1]+1, width+' '+size);
            }
            const press = async (page, key) => {
                await page.bringToFront();
                const b = page.locator('#route-tools > .route-bar [data-go="'+key+'"]').first();
                console.log(width,key);
                await b.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
                if (width < 500) await b.tap(); else await b.click();
            };
            await press(pc,'effects');
            await pc.waitForSelector('#tab3.active');
            await press(pc,'rest');
            await pc.waitForSelector('#tab1.active');
            await press(gm,'give');
            await gm.waitForURL(/#go-give$/);
            await focused('gm-item-search');
            await press(gm,'remove');
            await focused('inv-player-select');
        }
        await gm.fill('#route-search','продвинуть время');
        await gm.keyboard.press('Enter');
        await gm.waitForSelector('#clock-start');
        await focused('gm-clock');
        for (let n=1;n<=5;n++) {
            await gm.keyboard.press('Alt+'+n);
            assert.equal(await gm.locator('#gm-dashboard .dash-btn.active').getAttribute('data-gm-tab'),
                ['combat','scene','rewards','world','refs'][n-1]);
        }
        await gm.evaluate(()=>{ location.hash='go-attack'; });
        await gm.waitForSelector('#gm-attack-attacker-select');
        await S.gmAddEnemy(gm,'Бандит');
        await pc.waitForFunction(()=>inCombatNow());
        await pc.evaluate(()=>{ markCombatAction('attack');updateAll(); });
        await pc.waitForFunction(()=>document.querySelector('#route-info').textContent.includes('следующ'));
        assert.deepEqual(H.issues,[]);
        console.log('Навигация 320, 390, 1280, цель, ограничения, клавиатура и касания');
    } finally { await H.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
