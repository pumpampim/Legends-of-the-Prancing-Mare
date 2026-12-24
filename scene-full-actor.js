/* A separate large paper-doll portrait for the character and creation
 * windows. The tactical token remains the existing overhead model.
 * All equipped layers are chosen by the same sanitized cosmetic projection. */
(function(){
 'use strict';
 const ns='http://www.w3.org/2000/svg',base='img/scenes/actors/full/',gear='img/items/gear/';
 const el=(n,a,p)=>{const e=document.createElementNS(ns,n);for(const [k,v] of Object.entries(a))if(v!=null)e.setAttribute(k,v);if(p)p.append(e);return e;};
 const pick=hero=>{
  const id=String(hero.raceId||hero.race||'').toLowerCase(),gender=hero.gender==='female'?'female':'male';
  const map={'норд':'nord','бретон':'breton','имперец':'imperial','босмер':'bosmer','альтмер':'altmer','данмер':'dunmer','орк':'orc','редгард':'redguard','каджит':'khajiit','аргонианин':'argonian'};
  const key=(map[id]||id)+'-'+gender;
  return window.MareFullActorAnchors?.[key]?key:'nord-'+gender;
 };
 const gearUrl=(piece,kind)=>window.MareItemVisual?.url(piece?.variant)||'img/scenes/actors/gear-'+kind+'.webp';
 const layer=(group,href,x,y,w,h,attrs={})=>el('image',{href,x,y,width:w,height:h,preserveAspectRatio:'xMidYMid meet',...attrs},group);
 function build(host,hero){
  if(!host||!window.MareActorVisual)return;
  const s=MareActorVisual.spec(hero),key=pick(hero),a=MareFullActorAnchors[key];
  const signature=JSON.stringify([key,s]);if(host.dataset.fullActorSignature===signature)return;
  host.dataset.fullActorSignature=signature;host.replaceChildren();
  const svg=el('svg',{viewBox:'0 0 320 525',class:'full-actor-figure','aria-hidden':'true','data-full-actor-race':key},host);
  const defs=el('defs',{},svg),floor=el('radialGradient',{id:'full-floor-'+host.id},defs);
  el('stop',{offset:'0%', 'stop-color':'#bd9b61','stop-opacity':'.25'},floor);
  el('stop',{offset:'100%','stop-color':'#695334','stop-opacity':'0'},floor);
  el('ellipse',{cx:160,cy:501,rx:121,ry:20,fill:'url(#full-floor-'+host.id+')'},svg);
  const g=el('g',{},svg),c=a.cx,h=a.h,t=a.top,w=a.shoulder;
  layer(g,base+key+'.webp',0,0,320,525,{'data-actor-body':s.bodyKey,'data-full-actor-body':key});
  const torsoW=w*1.56,torsoH=h*.46;
  if(s.robePiece?.variant?.startsWith('robe-')){
   layer(g,base+s.robePiece.variant+'.webp',c-w*.83,t+h*.135,w*1.66,h*.805,{'data-actor-worn':'robe','data-actor-material':'cloth','data-full-layer':'robe'});
  }else if(s.chestPiece&&['light','heavy'].includes(s.armor)){
   const material=s.chestPiece.variant?.endsWith('-chest')?s.chestPiece.material:s.armor==='heavy'?'steel':'leather';
   layer(g,base+'armor-'+material+'.webp',c-torsoW/2,t+h*.139,torsoW,torsoH,{'data-actor-worn':'chest','data-actor-material':s.chestPiece.material||'','data-full-layer':'chest','data-full-fallback':String(!s.chestPiece.variant?.endsWith('-chest'))});
  }
  // Arms/feet stay in the base pose. These pairs are independent slots, not
  // a pre-rendered complete set, so a mismatched loadout stays visible.
  for(const [part,coords,fw,fh] of [
   [s.gloves,[[c-w*.67,t+h*.42],[c+w*.67,t+h*.42]],w*.36,h*.16],
   [s.boots,[[c-w*.35,t+h*.78],[c+w*.31,t+h*.78]],w*.47,h*.22]
  ]){
   if(!part)continue;
   const kind=part.variant&&/(?:gloves|boots)$/.test(part.variant)?part.variant:part.id==='gloves'?'steel-gloves':s.armor==='heavy'?'steel-boots':'leather-boots';
   for(const [i,[x,y]] of coords.entries())layer(g,base+kind+'-'+(i?'right':'left')+'.webp',x-fw/2,y,fw,fh,{'data-actor-worn':part.id,'data-actor-material':part.material||'','data-full-layer':part.id});
  }
  if(s.head){
   const size=s.head==='circlet'?w*.43:w*.65;
   layer(g,gearUrl(s.headPiece,s.head),c-size/2,t+h*(s.head==='circlet'?.035:-.012),size,size*1.03,{'data-actor-head':s.head,'data-actor-material':s.headPiece?.material||'','data-full-layer':'head'});
  }
  for(const hand of s.hands){
   const left=['meleeWeaponOffhand','shield'].includes(hand.id),hx=c+(left?1:-1)*w*.67,hy=t+h*.53;
   let href=gearUrl(hand,hand.kind),size=h*.31,gx=.82,gy=.17,rot=-45;
   if(/^(?:iron|steel|dwarven|glass|elven|orcish|ebony|daedric|dragonbone|stalhrim)-sword$|^(?:steel|dwarven|orcish)-axe$|^iron-mace$|^steel-warhammer$/.test(hand.variant||'')){gx=.17;gy=.82;}
   if(hand.subtype==='spear'||hand.subtype==='pike'){href=gear+hand.subtype+'.webp';size=h*(hand.subtype==='pike'?.60:.48);gx=.15;gy=.84;}
   if(hand.kind==='shield'){size=w*.81;gx=.5;gy=.5;rot=0;}
   if(hand.kind==='bow'||hand.kind==='crossbow'){size=h*.33;gx=.5;gy=.5;rot=left?15:-15;}
   if(hand.kind==='staff'){size=h*.45;gx=.22;gy=.78;}
   if(hand.kind==='gauntlets'){href=gear+'kastet-'+(left?'right':'left')+'.webp';size=w*.28;gx=.5;gy=.5;rot=0;}
   if(hand.kind==='dagger')size=h*.215;
   if(['greatsword','warhammer','battleaxe'].includes(hand.subtype))size=h*.42;
   if(left&&rot===-45)rot=-45;
   layer(g,href,hx-gx*size,hy-gy*size,size,size,{transform:'rotate('+rot+' '+hx+' '+hy+')','data-actor-held':hand.id,'data-actor-gear':hand.kind,'data-full-layer':'weapon',...(hand.bound?{'data-actor-bound':'true'}:{})});
  }
 }
 window.MareFullActorVisual={build,pick};
})();
