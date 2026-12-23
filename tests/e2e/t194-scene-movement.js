const assert=require('node:assert/strict');
const H=require('./lib');
const path=require('node:path');
(async()=>{
    await H.launch();
    try {
        for(const [width,height,touch] of [[1400,900,false],[390,844,true],[320,640,true],[740,360,true]]) {
            const p=await H.openPage('index.html',{uid:'p'+width,email:'p@x',displayName:'Игрок'},{viewport:{width,height},touch});
            await p.evaluate(()=>{dismissOnboarding();finishCreation();});
            const tap=async loc=>touch?loc.tap():loc.click();
            await tap(p.locator('#scene-entry'));
            const f=p.frameLocator('#scene-frame'), cell=(x,y)=>f.locator('[data-cell="'+x+'_'+y+'"]');
            await f.locator('.cell.current').waitFor();
            const remain=()=>f.locator('#scene-remaining').textContent();
            const pos=()=>f.locator('.cell.current').getAttribute('data-cell');
            assert.equal(await pos(),'3_10'); assert.equal(await remain(),'30 / 30 фт');
            assert.equal(await f.locator('[data-action]').count(),7);
            assert.equal(await f.locator('[data-action]:disabled').count(),width>760?0:6);
            if(width>760){await f.locator('[data-action=spells]').click();await f.locator('#scene-look-panel').waitFor();assert.equal(await f.locator('#scene-look-title').textContent(),'Книга заклинаний');await f.locator('#scene-look-close').click();assert.equal(await pos(),'3_10');}
            const dims=await f.locator('body').evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.body.scrollWidth]);
            assert.equal(Math.max(...dims),dims[0],'page horizontal overflow '+width+': '+dims);
            if(touch) {
                const visible=await f.locator('.actionbar').evaluate(el=>({top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom,height:innerHeight}));
                assert.ok(visible.top>=0 && visible.bottom<=visible.height+1,'actionbar visible on '+width+': '+JSON.stringify(visible));
            }
            const originalSize=await cell(3,10).boundingBox(); assert.ok(originalSize.width>=40);
            await tap(cell(3,9)); assert.equal(await pos(),'3_9'); assert.equal(await remain(),'25 / 30 фт');
            await tap(cell(7,9)); assert.equal(await pos(),'3_9'); assert.equal(await remain(),'25 / 30 фт');
            await tap(cell(8,8)); // wall detour is exactly five steps
            assert.equal(await pos(),'8_8'); assert.equal(await remain(),'0 / 30 фт');
            await tap(cell(9,8)); assert.equal(await pos(),'8_8'); assert.equal(await remain(),'0 / 30 фт');
            await tap(f.locator('#scene-next')); assert.equal(await remain(),'30 / 30 фт');
            await tap(f.locator('#scene-zoom-in'));
            const zoomed=await cell(8,8).boundingBox();assert.ok(zoomed.width>originalSize.width);
            await tap(f.locator('#scene-character-btn'));
            assert.equal(await f.locator('#scene-character').isVisible(),true);
            assert.equal(await f.locator('#scene-gear .gear').count(),4);
            assert.equal(await f.locator('#scene-map').isVisible(),true);
            await tap(f.locator('#scene-panel-close'));
            assert.equal(await pos(),'8_8');assert.equal(await remain(),'30 / 30 фт');
            assert.ok(Math.abs((await cell(8,8).boundingBox()).width-zoomed.width)<1);
            if(width===1400) await p.screenshot({path:path.join(__dirname,'out','scene-desktop.png'),fullPage:false});
            if(width===390) await p.screenshot({path:path.join(__dirname,'out','scene-mobile.png'),fullPage:false});
            await f.locator('#scene-select').selectOption('demo-tavern');
            assert.equal(await f.locator('.cell').count(),108);
            assert.equal(await pos(),'3_7');assert.equal(await remain(),'30 / 30 фт');
            await tap(cell(4,6));assert.equal(await remain(),'25 / 30 фт');
            await tap(f.locator('#scene-fit'));
            await tap(f.locator('#scene-center'));
            await tap(p.locator('#scene-close'));
            await p.waitForFunction(()=>!document.getElementById('scene-shell').open);
            console.log('PASS',width,height);
            await p.close();
        }
        assert.deepEqual(H.issues,[]);
    } finally {await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
