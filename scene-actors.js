/* Pure presentation of an already-projected character. No sheet or session
 * writes. Body variants are original art; item layers reuse existing art. */
(function(){
  'use strict';
  const root='img/scenes/actors/',ns='http://www.w3.org/2000/svg';
  const raceMap={elder:'elder',nord:'human',breton:'human',imperial:'human',bosmer:'elf',altmer:'altmer',dunmer:'dunmer',orc:'orc',redguard:'redguard',khajiit:'khajiit',argonian:'argonian'};
  const rus={'норд':'nord','бретон':'breton','имперец':'imperial','босмер':'bosmer','альтмер':'altmer','данмер':'dunmer','орк':'orc','редгард':'redguard','каджит':'khajiit','аргонианин':'argonian'};
  const set=(name,attrs,host)=>{const a=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))a.setAttribute(k,v);host.append(a);return a;};
  const item=(gear,id)=>gear.find(g=>g.id===id);
  function raceKey(hero){
    const c=String(hero.raceId||hero.race||'').trim().toLowerCase();return raceMap[c]||raceMap[rus[c]]||'human';
  }
  function armorKind(gear){
    const robe=item(gear,'robe');if(robe)return 'robe';const chest=item(gear,'chest');
    if(!chest)return 'cloth';
    if(/тяж[её]л|^heavy$/i.test(chest.armorType||''))return 'heavy';
    if(/л[её]гк|^light$/i.test(chest.armorType||''))return 'light';
    // Legacy unique cuirasses may have no mechanical armorType. Only choose a cosmetic silhouette.
    if(chest.variant?.endsWith('-chest')||chest.material&&chest.material!=='cloth')return ['leather','hide','fur','elven','glass','dragonscale','chitin','lamellar','stormcloak','forsworn','nightingale'].includes(chest.material)?'light':'heavy';
    return 'cloth';
  }
  function artKind(g){
    if(!g)return null;
    const k=String(g.visualKind||'');
    const map={dagger:'dagger',sword:'sword',axe:'axe',mace:'mace',greatsword:'greatsword',battleaxe:'battleaxe',warhammer:'warhammer',bow:'bow',crossbow:'crossbow',staff:'staff',kastet:'gauntlets',shield:'shield',spear:'spear',pike:'pike'};
    // No false weapon is shown when a type is unknown.
    return map[k]||null;
  }
  function imageFor(g,fallback){return window.MareItemVisual?.url(g?.variant)||fallback;}
  function piece(g,id){return g?{id,material:window.MareItemVisual?.safeMaterial(g.material),variant:window.MareItemVisual?.safeIcon(g.variant)}:null;}
  function spec(hero){
    const gear=hero.equipment||[],race=raceKey(hero),armor=armorKind(gear),head=item(gear,'helmet'),circlet=item(gear,'circlet'),chest=item(gear,'chest'),robe=item(gear,'robe'),gloves=item(gear,'gloves'),boots=item(gear,'boots');
    const held=gear.filter(g=>g.held!==false&&['meleeWeapon','meleeWeaponOffhand','rangedWeapon','shield'].includes(g.id));
    // ElderRace residents have their own cloth/robe bodies; armoured
    // variants use the matching human armour until authored.
    const bodyRace=race==='elder'&&!['cloth','robe'].includes(armor)?'human':race;
    // Civilian child placeholders are their own proportions. This flag
    // is supplied only by the NPC presentation projection, not mechanics.
    const bodyKey=(hero.child===true?'child-'+(race==='redguard'?'redguard':'human')+'-cloth':bodyRace+'-'+armor)+(hero.gender==='female'?'-female':'');
    return {race,armor,bodyKey,body:root+bodyKey+'.webp',head:head?(/^named-priest-/.test(head.variant||'')?'helm':/капюшон|маск/i.test(head.name)?'hood':'helm'):circlet?'circlet':null,
      headPiece:piece(head||circlet,head?'helmet':'circlet'),chestPiece:armor!=='robe'?piece(chest,'chest'):null,robePiece:piece(robe,'robe'),gloves:piece(gloves,'gloves'),boots:piece(boots,'boots'),
      hands:held.flatMap(g=>{const k=artKind(g);return k?[{id:g.id,kind:k,subtype:g.visualKind,bound:g.bound===true,material:window.MareItemVisual?.safeMaterial(g.material),variant:window.MareItemVisual?.safeIcon(g.variant)}]:[];})};
  }
  // The SVG player view and GM canvas use identical image positions.
  function layers(s){
    const out=[{href:s.body,x:1,y:0,width:62,height:62,'data-actor-body':s.bodyKey}];
    // Wearable torso plates are genuine separate, material-specific art.
    // The base silhouette keeps its race/head/limb proportions.
    if(s.robePiece?.variant?.startsWith('robe-'))out.push({href:imageFor(s.robePiece),x:12,y:15,width:40,height:43,'data-actor-worn':'robe','data-actor-material':'cloth'});
    if(s.chestPiece?.variant?.endsWith('-chest'))out.push({href:imageFor(s.chestPiece),x:9,y:16,width:46,height:36,'data-actor-worn':'chest','data-actor-material':s.chestPiece.material||''});
    for(const [part,coords,fallback] of [[s.gloves,[[5,31],[46,31]],'steel-gloves'],[s.boots,[[19,48],[34,48]],'steel-boots']]){
      if(!part)continue;
      const key=part.variant&&/(?:gloves|boots)$/.test(part.variant)?part.variant:part.id==='gloves'?(s.armor==='heavy'?'steel-gloves':'leather-gloves'):(s.armor==='heavy'?'steel-boots':'leather-boots');
      for(const [i,[x,y]] of coords.entries())out.push({href:'img/items/gear/'+key+'-'+(i?'right':'left')+'.webp',x,y,width:13,height:14,'data-actor-worn':part.id,'data-actor-material':part.material||''});
    }
    if(s.head){
      const size=s.head==='circlet'?15:s.head==='hood'?22:20;
      out.push({href:imageFor(s.headPiece,root+'gear-'+s.head+'.webp'),x:32-size/2,y:s.head==='circlet'?5:0,width:size,height:size,'data-actor-head':s.head,'data-actor-material':s.headPiece?.material||''});
    }
    for(const hand of s.hands){
      let size=hand.kind==='shield'?27:hand.subtype==='pike'?48:hand.subtype==='spear'?40:hand.subtype==='greatsword'||hand.subtype==='warhammer'||hand.subtype==='battleaxe'?36:hand.kind==='dagger'?19:27;
      if(hand.kind==='gauntlets')size=21;
      const left=['meleeWeaponOffhand','shield'].includes(hand.id);
      let x=(left?46:17)-size/2,y=hand.kind==='shield'?23:30;
      if(hand.kind==='bow'||hand.kind==='crossbow'){x=32-size/2;y=24;size=34;}
      if(hand.kind==='gauntlets'){x=left?41:10;y=30;}
      if(hand.subtype==='spear'||hand.subtype==='pike'){x=10;y=18;}
      let href=imageFor(hand,root+'gear-'+hand.kind+'.webp');
      if(hand.kind==='staff'&&!/^artifact-(?:table|relic)-/.test(hand.variant||''))href='img/items/gear/clean-staff.webp';
      if((hand.kind==='spear'||hand.kind==='pike')&&!/^artifact-(?:table|relic)-/.test(hand.variant||''))href='img/items/gear/'+hand.kind+'.webp';
      if(hand.kind==='gauntlets')href='img/items/gear/'+(/^artifact-(?:table|relic)-/.test(hand.variant||'')?hand.variant:'kastet')+'-'+(left?'right':'left')+'.webp';
      out.push({href,x,y,width:size,height:size,'data-actor-held':hand.id,'data-actor-gear':hand.kind,'data-actor-material':hand.material||'',...(hand.bound?{'data-actor-bound':'true'}:{})});
    }
    return out;
  }
  function build(host,hero,{map=false}={}){
    const s=spec(hero),sig=JSON.stringify(s);
    if(host.dataset.actorSignature===sig)return;
    host.dataset.actorSignature=sig;host.replaceChildren();
    const svg=set('svg',{viewBox:'0 0 64 64',class:'actor-figure','aria-hidden':'true','data-actor-race':s.race,'data-actor-armor':s.armor},host);
    set('ellipse',{cx:32,cy:34,rx:23,ry:20,fill:'#070b0a',opacity:'.20'},svg);
    // Source body faces down-screen. The map rotates it by the actual heading;
    // character panel remains fixed. No stretching beyond the logical cell.
    const g=set('g',{class:'actor-rig'},svg);
    for(const layer of layers(s))set('image',layer,g);
    if(map)svg.classList.add('actor-map');
  }
  window.MareActorVisual={spec,layers,build,raceKey,armorKind};
})();
