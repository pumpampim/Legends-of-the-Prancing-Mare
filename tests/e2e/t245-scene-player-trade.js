const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2,p3],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'},{uid:'p3',name:'Фрейя',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc,sheet=id=>H.store['characters/'+id].doc,qty=(id,name)=>(sheet(id).inventory||[]).filter(i=>i.name===name).reduce((s,i)=>s+i.count,0);
 try{
  for(const [p,gold] of [[p1,100],[p2,90],[p3,60]])await p.evaluate(gold=>{finishCreation();document.getElementById('char-gold').value=gold;updateAll();saveLocalStorage(true);},gold);
  const items=await p1.evaluate(()=>{
    addToInventory('scene-ingot','Железный слиток',3,1,'Материалы','',{});
    addToInventory('scene-shield','Железный щит',1,5,'Тяжелая броня','',{slot:'shield',armorType:'heavy',armorValue:20});
    const ingot=playerInventory.find(i=>i.name==='Железный слиток'),shield=playerInventory.find(i=>i.name==='Железный щит');
    applyItemToSlot(shield,'shield');saveLocalStorage(true);return{ingot:ingot.itemId,shield:shield.itemId};
  });
  await S.until('sheets ready',()=>qty('p1','Железный слиток')===3&&sheet('p1').gold===100&&sheet('p2').gold===90);
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>party().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const pos=await gm.evaluate(async code=>{
   const s=MareCityMaps.get('whiterun-city'),g=MareCityMaps.grid(s.id),point=s.points.find(p=>p.id==='market'),cells=[];
   for(let y=point.y-5;y<=point.y+5;y++)for(let x=point.x-5;x<=point.x+5;x++)if(GridCore.passable(g,x,y))cells.push({x,y});
   const a=cells.find(x=>cells.some(y=>GridCore.feet(x,y)===5&&GridCore.losFigures(g,x,y))&&cells.some(y=>GridCore.feet(x,y)>15));
   const b=cells.find(y=>GridCore.feet(a,y)===5&&GridCore.losFigures(g,a,y)),c=cells.find(y=>GridCore.feet(a,y)>15);
   const v=p=>({...p,sceneId:s.id,mapVersion:MareCityMaps.sceneVersion(s.id),rev:1});
   const positions={p1:v(a),p2:v(b),p3:v(c)};const far=cells.find(x=>GridCore.feet(a,x)>15&&(x.x!==c.x||x.y!==c.y));
   await firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions':positions});return {...positions,far:v(far)};
  },code);
  for(const p of [p1,p2,p3]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame');
  const cell=f1.locator('[data-cell="'+pos.p2.x+'_'+pos.p2.y+'"]');
  await cell.waitFor();await cell.click({button:'right'});
  await f1.getByLabel('Получатель').waitFor();
  assert.equal(await f1.getByLabel('Получатель').inputValue(),'p2');
  assert.equal(await f1.getByLabel('Предмет в обмен').locator('option[value="'+items.shield+'"]').count(),0);
  await f1.getByLabel('Предмет в обмен').selectOption(items.ingot);await f1.getByLabel('Количество').fill('2');
  await f1.getByRole('button',{name:'Добавить предмет'}).click();await f1.getByLabel('Отдаю золото').fill('10');await f1.getByLabel('Прошу золото').fill('20');
  await p1.screenshot({path:path.join(__dirname,'out','trade58-preview.png')});
  await p1.setViewportSize({width:390,height:844});assert.equal(await f1.locator('body').evaluate(()=>document.documentElement.scrollWidth),390);
  await f1.getByLabel('Прошу золото').evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await p1.screenshot({path:path.join(__dirname,'out','trade58-mobile.png')});
  await p1.setViewportSize({width:1400,height:900});
  await f1.getByRole('button',{name:'Отправить предложение'}).click();
  await S.until('escrow',()=>qty('p1','Железный слиток')===1&&sheet('p1').gold===90&&Object.values(party().trades||{}).some(t=>t.sceneTrade&&t.status==='pending'));
  const t=Object.values(party().trades).find(t=>t.sceneTrade&&t.status==='pending');assert.equal(t.to,'p2');assert.equal(t.give.items[0].count,2);assert.equal(t.want.gold,20);
  await f2.locator('[data-action=inventory]').click();await f2.getByRole('button',{name:'Обмен',exact:true}).click();await f2.getByRole('button',{name:'Принять',exact:true}).waitFor();
  // Moving past five feet cannot be bypassed via the original accept API.
  const move=async at=>{await gm.evaluate(([code,at])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p2':at}),[code,at]);await p2.waitForFunction(rev=>CloudSync.sceneSnapshot()?.positionRev===rev,at.rev);};
  await move({...pos.far,rev:2});await f2.getByText('Подойдите друг к другу на 5 футов в прямой видимости.',{exact:true}).waitFor();
  assert.equal(await f2.getByRole('button',{name:'Принять',exact:true}).isDisabled(),true);
  assert.match(await p2.evaluate(async id=>{try{await CloudSync.respondTrade(id,['pending'],'accepted');return 'accepted';}catch(e){return e.message;}},t.id),/5 футов/);
  assert.equal(party().trades[t.id].status,'pending');assert.equal(sheet('p2').gold,90);assert.equal(qty('p2','Железный слиток'),0);
  await move({...pos.p2,rev:3});await f2.getByRole('button',{name:'Принять',exact:true}).click();
  await S.until('settled',()=>sheet('p1').gold===110&&sheet('p2').gold===80&&qty('p1','Железный слиток')===1&&qty('p2','Железный слиток')===2);
  assert.match(await p2.evaluate(async id=>{try{await CloudSync.respondTrade(id,['pending'],'accepted');return 'accepted';}catch(e){return e.message;}},t.id),/закрыто/);
  await p1.evaluate(t=>CloudSync.createTrade(t.id,t),t);
  assert.equal(qty('p1','Железный слиток'),1);assert.equal(sheet('p1').gold,110);assert.equal(party().trades?.[t.id]?.status==='pending',false);
  assert.equal(party().combatLog.filter(m=>m.id==='scene-trade-'+t.id).length,1);
  const invalid=await p1.evaluate(async items=>{
    const v=CloudSync.sceneSnapshot(),base={from:'p1',fromName:'Бьорн',toName:'Герой',want:{gold:0,note:''},status:'pending',ts:Date.now(),sceneTrade:true,sceneControlId:v.id,sceneControlRev:v.rev,sceneId:v.sceneId};
    const tryOffer=async(id,to,give)=>{try{await CloudSync.createTrade(id,{...base,id,to,give});return 'accepted';}catch(e){return e.message;}};
    return [await tryOffer('t-scene-invalid-far','p3',{gold:1,items:[]}),await tryOffer('t-scene-invalid-worn','p2',{gold:0,items:[{itemId:items.shield,count:1}]})];
  },items);
  assert.match(invalid[0],/5 футов/);assert.match(invalid[1],/сними/);assert.equal(sheet('p1').gold,110);
  assert.equal(party().trades?.['t-scene-invalid-far'],undefined);
  // A cancelled offer can be returned from afar, never stranded by distance.
  const refundId='t-scene-cancel-proof';
  await p1.evaluate(async id=>{const v=CloudSync.sceneSnapshot();return CloudSync.createTrade(id,{id,from:'p1',fromName:'Бьорн',to:'p2',toName:'Астрид',give:{gold:5,items:[]},want:{gold:0,note:''},status:'pending',ts:Date.now(),sceneTrade:true,sceneControlId:v.id,sceneControlRev:v.rev,sceneId:v.sceneId});},refundId);
  await S.until('deposit',()=>sheet('p1').gold===105);
  await move({...pos.far,rev:4});
  await p1.evaluate(id=>CloudSync.respondTrade(id,['pending'],'cancelled'),refundId);
  await S.until('returned deposit',()=>sheet('p1').gold===110);
  const battle=await p1.evaluate(()=>{
   const d={status:'active',participants:{a:{curHp:100},b:{curHp:100}},sceneControl:{enabled:true,id:'test',rev:0,templateId:'demo-whiterun',fog:false},grid:{w:12,h:12,cells:{},tokens:{p_a:{kind:'p',ref:'a',x:3,y:3,size:1},p_b:{kind:'p',ref:'b',x:4,y:4,size:1}}}};
   const open=MareScenePlayerTrade.proximity(d,'a','b').ok;d.grid.cells={'4_3':'wall','3_4':'wall'};const wall=MareScenePlayerTrade.proximity(d,'a','b').ok;return {open,wall};
  });
  assert.deepEqual(battle,{open:true,wall:false});
  assert.deepEqual(H.issues,[]);
  console.log('PASS actual spatial right-click offer, escrow, fresh distance and worn-item rejection, exact settlement and cancellation refund, wall LOS');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
