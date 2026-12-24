const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Кузнец',race:'nord'},{uid:'p2',name:'Путник',race:'nord'}]}),read=()=>H.store['sessions/'+code].doc,id='npc-f36799ec4d82';
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=1000;updateAll();saveLocalStorage(true);});
  const proof=await gm.evaluate(()=>{const S=MareNpcSchedule,C=MareNpcCatalog,at=(id,m)=>{const n=S.effective(C.get(id),m);return [n.sceneId,n.available]};return {count:Object.keys(S.defaults).length,suv:[484,485,1199,1200].map(m=>at('npc-54a55fc086cd',m)),lami:[479,480,1199,1200].map(m=>at('npc-f36799ec4d82',m)),mralki:[0,480,1200,1439].map(m=>at('npc-89e6c69f86eb',m)[1]),questDependent:S.effective(C.get('npc-818fa4c8cd2d'),480).schedule};});
  assert.equal(proof.count,275);
  const bindings=await gm.evaluate(()=>{const N=MareNpcServices;return ['Хьялмарк','Истмарк','Белый Берег'].map((hold,i)=>{const [id,name]=[['npc-f36799ec4d82','Лами'],['npc-3bffa4caea53','Хиллеви Жестокое море'],['npc-55269dd46047','Фрида']][i];return [N.identity(name,hold)?.id,N.owner({hold,npcId:id})?.id,N.owner({hold:'Предел',npcId:id})];});});
  assert.deepEqual(bindings,[['npc-f36799ec4d82','npc-f36799ec4d82',null],['npc-3bffa4caea53','npc-3bffa4caea53',null],['npc-55269dd46047','npc-55269dd46047',null]]);assert.deepEqual(proof.suv,[['windhelm-atheron',false],['windhelm-docks',true],['windhelm-docks',true],['windhelm-gnisis',false]]);
  assert.deepEqual(proof.lami,[['morthal-jorgen-lami',false],['morthal-thaumaturgist',true],['morthal-thaumaturgist',true],['morthal-jorgen-lami',false]]);
  assert.deepEqual(proof.mralki,[true,true,true,true]);assert.equal(proof.questDependent,null);
  await gm.evaluate(()=>{gmMapPickSettle('Хьялмарк (Морфал)|Морфал');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Морфал');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='morthal';return GmGrid.openCity();});
  const merchant=await gm.evaluate(()=>{document.getElementById('merchant-hold-select').value='Хьялмарк';renderMerchantTypeSelect();const sel=document.getElementById('merchant-type-select'),o=[...sel.options].find(x=>/Лами/i.test(x.textContent));if(!o)return [...sel.options].map(x=>[x.value,x.textContent]);sel.value=o.value;return o.value;});
  assert.equal(typeof merchant,'string',JSON.stringify(merchant));await gm.evaluate(()=>refreshMerchantStock());
  const key=merchant+'@Хьялмарк';await S.until('stock',()=>read().merchantStocks?.[key]?.items?.length);assert.equal(read().merchantStocks[key].npcId,id);
  const locs=await p1.evaluate(id=>[1199,1200].map(m=>{const C=MareCityMaps,G=GridCore,n=MareNpcSchedule.effective(MareNpcCatalog.get(id),m),g=C.grid(n.sceneId),used=new Set(MareNpcSchedule.forScene(n.sceneId,m).map(q=>G.key(q.x,q.y)));for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:C.sceneVersion(n.sceneId),x,y,rev:1};}),id);
  assert(locs.every(Boolean));await gm.evaluate(([code,locs])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.morthal.positions.p1':locs[0],'cityScenes.morthal.positions.p2':locs[1],clockMinute:1199,timePeriod:'Вечер'}),[code,locs]);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),sel='[data-npc-id="'+id+'"]';
  await f1.locator(sel).waitFor();await f2.locator('.cell.current').waitFor();assert.equal(await f2.locator(sel).count(),0);
  await f1.locator(sel).evaluate(el=>el.click());await f1.locator('#scene-npc-trade:enabled').waitFor();
  await f1.locator('#scene-npc-trade').click();await p1.locator('#npc-trade-visit').waitFor();
  const positions=JSON.stringify(read().cityScenes.morthal.positions),gold=H.store['characters/p1'].doc.gold,stock=JSON.stringify(read().merchantStocks);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:1200,timePeriod:'Вечер'}),code);
  await f2.locator(sel).waitFor();await f2.locator(sel).evaluate(el=>el.click());assert(await f2.locator('#scene-npc-trade').isDisabled());assert.match(await f2.locator('#scene-npc-trade-note').textContent(),/не работает/);
  const first=read().merchantStocks[key].items[0],err=await p1.evaluate(async ([key,item])=>{try{await CloudSync.buyFromMerchantStock(key,0,item.price,1,{name:item.name,price:item.price,sig:item.sig||''});return '';}catch(e){return e.message;}},[key,first]);
  assert.match(err,/не работает|в другом месте/);assert.equal(H.store['characters/p1'].doc.gold,gold);assert.equal(JSON.stringify(read().merchantStocks),stock);assert.equal(JSON.stringify(read().cityScenes.morthal.positions),positions);
  await p2.screenshot({path:path.join(__dirname,'out','schedule-new-lami.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS new schedules, minute 08:05, Lami and 24h innkeeper; real two-client 20:00 alchemist transfer, closed trade and stale payment rejected');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
