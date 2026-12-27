(function(){
 'use strict';
 const C=window.MareMerchantCart,store={buy:null,sell:null};
 const code=()=>window.CloudSync?.getCurrentSessionCode?.()||window.stGetSessionCode?.();
 const myUid=()=>window.CloudSync?.getCurrentUid?.();
 const session=()=>window.CloudSync?.getSessionData?.();
 const id=()=> 'cart-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
 const box=mode=>document.getElementById(mode+'-cart');
 const priceBuy=(it,key,stock)=>Math.max(1,Math.round(computeBuyPrice(it.price,it.category,key)*getReputationPriceMult(stock.hold)*({ '-1':1.25,'0':1,'1':.9,'2':.8 }[String(stock.disposition||0)]||1)));
 function active(mode,key){
  const cur=store[mode];
  if(cur&&(cur.sessionKey!==code()||cur.uid!==myUid()))store[mode]=null;
  if(!store[mode]&&key)store[mode]={mode,key,sessionKey:code(),uid:myUid(),rows:[],quote:null,busy:false,error:''};
  return store[mode];
 }
 function target(mode){return mode==='buy'?document.getElementById('buy-merchant-type')?.value:getSellTarget().key;}
 function recalc(cart){
  const status=window.CloudSync?.npcTradeVisitStatus?.();
  if(status?.ok===false)return {error:status.reason};
  const d=session(), stock=d?.merchantStocks?.[cart.key], out=[], ledger=JSON.parse(JSON.stringify(marketBought||{}));
  if(!d||!stock||stock.pets||stock.disposition<=-2||!isPlayerInTown()&&!isNpcDungeonShopAvailable(cart.key))return {error:'Лавка недоступна.'};
  for(const row of cart.rows){
   if(cart.mode==='buy'){
    const it=stock.items.find(i=>C.identity(i,'qty')===row.id);
    if(!it||it.pet||(it.qty||1)<row.qty)return {error:'Товар «'+row.name+'» или его количество изменились.'};
    if(cuHalfBuyApplies(it.price))return {error:'Активна разовая скидка «Владыка сделок». Используй её отдельной покупкой или убери подходящий товар.'};
    const unit=priceBuy(it,cart.key,stock);out.push({id:row.id,name:it.name,qty:row.qty,unit,total:unit*row.qty,halfEligible:false});
   }else{
    const it=playerInventory.find(i=>i.itemId===row.id),tg=getSellTarget();
    if(!it||it.count<row.qty||!it.price)return {error:'Предмет «'+row.name+'» или его количество изменились.'};
    if(tg.key!==cart.key)return {error:'Выбрана другая лавка. Вернись к торговцу корзины.'};
    const allowed=stolenSellAllowed(tg);
    if(it.stolen&&!allowed)return {error:'Торговец не принимает краденое.'};
    const charm=!!window.perkBonuses?.hasCharmPerk&&document.getElementById('sell-charm-active').checked;
    const unit=computeSellPrice(it,tg.profile,charm,tg.hold,stock.disposition),total=marketSellTotal(it,row.qty,unit,ledger).total;
    out.push({id:row.id,item:C.sellIdentity(it),name:it.name,qty:row.qty,unit,total,stolenAllowed:allowed,offProfile:tg.profile!=='pawnbroker'&&tg.profile!=='fence'&&!isSellProfileMatch(it,tg.profile)});
    C.consume(ledger,it,row.qty);
   }
  }
  const total=out.reduce((s,r)=>s+r.total,0);
  return {lines:out,total,stock};
 }
 function sameLines(a,b){return C.stable(a||[])===C.stable(b||[]);}
 function resetQuote(cart){cart.quote=null;cart.error='';const fresh=recalc(cart);cart.reviewed=fresh.lines||null;return fresh;}
 function add(mode,key,row){
  const cart=active(mode,key);
  if(!cart||cart.busy||cart.quote)return;
  if(cart.key!==key){cart.error='Сначала оплати или очисти корзину другой лавки.';render(mode);return;}
  const existing=cart.rows.find(r=>r.id===row.id);
  if(existing)existing.qty=Math.min(row.max,existing.qty+row.qty);
  else if(cart.rows.length<50)cart.rows.push(row);
  else{cart.error='В корзине не больше 50 разных позиций.';render(mode);return;}
  resetQuote(cart);render(mode);
 }
 function addBuy(key,idx,qty){
  const it=session()?.merchantStocks?.[key]?.items?.[idx];if(!it||it.pet)return;
  const max=it.qty||1,entry={id:C.identity(it,'qty'),name:it.name,qty:Math.max(1,Math.min(max,Number(qty)||1)),max};
  add('buy',key,entry);
 }
 function addSell(itemId,qty){
  const it=playerInventory.find(i=>i.itemId===itemId),key=getSellTarget().key;
  if(!it||!key)return;
  const chosen=qty??Number(document.getElementById('sell-qty-'+itemId)?.value);
  add('sell',key,{id:itemId,name:it.name,qty:Math.max(1,Math.min(it.count,parseInt(chosen)||1)),max:it.count});
 }
 function node(tag,text){const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;}
 function button(text,fn,disabled=false){const e=node('button',text);e.type='button';e.className='btn-secondary';e.disabled=disabled;e.onclick=fn;return e;}
 function render(mode){
  const el=box(mode),cart=active(mode);if(!el)return;
  el.hidden=!cart?.rows.length;if(el.hidden){el.replaceChildren();return;}
  const fresh=recalc(cart),changed=!fresh.error&&!sameLines(cart.reviewed,fresh.lines),wrong=target(mode)!==cart.key;
  const lines=cart.reviewed||fresh.lines||[],total=lines.reduce((s,r)=>s+r.total,0),stock=session()?.merchantStocks?.[cart.key],funds=mode==='buy'?Number(document.getElementById('char-gold')?.value)||0:Number(stock?.gold)||0;
  // Do not destroy the currently edited quantity input on a heartbeat.
  if(el.contains(document.activeElement)&&document.activeElement?.type==='number')return;
  el.replaceChildren();
  el.append(node('h3',mode==='buy'?'Корзина покупки':'Корзина продажи'),node('p',stock?.label||cart.key));
  for(const [i,row] of cart.rows.entries()){
   const r=node('div');r.className='merchant-cart-row';const price=lines.find(x=>x.id===row.id);
   const name=node('span',row.name+(price?' · '+formatNumber(price.unit)+' септ./шт.':''));
   const input=node('input');input.type='number';input.min=1;input.max=row.max;input.value=row.qty;input.setAttribute('aria-label','Количество '+row.name);input.disabled=cart.busy||!!cart.quote;
   input.onchange=()=>{row.qty=Math.max(1,Math.min(row.max,parseInt(input.value)||1));input.blur();resetQuote(cart);render(mode);};
   r.append(name,input,button('Убрать',()=>{cart.rows.splice(i,1);resetQuote(cart);render(mode);},cart.busy||!!cart.quote));el.append(r);
  }
  const status=cart.error|| (wrong?'Выбрана другая лавка.':fresh.error|| (changed?'Цена изменилась. Обнови и проверь корзину.':total>funds?'Недостаточно золота для всей корзины.':''));
  const summary=node('p','Всего: '+formatNumber(total)+' септ. · '+cart.rows.length+' поз.');summary.className='merchant-cart-total';el.append(summary);
  if(status){const msg=node('p',status);msg.className='merchant-cart-warning';el.append(msg);}
  const actions=node('div');actions.className='merchant-cart-actions';
  actions.append(button(cart.busy?'Сохраняем…':cart.quote?'Проверить/повторить':mode==='buy'?'Купить всё':'Продать всё',()=>submit(mode),cart.busy||(!cart.quote&&(wrong||!!fresh.error||changed||total>funds||!cart.reviewed?.length))));
  if(changed||fresh.error)actions.append(button('Обновить расчёт',()=>{resetQuote(cart);render(mode);},cart.busy||!!cart.quote));
  actions.append(button('Очистить корзину',()=>{store[mode]=null;render(mode);},cart.busy||!!cart.quote));el.append(actions);
 }
 async function submit(mode){
  const cart=active(mode);if(!cart||cart.busy||!cart.rows.length)return false;
  if(!cart.quote){
   const next=recalc(cart);
   if(target(mode)!==cart.key||next.error||!sameLines(cart.reviewed,next.lines)){cart.error=next.error||'Цена изменилась, проверь корзину.';render(mode);return false;}
   const state=window.CloudSync.cartQuoteState();
   if(!state){cart.error='Дождись сохранения листа.';render(mode);return false;}
   cart.quote={id:id(),mode,key:cart.key,sessionKey:cart.sessionKey,uid:cart.uid,lines:next.lines,total:next.total,sheetState:state,partyState:C.partyState(session(),next.stock,cart.uid),visit:window.CloudSync.getNpcTradeContext?.()};
  }
  cart.busy=true;cart.error='';render(mode);
  try{
   if(!await window.CloudSync.commitMerchantCart(cart.quote))throw Error('Сделка не подтверждена.');
   const message=(mode==='buy'?'Куплено: ':'Продано: ')+cart.quote.lines.length+' поз. · '+formatNumber(cart.quote.total)+' септимов.';
   store[mode]=null;render(mode);renderBuyList();renderSellList();alert(message);return true;
  }catch(e){
   cart.error=String(e.message||e);
   // A definite validation failure cannot have committed. For unknown
   // transport failures retain the exact receipt and retry it, never create
   // a second purchase automatically.
   if(/измени|некоррект|недоступ|недостаточно|не хватает|скидк|сцен|лавк|не мож|не работа|сессии|предмет|товар|краден|золот|лист|расчет|позици/i.test(cart.error)&&!/(fetch|network|unavailable|deadline|offline)/i.test(cart.error)){cart.quote=null;cart.reviewed=null;}
   return false;
  }finally{cart.busy=false;render(mode);}
 }
 window.MareCartUi={addBuy,addSell,render,submit};
})();
