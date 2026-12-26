const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{const {gm,players:[p,k],H,code}=await S.setupSession({players:[{uid:'p1',name:'Астрид',race:'nord'},{uid:'p2',name:'Маг',race:'nord'}]});const d=()=>H.store['sessions/'+code].doc;
try{
 await p.setViewportSize({width:1440,height:900});
 assert.equal(await p.evaluate(async()=>{for(const k of ['fire','frost','shock','poison','magic','heal','ward','summon']){const i=new Image();i.src='img/scenes/fx/'+k+'.webp';await i.decode();if(!i.naturalWidth)return false;}return true;}),true);await k.setViewportSize({width:390,height:844});await k.emulateMedia({reducedMotion:'reduce'});
 const wardId=await p.evaluate(()=>{finishCreation();learnSpellIntoBook('restor','Малый оберег');updateAll();saveLocalStorage(true);return customSpells.find(s=>s.name==='Малый оберег').id;});
 await k.evaluate(()=>{finishCreation();activeSummons.push({id:'fx-summon',category:'skeleton',name:'Скелет-солдат',curHp:50,maxHp:50,dmg:15,dmgType:'physical',speed:35,turnsRemaining:null});updateAll();saveLocalStorage(true);});
 await S.until('summon in party',()=>d().participants.p2.summons?.some(s=>s.id==='fx-summon'));
 const template=await gm.evaluate(()=>{const t=MareDungeonMaps.list.find(x=>x.name==='Ветреный пик');return MareDungeonMaps.get(t.id);});
 await gm.evaluate(async ([code,id])=>{await firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'fx-mage',name:'Маг',curHp:300,maxHp:300,curMp:1000,maxMp:1000,spells:[{name:'Молния',dmg:25,cost:10}],speed:30,dmg:10}]});document.getElementById('gg-scene-template').value=id;document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=30;return GmGrid.enableScene();},[code,template.id]);
 await S.until('scene grid',()=>d().sceneControl?.enabled&&d().grid?.w);
 const spots=await gm.evaluate(g=>{
  const all=[];for(let y=1;y<g.h-1;y++)for(let x=1;x<g.w-1;x++)if(GridCore.passable(g,x,y))all.push({x,y});
  for(const a of all){const nearby=all.filter(b=>GridCore.feet(a,b)<=15&&GridCore.losFigures(g,a,b)),near=nearby.filter(b=>GridCore.feet(a,b)===5),far=nearby.filter(b=>GridCore.feet(a,b)===15);
   if(near.length>=4&&far.length>=2){const enemy=far.find(q=>near.some(r=>GridCore.feet(q,r)>5));if(!enemy)continue;const rune=near.find(r=>GridCore.feet(enemy,r)>5),other=near.filter(r=>r!==rune);if(rune&&other.length>=3)return{a,enemy,rune,other:other[0],summon:other[1],later:other[2],wall:[a,other[0]]};}
  }throw Error('Нет подходящей комнаты');
 },d().grid);
 await gm.evaluate(async ([code,q])=>{const ref=firebase.firestore().doc('sessions/'+code),v=(await ref.get()).data();await ref.update({grid:{...v.grid,tokens:{p_p1:{kind:'p',ref:'p1',...q.a,size:1},p_p2:{kind:'p',ref:'p2',...q.other,size:1},'e_fx-mage':{kind:'e',ref:'fx-mage',...q.enemy,size:1}}}});await GmGrid.setSceneActor('p1');},[code,spots]);
 for(const a of [p,k]){await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.tokens.some(t=>t.key==='e_fx-mage'));await a.locator('#scene-entry').click();await a.frameLocator('#scene-frame').locator('.cell.current').waitFor();}
 const f=p.frameLocator('#scene-frame'),f2=k.frameLocator('#scene-frame');
 await p.evaluate(()=>CloudSync.addPendingZone({id:'wall-fx',spell:'Стена пламени',uid:'p1',ownerName:'Астрид',kind:'wall',place:'gm',maxLen:3,dmgType:'fire',dmg:10,turns:4},'Астрид'));
 await S.until('pending zone',()=>d().pendingZones?.some(z=>z.id==='wall-fx'));
 await gm.evaluate(q=>GmGrid._placeZone('wall-fx',q[0].x,q[0].y,q[1].x,q[1].y),spots.wall);
 await S.until('placed wall',()=>d().grid.zones?.['wall-fx']);
 await f.locator('[data-spell-zone=fire]').waitFor({state:'attached'});assert.equal(Number(await f.locator('[data-spell-zone=fire]').getAttribute('data-zone-cells')),d().grid.zones['wall-fx'].cells.length);
 await p.evaluate(()=>CloudSync.addPendingRune({id:'rune-fx',spell:'Морозная руна',uid:'p1',ownerName:'Астрид',dmg:8,maxFt:25},'Астрид'));
 await S.until('pending rune',()=>d().pendingRunes?.some(r=>r.id==='rune-fx'));
 await gm.evaluate(q=>GmGrid._placeRune('rune-fx',q.x,q.y),spots.rune);
 await S.until('placed rune',()=>d().grid.runes?.['rune-fx']);
 await f.locator('[data-spell-rune=frost]').waitFor({state:'attached'});assert.equal(await f2.locator('[data-spell-rune]').count(),0);
 // Enemy/master runes and non-visible geometry do not enter the player projection.
 const proof=await gm.evaluate(([d,q])=>{const g=d.grid;g.runes.secret={...q.rune,spell:'Грозовая руна',uid:''};const v=new Set([GridCore.key(q.a.x,q.a.y)]);const r=MareCombatFX.projectZones(d,'p1',v);return{r,allowed:[...v]};},[d(),spots]);
 assert.equal(proof.r.runes.length,0);assert.ok(proof.r.zones.every(z=>z.cells.every(c=>proof.allowed.includes(c.x+'_'+c.y))));
 // Actually place an already synced summoned creature; moving it must not
 // produce a second summon animation.
 const key=await gm.evaluate(()=>GridCore.tokenKey('s','fx-summon','p2'));
 await gm.evaluate(([key,q])=>GmGrid._place(key,q.x,q.y),[key,spots.summon]);
 await f.locator('[data-combat-fx=summon]').waitFor({state:'attached'});await f.locator('[data-combat-fx=summon]').waitFor({state:'detached'});
 const countBefore=d().combatLog.filter(l=>l.fxList?.some(x=>x.kind==='summon')).length;
 await gm.evaluate(([key,q])=>GmGrid._place(key,q.x,q.y),[key,spots.later]);await S.until('summon moved',()=>d().grid.tokens[key]?.x===spots.later.x&&d().grid.tokens[key]?.y===spots.later.y);assert.equal(d().combatLog.filter(l=>l.fxList?.some(x=>x.kind==='summon')).length,countBefore);
 // Actual ward spell and actual enemy attack, not a mock animation.
 await p.evaluate(id=>{document.getElementById('cur-mp').value=80;castCustomSpell(id,false);saveLocalStorage(true);},wardId);
 await f.locator('#scene-token.actor-ward-active').waitFor({state:'attached'});
 const pp=H.store['characters/p1'].doc,oldHp=Number(pp.vitals[0]);
 await S.until('ward saved',()=>H.store['characters/p1'].doc.activeTimedEffects?.some(e=>e.ward));
 const wardStart=H.store['characters/p1'].doc.activeTimedEffects.find(e=>e.ward).ward.left;
 const attack=await S.gmAttack(gm,'fx-mage','p1','spell:0',{tries:20});assert.ok(attack.some(x=>x.hit));
 await S.until('ward consumed',()=>Number(H.store['characters/p1'].doc.activeTimedEffects?.find(e=>e.ward)?.ward?.left||0)<wardStart);
 assert.equal(Number(H.store['characters/p1'].doc.vitals[0]),oldHp);
 // HP/effect receipt and scene log update can reach subscribers independently.
 await S.until('ward animation logged',()=>d().combatLog.some(l=>l.fxList?.some(x=>x.kind==='ward')));
 // Real fire hit with a persistent active zone, canonical art and fog.
 await f.locator('#scene-zoom-in').click();await f.locator('#scene-zoom-in').click();await f.locator('#scene-center').click();
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('fx-mage',32,'Астрид','Пламя: подтвержденный удар','fire',0));
 await f.locator('[data-combat-fx=fire]').waitFor({state:'attached'});
 assert.equal(await f.locator('[data-fx-sprite=fire]').getAttribute('href'),'img/scenes/fx/fire.webp');
 assert.equal(await f.locator('[data-dungeon-detail=true]').count(),1);
 await p.screenshot({path:path.join(__dirname,'out','dungeon-live-fire-magic.png')});
 await f.locator('[data-combat-fx=fire]').waitFor({state:'detached'});await p.screenshot({path:path.join(__dirname,'out','dungeon-live-zones.png')});
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('fx-mage',13,'Астрид','Молния: подтвержденный удар','shock',0));
 await f.locator('[data-fx-sprite=shock]').waitFor({state:'attached'});await p.screenshot({path:path.join(__dirname,'out','dungeon-live-shock-magic.png')});
 await gm.evaluate(()=>GmGrid.removeZone('wall-fx'));await f.locator('[data-spell-zone=fire]').waitFor({state:'detached'});
 assert.deepEqual(H.issues,[]);console.log('PASS actual canonical scene, placed wall/rune, fog and rune ownership, summoned placement once, real GM ward absorption, fire and remove zone');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
