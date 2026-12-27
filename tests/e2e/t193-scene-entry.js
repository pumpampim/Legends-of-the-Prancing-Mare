const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
    const {players:[p], H, code} = await S.setupSession();
    try {
        await p.evaluate(()=>{ finishCreation(); document.querySelector('.nav-tabs .tab-link[onclick*=tab3]').click(); });
        await S.wait(1700);
        const snapshot=()=>p.evaluate(()=>({
            name:document.getElementById('char-name').value,
            hp:document.getElementById('cur-hp').value,
            mp:document.getElementById('cur-mp').value,
            inventory:JSON.stringify(playerInventory),
            tab:document.querySelector('.tab-content.active')?.id,
            session:JSON.stringify(CloudSync.getSessionData()),
            saved:localStorage.getItem('ttrpg_session_code'),
            nav:localStorage.getItem('skyrim_nav_last')
        }));
        const before=await snapshot(), character=structuredClone(H.store['characters/p1']),
            session=structuredClone(H.store['sessions/'+code]);
        assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),false);
        assert.equal(await p.locator('#scene-frame').getAttribute('src'),null);
        await p.locator('#scene-preview').click();
        const f=p.frameLocator('#scene-frame');
        await f.locator('#scene-title').waitFor();
        await f.locator('.cell.current').waitFor();
        assert.equal(await f.locator('#scene-title').textContent(),'Каменная площадь');
        assert.equal(await p.locator('#scene-frame').getAttribute('sandbox'),'allow-scripts');
        // Ни цифровые вкладки, ни поиск старого интерфейса не должны
        // срабатывать, пока фокус на родительской кнопке возврата.
        await p.locator('#scene-close').focus();
        await p.keyboard.press('1');
        await p.keyboard.press('Control+k');
        assert.equal(await p.evaluate(()=>document.querySelector('.tab-content.active')?.id),before.tab);
        assert.equal(await p.evaluate(()=>!!document.querySelector('.st-modal.open')),false);
        const isolated=await f.locator('body').evaluate(()=>{
            let storage=false, parentDoc=false;
            try { localStorage.setItem('test','1'); storage=true; } catch {}
            try { parentDoc=!!parent.document; } catch {}
            return {storage,parentDoc,hasFirebase:typeof firebase!=='undefined'};
        });
        assert.deepEqual(isolated,{storage:false,parentDoc:false,hasFirebase:false});
        await f.locator('[data-cell="3_9"]').click();
        assert.equal(await f.locator('#scene-remaining').textContent(),'25 / 30 фт');
        await f.locator('#scene-next').click();
        await f.locator('#scene-character-btn').click();
        assert.equal(await f.locator('#scene-character').isVisible(),true);
        await f.locator('#scene-panel-close').click();
        await p.locator('#scene-close').click();
        assert.deepEqual(await snapshot(),before);
        assert.deepEqual(H.store['characters/p1'],character);
        assert.deepEqual(H.store['sessions/'+code],session);
        assert.equal(await p.locator('#scene-preview').evaluate(e=>e===document.activeElement),true);
        await p.locator('#scene-preview').click();
        assert.equal(await f.locator('#scene-turn').textContent(),'2');
        await f.locator('#scene-next').focus();
        await p.keyboard.press('Escape');
        await p.waitForFunction(()=>!document.getElementById('scene-shell').open);
        assert.deepEqual(await snapshot(),before);
        assert.deepEqual(H.issues,[]);
        await p.reload();
        await p.waitForFunction(()=>CloudSync.isDataReady());
        assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),false);
        assert.equal(await p.locator('#scene-frame').getAttribute('src'),null);
        const offline=await H.openPage('index.html',null,{tag:'offline'});
        await offline.getByRole('button',{name:'Продолжить без аккаунта (офлайн)'}).click();
        await offline.evaluate(()=>{dismissOnboarding();finishCreation();});
        const offlineBefore=await offline.evaluate(()=>({name:document.getElementById('char-name').value,hp:document.getElementById('cur-hp').value,inventory:JSON.stringify(playerInventory),code:localStorage.getItem('ttrpg_session_code')}));
        await offline.locator('#scene-entry').click();
        const local=offline.frameLocator('#scene-frame');
        await local.locator('[data-cell="3_9"]').click();
        assert.equal(await local.locator('#scene-remaining').textContent(),'25 / 30 фт');
        await offline.locator('#scene-close').click();
        assert.deepEqual(await offline.evaluate(()=>({name:document.getElementById('char-name').value,hp:document.getElementById('cur-hp').value,inventory:JSON.stringify(playerInventory),code:localStorage.getItem('ttrpg_session_code')})),offlineBefore);
        assert.deepEqual(H.issues,[]);
        console.log('PASS isolated test screen, close/reopen, unchanged session and character, classic after reload and offline');
    } finally { await H.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
