const assert=require('node:assert/strict');
const H=require('./lib');
const path=require('node:path');
(async()=>{
    await H.launch();
    try {
        for(const [width,height,touch] of [[1400,900,false],[390,844,true]]) {
            const p=await H.openPage('index.html',{uid:'whiterun'+width,email:'test@x',displayName:'Игрок'},{viewport:{width,height},touch});
            await p.evaluate(()=>{dismissOnboarding();finishCreation();});
            const tap=loc=>touch?loc.tap():loc.click();
            await tap(p.locator('#scene-entry'));
            const f=p.frameLocator('#scene-frame'), cell=(x,y)=>f.locator('[data-cell="'+x+'_'+y+'"]');
            await f.locator('.cell.current').waitFor();
            await f.locator('#scene-select').selectOption('demo-whiterun');
            assert.equal(await f.locator('#scene-title').textContent(),'Вайтран');
            assert.equal(await f.locator('.cell').count(),720);
            // Проверяем связность всех входов, включая не отмеченные улицы,
            // и соответствие непроходимых контуров зданий общей сетке.
            const result=await f.locator('body').evaluate(()=>{
                const s=MareSceneData.scenes.find(s=>s.id==='demo-whiterun');
                const {grid,entry}=MareSceneData.makeGrid(s);
                return {points:s.points.map(p=>({id:p.id,reachable:GridCore.pathFeet(grid,entry,p,null,1000)!==null})),
                    buildings:s.buildings.every(b=>{for(let y=b.y;y<b.y+b.h;y++)for(let x=b.x;x<b.x+b.w;x++)if(GridCore.passable(grid,x,y))return false;return true;})};
            });
            assert.ok(result.points.length>=14 && result.points.every(p=>p.reachable),JSON.stringify(result.points));
            assert.equal(result.buildings,true);
            const remain=()=>f.locator('#scene-remaining').textContent();
            const pos=()=>f.locator('.cell.current').getAttribute('data-cell');
            assert.equal(await pos(),'15_22');
            await tap(cell(16,21)); // произвольная клетка, не точка интереса
            assert.equal(await pos(),'16_21');assert.equal(await remain(),'25 / 30 фт');
            await tap(cell(18,21)); // здание кузницы
            assert.equal(await pos(),'16_21');assert.equal(await remain(),'25 / 30 фт');
            await tap(cell(15,18)); // центральный рынок
            assert.equal(await pos(),'15_18');assert.equal(await remain(),'10 / 30 фт');
            await tap(f.locator('#scene-next'));
            await tap(cell(14,13)); // к Златолисту
            assert.equal(await pos(),'14_13');assert.equal(await remain(),'5 / 30 фт');
            await tap(f.locator('#scene-next'));
            await tap(cell(15,8)); // лестница к дворцу
            assert.equal(await pos(),'15_8');
            await tap(f.locator('#scene-next'));
            await tap(cell(15,5)); // дворцовая площадь
            assert.equal(await pos(),'15_5');assert.equal(await remain(),'15 / 30 фт');
            await tap(f.locator('#scene-fit'));
            const view=await f.locator('.viewport').evaluate(v=>({w:v.clientWidth,h:v.clientHeight,sw:v.scrollWidth,sh:v.scrollHeight}));
            assert.ok(view.sw<=view.w+1&&view.sh<=view.h+1,JSON.stringify(view));
            await p.screenshot({path:path.join(__dirname,'out','whiterun-preview-'+width+'.png')});
            await tap(f.locator('#scene-zoom-in'));await tap(f.locator('#scene-center'));
            assert.equal(await pos(),'15_5');assert.equal(await remain(),'15 / 30 фт');
            await tap(p.locator('#scene-close'));
            assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),false);
            console.log('PASS whiterun',width,'14 connected landmarks, streets, roofs, route, fit and zoom');
            await p.close();
        }
        assert.deepEqual(H.issues,[]);
    }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
