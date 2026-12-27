const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Кхаджит',race:'nord'},{uid:'p2',name:'Орк',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await p1.evaluate(()=>{
    document.getElementById('char-race').value='khajiit';
    addToInventory('secret-suit','Личная уникальная броня',1,10,'Броня','секретное описание',{slot:'chest',armorType:'Тяжёлая',armorValue:20});
    addToInventory('secret-axe','Стальной топор',1,5,'Оружие','секретное описание',{slot:'melee',weaponType:'onehand:топор',weaponDmg:10});
    equippedSlots.chest=playerInventory.find(i=>i.name==='Личная уникальная броня').itemId;
    equippedSlots.meleeWeapon=playerInventory.find(i=>i.name==='Стальной топор').itemId;
    document.getElementById('active-combat-weapon').value='melee';updateAll();saveLocalStorage(true);
  });
  await p2.evaluate(()=>{document.getElementById('char-race').value='orc';updateAll();saveLocalStorage(true);});
  await S.until('cosmetic sync',()=>party().participants.p1.sceneActorProfile?.equipment.some(i=>i.visualKind==='axe')&&party().participants.p2.sceneActorProfile?.raceId==='orc');
  await gm.evaluate(()=>{
    window.actorFrame=[];window.statPlates=[];
    const fill=CanvasRenderingContext2D.prototype.fillRect,draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){if(this.canvas.id==='gg-canvas'){if(x===0&&y===0&&w===this.canvas.width&&h===this.canvas.height){window.actorFrame=[];window.statPlates=[];}if(this.fillStyle==='rgba(0, 0, 0, 0.78)'&&h===14)window.statPlates.push({x,y,w,h});}return fill.call(this,x,y,w,h);};
    CanvasRenderingContext2D.prototype.drawImage=function(im,...args){if(this.canvas.id==='gg-canvas'&&(im?.src?.includes('/img/scenes/actors/')||im?.src?.includes('/img/items/gear/')))window.actorFrame.push({src:im.src.split('/').pop(),shadow:this.shadowBlur,args});return draw.call(this,im,...args);};
    openGmTab('combat',{noScroll:true});document.getElementById('gg-scene-template').value='whiterun-city';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();
  });
  const expected=await gm.evaluate(async code=>{
    const ref=firebase.firestore().doc('sessions/'+code),d=(await ref.get()).data(),grid=d.grid,center=MareCityMaps.get('whiterun-city').points.find(v=>v.id==='market');
    const cells=[];for(let y=center.y-2;y<=center.y+2;y++)for(let x=center.x-2;x<=center.x+2;x++)if(GridCore.passable(grid,x,y))cells.push({x,y,size:1});
    const tokens={p_p1:{kind:'p',ref:'p1',...cells[0]},p_p2:{kind:'p',ref:'p2',...cells[1]}};
    await ref.update({grid:{...grid,tokens}});return tokens;
  },code);
  await gm.waitForFunction(()=>['khajiit-heavy.webp','orc-male-cloth-idle.webp','steel-axe.webp'].every(s=>window.actorFrame.some(x=>x.src===s)));
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.tokens?.length===2);await p.locator('#scene-entry').click();}
  const ally=p2.frameLocator('#scene-frame').locator('[data-token-key="p_p1"]');
  const orc=p1.frameLocator('#scene-frame').locator('[data-token-key="p_p2"] [data-tactical-sprite="orc-cloth"]');
  await orc.waitFor({state:'attached'});assert.match(await orc.getAttribute('href'),/orc-male-cloth-idle\.webp$/);
  await ally.locator('[data-actor-body="khajiit-heavy"]').waitFor();await ally.locator('[data-actor-gear="axe"]').waitFor({state:'attached'});
  await p1.evaluate(()=>{performSummon(summonTemplates.find(x=>x.name==='Призванный меч'),false);saveLocalStorage(true);});
  await ally.locator('[data-actor-bound="true"][data-actor-gear="sword"]').waitFor({state:'attached'});
  await gm.waitForFunction(()=>window.actorFrame.some(x=>x.src==='gear-sword.webp'&&x.shadow>0)&&!window.actorFrame.some(x=>x.src==='steel-axe.webp'));
  const plates=await gm.evaluate(()=>window.statPlates);assert.equal(plates.length,2);
  assert.ok(plates[0].x+plates[0].w<=plates[1].x||plates[1].x+plates[1].w<=plates[0].x||plates[0].y+plates[0].h<=plates[1].y||plates[1].y+plates[1].h<=plates[0].y,'stat plates do not overlap');
  const canvas=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
  fs.writeFileSync(path.join(__dirname,'out','gm60-player-models.png'),Buffer.from(canvas.split(',')[1],'base64'));
  await p1.evaluate(()=>{dismissSummon(activeSummons.find(x=>x.name==='Призванный меч').id);saveLocalStorage(true);});
  await gm.waitForFunction(()=>window.actorFrame.some(x=>x.src==='steel-axe.webp')&&!window.actorFrame.some(x=>x.src==='gear-sword.webp'));
  assert.deepEqual(party().grid.tokens,expected);
  // Fallen figure is a corpse marker, not a living sprite.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.fallen':true}),code);
  await gm.waitForFunction(()=>!window.actorFrame.some(x=>x.src==='khajiit-heavy.webp')&&window.actorFrame.some(x=>x.src==='orc-male-cloth-idle.webp'));
  assert.deepEqual(H.issues,[]);
  console.log('PASS matching player and GM models and equipment, bound glow and restoration, death and unchanged grid');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
