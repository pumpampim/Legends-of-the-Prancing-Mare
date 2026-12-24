const assert=require('node:assert/strict');
const path=require('node:path');
const S=require('./setup');
(async()=>{
 const {gm,players:[p],code,H}=await S.setupSession();
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true)});
  await S.until('здоров',()=>H.store['sessions/'+code].doc.participants.p1.curHp>0);
  await p.evaluate(()=>{
   document.getElementById('char-race').value='khajiit';
   addToInventory('actor-test-armor','Тестовый тяжёлый доспех',1,10,'Броня','',{slot:'chest',armorType:'Тяжёлая',armorValue:20});
   addToInventory('actor-test-axe','Стальной топор',1,5,'Оружие','',{slot:'melee',weaponType:'onehand:топор',weaponDmg:10});
   addToInventory('actor-test-shield','Деревянный щит',1,5,'Броня','',{slot:'shield',armorType:'Лёгкая',armorValue:10});
   addToInventory('actor-test-bow','Охотничий лук',1,4,'Оружие','',{slot:'ranged',weaponType:'ranged',weaponDmg:10});
   equippedSlots.chest=playerInventory.find(i=>i.name==='Тестовый тяжёлый доспех').itemId;
   equippedSlots.meleeWeapon=playerInventory.find(i=>i.name==='Стальной топор').itemId;
   equippedSlots.shield=playerInventory.find(i=>i.name==='Деревянный щит').itemId;
   equippedSlots.rangedWeapon=playerInventory.find(i=>i.name==='Охотничий лук').itemId;
   document.getElementById('active-combat-weapon').value='melee';updateAll();saveLocalStorage(true);
  });
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='demo-whiterun';return GmGrid.enableScene()});
  await S.until('сцена включилась',()=>H.store['sessions/'+code].doc.sceneControl?.enabled);
  await gm.evaluate(()=>GmGrid._place('p_p1',15,22));
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-token [data-actor-body="khajiit-heavy"]').waitFor({state:'attached'});
  assert.equal(await f.locator('#scene-token [data-actor-gear="axe"]').count(),1);
  assert.equal(await f.locator('#scene-token [data-actor-held="shield"]').count(),1);
  assert.equal(await f.locator('#scene-token [data-actor-held="rangedWeapon"]').count(),0);
  await p.evaluate(()=>{document.getElementById('active-combat-weapon').value='ranged';});
  await f.locator('#scene-token [data-actor-gear="bow"]').waitFor({state:'attached'});
  assert.equal(await f.locator('#scene-token [data-actor-held="meleeWeapon"]').count(),0);
  assert.equal(await f.locator('#scene-token [data-actor-held="shield"]').count(),0);
  await f.locator('#scene-character-btn').click();assert.equal(await f.locator('#scene-portrait [data-actor-body="khajiit-heavy"]').count(),1);
  await p.screenshot({path:path.join(__dirname,'out','actor30-character.png')});
  const result=await f.locator('body').evaluate(async()=>{
    const names=['human','redguard','elf','orc','argonian','khajiit','dunmer','altmer'].flatMap(r=>['cloth','light','heavy','robe'].map(a=>r+'-'+a));const err=[];
    for(const n of names){const im=new Image();im.src='img/scenes/actors/'+n+'.webp';try{await im.decode();if(im.naturalWidth!==232||im.naturalHeight!==232)err.push(n);}catch{err.push(n)}}
    for(const n of ['sword','greatsword','axe','battleaxe','mace','warhammer','dagger','bow','crossbow','staff','shield','helm','hood','circlet','gauntlets']){const im=new Image();im.src='img/scenes/actors/gear-'+n+'.webp';try{await im.decode();if(im.naturalWidth!==128||im.naturalHeight!==128)err.push(n);}catch{err.push(n)}}
    return {count:names.length,err};
  });
  assert.equal(result.count,32);assert.deepEqual(result.err,[]);assert.deepEqual(H.issues,[]);
  console.log('PASS 32 body variants and 15 item layers, live race, armor, held axe/shield, ranged mode, character portrait');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
