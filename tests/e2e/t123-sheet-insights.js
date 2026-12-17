const assert = require('node:assert/strict');
const S = require('./setup');
(async()=>{
    const {gm,players:[p,other],H,code}=await S.setupSession({screen:{touch:true},players:['p1','p2'].map(uid=>({uid,name:uid,race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:10,wis:10,cha:10}}))});
    try {
        await p.evaluate(()=>finishCreation());
        const sheet = ()=>H.store['characters/p1'].doc;
        await S.until('создание',()=>sheet().creationState.done);
        await p.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
        const report = await p.evaluate(()=>{
            const before=+document.querySelector('#max-mp').value;
            const robe='Одеяние новичка (Колдовство)';
            for(const school of ['conj','alter']){
                const spell={name:'Проба '+school,school,id:school,baseCost:20,desc:school==='alter'?'Открывает замок':'Призывает зверя',isCustom:true};
                customSpells.push(spell);addCustomSpell(school,spell);
            }
            addToInventory(robe,robe,1,1,'','');
            equipToSlotDirect('robe',robe);
            const prices=['conj','alter'].map(id=>document.querySelector('#card-'+id+' .spell-explain').textContent);
            const input=document.querySelector('#purpose');
            input.value='замки';SheetInsight.search(input);
            const matches=[...document.querySelectorAll('#tab4 .spell-card:not(.purpose-hidden)')].map(e=>e.id);
            input.value='';SheetInsight.search(input);
            document.querySelector('#cur-mp').value=0;
            updateAll();
            const low=document.querySelector('#card-conj .spell-explain').textContent;
            const after=+document.querySelector('#max-mp').value;
            const mp=document.querySelector('#stat-reasons').textContent;
            activeTimedEffects=[{id:'a',name:'Суп',fromFood:true,turnsRemaining:5},{id:'b',name:'Питьё',fromItem:true,turnsRemaining:8},{id:'c',name:'Старое',turnsRemaining:5}];
            shortRest();
            const short=document.querySelector('#reasons').textContent;
            applyLongRest();
            logSkillSuccess(0,1);
            const long=document.querySelector('#reasons').textContent;
            saveLocalStorage(true);
            return {prices,matches,low,after,before,mp,short,long};
        });
        assert.equal(report.after-report.before,50);
        assert.match(report.mp,/МП 50/);
        assert.match(report.prices[0],/^19 МП/);
        assert.match(report.prices[1],/^20 МП/);
        assert.match(report.low,/Не хватает 19 МП/);
        assert.deepEqual(report.matches,['card-alter']);
        assert.match(report.short,/Суп.*5 ход. → 2 ход./);
        assert.match(report.short,/Питьё.*снято/);
        assert.match(report.long,/Суп.*снято/);
        assert.match(report.long,/Источник не сохранён/);
        assert.match(report.long,/успех \+1/);
        await S.until('эффекты',()=>sheet().activeTimedEffects.some(e=>e.id==='c'));
        H.sleep(p);
        await gm.evaluate(code=>firebase.firestore().collection('sessions').doc(code).update({
            'participants.p1.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion({id:'st-fixture',fromGm:true,name:'Туман',effectName:'Проба мастера',turnsRemaining:2,description:'Синтетический статус'})
        }),code);
        H.wake(p);
        const count=()=>p.evaluate(()=>[...document.querySelectorAll('#reasons li')].filter(e=>e.textContent.includes('добавлено «Проба мастера»')).length);
        await S.until('подтверждённый эффект',async()=>await count()===1);
        await p.reload();
        await p.waitForFunction(()=>CloudSync.isDataReady());
        assert.equal(await count(),1);
        assert.doesNotMatch(await other.textContent('#reasons'),/Проба мастера/);
        await gm.evaluate(effId=>firebase.firestore().collection('characters').doc('p1').update({
            gmCmds:firebase.firestore.FieldValue.arrayUnion({id:'remove-fixture',type:'removeEffect',effId,name:'Проба мастера'})
        }),sheet().activeTimedEffects.find(e=>e.effectName==='Проба мастера').id);
        await p.waitForFunction(()=>document.querySelector('#reasons').textContent.includes('Снято «Проба мастера»'));
        const local=await H.openPage('index.html',null,{tag:'legacy'});
        const text=await local.evaluate(()=>{
            cloudContinueOffline();dismissOnboarding();finishCreation();
            activeTimedEffects=[{name:'Неизвестный',turnsRemaining:3}];renderActiveEffects();
            return document.getElementById('active-timed-effects-list').textContent;
        });
        assert.match(text,/Источник не сохранён/);
        for (const width of [320,390,1280]) {
            await p.setViewportSize({width,height:820});
            const toggle=p.locator('#sheet-history summary').first();
            if (width === 1280) await toggle.press('Enter');
            else await toggle.tap();
            const size=await p.locator('#sheet-history').evaluate(el=>[el.scrollWidth,el.clientWidth]);
            assert.ok(size[1]>0 && size[0]<=size[1]+1, width+' '+size);
        }
        assert.deepEqual(H.issues,[]);
        console.log('Лист, стоимость, отдых, источник, переподключение, разделение личной истории');
    } finally {await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
