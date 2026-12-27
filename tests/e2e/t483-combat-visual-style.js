const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Астрид',race:'nord'},{uid:'p2',name:'Бьорн',race:'nord'}]});
 const db=()=>H.store['sessions/'+code].doc;
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await p.setViewportSize({width:1400,height:900});await k.setViewportSize({width:390,height:844});await k.emulateMedia({reducedMotion:'reduce'});
  const weapons=[['sword','Стальной меч','onehand:меч','slash'],['axe','Стальной топор','onehand:топор','cleave'],['spear','Железное копьё','onehand:копьё','thrust'],['mace','Стальная булава','onehand:булава','crush'],['kastet','Железный кастет','onehand:кастет','fist'],['bow','Железный лук','ranged:лук','arrow'],['crossbow','Железный арбалет','ranged:арбалет','bolt']];
  await p.evaluate(weapons=>{for(const [id,name,weaponType] of weapons)addToInventory('style-'+id,name,1,5,'Оружие','',{slot:weaponType.startsWith('ranged')?'ranged':'melee',weaponType,weaponDmg:12});updateAll();saveLocalStorage(true);},weapons);
  await gm.evaluate(async code=>{const ref=firebase.firestore().doc('sessions/'+code);await ref.update({enemies:[{id:'style-foe',name:'Бандит',curHp:200,maxHp:200,speed:30,dmg:10,curMp:0,maxMp:0,armor:0,physRes:0}]});document.getElementById('gg-scene-template').value='whiterun-city';document.getElementById('gg-fog').checked=false;await GmGrid.enableScene();},code);
  await S.until('grid active',()=>db().sceneControl?.enabled&&db().grid);
  await gm.evaluate(async code=>{const ref=firebase.firestore().doc('sessions/'+code),d=(await ref.get()).data(),center=MareCityMaps.get('whiterun-city').points.find(v=>v.id==='market');let a,b,c;for(let y=center.y-4;y<=center.y+4&&!c;y++)for(let x=center.x-4;x<=center.x+4&&!c;x++)if([0,1,2].every(dx=>GridCore.passable(d.grid,x+dx,y))){a={x,y};b={x:x+1,y};c={x:x+2,y};}if(!c)throw Error('No safe open cells');await ref.update({grid:{...d.grid,tokens:{p_p1:{kind:'p',ref:'p1',...a,size:1},p_p2:{kind:'p',ref:'p2',...c,size:1},'e_style-foe':{kind:'e',ref:'style-foe',...b,size:1}}}});await GmGrid.setSceneActor('p1');},code);
  for(const a of [p,k]){await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.tokens.length===3);await a.locator('#scene-entry').click();}
  const f=p.frameLocator('#scene-frame'),f2=k.frameLocator('#scene-frame');
  const target=f.locator('[data-token-key="e_style-foe"]');await target.waitFor();
  let hp=200;
  async function capture(name){const box=await target.boundingBox(),vp=p.viewportSize();if(box){const x=Math.max(0,Math.floor(box.x-110)),y=Math.max(0,Math.floor(box.y-100));await p.screenshot({path:path.join(__dirname,'out','combat-style-'+name+'.png'),clip:{x,y,width:Math.min(vp.width-x,Math.ceil(box.width+220)),height:Math.min(vp.height-y,Math.ceil(box.height+200))}});}}
  async function equip(w,off=false){
    await p.evaluate(([w,off])=>{let r=w[2].startsWith('ranged');equippedSlots.meleeWeapon=r?null:playerInventory.find(i=>i.name===w[1]).itemId;equippedSlots.meleeWeaponOffhand=off?playerInventory.find(i=>i.name==='Стальной меч').itemId:null;equippedSlots.rangedWeapon=r?playerInventory.find(i=>i.name===w[1]).itemId:null;document.getElementById('active-combat-weapon').value=r?'ranged':'melee';updateAll();saveLocalStorage(true);},[w,off]);
    await S.until('synced visible gear '+w[0],()=>db().participants.p1.sceneActorProfile?.equipment?.some(i=>i.held&&i.visualKind===w[0]));
    await f.locator('#scene-token [data-actor-gear="'+(w[0]==='kastet'?'gauntlets':w[0])+'"]').first().waitFor({state:'attached'});
  }
  async function hit(w,style){
   const ranged=w[2].startsWith('ranged'),effect=ranged?'ranged':'melee';
   await p.evaluate(ranged=>CloudSync.applyDamageToEnemy('style-foe',4,'Астрид','Удар','physical',0,null,{fxWeapon:ranged?'ranged':'melee'}),ranged);hp-=4;
   await S.until('real HP '+style,()=>db().enemies[0].curHp===hp);
   const event=f.locator('[data-combat-fx="'+effect+'"]');
   await event.locator('[data-fx-mark="'+style+'"]').waitFor({state:'attached'});
   await f.locator('#scene-token[data-motion-style="'+style+'"]').waitFor({state:'attached'});
   await f2.locator('[data-combat-fx="'+effect+'"] [data-fx-mark="'+style+'"]').waitFor({state:'attached'});
   assert.equal(await f2.locator('[data-motion]').count(),0);
   if(ranged){await event.locator('[data-fx-flight-style="'+style+'"]').waitFor({state:'attached'});assert.equal(await f2.locator('[data-fx-flight-style="'+style+'"]').evaluate(e=>getComputedStyle(e).display),'none');await p.waitForTimeout(125);await capture(style+'-flight');}
   // Actual scene screenshot during the contact's fully visible phase.
   await p.waitForTimeout(ranged?310:230);
   await capture(style);
   await event.waitFor({state:'detached'});
  }
  for(const w of weapons){await equip(w);await hit(w,w[3]);}
  await equip(weapons[1],true);await hit(weapons[1],'double');
  await p.evaluate(()=>CloudSync.postCombatLog('Промах','Астрид','style-foe','melee'));
  const missed=f.locator('[data-combat-fx=miss]');await missed.locator('[data-fx-mark=miss-double]').waitFor({state:'attached'});assert.equal(await missed.locator('.fx-contact-flash,.fx-spark').count(),0);assert.equal(db().enemies[0].curHp,hp);
  await p.waitForTimeout(230);await capture('miss');await missed.waitFor({state:'detached'});
  for(const kind of ['fire','frost','shock','poison','magic']){
   await p.evaluate(kind=>CloudSync.applyDamageToEnemy('style-foe',4,'Астрид','Заклинание',kind,0,null,{fxWeapon:'spell'}),kind);hp-=4;
   await S.until('committed elemental HP '+kind,()=>db().enemies[0].curHp===hp);
   const spell=f.locator('[data-combat-fx="'+kind+'"]');await spell.locator('[data-fx-mark="'+kind+'"]').waitFor({state:'attached'});
   assert.equal(await spell.locator('[data-fx-mark="slash"],[data-fx-mark="double"]').count(),0);
   if(kind==='shock'){await spell.locator('[data-fx-ray=shock]').waitFor({state:'attached'});}
   else{await spell.locator('[data-fx-projectile="'+kind+'"]').waitFor({state:'attached'});await p.waitForTimeout(125);await capture(kind+'-flight');}
   await p.waitForTimeout(250);await capture(kind);await spell.waitFor({state:'detached'});
  }

  assert.deepEqual(H.issues,[]);console.log('PASS nine cosmetic weapon and miss marks, five elemental effects in two game-session views, distinct actual equipped grip, committed HP and reduced motion');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
