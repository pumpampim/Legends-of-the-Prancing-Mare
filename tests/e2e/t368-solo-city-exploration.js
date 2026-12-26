const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
(async()=>{
 const server=http.createServer((req,res)=>{const rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\//,''),file=path.resolve(root,rel);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);res.end();return;}const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg'};res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.MARE_CHROMIUM_PATH,args:['--no-sandbox']});
 try{
  const c=await browser.newContext({viewport:{width:1440,height:1000}}),external=[],errors=[];
  await c.route('**/*',route=>{if(route.request().url().startsWith(url+'/'))return route.continue();external.push(route.request().url());return route.abort();});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(String(e)));p.on('dialog',d=>d.accept());await p.goto(url+'/adventure.html');
  const pl=p.frameLocator('#solo-player'),player=pl.locator('body'),scene=pl.frameLocator('#scene-frame'),gm=p.frameLocator('#solo-master');
  const connected=()=>p.locator('#solo-play-status').filter({hasText:'персонаж подключён'}).waitFor({timeout:30000});
  const settle=()=>p.waitForFunction(()=>!document.getElementById('solo-back').disabled,{},{timeout:30000});
  const snap=()=>player.evaluate(()=>{const d=CloudSync.getSessionData(),v=CloudSync.sceneSnapshot(),params=new URLSearchParams(location.search),store=parent.MareSoloHost.claim(window,'player',params.get('mareSoloNonce')).store;
   return {code:stGetSessionCode(),hero:CloudSync.heroLocation(),city:v?.cityId,scene:v?.sceneId,pos:v?.pos,rev:v?.positionRev,clock:GameClock.now(d),weather:d.currentWeather,story:d.soloAdventure,assigned:d.cityAssignments?.['solo-player'],travel:d.soloCityTravel,control:d.sceneControl,stocks:d.merchantDirectory||{},gold:store.get('characters/solo-player').doc?.gold,vitals:store.get('characters/solo-player').doc?.vitals,inventory:store.get('characters/solo-player').doc?.inventory};});
  const waitCity=id=>p.waitForFunction(id=>{const w=document.getElementById('solo-player').contentWindow,v=w.CloudSync?.sceneSnapshot();return !document.getElementById('solo-back').disabled&&v?.mode==='city'&&v.cityId===id&&!!v.pos;},id,{timeout:30000});
  const openScene=async()=>{if(!await pl.locator('#scene-shell').evaluate(e=>e.open))await pl.locator('#scene-entry').click();await pl.locator('#scene-shell').waitFor({state:'visible'});};
  // Walk using the actual map buttons; plan each local step through the same
  // GridCore reachable/pathFeet rules the player map uses. No GM reposition.
  async function moveNear(kind,id){
   for(let i=0;i<60;i++){
    const step=await player.evaluate((el,[kind,id])=>{
     const v=CloudSync.sceneSnapshot(),G=GridCore,g=v.grid,s=MareCityMaps.get(v.sceneId),d=CloudSync.getSessionData();
     const target=kind==='portal'?s.portals.find(q=>q.id===id):kind==='entry'?s.points.find(q=>q.id===s.entry):MareNpcSchedule.effective(MareNpcCatalog.get(id),v.clockMinute);
     if(!target)throw Error('Target missing '+kind+' '+id+' '+v.sceneId);
     if(G.feet(v.pos,target)<=5&&G.losFigures(g,v.pos,target))return {ready:true,target};
     const blocked=MareCitySession.blocked(d,v.cityId,v.sceneId,'solo-player');
     const goal=[];for(let y=target.y-1;y<=target.y+1;y++)for(let x=target.x-1;x<=target.x+1;x++)if(G.passable(g,x,y)&&!blocked(x,y)&&G.feet({x,y},target)<=5&&G.losFigures(g,{x,y},target))goal.push({x,y});
     const reachable=[...G.reachable(g,v.pos,blocked,v.speed)].map(k=>{const [x,y]=k.split('_').map(Number);return{x,y};}).filter(pos=>pos.x!==v.pos.x||pos.y!==v.pos.y);
     const opts=reachable.map(pos=>({...pos,remaining:Math.min(...goal.map(q=>G.pathFeet(g,pos,q,blocked,3000)??Infinity))})).filter(q=>Number.isFinite(q.remaining)).sort((a,b)=>a.remaining-b.remaining);
     if(!opts.length)throw Error('No path to '+id);
     return {x:opts[0].x,y:opts[0].y,rev:v.positionRev};
    },[kind,id]);
    if(step.ready)return step.target;
    await scene.locator('[data-cell="'+step.x+'_'+step.y+'"]').click();
    await p.waitForFunction(q=>{const v=document.getElementById('solo-player').contentWindow.CloudSync.sceneSnapshot();return v?.positionRev>q.rev&&v.pos?.x===q.x&&v.pos?.y===q.y;},step,{timeout:12000});
   }
   throw Error('Long route not completed');
  }
  await p.locator('#solo-adventure-select').selectOption('whiterun-cold-echo');await p.locator('#solo-new').click();await p.locator('#solo-play').waitFor();await pl.locator('#char-name').waitFor({state:'attached'});
  await player.evaluate(()=>{document.getElementById('char-name').value='Путник';finishCreation();document.getElementById('char-gold').value=1000;updateAll();saveLocalStorage(true);});await connected();await p.locator('#solo-start-story').click();await p.locator('#solo-city').waitFor();
  await p.locator('#solo-city').evaluate(b=>{b.click();b.click();});await waitCity('whiterun');await openScene();const first=await snap();assert.equal(first.story.phase,'intro');assert.equal(first.hero.name,'Вайтран');assert.equal(first.clock,600);assert.equal(first.scene,'whiterun-city');assert(Object.keys(first.stocks).length>=12);assert(first.stocks['alchemist2@Вайтран@npc-4bfef109ad68']);assert.equal(first.gold,1000);
  await scene.locator('#scene-title').filter({hasText:'Вайтран'}).waitFor();await scene.locator('[data-cell]').first().waitFor();await p.screenshot({path:path.join(__dirname,'out','solo-city-first.png')});
  const portal=await player.evaluate(()=>MareCityMaps.get(CloudSync.sceneSnapshot().sceneId).portals.find(x=>x.toScene==='whiterun-arcadia').id);
  await moveNear('portal',portal);assert.equal(await p.locator('#solo-begin').isDisabled(),true);assert.equal(await p.locator('#solo-travel').isVisible(),false);
  await scene.locator('[data-portal="'+portal+'"]').click();await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.sceneSnapshot()?.sceneId==='whiterun-arcadia');
  const near=await moveNear('npc','npc-4bfef109ad68');assert.equal(near.name,'Аркадия');
  await scene.locator('[data-npc-id="npc-4bfef109ad68"]').evaluate(el=>el.click());await scene.locator('#scene-npc-trade:enabled').waitFor();await scene.locator('#scene-npc-trade').click();await pl.locator('#npc-trade-visit').waitFor();
  const key='alchemist2@Вайтран@npc-4bfef109ad68';assert.equal(await pl.locator('#buy-merchant-type').inputValue(),key);
  const oldStock=await gm.locator('body').evaluate(()=>GmBridge.db().collection('sessions').doc(GmBridge.code()).collection('npcMerchantStocks').doc('npc-4bfef109ad68').get().then(s=>s.data()));
  const price=await player.evaluate((el,key)=>{MareCartUi.addBuy(key,0);const orig=CloudSync.commitMerchantCart.bind(CloudSync);CloudSync.commitMerchantCart=q=>{window.cityQuote=q;return orig(q);};return MareCartUi.submit('buy');},key);
  assert.equal(price,true,await pl.locator('#buy-cart').textContent());const quote=await player.evaluate(()=>window.cityQuote);assert(quote.total>0);
  await p.waitForFunction(total=>{const w=document.getElementById('solo-player').contentWindow;const s=MareSoloHost.claim(w,'player',new URLSearchParams(w.location.search).get('mareSoloNonce')).store;return s.get('characters/solo-player').doc.gold===1000-total;},quote.total);
  const traded=await snap();assert.equal(traded.gold,1000-quote.total);assert.equal(traded.clock,600);const currentStock=await gm.locator('body').evaluate(()=>GmBridge.db().collection('sessions').doc(GmBridge.code()).collection('npcMerchantStocks').doc('npc-4bfef109ad68').get().then(s=>s.data()));assert.equal(currentStock.gold,oldStock.gold+quote.total);
  assert.equal(await player.evaluate(()=>CloudSync.commitMerchantCart(window.cityQuote)),true);assert.equal((await snap()).gold,traded.gold);
  // Restore exact shop position and stock, not an entrance reset.
  await p.reload();await p.locator('#solo-resume').click();await connected();await waitCity('whiterun');const restored=await snap();assert.equal(restored.scene,traded.scene);assert.deepEqual(restored.pos,traded.pos);assert.equal(restored.rev,traded.rev);assert.equal(restored.gold,traded.gold);
  await p.locator('#solo-city').click();await openScene();assert.deepEqual((await snap()).pos,traded.pos);assert.equal((await snap()).clock,600);
  const back=await player.evaluate(()=>MareCityMaps.get(CloudSync.sceneSnapshot().sceneId).portals.find(x=>x.toScene==='whiterun-city').id);await moveNear('portal',back);await scene.locator('[data-portal="'+back+'"]').click();await p.waitForFunction(()=>document.getElementById('solo-player').contentWindow.CloudSync.sceneSnapshot()?.sceneId==='whiterun-city');await moveNear('entry','entry');await p.locator('#solo-travel-label').waitFor();
  await player.evaluate(()=>{document.getElementById('cur-hp').value=20;document.getElementById('cur-mp').value=10;saveLocalStorage(true);stForceSave();});
  await p.waitForFunction(()=>{const w=document.getElementById('solo-player').contentWindow,s=MareSoloHost.claim(w,'player',new URLSearchParams(w.location.search).get('mareSoloNonce')).store.get('characters/solo-player').doc;return Number(s.vitals[0])===20&&Number(s.vitals[1])===10;});
  const beforeWait=await snap();await p.locator('#solo-wait-duration').selectOption('60');await p.locator('#solo-wait').evaluate(b=>{b.click();b.click();});await p.waitForFunction(()=>{const w=document.getElementById('solo-player').contentWindow;return !document.getElementById('solo-menu').hidden||!document.getElementById('solo-back').disabled&&w.CloudSync?.getSessionData()?.clockMinute===660;},{},{timeout:20000});assert.equal(await p.locator('#solo-menu').isVisible(),false,await p.locator('#solo-status').textContent());const waited=await snap();assert.deepEqual(waited.vitals,beforeWait.vitals);assert.deepEqual(waited.pos,beforeWait.pos);assert.equal(waited.gold,beforeWait.gold);
  const target='falkreath';const minutes=await player.evaluate(()=>{const H=HoldsMap,d=CloudSync.getSessionData();return Math.ceil(H.planRoute(H.NODES['Вайтран'],H.NODES['Фолкрит'],d.mapCfg,d.mapSettle).days.foot*600);});assert(minutes>0);
  await p.locator('#solo-city-destination').selectOption(target);await p.locator('#solo-travel').evaluate(b=>{b.click();b.click();});await waitCity(target);const moved=await snap();assert.equal(moved.hero.name,'Фолкрит');assert.equal(moved.clock,660+minutes);assert.equal(moved.travel.minutes,minutes);assert.equal(moved.story.phase,'intro');assert.equal(moved.gold,traded.gold);assert.equal(moved.assigned.cityId,target);assert.equal(moved.scene,'falkreath-city');assert.deepEqual(moved.inventory,traded.inventory);
  await p.reload();await p.locator('#solo-resume').click();await connected();await waitCity(target);const again=await snap();assert.equal(again.clock,moved.clock);assert.deepEqual(again.pos,moved.pos);assert.equal(again.gold,moved.gold);
  // The actual scenario starts from the new city gate, applying the true
  // route back to its capital only once; no city button during combat.
  await p.locator('#solo-approach').selectOption('direct');await p.locator('#solo-begin').click();await p.waitForFunction(()=>{const w=document.getElementById('solo-player').contentWindow;return !document.getElementById('solo-back').disabled&&w.CloudSync?.getSessionData()?.soloAdventure?.phase==='combat';},{},{timeout:30000});const combat=await snap();assert.equal(combat.hero.name,'Вайтран');assert.equal(combat.story.route.from,'Фолкрит');assert.equal(combat.clock,moved.clock+combat.story.route.minutes);assert.equal(await p.locator('#solo-city').isVisible(),false);assert.equal(await p.locator('#solo-travel').isVisible(),false);
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log('PASS real solo city entry, normal path/portal/NPC range, atomic trade and duplicate receipt, saved interior/stock, gate-only travel and waiting with actual clock (no rest), combat guard');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
