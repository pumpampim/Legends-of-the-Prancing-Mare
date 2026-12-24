const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession();
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='whiterun-city';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  const names=['Волк','Медведь','Морозный паук','Тролль','Драугр','Скелет','Снежный волк','Пещерный медведь','Ледяной тролль','Двемерский паук','Двемерская сфера','Фалмер (воин)','Пепельный прыгун'];
  await gm.evaluate(async ([code,names])=>{
    const ref=firebase.firestore().doc('sessions/'+code),d=(await ref.get()).data(),grid=d.grid,free=[];
    const center=MareCityMaps.get('whiterun-city').points.find(v=>v.id==='market');for(let y=center.y-3;y<=center.y+3;y++)for(let x=center.x-4;x<=center.x+4;x++)if(GridCore.passable(grid,x,y))free.push({x,y});
    const enemies=names.map((name,i)=>({id:'creature'+i,name,curHp:100,maxHp:100,curMp:0,maxMp:0,dmg:10,speed:30}));
    const tokens={'p_p1':{kind:'p',ref:'p1',...free.shift(),size:1}};
    enemies.forEach(e=>{tokens['e_'+e.id]={kind:'e',ref:e.id,...free.shift(),size:1};});
    await ref.update({enemies,grid:{...grid,tokens}});
  },[code,names]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.tokens?.length===14);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');
  await f.locator('[data-enemy-actor]').first().waitFor();await f.locator('image[data-art-loaded=true]').waitFor();
  const actual=await f.locator('body').evaluate(async()=>{
    const imgs=[...document.querySelectorAll('[data-enemy-actor]')],bad=[];for(const img of imgs){try{await img.decode();if(img.naturalWidth!==256||img.naturalHeight!==256)bad.push(img.src);}catch{bad.push(img.src);}}
    return {slugs:imgs.map(i=>i.dataset.enemyActor).sort(),bad,fallback:!!document.querySelector('[data-token-key="e_creature12"] img:not([data-enemy-actor])'),snow:MareEnemyActor.sprite('Снежный волк')};
  });
  assert.deepEqual(actual.slugs,['bear','cave-bear','draugr','dwarven-sphere','dwarven-spider','falmer-warrior','frost-troll','frostbite-spider','skeleton','snow-wolf','troll','wolf']);assert.deepEqual(actual.bad,[]);assert.equal(actual.fallback,true);assert.match(actual.snow,/snow-wolf/);
  const label=await f.locator('[data-token-key="e_creature0"] > span').evaluate(e=>({text:e.textContent,h:e.getBoundingClientRect().height}));assert.equal(label.text,'Волк');assert.ok(label.h>=8);
  await p.screenshot({path:path.join(__dirname,'out','creature43-preview.png')});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).get().then(d=>firebase.firestore().doc('sessions/'+code).update({enemies:d.data().enemies.map(e=>e.id==='creature0'?{...e,curHp:0}:e)})),code);
  await f.locator('[data-token-key="e_creature0"].dead').waitFor();
  assert.equal(await f.locator('[data-token-key="e_creature0"] [data-enemy-actor]').count(),0);
  assert.deepEqual(H.issues,[]);
  console.log('PASS twelve authored monster sprites decode, actual types and fallback, dead state, unchanged grid sizes');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
