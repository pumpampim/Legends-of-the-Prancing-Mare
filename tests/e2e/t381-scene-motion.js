const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Астрид',race:'nord'},{uid:'p2',name:'Бьорн',race:'nord'}]});const db=()=>H.store['sessions/'+code].doc;
try{
 assert.equal(db().worldMode,'individual');
 for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 await p.setViewportSize({width:1400,height:900});await k.setViewportSize({width:390,height:844});await k.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await p.locator('.scene-shell-bar > span').textContent(),'Под другим углом');
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
 for(const a of [p,k]){await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await a.locator('#scene-entry').click();await a.frameLocator('#scene-frame').locator('#scene-city-enter').click();await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);}
 const f=p.frameLocator('#scene-frame'),f2=k.frameLocator('#scene-frame');assert.equal(await f.locator('#scene-mode').textContent(),'ИГРОВАЯ СЕССИЯ');
 for(const a of [f,f2])await a.locator('#scene-map').evaluate(()=>{window.__walkProof=[];const walk=MareMotion.walk;MareMotion.walk=function(node,...args){const result=walk(node,...args);if(result)window.__walkProof.push({id:node.id,npc:node.dataset.npcId||'',animations:node.getAnimations().length});return result;};});
 const walkProof=(a,key)=>a.locator('#scene-map').evaluate(async(_,key)=>{const end=Date.now()+10000;for(;;){const r=window.__walkProof.find(x=>x.id===key||x.npc===key);if(r)return r;if(Date.now()>end)throw Error('Confirmed animation not observed: '+key);await new Promise(r=>setTimeout(r,50));}},key);
 // Actual movement, route probe explicitly requires turning around a blocked wall.
 const proof=await f.locator('#scene-map').evaluate(()=>{const grid={w:7,h:7,cells:{'3_2':'wall','3_3':'wall','3_4':'wall'}},start={x:2,y:3},end={x:4,y:3},r=MareMotion.route(grid,start,end);return {route:r,valid:r?.every(p=>GridCore.passable(grid,p.x,p.y)),detour:r?.length>3};});assert(proof.valid&&proof.detour,JSON.stringify(proof));
 const dest=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();for(let x=v.pos.x-2;x<=v.pos.x+2;x++)for(let y=v.pos.y-2;y<=v.pos.y+2;y++){if(x===v.pos.x&&y===v.pos.y)continue;const path=GridCore.pathRoute(v.grid,v.pos,{x,y},(x,y)=>v.tokens.some(t=>!t.own&&!t.dead&&GridCore.footprint(t).some(p=>p.x===x&&p.y===y)),v.speed);if(path?.length>=3)return {x,y};}});assert(dest);
 await f.locator(`[data-cell="${dest.x}_${dest.y}"]`).click();await p.waitForFunction(dest=>CloudSync.sceneSnapshot()?.pos.x===dest.x&&CloudSync.sceneSnapshot()?.pos.y===dest.y,dest);assert.ok((await walkProof(f,'scene-token')).animations>0);assert.equal(await f2.locator('#scene-map').evaluate(()=>window.__walkProof.length),0);
 await f.locator('#scene-token[data-motion=walk]').waitFor({state:'detached'});
 const resident=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot(),list=MareNpcSchedule.forScene(v.sceneId,v.clockMinute,{});for(const n of list){for(const x of [n.x+3,n.x-3]){const to={x,y:n.y},route=GridCore.pathRoute(v.grid,n,to,null,45);if(route?.length>=4&&route.length<=10)return {id:n.id,position:MareNpcSchedule.position(v.sceneId,to.x,to.y)};}}});assert(resident);
 await gm.evaluate(async ([code,r])=>firebase.firestore().doc('sessions/'+code+'/npcState/world').set({version:1,overrides:{[r.id]:{position:r.position}}},{merge:true}),[code,resident]);
 assert.ok((await walkProof(f,resident.id)).animations>0);assert.equal(await f2.locator('#scene-map').evaluate(()=>window.__walkProof.length),0);await f.locator(`[data-npc-id="${resident.id}"][data-motion=walk]`).waitFor({state:'detached'});

 // Switch to the actual shared battle (not the demo selector of the player).
 await gm.evaluate(async code=>{const ref=firebase.firestore().doc('sessions/'+code);await ref.update({enemies:[{id:'motion-foe',name:'Бандит',curHp:100,maxHp:100,speed:30,dmg:10,curMp:0,maxMp:0}]});document.getElementById('gg-city-area').value='whiterun-city';GmGrid.cityPoints();await GmGrid.startCityBattle();},code);
 await S.until('grid active',()=>db().sceneControl?.enabled&&db().grid);
 await gm.evaluate(async code=>{const ref=firebase.firestore().doc('sessions/'+code),d=(await ref.get()).data(),g=d.grid,a=g.tokens.p_p1;const cells=[...GridCore.reachable(g,a,null,5)].map(v=>{const [x,y]=v.split('_').map(Number);return{x,y};}).filter(v=>v.x!==a.x||v.y!==a.y);if(cells.length<2)throw Error('not enough nearby cells');await ref.update({grid:{...g,tokens:{p_p1:{kind:'p',ref:'p1',x:a.x,y:a.y,size:1},p_p2:{kind:'p',ref:'p2',...cells[0],size:1},'e_motion-foe':{kind:'e',ref:'motion-foe',...cells[1],size:1}}}});await GmGrid.setSceneActor('p1');},code);
 for(const a of [p,k])await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.mode!=='city'&&CloudSync.sceneSnapshot()?.tokens.length===3);
 await f.locator('[data-token-key="e_motion-foe"]').waitFor();
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('motion-foe',11,'Астрид','Удар','physical',0));await S.until('melee health',()=>db().enemies[0].curHp===89);
 await f.locator('#scene-token[data-motion=strike]').waitFor({state:'attached'});await f.locator('[data-token-key="e_motion-foe"][data-motion=impact]').waitFor({state:'attached'});assert.equal(await f2.locator('[data-motion]').count(),0);
 await f.locator('[data-combat-fx=melee]').waitFor({state:'detached'});
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('motion-foe',12,'Астрид','Огненный шар','fire',0));await S.until('fire health',()=>db().enemies[0].curHp===77);
 await f.locator('[data-fx-projectile=fire]').waitFor({state:'attached'});assert.equal(await f.locator('[data-fx-projectile=fire]').evaluate(e=>getComputedStyle(e).animationName),'fx-flight');
 await f2.locator('[data-fx-projectile=fire]').waitFor({state:'attached'});assert.equal(await f2.locator('[data-fx-projectile=fire]').evaluate(e=>getComputedStyle(e).display),'none');
 await p.screenshot({path:path.join(__dirname,'out','animated-fire-combat.png')});
 await f.locator('[data-combat-fx=fire]').waitFor({state:'detached'});
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('motion-foe',5,'Астрид','Выстрел','physical',0,null,{fxWeapon:'ranged'}));await S.until('arrow health',()=>db().enemies[0].curHp===72);await f.locator('[data-fx-projectile=ranged]').waitFor({state:'attached'});
 await p.screenshot({path:path.join(__dirname,'out','animated-arrow-combat.png')});
 await f.locator('[data-combat-fx=ranged]').waitFor({state:'detached'});
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('motion-foe',4,'Астрид','Огненный меч','fire',0,null,{fxWeapon:'melee'}));await S.until('enchanted melee',()=>db().enemies[0].curHp===68);await f.locator('#scene-token[data-motion=strike]').waitFor({state:'attached'});assert.equal(await f.locator('[data-combat-fx=fire] [data-fx-projectile]').count(),0);await f.locator('[data-combat-fx=fire]').waitFor({state:'detached'});
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('motion-foe',3,'Астрид','Зачарованная стрела','frost',0,null,{fxWeapon:'ranged'}));await S.until('enchanted arrow',()=>db().enemies[0].curHp===65);await f.locator('[data-combat-fx=frost] [data-fx-projectile=ranged]').waitFor({state:'attached'});
 assert.deepEqual(H.issues,[]);console.log('PASS individual session, real route movement and blocked-wall detour, committed melee/impact, travelling fire and arrow, no motion on reduced-motion phone');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
