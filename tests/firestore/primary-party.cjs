'use strict';
// A single ordinary session, not a series of independent fixtures:
 // desktop trader/fighter + touch portrait crafter/fighter + landscape quester.
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{opener,run}=require('./site.cjs');
run(async browser=>{
 const errors=[],open=opener(browser,errors,true),gm=await open('gm.html');
 await gm.waitForSelector('#no-session-block');if(!await gm.locator('#gm-world-mode').isVisible())await gm.locator('#no-session-block h2').click();await gm.locator('#gm-world-mode').selectOption('individual');await gm.locator('#gm-create').click();
 await gm.waitForFunction(()=>window.GmBridge?.data()?.worldMode==='individual');console.log('GM session created');
 const code=await gm.evaluate(()=>GmBridge.code()),ref='sessions/'+code,read=p=>gm.evaluate(async p=>(await firebase.firestore().doc(p).get({source:'server'})).data(),p);
 const wait=async(label,check)=>{const end=Date.now()+60000;for(;;){if(await check())return;if(Date.now()>end)assert.fail(label);await new Promise(r=>setTimeout(r,150));}};
 const p=await open('index.html',randomUUID(),false,{viewport:{width:1440,height:900}}),k=await open('index.html',randomUUID(),false,{viewport:{width:390,height:844},hasTouch:true,isMobile:true}),j=await open('index.html',randomUUID(),false,{viewport:{width:844,height:390},hasTouch:true,isMobile:true});
 const join=async(q,name,weapon=false)=>{
  await q.waitForFunction(()=>CloudSync.isDataReady());
  assert.equal(await q.locator('#scene-shell').evaluate(e=>e.open),false);
  await q.evaluate(([name,weapon])=>{document.getElementById('char-name').value=name;finishCreation();document.getElementById('char-gold').value=1000;if(weapon){addToInventory('party-axe','Стальной топор',1,5,'Оружие','',{slot:'melee',weaponType:'onehand:топор',weaponDmg:12});applyItemToSlot(playerInventory.find(i=>i.name==='Стальной топор'));document.getElementById('active-combat-weapon').value='melee';}updateAll();saveLocalStorage(true);},[name,weapon]);
  await q.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));await q.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);
  await q.waitForFunction(()=>CloudSync.getSessionData()?.status==='active'&&document.getElementById('scene-shell').open);
  const f=q.frameLocator('#scene-frame');await f.locator('#scene-awaiting').waitFor({state:'visible'});assert.equal(await f.locator('.scene-play').isVisible(),false);
  console.log('Joined primary waiting:',name);return q.evaluate(()=>CloudSync.getCurrentUid());
 };
 const uid=await join(p,'Ветеран',true),smith=await join(k,'Кожевник'),quester=await join(j,'Следопыт'),f=p.frameLocator('#scene-frame'),g=k.frameLocator('#scene-frame'),h=j.frameLocator('#scene-frame');
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='solitude';return GmGrid.openCity();});await gm.evaluate(()=>{document.getElementById('clock-start').value='11:55';return gmStartClock();});await gm.evaluate(()=>gmEnablePersonalTime());
 for(const q of [p,k,j])await q.waitForFunction(()=>CloudSync.sceneSnapshot()?.personalTime);console.log('All city views + personal time');
 for(const frame of [f,g,h]){await frame.locator('#scene-city-enter').click();await frame.locator('.cell.current').waitFor();assert.equal(await frame.locator('#scene-select').inputValue(),'live');assert.equal(await frame.locator('#scene-select option:not([value=live]):not(:disabled)').count(),0);}
 console.log('All three entered city');
 // Player taps a real legal tile on landscape mobile.
 const moveTo=await j.evaluate(()=>{const v=CloudSync.sceneSnapshot(),G=GridCore,blocked=(x,y)=>v.tokens.some(t=>!t.own&&!t.dead&&t.x===x&&t.y===y);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=v.pos.x+dx,y=v.pos.y+dy;if(G.pathFeet(v.grid,v.pos,{x,y},blocked,v.speed)===5)return {x,y};}return null;});assert(moveTo);
 await h.locator('[data-cell="'+moveTo.x+'_'+moveTo.y+'"]').tap();await j.waitForFunction(to=>CloudSync.sceneSnapshot()?.pos?.x===to.x&&CloudSync.sceneSnapshot()?.pos?.y===to.y,moveTo);
 console.log('Landscape touch moved');
 // Actual personal-time trade, actual workshop and canonical quest on the
 // same live party document. GM chooses locations to make the test repeatable.
 const sayma=await gm.evaluate(async()=>{const p=MareNpcServices.profiles().find(p=>p.name==='Сэйма');document.getElementById('merchant-hold-select').value=p.hold;renderMerchantTypeSelect();await openHoldMerchants();return p;});
 const stockPath=ref+'/npcMerchantStocks/'+sayma.npcId;await gm.evaluate(path=>firebase.firestore().doc(path).update({items:[{name:'Кожа',category:'Кузнечные ингредиенты',price:10,weight:1,qty:4}]}),stockPath);
 const position=async(q,id)=>q.evaluate(id=>{const d=CloudSync.getSessionData(),t=GameClock.heroMinute(d,CloudSync.getCurrentUid()),n=MareNpcSchedule.effective(MareNpcCatalog.get(id),t),G=GridCore,M=MareCityMaps,g=M.grid(n.sceneId),used=new Set(MareNpcSchedule.forScene(n.sceneId,t).map(n=>G.key(n.x,n.y)));for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:M.sceneVersion(n.sceneId),x,y};},id);
 const place=async(q,city,uid,pos)=>{const rev=(await q.evaluate(()=>CloudSync.sceneSnapshot()?.positionRev)||0)+1;await gm.evaluate(([ref,city,uid,pos,rev])=>firebase.firestore().doc(ref).update({['cityScenes.'+city+'.positions.'+uid]:{...pos,rev}}),[ref,city,uid,pos,rev]);await q.waitForFunction(([rev,id])=>CloudSync.sceneSnapshot()?.positionRev===rev&&CloudSync.sceneSnapshot()?.sceneId===id,[rev,pos.sceneId]);};
 const oldGold=(await read('characters/'+uid)).gold;await place(p,'solitude',uid,await position(p,sayma.npcId));await f.locator('[data-npc-id='+sayma.npcId+']').evaluate(e=>e.click());await f.locator('#scene-npc-trade:enabled').click();await p.locator('#scene-sheet-dock #npc-trade-visit').waitFor();await p.locator('#buy-items-list').getByRole('button',{name:'+ Корзина'}).first().click();await p.locator('#buy-cart').getByRole('button',{name:'Купить всё'}).click();await wait('real cart purchase',async()=>(await read(stockPath)).items[0].qty===3&&(await read('characters/'+uid)).gold<oldGold);
 await p.locator('#scene-sheet-dock-back').click();assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);console.log('Cart paid');
 await gm.evaluate(smith=>{document.getElementById('gg-city-select').value='whiterun';GmGrid.citySelection();document.getElementById('gg-city-player').value=smith;return GmGrid.placeCityHero();},smith);await k.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='whiterun');
 const station=await k.evaluate(()=>{const M=MareCityMaps,G=GridCore,S=MareStations,scene=M.get('whiterun-warmaidens'),g=M.grid(scene.id),station=S.list(scene.id).find(s=>s.type==='tanning'),pts=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y))pts.push({x,y});const i=smeltingRecipes.findIndex(r=>r.place==='tanning'&&r.ingredients.length===1),r=smeltingRecipes[i];for(const q of r.ingredients){const item=allItems.find(x=>x.name===q.name)||{};addToInventory(q.name,q.name,q.qty*2,item.weight||1,item.category||'Шкуры',item.effect||'',{price:item.price||1});}saveLocalStorage(true);return{idx:i,recipe:r,station:station.id,pos:{...pts.find(p=>S.nearby(g,p,station)),sceneId:scene.id,mapVersion:M.sceneVersion(scene.id)}};});await k.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
 const before=await k.evaluate(n=>countInInventory(n),station.recipe.name);await place(k,'whiterun',smith,station.pos);await g.locator('[data-station="'+station.station+'"]').tap();await k.locator('#scene-sheet-dock #station-visit').waitFor();await k.locator('[data-smelt-place=tanning] button[onclick="smeltItem('+station.idx+')"]').tap();await k.waitForFunction(([n,before,amount])=>countInInventory(n)===before+amount,[station.recipe.name,before,station.recipe.yieldCount]);await k.locator('#scene-sheet-dock-back').tap();
 console.log('Tanning crafted');const jaree='npc-1c88505a589d';await place(j,'solitude',quester,await position(j,jaree));await h.locator('[data-npc-id='+jaree+']').evaluate(e=>e.click());await h.locator('#scene-npc-talk:enabled').click();await h.locator('[data-choice=opt-story-jaree-ra-business]').click();await h.locator('[data-choice=opt-story-jaree-ra-lights-out]').click();await wait('quest delivered',async()=>(await read('characters/'+quester)).playerQuests?.some(q=>q.title==='Погасить огни'));
 console.log('OK normal party primary screen waiting, actual entry and movement, individual trade, crafting and canonical quest');
 // Master opens an existing dungeon for two heroes; the third continues
 // in the actual city. Use real GM scene controls and a legal nearby square.
 const src=await gm.evaluate(()=>MareDungeonMaps.list.find(x=>dungeonPresetsAuto.some(p=>p.id===x.presetId&&p.enemies?.length&&p.loot?.length)));assert(src);
 await gm.evaluate(([id,ids])=>{gmDeskOpen('gg-dungeon-template');document.getElementById('gg-dungeon-template').value=id;document.getElementById('gg-dungeon-template').dispatchEvent(new Event('change'));GmGrid.selectDungeonHeroes(false);for(const uid of ids){const ck=document.querySelector('#gg-dungeon-roster input[value="'+uid+'"]');if(!ck.checked)ck.click();}document.getElementById('gg-dungeon-deploy').checked=true;},[src.id,[uid,smith]]);
 await gm.locator('#gg-dungeon-open').click();for(const q of [p,k])await q.waitForFunction(()=>CloudSync.sceneSnapshot()?.mode!=='city'&&CloudSync.sceneSnapshot()?.pos);
 await j.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='solitude');assert.deepEqual((await read(ref)).sceneControl.entryRoster.sort(),[uid,smith].sort());
 await gm.evaluate(()=>GmGrid.autoPlace());await gm.waitForFunction(()=>Object.values(GmBridge.data()?.grid?.tokens||{}).some(e=>e.kind==='e'));
 const enemy=await gm.evaluate(uid=>{const d=GmBridge.data(),G=GridCore,t=d.grid.tokens[G.tokenKey('p',uid)],used=new Set(Object.values(d.grid.tokens).flatMap(t=>G.footprint(t).map(p=>G.key(p.x,p.y))));for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=t.x+dx,y=t.y+dy;if(G.passable(d.grid,x,y)&&!used.has(G.key(x,y))){const e=d.enemies.find(e=>e.curHp>0);return {id:e.id,x,y};}}},uid);assert(enemy);
 await gm.evaluate(e=>GmGrid._place(GridCore.tokenKey('e',e.id),e.x,e.y),enemy);await gm.evaluate(uid=>GmGrid.setSceneActor(uid),uid);await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove);
 assert.equal(await k.evaluate(()=>CloudSync.sceneSnapshot()?.canMove),false);
 const beforeHp=(await read(ref)).enemies.find(e=>e.id===enemy.id).curHp;
 await f.locator('[data-token-key="'+await p.evaluate(id=>GridCore.tokenKey('e',id),enemy.id)+'"]').click();
 await f.getByLabel('Боевое действие').selectOption('melee');await p.evaluate(()=>{window.realRollRandom=Math.random;let i=0;Math.random=()=>i++%2===0?.99:.01;});
 await f.getByRole('button',{name:'Бросить кубы'}).click();await f.getByRole('button',{name:/показать урон/i}).waitFor();await p.evaluate(()=>Math.random=window.realRollRandom);await f.getByRole('button',{name:/показать урон/i}).click();await f.getByRole('button',{name:'Применить урон к цели'}).click();await wait('actual attack',async()=>(await read(ref)).enemies.find(e=>e.id===enemy.id).curHp<beforeHp);
 // The mobile hero reconnects to the primary screen. The PC may explicitly
 // use the reserve sheet even across reload, then return to the same map.
 const pos=await k.evaluate(()=>CloudSync.sceneSnapshot()?.pos);await k.reload();await k.waitForFunction(()=>document.getElementById('scene-shell').open&&CloudSync.sceneSnapshot()?.pos);assert.deepEqual(await k.evaluate(()=>CloudSync.sceneSnapshot().pos),pos);
 await p.locator('#scene-close').click();await p.waitForFunction(()=>!document.getElementById('scene-shell').open);await p.reload();await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos);assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),false);await p.locator('#scene-entry').click();await f.locator('.cell.current').waitFor();
 await gm.evaluate(()=>GmGrid.returnToCity());await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='solitude');await k.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='whiterun');assert.equal(await j.evaluate(()=>CloudSync.sceneSnapshot()?.cityId),'solitude');
 assert.deepEqual(errors,[]);
 console.log('PASS actual three-player party: primary desktop and touch screens, no demo in session, trade, craft, quest, selected dungeon, real attack, isolated third hero, reconnect primary and explicit reserve sheet');
}).catch(e=>{console.error(e);process.exitCode=1;});
