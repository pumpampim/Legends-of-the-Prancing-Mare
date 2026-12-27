const assert=require('node:assert/strict'),S=require('./setup'),path=require('node:path');
(async()=>{for(const screen of [{viewport:{width:1920,height:1080}},{viewport:{width:1366,height:768}},{viewport:{width:1024,height:768}},{viewport:{width:390,height:844},touch:true}]){
 const {gm,players:[p],H}=await S.setupSession({worldMode:'individual',screen});const w=screen.viewport.width;
 try{
 await p.evaluate(()=>{finishCreation();
 const names=['Стальной меч [Урон огнем]','Железный слиток','Серебряное кольцо','Лаванда','Капуста'];
 for(const [i,name] of names.entries()){const item=allItems.find(v=>v.name===name);if(!item)throw Error(name);addToInventory(name,name,i+1,item.weight,item.category,item.effect||'',{...item,weaponDmg:item.dmg});}
 let spellSeq=0;for(const [school,arr] of [['restor',['Лечение','Малый оберег']],['destr',['Пламя']]])for(const name of arr){const spell=Object.values(spellsData[school]).flat().find(v=>v.name===name);if(spell)addCustomSpell(school,{id:'monitor-spell-'+(++spellSeq),school,...spell,favorite:true});}
 saveSpellsAndRefresh();updateAll();saveLocalStorage(true);});await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('.cell.current').waitFor();
 await f.locator('#scene-fit').click();await f.locator('image[data-art-loaded=true]').first().waitFor();
 const snap=()=>f.locator('body').evaluate(()=>{const B=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};return {w:innerWidth,h:innerHeight,body:B(document.body),map:B(document.querySelector('#scene-viewport')),bar:B(document.querySelector('.actionbar')),top:B(document.querySelector('.scene-top')),buttons:[...document.querySelectorAll('.actionbar button:not(:disabled)')].map(B)}});
 const d=await snap();assert(d.map.w>180&&d.map.h>140,JSON.stringify(d));assert(d.bar.bottom<=d.h+1,JSON.stringify(d));assert(d.buttons.every(b=>b.w>=30&&b.h>=35&&b.right<=d.w+1&&b.bottom<=d.h+1),JSON.stringify(d));console.log('monitor',w,JSON.stringify(d));
 await p.screenshot({path:path.join(__dirname,'out','monitor-scene-'+w+'.png')});
 if(w>760){await f.locator('#scene-center').click();await f.locator('#scene-zoom-in').click();await f.locator('#scene-zoom-in').click();await p.screenshot({path:path.join(__dirname,'out','monitor-world-'+w+'.png')});}
 await f.locator('[data-action="inventory"]').click();await f.locator('#scene-look-panel').waitFor({state:'visible'});if(w>760)assert(await f.locator('body').evaluate(()=>document.querySelector('#scene-look-panel').getBoundingClientRect().bottom<=document.querySelector('.actionbar').getBoundingClientRect().top+1),'menu must not intercept action bar');await f.locator('.look-row').filter({hasText:'Стальной меч'}).first().click();await f.locator('.look-item-art img').evaluate(i=>i.decode());assert.match(await f.locator('.look-item-stats').textContent(),/Ценность195 зол\./);assert.equal(await f.locator('body').evaluate(()=>document.documentElement.scrollWidth),w);await p.screenshot({path:path.join(__dirname,'out','monitor-inventory-'+w+'.png')});
 await f.locator('#scene-look-close').click();await f.locator('[data-action="spells"]').click();await f.locator('#scene-look-panel').waitFor({state:'visible'});await f.locator('.look-row').filter({hasText:'Лечение'}).first().click();await p.screenshot({path:path.join(__dirname,'out','monitor-spells-'+w+'.png')});
 assert.deepEqual(H.issues,[]);
 }finally{await H.close()}}
 console.log('PASS actual joined city scene, visible controls and usable map, inventory and spellbook on 1920,1366,1024 and 390 widths');
})().catch(e=>{console.error(e);process.exitCode=1;});
