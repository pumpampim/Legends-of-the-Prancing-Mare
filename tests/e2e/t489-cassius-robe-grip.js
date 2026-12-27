const A=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'cassius-robe',name:'Касиус Имасиус',race:'imperial',sign:'warrior',stats:{str:16,dex:12,con:14,int:10,wis:10,cha:10}}],screen:{viewport:{width:1366,height:768}}});
 try{
  await p.evaluate(()=>{
   finishCreation();document.getElementById('char-gender').value='male';
   const cat=[...uniqueWeaponsData,...weaponRecipes,...weaponsNonCraftable,...armorRecipes,...armorNonCraftable,...allItems];
   const entries=[['Капюшон новичка','helmet'],['Одеяние мага','robe'],['Рукавицы Мастера','meleeWeapon'],['Стальная булава','meleeWeaponOffhand'],['Серебряное кольцо с аметистом','ring'],['Амулет Джулианоса','neck']];
   for(const [name,id] of entries){
    const src=cat.find(x=>x.name===name),slot=id.startsWith('melee')?'melee':id==='neck'?'amulet':id;
    if(!src)throw Error('Missing '+name);
    addToInventory('cassius-'+id,name,1,src.weight,src.category,src.effect||'',{...src,slot,weaponDmg:src.damage??src.dmg,weaponType:src.weaponType||SMITH_SUBCAT_TO_WEAPON_TYPE[src.subcat]});
    equippedSlots[id]=playerInventory.find(i=>i.name===name).itemId;
   }
   document.getElementById('active-combat-weapon').value='melee';updateAll();saveLocalStorage(true);
  });
  await S.until('shared Cassius visual profile',()=>H.store['sessions/'+code].doc.participants['cassius-robe'].sceneActorProfile?.equipment.some(i=>i.id==='meleeWeaponOffhand'&&i.visualKind==='mace'));
  const hero=H.store['sessions/'+code].doc.participants['cassius-robe'].sceneActorProfile;
  A.equal(hero.equipment.find(x=>x.id==='meleeWeapon').variant,'artifact-table-a33');
  A.equal(hero.equipment.find(x=>x.id==='meleeWeaponOffhand').material,'steel');
  A.equal(hero.equipment.find(x=>x.id==='robe').variant,'robe-common');
  A.equal(hero.equipment.find(x=>x.id==='helmet').variant,'hood');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('.cell.current').waitFor();
  await f.locator('#scene-character-btn').click();const pane=f.locator('#scene-character'),portrait=pane.locator('[data-authored-robe-grip="kastet-mace"]');await portrait.waitFor({state:'visible'});
  A.equal(await portrait.locator('image').count(),1,'one integrated body/hand/weapon image, no pasted weapon');
  A.equal(await portrait.locator('[data-authored-grip]').count(),2);
  A.equal(await portrait.locator('[data-actor-held="meleeWeapon"][data-actor-gear="gauntlets"]').count(),1);
  A.equal(await portrait.locator('[data-actor-held="meleeWeaponOffhand"][data-actor-gear="mace"]').count(),1);
  const ringSlot=pane.locator('.paperdoll-slot[title*="Серебряное кольцо с аметистом"]'),neckSlot=pane.locator('.paperdoll-slot[title*="Амулет Джулианоса"]');
  A.equal(await ringSlot.count(),1);A.equal(await neckSlot.count(),1);
  await ringSlot.locator('img').evaluate(i=>i.decode());await neckSlot.locator('img').evaluate(i=>i.decode());
  A(!hero.equipment.some(x=>['ring','neck'].includes(x.id)),'accessories stay in own sheet slots; no public cosmetic serialization leak');

  await portrait.locator('image').evaluate(async n=>{const im=new Image();im.src=n.getAttribute('href');await im.decode();});
  await pane.screenshot({path:path.join(__dirname,'out','cassius-robe-grip-desktop.png')});
  await p.setViewportSize({width:390,height:844});
  await pane.screenshot({path:path.join(__dirname,'out','cassius-robe-grip-mobile.png')});
  const mobile=await pane.evaluate(e=>{const style=getComputedStyle(e),svg=e.querySelector('[data-authored-robe-grip]');const initial={client:e.clientHeight,scroll:e.scrollHeight,overflow:style.overflowY};e.scrollTop=e.scrollHeight;const p=e.getBoundingClientRect(),r=svg.getBoundingClientRect();return {...initial,scrollTop:e.scrollTop,figureBottom:r.bottom,panelBottom:p.bottom,figureWidth:r.width,figureHeight:r.height};});
  A(mobile.figureWidth>100&&mobile.figureHeight>150,'usable authored figure on mobile');
  A(mobile.scrollTop>0&&mobile.figureBottom<=mobile.panelBottom+1||mobile.scroll<=mobile.client+1&&mobile.figureBottom<=mobile.panelBottom+1,'full figure accessible by scroll');
  await pane.screenshot({path:path.join(__dirname,'out','cassius-robe-grip-mobile-scrolled.png')});
  // Guard all other visible identities, preserve genuine authored and
  // fallback selection as slots change and old saves do not have a preset.
  const result=await f.locator('body').evaluate(async(_,hero)=>{
   const host=document.createElement('div');host.id='robed-grip-test';document.body.append(host);
   const main=hero.equipment.find(i=>i.id==='meleeWeapon'),off=hero.equipment.find(i=>i.id==='meleeWeaponOffhand'),clothes=hero.equipment.filter(i=>!i.id.startsWith('melee'));
   const cases=[
    ['kastet-mace',[...clothes,main,off]],
    ['offhand-mace',[...clothes,off]],
    ['mace-kastet',[...clothes,{...off,id:'meleeWeapon'},{...main,id:'meleeWeaponOffhand'}]],
    ['main-mace',[...clothes,{...off,id:'meleeWeapon'}]],
    [null,[...clothes,main,{...off,variant:'ebony-mace',material:'ebony'}]],
    [null,[...clothes,main,{...off,material:'glass'}]],
    [null,[...clothes,{...main,variant:'kastet'},off]],
    [null,[...clothes,main,{...off,bound:true}]],
    [null,[...clothes,main,off,{id:'boots',material:'leather',variant:'leather-boots'}]],
    [null,[...clothes,main,off,{id:'gloves',material:'leather',variant:'leather-gloves'}]],
    [null,[...clothes.filter(i=>i.id!=='helmet'),main,off]],
    [null,[...clothes.map(i=>i.id==='robe'?{...i,variant:'robe-necro'}:i),main,off]],
    [null,[...clothes,main,off],{appearanceId:'veteran'}],
    [null,[...clothes,main,off],{gender:'female'}],
    [null,[...clothes,main,off],{raceId:'argonian'}],
    ['kastet-mace',[...clothes,main,off],{appearanceId:undefined}],
    ['kastet-mace',[...clothes,main,off]]
   ];
   let checked=0;const failures=[],urls=[];
   for(const [want,equipment,changes] of cases){
    const profile={...hero,equipment,...changes},before=JSON.stringify(profile);
    MareFullActorVisual.build(host,profile);const svg=host.querySelector('svg'),got=svg?.dataset.authoredRobeGrip||null;checked++;
    if(got!==want||JSON.stringify(profile)!==before)failures.push([want,got,changes,before]);
    if(want){
     const n=svg.querySelector('image'),href=n?.getAttribute('href');if(!href||svg.querySelectorAll('image').length!==1)failures.push(['not integrated',want]);
     else {const im=new Image();im.src=href;try{await im.decode();if(im.naturalWidth!==384||im.naturalHeight!==576)failures.push(['invalid dimensions',href]);}catch{failures.push(['missing',href])};urls.push(href);}
     const old=svg;MareFullActorVisual.build(host,profile);if(host.querySelector('svg')!==old)failures.push(['unnecessary repaint',want]);
    }
   }
   host.remove();return{checked,failures,urls:[...new Set(urls)]};
  },hero);
  A.equal(result.checked,17);A.deepEqual(result.failures,[]);A.equal(result.urls.length,4);A.deepEqual(H.issues,[]);
  // Reload the actual player sheet and open the same character panel again.
  await p.reload();await p.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.sceneSnapshot()?.pos);await p.locator('#scene-entry').click();await f.locator('.cell.current').waitFor();await f.locator('#scene-character-btn').click();await portrait.waitFor({state:'visible'});
  A.equal(await portrait.locator('image').count(),1);A.equal(await ringSlot.count(),1);A.equal(await neckSlot.count(),1);
  console.log('PASS actual joined Cassius panel desktop/mobile/reload, four integrated grip variants and 11 exact identity guards, no pasted weapon or sheet changes');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
