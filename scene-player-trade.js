/* Spatial authorization for offers initiated in the experimental scene.
 * The old non-spatial trade mode stays available separately. No price,
 * inventory, or combat action rules are introduced here. */
(function(){
 'use strict';
 const G=()=>window.GridCore,S=()=>window.MareSceneSession,C=()=>window.MareCitySession;
 const fail=reason=>({ok:false,reason});
 function proximity(d,from,to){
  if(from===to||!S().isMember(d,from)||!S().isMember(d,to))return fail('Участник недоступен.');
  if(!d.sceneControl?.enabled)return fail('Игровая сцена закрыта.');
  if([from,to].some(id=>d.participants[id].fallen||Number(d.participants[id].curHp)<=0))return fail('Один из героев не может обмениваться.');
  let a,b,grid,sceneId,controlId=d.sceneControl.id,rev=Number(d.sceneControl.rev)||0;
  const v=C().view(d,from),w=C().view(d,to);
  if(v||w||d.sceneControl.mode==='city'){
   if(!v?.pos||!w?.pos||v.sceneId!==w.sceneId)return fail('Герои находятся в разных местах.');
   if(window.GameClock&&!GameClock.together(d,from,to))return fail('Герои сейчас в разном игровом времени. Попросите мастера синхронизировать часы.');
   a=v.pos;b=w.pos;grid=v.grid;sceneId=v.sceneId;controlId=v.id;rev=v.rev;
  }else{
   grid=d.grid;if(!S().validGrid(grid))return fail('Боевая сетка недоступна.');
   a=grid.tokens?.[G().tokenKey('p',from)];b=grid.tokens?.[G().tokenKey('p',to)];sceneId=d.sceneControl.templateId;
   if(!a||!b||a.kind!=='p'||b.kind!=='p'||a.ref!==from||b.ref!==to||![a.x,a.y,b.x,b.y].every(Number.isInteger))return fail('Оба героя должны находиться на поле.');
   if(!G().footprint(a).every(p=>G().passable(grid,p.x,p.y))||!G().footprint(b).every(p=>G().passable(grid,p.x,p.y)))return fail('Положение героя недоступно.');
   const fa=S().visibility(d,from,a),fb=S().visibility(d,to,b);
   if(fa&&!G().footprint(b).some(p=>fa.visible.has(G().key(p.x,p.y)))||fb&&!G().footprint(a).some(p=>fb.visible.has(G().key(p.x,p.y))))return fail('Герои не видят друг друга.');
  }
  if(G().feet(a,b)>5||!G().losFigures(grid,a,b))return fail('Подойдите друг к другу на 5 футов в прямой видимости.');
  return {ok:true,sceneId,controlId,rev};
 }
 // The existing cooperation bonus uses the same physical adjacency as an exchange.
 function helpProximity(d,from,to){
  if(d?.sceneControl?.activeSummonKey&&!S().outsideBattle(d,from))return fail('Сейчас ход призванного существа.');
  const r=proximity(d,from,to);return r.ok?r:{...r,reason:r.reason.replace('не может обмениваться','не может помогать')};
 }
 function lockedItem(sheet,id){
  return Object.values(sheet?.equippedSlots||{}).includes(id)||Object.values(sheet?.sheathSlots||{}).some(s=>s.id===id||s.holds===id);
 }
 function validateOffer(d,uid,t,sheet){
  const pos=proximity(d,uid,t.to);if(!pos.ok)throw Error(pos.reason);
  if(t.sceneControlId!==pos.controlId||t.sceneControlRev!==pos.rev||t.sceneId!==pos.sceneId)throw Error('Сцена изменилась. Выберите получателя заново.');
  if(!Number.isSafeInteger(t.give.gold)||t.give.gold<0||!Number.isSafeInteger(t.want.gold)||t.want.gold<0||!Array.isArray(t.give.items)||t.give.items.length>40||(!t.give.items.length&&!t.give.gold))throw Error('Некорректное предложение.');
  const ids=new Set();
  for(const item of t.give.items){
   if(typeof item.itemId!=='string'||ids.has(item.itemId)||!Number.isSafeInteger(item.count)||item.count<1)throw Error('Некорректное количество.');
   ids.add(item.itemId);
   if(lockedItem(sheet,item.itemId))throw Error('Сначала сними предмет или освободи ножны.');
   const own=(sheet.inventory||[]).find(i=>i.itemId===item.itemId);
   if(!own||Number(own.count)<item.count)throw Error('Предмета больше нет в нужном количестве.');
  }
  return pos;
 }
 window.MareScenePlayerTrade={proximity,helpProximity,lockedItem,validateOffer};
})();
