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
 // Deform the actual garment surface between measured neck, shoulder, belt
 // and hem anchors. Each triangle retains its original texture; no inventory
 // sprite is stretched as a single rectangle over an unrelated torso.
 function fittedGarment(body,defs,host,key,kind,href,material,heavy){
  const rig=window.MareFullActorFit,fit=rig?.bodies[key],src=rig?.garments[kind];
  if(!fit||!src)return null;
  const [sw,sh]=src.size,[sl,st,sr,sb]=src.bounds,[ul,ur]=src.upper;
  const mid=(q)=>(q[0]+q[1])/2,span=q=>q[1]-q[0],robe=kind.startsWith('robe-');
  const upperCenter=mid(src.upper),upperScale=(span(fit.shoulder)+(robe?16:heavy?15:9))/(ur-ul);
  const waistCenter=mid(fit.waist),hemCenter=mid(fit.hem),neckCenter=MareFullActorAnchors[key].head[0]+2,
    holeCenter=src.hole.length?src.hole.reduce((n,p)=>n+p[0],0)/src.hole.length:upperCenter;
  const lowerScale=robe?upperScale*1.04:Math.max(upperScale*.88,Math.min(upperScale*1.12,(span(fit.hem)+9)/((sr-sl)*.72)));
  let ySrc=[st,src.shoulder,src.waist,sb],yDst=[fit.neckY,robe?125:135,fit.beltY,robe?484:fit.hemY];
  let srcCenters=[holeCenter,upperCenter,upperCenter,upperCenter],dstCenters=[neckCenter,mid(fit.shoulder)+2,waistCenter,hemCenter],
   scales=[upperScale*.98,upperScale,upperScale*.96,lowerScale];
  if(robe&&src.robeFit){
   const f=src.robeFit,a=MareFullActorAnchors[key],shoulderScale=(span(fit.shoulder)+9)/span(f.shoulder),
    cuffWidth=a.grips[1][0]-a.grips[0][0]+24,cuffScale=cuffWidth/span(f.cuff),
    skirtWidth=a.feet[1][0]-a.feet[0][0]+Math.max(a.feet[0][2],a.feet[1][2])+21;
   ySrc=[st,f.shoulderY,f.beltY,f.cuffY,sb];yDst=[fit.neckY,127,fit.beltY,248,484];
   srcCenters=[holeCenter,mid(f.shoulder),upperCenter,mid(f.cuff),upperCenter];
   dstCenters=[neckCenter,mid(fit.shoulder),waistCenter,(a.grips[0][0]+a.grips[1][0])/2,hemCenter];
   scales=[shoulderScale*.98,shoulderScale,Math.min(shoulderScale,cuffScale)*.97,cuffScale,skirtWidth/f.skirtWidth];
  }
  const garment=el('g',{'data-fitted-garment':kind},body),id='full-fit-'+host.id+'-'+kind;
  let aperture;
  if(!robe&&src.hole.length>=4){
   aperture=id+'-neck';
   const m=el('mask',{id:aperture,maskUnits:'userSpaceOnUse',x:0,y:0,width:sw,height:sh},defs);
   el('rect',{x:0,y:0,width:sw,height:sh,fill:'white'},m);
   el('path',{d:'M '+src.hole.map(p=>p.join(' ')).join(' L ')+' Z',fill:'black'},m);
  }
  const pos=(i,x)=>[dstCenters[i]+(x-srcCenters[i])*scales[i],yDst[i]];
  let count=0;
  // Transform a source triangle to the corresponding target triangle.
  function tri(srcP,dstP){
   const [P,Q,R]=srcP,[p,q,r]=dstP;
   const ux=Q[0]-P[0],uy=Q[1]-P[1],vx=R[0]-P[0],vy=R[1]-P[1],det=ux*vy-uy*vx;
   if(!det)return;
   const U=[q[0]-p[0],q[1]-p[1]],V=[r[0]-p[0],r[1]-p[1]],
    aa=(U[0]*vy-V[0]*uy)/det,cc=(V[0]*ux-U[0]*vx)/det,bb=(U[1]*vy-V[1]*uy)/det,dd=(V[1]*ux-U[1]*vx)/det,
    ee=p[0]-aa*P[0]-cc*P[1],ff=p[1]-bb*P[0]-dd*P[1];
   const clipId=id+'-patch-'+count,clip=el('clipPath',{id:clipId,clipPathUnits:'userSpaceOnUse'},defs);
   // Subpixel overlap eliminates antialias seams between adjoining triangles.
   const cx=(p[0]+q[0]+r[0])/3,cy=(p[1]+q[1]+r[1])/3;
   const pad=dstP.map(([x,y])=>{const n=Math.hypot(x-cx,y-cy)||1;return [x+(x-cx)*.42/n,y+(y-cy)*.42/n];});
   el('polygon',{points:pad.map(p=>p.join(',')).join(' ')},clip);
   const patch=el('g',{'clip-path':'url(#'+clipId+')'},garment);
   const attrs={transform:`matrix(${aa} ${bb} ${cc} ${dd} ${ee} ${ff})`,'data-full-fit-patch':count,...(aperture?{mask:'url(#'+aperture+')'}:{})};
   if(count===0)Object.assign(attrs,{'data-actor-worn':robe?'robe':'chest','data-full-layer':robe?'robe':'chest','data-actor-material':material||'','data-full-fallback':'false'});
   layer(patch,href,0,0,sw,sh,{preserveAspectRatio:'none',...attrs});
   count++;
  }
  for(let i=0;i<ySrc.length-1;i++){
   const L=[0,ySrc[i]],R=[sw,ySrc[i]],D=[0,ySrc[i+1]],E=[sw,ySrc[i+1]],
    l=pos(i,0),r=pos(i,sw),d=pos(i+1,0),e=pos(i+1,sw);
   tri([L,R,D],[l,r,d]);tri([R,E,D],[r,e,d]);
  }
  return garment;
 }


 // The visible clothes under armor are part of the costume. Reuse the
 // actor's actual sleeve/trouser geometry and lighting while matching the
 // equipped material; the face, hands and beast tails are not recolored.
 function fittedUnderlayer(body,defs,host,key,kind,heavy){
  const fit=window.MareFullActorFit?.bodies[key],src=window.MareFullActorFit?.garments[kind],a=MareFullActorAnchors[key];
  if(!fit||!src||kind.startsWith('robe-'))return;
  const id='full-under-'+host.id,clip=el('clipPath',{id:id+'-cloth',clipPathUnits:'userSpaceOnUse'},defs),
   neck=a.head[0],left=fit.hem[0]-3,right=fit.hem[1]+3;
  // Leave the actual neck, hands, boots and tails alone.
  el('path',{d:`M 35 108 L ${neck-20} 108 L ${neck-11} 136 L ${neck+10} 136 L ${neck+21} 108 L 285 108 L 285 251 L ${right+5} 251 L ${right+5} 303 L ${left-5} 303 L ${left-5} 251 L 35 251 Z`},clip);
  el('path',{d:`M ${left} 295 L ${right} 295 L ${a.feet[1][0]+24} 420 L ${a.feet[0][0]-22} 420 Z`},clip);
  const c=src.palette||[65,59,53],f=el('filter',{id:id+'-color',colorInterpolationFilters:'sRGB'},defs);
  // Preserve the original material folds as luma and adapt only the hue.
  const k=c.map(v=>Math.max(.7,Math.min(1.7,v/54))),row=(v)=>`${.25*v} ${.60*v} ${.15*v} 0 0`;
  el('feColorMatrix',{type:'matrix',values:row(k[0])+' '+row(k[1])+' '+row(k[2])+' 0 0 0 1 0'},f);
  const layerGroup=el('g',{'clip-path':'url(#'+id+'-cloth)','data-full-underlayer':kind},body);
  layer(layerGroup,base+key+'.webp',0,0,320,525,{filter:'url(#'+id+'-color)',mask:'url(#full-base-'+host.id+')'});
  const trouserClip=el('clipPath',{id:id+'-trousers',clipPathUnits:'userSpaceOnUse'},defs);
  el('rect',{x:fit.hem[0]-4,y:270,width:fit.hem[1]-fit.hem[0]+8,height:39},trouserClip);
  const blend=el('linearGradient',{id:id+'-trouser-blend',x1:0,y1:0,x2:0,y2:1},defs);
  el('stop',{offset:'0%', 'stop-color':'white'},blend);el('stop',{offset:'75%','stop-color':'white'},blend);el('stop',{offset:'100%','stop-color':'black'},blend);
  const trouserMask=el('mask',{id:id+'-trouser-mask',maskUnits:'userSpaceOnUse',x:0,y:0,width:320,height:525},defs);
  el('rect',{x:fit.hem[0]-4,y:270,width:fit.hem[1]-fit.hem[0]+8,height:39,fill:'url(#'+id+'-trouser-blend)'},trouserMask);
  // Keep the genuine central waist/crotch volume between the extended
  // trouser pieces. Without it their lower-leg gap would start above the hip.
  const crotch=el('clipPath',{id:id+'-crotch',clipPathUnits:'userSpaceOnUse'},defs),belt=(fit.waist[0]+fit.waist[1])/2;
  el('path',{d:`M ${belt-19} 270 L ${belt+18} 270 L ${belt+13} 300 Q ${belt} 311 ${belt-13} 300 Z`},crotch);
  layer(body,base+key+'.webp',0,0,320,525,{'clip-path':'url(#'+id+'-crotch)',filter:'url(#'+id+'-color)'});
  const trouser=el('g',{'clip-path':'url(#'+id+'-trousers)',mask:'url(#'+id+'-trouser-mask)','data-full-trouser-extension':'true'},body);
  layer(trouser,base+key+'.webp',0,-35,320,525,{filter:'url(#'+id+'-color)'});
  if(heavy){
   // Very small interlinked rings are visible only on the exposed sleeves.
   // Their tint follows the actual garment and retains the base arm volume.
   const alpha=el('mask',{id:id+'-alpha',maskUnits:'userSpaceOnUse',x:0,y:0,width:320,height:525},defs),
    alphaF=el('filter',{id:id+'-white',colorInterpolationFilters:'sRGB'},defs);
   el('feColorMatrix',{type:'matrix',values:'0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0'},alphaF);
   layer(alpha,base+key+'.webp',0,0,320,525,{filter:'url(#'+id+'-white)'});
   const pat=el('pattern',{id:id+'-mail',width:6,height:5,patternUnits:'userSpaceOnUse'},defs);
   for(const [x,y] of [[1.5,1.3],[4.5,3.8]]){
    el('ellipse',{cx:x,cy:y,rx:1.75,ry:1.15,fill:'none',stroke:'#211d1a','stroke-width':.85},pat);
    el('path',{d:`M ${x-1.6} ${y} Q ${x} ${y-1.7} ${x+1.6} ${y}`,fill:'none',stroke:`rgb(${c.map(v=>Math.min(165,v+35)).join(',')})`,'stroke-width':.75},pat);
   }
   const sleeves=el('g',{mask:'url(#'+id+'-alpha)',opacity:.48,class:'full-armor-mail'},layerGroup);
   const cx=a.cx;
   el('path',{d:`M 37 139 L ${cx-26} 139 L ${cx-36} 254 L 37 254 Z M ${cx+26} 139 L 283 139 L 283 254 L ${cx+36} 254 Z`,fill:'url(#'+id+'-mail)'},sleeves);
  }
 }
 // Piecewise-affine fit shared by the new leg surfaces and the existing
 // worn gloves/boots. Each measured cross-section follows the actual body
 // instead of using one rectangle sized from shoulder width.
 function fittedSurface(parent,defs,id,href,src,dst,attrs={},mirror=false,maskId=null){
  const group=el('g',{'data-worn-surface':id},parent),[sw,sh]=src.size,[sl,,sr]=src.bounds;
  const midpoint=q=>(q[0]+q[1])/2,width=q=>Math.max(1,q[1]-q[0]),sy=src.ys,dy=dst.ys;
  const point=(i,x)=>[midpoint(dst.rows[i])+(mirror?-1:1)*(x-midpoint(src.rows[i]))*width(dst.rows[i])/width(src.rows[i]),dy[i]];
  let count=0;
  function patch(P,Q,R,p,q,r){
   const ux=Q[0]-P[0],uy=Q[1]-P[1],vx=R[0]-P[0],vy=R[1]-P[1],det=ux*vy-uy*vx;if(!det)return;
   const U=[q[0]-p[0],q[1]-p[1]],V=[r[0]-p[0],r[1]-p[1]],a=(U[0]*vy-V[0]*uy)/det,c=(V[0]*ux-U[0]*vx)/det,b=(U[1]*vy-V[1]*uy)/det,d=(V[1]*ux-U[1]*vx)/det,e=p[0]-a*P[0]-c*P[1],f=p[1]-b*P[0]-d*P[1];
   const clipId=id+'-p'+count,clip=el('clipPath',{id:clipId,clipPathUnits:'userSpaceOnUse'},defs),cx=(p[0]+q[0]+r[0])/3,cy=(p[1]+q[1]+r[1])/3;
   el('polygon',{points:[p,q,r].map(([x,y])=>{const n=Math.hypot(x-cx,y-cy)||1;return [x+.35*(x-cx)/n,y+.35*(y-cy)/n].join(',');}).join(' ')},clip);
   const clipped=el('g',{'clip-path':'url(#'+clipId+')'},group);
   const paint={preserveAspectRatio:'none',transform:`matrix(${a} ${b} ${c} ${d} ${e} ${f})`,...(maskId?{mask:'url(#'+maskId+')'}:{})};
   if(count===0)Object.assign(paint,attrs);layer(clipped,href,0,0,sw,sh,paint);count++;
  }
  for(let i=0;i<sy.length-1;i++){const L=[sl,sy[i]],R=[sr,sy[i]],B=[sl,sy[i+1]],C=[sr,sy[i+1]],l=point(i,sl),r=point(i,sr),b=point(i+1,sl),c=point(i+1,sr);patch(L,R,B,l,r,b);patch(R,C,B,r,c,b);}
  return group;
 }
 function armorLegMaterial(s){
  const m=s.chestPiece?.material||'',heavy=s.armor==='heavy';
  if(/orcish|dragonscale|falmer|glass/.test(m))return 'scale';
  if(/dwarven|bonemold|elven|lamellar|chitin/.test(m))return 'bronze';
  if(/ebony|daedric|nightingale|stalhrim/.test(m))return 'ebony';
  if(/leather|hide|forsworn|imperial|stormcloak/.test(m))return 'leather';
  if(/fur|cloth/.test(m)||!heavy)return 'cloth';return 'steel';
 }
 function fittedLeggings(body,defs,host,key,s){
  const fit=window.MareFullActorFit?.bodies[key],m=armorLegMaterial(s),src=window.MareFullActorFit?.legAtlas?.[m];
  if(!fit?.legs||!src||!s.chestPiece||s.robePiece)return;
  const g=el('g',{'data-fitted-leggings':m},body);
  const tint={chitin:[1.25,.95,.62],glass:[.69,1.19,1.08],elven:[1.17,1.04,.78],bonemold:[1.23,1,.68],daedric:[1.10,.80,.78],stalhrim:[.78,1.05,1.25],dragonbone:[1.18,1.05,.82],falmer:[1.18,1.03,.72]}[s.chestPiece.material];
  if(tint){const id='full-leg-hue-'+host.id,f=el('filter',{id,colorInterpolationFilters:'sRGB'},defs);el('feColorMatrix',{type:'matrix',values:`${tint[0]} 0 0 0 0 0 ${tint[1]} 0 0 0 0 0 ${tint[2]} 0 0 0 0 0 1 0`},f);g.setAttribute('filter','url(#'+id+')');}
  // The atlas is a single compressed texture, shared by both legs. Mirror
  // the view around the leg-specific centerline without swapping item art.
  for(let i=0;i<2;i++){const rows=fit.legs[i].map(([l,r],n)=>[l-(n===0?2:1.5),r+(n===0?2:1.5)]);fittedSurface(g,defs,'full-leggings-'+host.id+'-'+i,base+'worn-leg-materials.webp',src,{ys:fit.legYs,rows},{'data-full-leg':i},i===1);}
 }
 function fittedLimb(body,defs,host,key,part,kind,index,colors){
  const glove=part.id==='gloves',name=kind+'-'+(index?'right':'left'),rig=window.MareFullActorFit,src=rig?.limbs?.[name],target=rig?.bodies[key]?.[glove?'arms':'boots']?.[index];
  if(!src||!target)return null;
  const id='full-limb-'+host.id+'-'+part.id+'-'+index,[sw,sh]=src.size;
  // Make the upper cuff fit the calf/forearm, but do not inflate the hands
  // or shoes to the width of the torso. A few seam pixels are intentional.
  const rows=target.rows.map(([l,r],n)=>[l-(glove?4:n===0?4:2),r+(glove?4:n===0?4:2)]);
  const maskId=id+'-aperture',mask=el('mask',{id:maskId,maskUnits:'userSpaceOnUse',x:0,y:0,width:sw,height:sh},defs);
  if(src.outline?.length>3){el('path',{d:'M '+src.outline.map(p=>p.join(' ')).join(' L ')+' Z',fill:'white'},mask);}
  else el('rect',{x:0,y:0,width:sw,height:sh,fill:'white'},mask);
  if(!glove&&src.hole?.length>3){el('path',{d:'M '+src.hole.map(p=>p.join(' ')).join(' L ')+' Z',fill:'black'},mask);}
  // The earliest atlas had a sliver of the adjacent shoe at its cut edge.
  // Remove only those known fragments, never the main sculpted boot.
  if(name==='steel-boots-right')el('rect',{x:0,y:0,width:6,height:sh*.70,fill:'black'},mask);
  if(name==='leather-boots-left')el('rect',{x:sw*.87,y:sh*.72,width:sw*.13,height:sh*.28,fill:'black'},mask);
  const g=fittedSurface(body,defs,id,base+name+'.webp',src,{ys:target.ys,rows},{'data-actor-worn':part.id,'data-actor-material':part.material||'','data-full-layer':part.id,'data-fitted-limb':index},false,maskId);
  if(colors.filter)g.setAttribute('filter',colors.filter);return g;
 }
 function neckInFront(body,defs,host,key){
  const a=MareFullActorAnchors[key],fit=window.MareFullActorFit?.bodies[key];if(!fit)return;
  const x=a.head[0]+1,half=(fit.neck[1]-fit.neck[0])*.28,id='full-neck-front-'+host.id;
  const clip=el('clipPath',{id,clipPathUnits:'userSpaceOnUse'},defs);
  // Behind the front collar, the rear rim is occluded by the real neck.
  el('path',{d:`M ${x-half} 84 Q ${x-half-2} 94 ${x-half+1} 104 Q ${x} 115 ${x+half-2} 104 L ${x+half} 84 Z`},clip);
  layer(body,base+key+'.webp',0,0,320,525,{'clip-path':'url(#'+id+')','data-full-neck-front':'true'});
 }
 // The robe-and-mace grips below are independently painted complete figures.
 // Never swap them onto another material, robe, face, boot or glove; the
 // compatibility renderer remains authoritative for unpainted combinations.
 function authoredRobeGrip(host,hero,s,key){
  if(key!=='imperial-male'||hero?.child===true||window.MareActorAppearance?.normalize(hero?.appearanceId,'imperial','male')!=='default'||
   s.robePiece?.variant!=='robe-common'||s.robePiece?.material!=='cloth'||s.head!=='hood'||s.headPiece?.variant!=='hood'||
   s.chestPiece||s.gloves||s.boots||s.hands.some(h=>h.bound)||s.hands.length>2)return false;
  const main=s.hands.find(h=>h.id==='meleeWeapon'),off=s.hands.find(h=>h.id==='meleeWeaponOffhand');
  if(s.hands.length!==Number(!!main)+Number(!!off))return false;
  // Only the ordinary, shared mace illustration represented by the source
  // art. A unique or material-specific mace with its own variant is excluded.
  const mace=h=>h?.kind==='mace'&&h.material==='steel'&&!h.variant;
  const master=h=>h?.kind==='gauntlets'&&h.variant==='artifact-table-a33';
  const pose=mace(off)&&master(main)?'kastet-mace':mace(off)&&!main?'offhand-mace':mace(main)&&master(off)?'mace-kastet':mace(main)&&!off?'main-mace':null;
  if(!pose)return false;
  const signature=JSON.stringify(['authored-robe-grip',key,pose,s,hero.appearanceId||'default']);
  if(host.dataset.authoredRigSignature===signature)return true;
  host.dataset.authoredRigSignature=signature;delete host.dataset.fullActorSignature;host.replaceChildren();
  const svg=el('svg',{viewBox:'0 0 384 576',class:'full-actor-figure','aria-hidden':'true','data-full-actor-race':key,'data-authored-robe-grip':pose},host);
  layer(svg,base+'imperial-male-robe-hood-'+pose+'.webp',0,0,384,576,{'data-actor-body':s.bodyKey,'data-full-actor-body':key,'data-full-layer':'authored-robe','data-authored-surface':'robe-common',preserveAspectRatio:'none'});
  el('g',{'data-worn-part':'head','data-actor-head':'hood','data-actor-material':'cloth'},svg);
  el('g',{'data-worn-part':'robe','data-actor-worn':'robe','data-actor-material':'cloth'},svg);
  for(const hand of s.hands)el('g',{'data-authored-grip':pose,'data-actor-held':hand.id,'data-actor-gear':hand.kind},svg);
  return true;
 }

 function build(host,hero){
  if(!host||!window.MareActorVisual)return;
  const s=MareActorVisual.spec(hero),key=pick(hero),a=MareFullActorAnchors[key];
  if(authoredRobeGrip(host,hero,s,key)||window.MareWornActorVisual?.build(host,hero,s,key))return;
  if(host.dataset.authoredRigSignature){delete host.dataset.authoredRigSignature;delete host.dataset.fullActorSignature;}
  const signature=JSON.stringify([key,s,window.MareActorAppearance?.normalize(hero?.appearanceId,hero?.raceId,hero?.gender)]);if(host.dataset.fullActorSignature===signature)return;
  host.dataset.fullActorSignature=signature;host.replaceChildren();
  const long=s.hands.some(q=>['pike','spear','staff','greatsword','warhammer','battleaxe','bow','crossbow'].includes(q.kind));
  const svg=el('svg',{viewBox:long?'-52 -28 424 565':s.head&&s.head!=='circlet'?'0 -26 320 551':'0 0 320 525',class:'full-actor-figure','aria-hidden':'true','data-full-actor-race':key},host);
  const defs=el('defs',{},svg),floor=el('radialGradient',{id:'full-floor-'+host.id},defs);
  el('stop',{offset:'0%', 'stop-color':'#bd9b61','stop-opacity':'.25'},floor);
  el('stop',{offset:'100%','stop-color':'#695334','stop-opacity':'0'},floor);
  el('ellipse',{cx:160,cy:501,rx:121,ry:20,fill:'url(#full-floor-'+host.id+')'},svg);
  const g=el('g',{},svg),c=a.cx,h=a.h,t=a.top,w=a.shoulder,body=el('g',{},g);
  const two=s.hands.length===1&&['greatsword','warhammer','battleaxe','pike','crossbow'].includes(s.hands[0].kind)?s.hands[0]:null;
  const twoGrips=two?(two.kind==='pike'?[[c-32,t+h*.49],[c+27,t+h*.45]]:two.kind==='crossbow'?[[c-22,t+h*.47],[c+40,t+h*.43]]:[[c-18,t+h*.475],[c+17,t+h*.475]]):null;
  const face=window.MareActorAppearance?.fallbackHead(hero,key,s,a);
  const baseMask='full-base-'+host.id,mask=el('mask',{id:baseMask,maskUnits:'userSpaceOnUse',x:-40,y:-20,width:400,height:560},defs);
  el('rect',{x:-40,y:-20,width:400,height:560,fill:'white'},mask);
  if(s.boots)for(const [x,bottom,fw] of a.feet||[]){el('rect',{x:x-fw/2-5,y:bottom-82,width:fw+10,height:87,rx:4,fill:'black'},mask);}
  if(s.gloves)for(const [x,y] of a.grips){el('rect',{x:x-21,y:y-18,width:42,height:52,rx:6,fill:'black'},mask);}
  // The actual robe replaces the underlying shirt, sleeves and lower
  // garment. Leave the face, hands, shoes and an outboard beast tail visible.
  const bodyFitForRobe=window.MareFullActorFit?.bodies[key];
  if(s.robePiece&&bodyFitForRobe){
   const f=bodyFitForRobe;
   el('rect',{x:30,y:110,width:260,height:137,fill:'black'},mask);
   el('path',{d:`M ${f.hem[0]-5} 242 L ${f.hem[1]+5} 242 L ${a.feet[1][0]+30} 480 L ${a.feet[0][0]-26} 480 Z`,fill:'black'},mask);
   // The opening in a real robe reveals the neck and under-shirt, not the
   // background. Retain the narrow original neckline beneath that aperture.
   const nx=a.head[0]+1;
   el('path',{d:`M ${nx-23} 102 L ${nx+23} 102 L ${nx+16} 140 L ${nx-16} 140 Z`,fill:'white'},mask);

  }
  // Cuirasses replace the old tunic hem instead of sitting on top of it.
  // The actual trouser pixels are extended beneath the armor in the next
  // layer, so open skirt armor never exposes an empty hole.
  const bodyFit=window.MareFullActorFit?.bodies[key];
  if(s.chestPiece&&!s.robePiece&&bodyFit){
   const fade=el('linearGradient',{id:'full-hem-fade-'+host.id,x1:0,y1:0,x2:0,y2:1},defs);
   el('stop',{offset:'0%', 'stop-color':'black'},fade);el('stop',{offset:'75%','stop-color':'black'},fade);el('stop',{offset:'100%','stop-color':'white'},fade);
   el('rect',{x:bodyFit.hem[0]-4,y:271,width:bodyFit.hem[1]-bodyFit.hem[0]+8,height:38,fill:'url(#full-hem-fade-'+host.id+')'},mask);
  }
  if(face)el('path',{d:face.mask,fill:'black'},mask);
  layer(body,base+key+'.webp',0,0,320,525,{'data-actor-body':s.bodyKey,'data-full-actor-body':key,mask:'url(#'+baseMask+')'});
  const torsoW=w*1.56,torsoH=h*.46,gloveLayers=[];
  // Robes hang over boots, unlike a metal skirt with exposed greaves.
  const robeBoots=s.robePiece?el('g',{'data-robe-boot-layer':'behind'},body):null;
  if(s.robePiece?.variant?.startsWith('robe-')){
   const kind=s.robePiece.variant,href=base+kind+'.webp';
   if(!fittedGarment(body,defs,host,key,kind,href,'cloth',false))layer(body,href,c-w*.83,t+h*.12,w*1.66,h*.805,{preserveAspectRatio:'none','data-actor-worn':'robe','data-actor-material':'cloth','data-full-layer':'robe'});
  }else if(s.chestPiece){
   const material=s.chestPiece.variant?.endsWith('-chest')?s.chestPiece.variant.slice(0,-6):s.armor==='heavy'?'steel':'leather',kind='armor-'+material,href=base+kind+'.webp';
   fittedUnderlayer(body,defs,host,key,kind,s.armor==='heavy');
   fittedLeggings(body,defs,host,key,s);
   if(!fittedGarment(body,defs,host,key,kind,href,s.chestPiece.material,s.armor==='heavy'))layer(body,href,c-torsoW/2,t+h*.139,torsoW,torsoH,{'data-actor-worn':'chest','data-actor-material':s.chestPiece.material||'','data-full-layer':'chest','data-full-fallback':String(!s.chestPiece.variant?.endsWith('-chest'))});
  }
  if(s.chestPiece||s.robePiece)neckInFront(body,defs,host,key);
  if(s.robePiece&&!s.gloves){
   const id='full-robe-hands-'+host.id,handClip=el('clipPath',{id,clipPathUnits:'userSpaceOnUse'},defs);
   for(const [x,y] of a.grips)el('rect',{x:x-21,y:y-22,width:42,height:53,rx:5},handClip);
   layer(body,base+key+'.webp',0,0,320,525,{'clip-path':'url(#'+id+')','data-full-robe-hands':'true'});
  }
  // Per-body measured feet cover the underlying shoes rather than stacking a second pair.
  const limbFamilies=new Set('leather steel dwarven orcish ebony daedric elven glass dragonbone stalhrim iron hide fur cloth nordic lamellar bonemold chitin imperial stormcloak ancient-nord falmer forsworn nightingale dragonscale'.split(' '));
  const tint={iron:[.78,.82,.86],fur:[1.05,.94,.78],hide:[.89,.81,.65],cloth:[.73,.74,.74],nordic:[.82,.84,.86],lamellar:[.95,.74,.52],bonemold:[1.10,.88,.55],chitin:[1.15,.84,.55],imperial:[.86,.75,.66],stormcloak:[.68,.78,.9],'ancient-nord':[.8,.72,.56],falmer:[1.08,.95,.77],forsworn:[.97,.78,.55],nightingale:[.53,.61,.66],dragonscale:[.68,.87,.61]};
  function tinted(material,kind){const rgb=tint[material];if(!rgb)return {};const id='full-tint-'+host.id+'-'+kind;
   const f=el('filter',{id,colorInterpolationFilters:'sRGB'},defs);el('feColorMatrix',{type:'matrix',values:`${rgb[0]} 0 0 0 0 0 ${rgb[1]} 0 0 0 0 0 ${rgb[2]} 0 0 0 0 0 1 0`},f);return {filter:'url(#'+id+')'};}
  for(const part of [s.gloves,s.boots]){
   if(!part)continue;const glove=part.id==='gloves',family=part.material,byMaterial=limbFamilies.has(family)?family:null;
   const kind=part.variant&&/^named-.*-(?:gloves|boots)$/.test(part.variant)?part.variant:byMaterial?byMaterial+'-'+part.id:part.variant&&/(?:gloves|boots)$/.test(part.variant)?part.variant:(s.armor==='heavy'?'steel':'leather')+'-'+part.id;
   const colors=byMaterial||kind.startsWith('named-')?{}:tinted(family,part.id);
   for(let i=0;i<2;i++){
    const [hx,hy]=a.grips[i],foot=a.feet?.[i]||[c+(i?1:-1)*w*.34,t+h,40];
    const fw=glove?w*.35:Math.max(foot[2]+3,w*.42),fh=glove?h*.164:h*.233;
    const x=glove?hx-fw/2:foot[0]-fw/2,y=glove?hy-h*.105:foot[1]-fh+2;
    const src=base+kind+'-'+(i?'right':'left')+'.webp';
    const target=!glove&&robeBoots?robeBoots:body,fit=fittedLimb(target,defs,host,key,part,kind,i,colors);
    if(!fit){const node=layer(target,src,x,y,fw,fh,{'data-actor-worn':part.id,'data-actor-material':family||'', 'data-full-layer':part.id,...colors,preserveAspectRatio:'none'});if(glove)gloveLayers[i]=node;}
    else if(glove)gloveLayers[i]=fit;
   }
  }
  const armTransforms=[];
  if(two){
   // Repose both distal arms around their measured elbow/hand segments. Use
   // the same worn images for the new sleeves, not detached hand stickers.
   const id='full-pose-'+host.id,poseMask=el('mask',{id,maskUnits:'userSpaceOnUse',x:-40,y:-20,width:400,height:560},defs);
   el('rect',{x:-40,y:-20,width:400,height:560,fill:'white'},poseMask);
   const originals=[...body.children];
   for(let i=0;i<2;i++){
    const [hx,hy]=a.grips[i],ex=hx+(i?-9:9),ey=hy-54,[tx,ty]=twoGrips[i];
    const path=`M ${ex-18} ${ey-5} Q ${ex} ${ey-16} ${ex+18} ${ey-5} L ${hx+22} ${hy+26} Q ${hx+18} ${hy+41} ${hx} ${hy+41} Q ${hx-23} ${hy+41} ${hx-23} ${hy+26} Z`;
    // The erase region extends to the outside of the frame: cuff/pauldron
    // pixels can otherwise remain detached at the original wrist position.
    const erase=i?`M ${ex-19} ${ey+7} L 355 ${ey+7} L 355 ${hy+43} L ${hx-23} ${hy+43} Z`:`M -35 ${ey+7} L ${ex+19} ${ey+7} L ${hx+23} ${hy+43} L -35 ${hy+43} Z`;
    el('path',{d:erase,fill:'black'},poseMask);
    const clipId='full-arm-'+host.id+'-'+i,clip=el('clipPath',{id:clipId,clipPathUnits:'userSpaceOnUse'},defs);el('path',{d:path},clip);
    const from=Math.atan2(hy-ey,hx-ex),to=Math.atan2(ty-ey,tx-ex),angle=(to-from)*180/Math.PI,scale=Math.hypot(tx-ex,ty-ey)/Math.hypot(hx-ex,hy-ey);
    const transform=`translate(${ex} ${ey}) rotate(${angle}) scale(${scale}) translate(${-ex} ${-ey})`;armTransforms[i]=transform;
    const moved=el('g',{transform,'data-full-arm-pose':i},g),clipped=el('g',{'clip-path':'url(#'+clipId+')'},moved);
    for(const original of originals){if(original.hasAttribute('data-fitted-leggings')||original.hasAttribute('data-robe-boot-layer')||original.getAttribute('data-full-layer')==='boots'||original.querySelector('[data-actor-worn=boots]'))continue;const copy=original.cloneNode(true);for(const node of [copy,...copy.querySelectorAll('*')])for(const attr of [...node.attributes])if(attr.name.startsWith('data-'))node.removeAttribute(attr.name);clipped.append(copy);}
   }
   body.setAttribute('mask','url(#'+id+')');
  }
  if(face)layer(g,face.src,face.x,face.y,face.width,face.height,{'data-appearance-preset':face.preset,'data-full-layer':'appearance',preserveAspectRatio:'none'});
  if(s.head){
   const [face,headTop,headBottom]=a.head,variant=s.headPiece?.variant||'';
   // Fit the cranial part to the head, not the much wider shoulders.
   const closedMask=variant==='named-ravager-closed-helm'||/^named-priest-/.test(variant);
   const uniqueOpen=/^named-.*-helm$/.test(variant)&&!closedMask;
   const regional=uniqueOpen||/^(?:ancient-nord|imperial|nordic|nightingale|lamellar|bonemold|chitin|dragonscale|falmer|forsworn|stormcloak|fur)-helm$/.test(variant);
   const horned=/^named-(?:yngol|wild-hunt)-helm$/.test(variant)||/^(?:steel|dragonbone|daedric|stalhrim|forsworn|falmer|bonemold)-helm$/.test(variant)||!variant&&s.head==='helm';
   const beast=/^(?:khajiit|argonian)-/.test(key);
   const cranial=window.MareFullActorFit?.bodies[key]?.headSpan,headScale=cranial?Math.max(.88,Math.min(1.12,(cranial[1]-cranial[0])/52)):1;
   const size=(s.head==='circlet'?64:s.head==='hood'?(beast?110:102):horned?(beast?108:104):(beast?96:regional?94:82))*headScale;
   const ordinaryOpen=/^(?:steel|iron|hide|imperial|orcish|chitin|ancient-nord|nordic|lamellar|bonemold|dragonscale|falmer|forsworn|stormcloak|fur|elven|glass|stalhrim|dragonbone)-helm$/.test(variant),open=!closedMask&&(ordinaryOpen||regional||s.head==='hood');
   const openings=window.MareFullActorFit?.helmets?.[variant],openingTop={ 'iron-helm':.56,'steel-helm':.61,'hide-helm':.54,'imperial-helm':.51,'orcish-helm':.55,'chitin-helm':.50,'fur-helm':.38,'nightingale-helm':.39}[variant]??(uniqueOpen&&openings?.length?Math.max(.43,Math.min(.62,Math.min(...openings.flatMap(p=>p.map(q=>q[1]))))):.50);
   const x=face-size*(s.head==='circlet'?.50:s.head==='hood'?.59:.55)+(open&&s.head==='helm'?3:0), y=s.head==='circlet'?headTop+9:s.head==='hood'?headTop-12:open?Math.max(-25,48-openingTop*size*(beast?1.06:1)):headTop-(horned?20:7);
   const attrs={'data-actor-head':s.head,'data-actor-material':s.headPiece?.material||'','data-full-layer':'head','data-head-anchor':face+','+headTop};
   if(!closedMask&&(open||beast&&s.head==='helm')){
    // The catalog art includes a shaded interior. Remove only the open
    // facial aperture so the actual face (including its complexion) shows.
    const maskId='full-helmet-'+host.id,mask=el('mask',{id:maskId,maskUnits:'userSpaceOnUse',x:-52,y:-40,width:424,height:580},defs);
    el('rect',{x:-52,y:-40,width:424,height:580,fill:'white'},mask);
    if(openings?.length&&s.head!=='hood'){for(const hole of openings)el('path',{d:'M '+hole.map(p=>p.join(' ')).join(' L ')+' Z',transform:'translate('+x+' '+y+') scale('+size+' '+(size*(beast?1.06:1))+')',fill:'black'},mask);}
    else el('path',{d:s.head==='hood'&&/^argonian-/.test(key)?'M .30 .37 Q .55 .24 .83 .38 L .98 .56 .91 .79 .72 .92 .28 .78 Z':regional?(/^(?:nightingale|fur|stormcloak|forsworn)-helm$/.test(variant)?'M .38 .44 Q .56 .30 .75 .44 L .83 .65 .75 .91 .39 .89 Z':'M .37 .54 Q .53 .45 .76 .51 L .83 .72 .72 .93 .36 .91 Z'):s.head==='hood'?'M .39 .41 Q .51 .26 .72 .30 Q .83 .40 .79 .53 L .76 .70 .59 .77 .36 .67 Z':beast?'M .28 .43 Q .53 .36 .77 .46 L .92 .74 .76 .91 .28 .87 Z':variant==='iron-helm'?'M .32 .66 Q .39 .49 .60 .51 L .64 .68 .72 .72 .76 .87 .33 .90 Z':'M .28 .60 Q .43 .53 .62 .59 L .61 .82 .30 .90 Z',transform:'translate('+x+' '+y+') scale('+size+' '+(size*(beast?1.06:1))+')',fill:'black'},mask);
    attrs.mask='url(#'+maskId+')';
   }
   layer(g,gearUrl(s.headPiece,s.head),x,y,size,size*(beast?1.06:1),attrs);
  }
  for(const hand of s.hands){
   const left=['meleeWeaponOffhand','shield'].includes(hand.id),index=left?1:0,[hx,hy]=two?twoGrips[index]:a.grips[index];
   const variant=hand.variant||'',tableArt=/^artifact-(?:table|relic)-/.test(variant);
   let href=gearUrl(hand,hand.kind),size=h*.31,gx=.80,gy=.20,rot=-45;
   // Most material-specific catalog swords have the grip at bottom-left,
   // unlike the old generic icon. Rotate around the grip, never the center.
   if(tableArt||/^artifact-(?:dragonbane|chillrend|windshear|mehrunes|nightingale-blade|umbra|wuuthrad|volendrung)$/.test(variant)||/^(?:iron|steel|dwarven|glass|elven|orcish|ebony|daedric|dragonbone|stalhrim)-sword$|^(?:steel|dwarven|orcish)-axe$|^(?:iron|ebony)-mace$|^(?:steel|stalhrim)-warhammer$/.test(variant)){
    gx=.18;gy=.81;rot=128;
   }else if(['axe','mace','battleaxe','warhammer'].includes(hand.kind)){
    gx=.73;gy=.73;rot=-128;
   }else if(hand.kind==='sword'||hand.kind==='greatsword'||hand.kind==='dagger'){
    gx=.80;gy=.20;rot=-40;
   }
   if(hand.subtype==='spear'||hand.subtype==='pike'){if(!tableArt)href=gear+hand.subtype+'.webp';size=h*(hand.subtype==='pike'?.81:.66);gx=.49;gy=.52;rot=-44;}
   if(hand.kind==='shield'){size=w*.81;gx=.48;gy=.38;rot=0;}
   if(hand.kind==='bow'){if(!variant)href=gear+'wood-bow.webp';size=h*.49;gx=.43;gy=.55;rot=-44;}
   if(hand.kind==='crossbow'){size=h*.34;gx=.36;gy=.54;rot=-6;}
   if(hand.kind==='staff'){if(!tableArt)href=gear+'clean-staff.webp';size=h*.88;gx=.50;gy=.49;rot=tableArt?-44:-4;}
   if(hand.kind==='gauntlets'){href=gear+(tableArt?variant:'kastet')+'-'+(left?'right':'left')+'.webp';size=w*.28;gx=.5;gy=.5;rot=0;}
   if(hand.kind==='dagger')size=h*.215;
   if(['greatsword','warhammer','battleaxe'].includes(hand.subtype))size=h*.44;
   if(hand.kind==='greatsword'){if(!/^artifact-/.test(variant))href=gear+'greatsword.webp';gx=tableArt?.22:.76;gy=tableArt?.78:.22;rot=two?45:tableArt?128:-38;if(two)size=h*(tableArt?.44:.32);}
   if(two&&hand.kind==='pike'){size=h*.53;gx=.43;gy=.57;rot=25;}
   if(two&&hand.kind==='crossbow'){size=h*.42;gx=.25;gy=.59;rot=-6;}
   if(two&&['warhammer','battleaxe'].includes(hand.kind)){size=h*.46;const modern=tableArt||/^(steel|stalhrim)-warhammer$|^artifact-(wuuthrad|volendrung)$/.test(variant);gx=modern?.31:.74;gy=modern?.69:.73;rot=modern?45:135;}
   // Use measured solid handle pixels of this particular item rather than
   // aligning the bounding box of an icon. Preserve the previous nominal
   // point for assets that lack a reliable ridge measurement.
   const stem=href.split('/').pop()?.replace(/\.webp(?:\?.*)?$/,''),guess=gx.toFixed(2)+','+gy.toFixed(2),fit=!['shield','gauntlets'].includes(hand.kind)?window.MareFullActorFit?.weaponGrips?.[stem]?.[guess]:null;
   if(fit){gx=fit[0];gy=fit[1];if(two&&Number.isFinite(fit[2])&&hand.kind!=='crossbow'){
    const [p,q]=twoGrips,want=Math.atan2(q[1]-p[1],q[0]-p[0])*180/Math.PI;const delta=((want-(fit[2]+rot)+270)%180+180)%180-90;
    if(Math.abs(delta)<25)rot+=delta;
   }}
   layer(g,href,hx-gx*size,hy-gy*size,size,size,{transform:'rotate('+rot+' '+hx+' '+hy+')','data-actor-held':hand.id,'data-actor-gear':hand.kind,'data-full-layer':'weapon','data-grip-anchor':hx+','+hy,'data-grip-source':gx+','+gy,'data-grip-measured':String(!!fit),...(hand.bound?{'data-actor-bound':'true'}:{})});
   if(!['shield','gauntlets'].includes(hand.kind)){
    // Repaint both physical palms on top of a two-handed weapon, and only
    // the actual active hand for normal one-handed gear.
    for(const i of two?[0,1]:[index]){
     const [px,py]=a.grips[i],gripId='full-grip-'+host.id+'-'+i,clip=el('clipPath',{id:gripId,clipPathUnits:'userSpaceOnUse'},defs);
     el('ellipse',{cx:px,cy:py+1,rx:9,ry:12,transform:'rotate('+(i?12:-12)+' '+px+' '+py+')'},clip);
     const palm=el('g',{'data-full-grip':i===index?hand.id:'support',...(two?{transform:armTransforms[i]}:{})},g),grip=el('g',{'clip-path':'url(#'+gripId+')'},palm);
     if(gloveLayers[i]){const copy=gloveLayers[i].cloneNode(true);for(const n of [copy,...copy.querySelectorAll('*')])for(const attr of [...n.attributes])if(attr.name.startsWith('data-'))n.removeAttribute(attr.name);grip.append(copy);}else layer(grip,base+key+'.webp',0,0,320,525);
    }
   }
  }
 }
 window.MareFullActorVisual={build,pick};
})();
