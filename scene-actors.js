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
  function piece(g,id){return g?{id,armorType:g.armorType||'',material:window.MareItemVisual?.safeMaterial(g.material),variant:window.MareItemVisual?.safeIcon(g.variant)}:null;}
  // Conservative tactical atlas selection. An authored sprite is only a
  // replacement for an exact standard outfit + weapon combination, never a
  // cosmetic substitution for a unique item, a bound weapon or mixed gear.
  const tacticalMaterials={nord:'iron',khajiit:'fur',orc:'orcish',argonian:'chitin',dunmer:'bonemold',imperial:'imperial',breton:'steel',redguard:'lamellar',bosmer:'leather',altmer:'elven'};
  const tacticalAppearanceRaces=new Set(['nord','breton','imperial','redguard','orc','dunmer','bosmer','altmer','khajiit','argonian']);
  const tacticalCloseRaces=tacticalAppearanceRaces,tacticalClosePoses=new Set(['axe-shield','dagger','dual-daggers','battleaxe']);
  function tacticalPose(gear,hands){
    const held=gear.filter(g=>g.held!==false&&['meleeWeapon','meleeWeaponOffhand','rangedWeapon','shield'].includes(g.id));
    if(held.length!==hands.length||hands.some(h=>h.bound))return null;
    if(!hands.length)return 'idle';
    const iron=(p,kind)=>p?.kind===kind&&(kind==='greatsword'?p.material==='iron'&&(!p.variant||p.variant==='greatsword'||p.variant==='iron-greatsword'):p.variant==='iron-'+kind);
    if(hands.length===2&&iron(hands.find(h=>h.id==='meleeWeapon'),'sword')&&iron(hands.find(h=>h.id==='shield'),'shield'))return 'sword-shield';
    if(hands.length===1&&hands[0].id==='meleeWeapon'&&iron(hands[0],'greatsword'))return 'greatsword';
    if(hands.length===1&&hands[0].id==='rangedWeapon'&&hands[0].kind==='bow'&&(hands[0].variant==='wood-bow'||!hands[0].variant&&hands[0].material==='wood'))return 'bow';
    const main=hands.find(h=>h.id==='meleeWeapon'),off=hands.find(h=>h.id==='meleeWeaponOffhand'),shield=hands.find(h=>h.id==='shield');
    if(hands.length===2&&iron(main,'axe')&&iron(shield,'shield'))return 'axe-shield';
    if(hands.length===1&&iron(main,'dagger'))return 'dagger';
    if(hands.length===2&&iron(main,'dagger')&&iron(off,'dagger'))return 'dual-daggers';
    if(hands.length===1&&iron(main,'battleaxe'))return 'battleaxe';
    return null;
  }
  function tacticalSprite(hero,gear,hands){
    const c=String(hero.raceId||hero.race||'').trim().toLowerCase(),race=rus[c]||c,material=tacticalMaterials[race];
    if(!material||hero.child===true||!Object.hasOwn(hero,'appearanceId')||item(gear,'robe')||item(gear,'circlet'))return null;
    const wear=['helmet','chest','gloves','boots'].map(id=>item(gear,id));
    const has=wear.filter(Boolean).length;
    let outfit='cloth';
    if(has){
      if(has!==4)return null;
      if(!wear.every((g,i)=>g.material===material&&g.variant===material+'-'+['helm','chest','gloves','boots'][i]||i===0&&g.variant==='hide-helm'&&(material==='fur'&&g.material==='fur'||material==='leather'&&['leather','hide'].includes(g.material))))return null;
      // Same icon families are shared by both light and heavy in the catalog.
      // These painted packs are specifically heavy legion and light chitin.
      const strict=race==='imperial'?/тяж[её]л|^heavy$/i:race==='argonian'?/л[её]гк|^light$/i:null;
      if(strict&&wear.some(g=>!strict.test(g.armorType||'')))return null;
      outfit=material;
    }
    // A genuine helmet conceals every cosmetic head preset. Unknown preset
    // values still use the legacy path; never construct an unverified URL.
    if(hero.appearanceId!=='default'&&window.MareActorAppearance?.normalize(hero.appearanceId,race,hero.gender)!==hero.appearanceId)return null;
    const custom=outfit==='cloth'&&hero.appearanceId!=='default';
    if(custom&&!tacticalAppearanceRaces.has(race))return null;
    const pose=tacticalPose(gear,hands);if(!pose||tacticalClosePoses.has(pose)&&(!tacticalCloseRaces.has(race)||custom))return null;
    const gender=hero.gender==='female'?'female':'male',appearance=custom?hero.appearanceId:'default';
    return {race,gender,outfit,pose,appearance,href:root+'tactical/'+race+'-'+gender+'-'+outfit+'-'+pose+(custom?'-'+appearance:'')+'.webp'};
  }
  function spec(hero){
    const gear=hero.equipment||[],race=raceKey(hero),armor=armorKind(gear),head=item(gear,'helmet'),circlet=item(gear,'circlet'),chest=item(gear,'chest'),robe=item(gear,'robe'),gloves=item(gear,'gloves'),boots=item(gear,'boots');
    const held=gear.filter(g=>g.held!==false&&['meleeWeapon','meleeWeaponOffhand','rangedWeapon','shield'].includes(g.id));
    // ElderRace residents have their own cloth/robe bodies; armoured
    // variants use the matching human armour until authored.
    const bodyRace=race==='elder'&&!['cloth','robe'].includes(armor)?'human':race;
    // Civilian child placeholders are their own proportions. This flag
    // is supplied only by the NPC presentation projection, not mechanics.
    const bodyKey=(hero.child===true?'child-'+(race==='redguard'?'redguard':'human')+'-cloth':bodyRace+'-'+armor)+(hero.gender==='female'?'-female':'');
    const hands=held.flatMap(g=>{const k=artKind(g);return k?[{id:g.id,kind:k,subtype:g.visualKind,bound:g.bound===true,material:window.MareItemVisual?.safeMaterial(g.material),variant:window.MareItemVisual?.safeIcon(g.variant)}]:[];});
    return {race,armor,bodyKey,body:root+bodyKey+'.webp',head:head?(/^named-priest-/.test(head.variant||'')?'helm':/капюшон|маск/i.test(head.name)?'hood':'helm'):circlet?'circlet':null,
      headPiece:piece(head||circlet,head?'helmet':'circlet'),chestPiece:armor!=='robe'?piece(chest,'chest'):null,robePiece:piece(robe,'robe'),gloves:piece(gloves,'gloves'),boots:piece(boots,'boots'),
      hands,tactical:tacticalSprite(hero,gear,hands)};
  }
  // The SVG player view and GM canvas use identical image positions.
  function layers(s,{map=false}={}){
    if(map&&s.tactical)return [{href:s.tactical.href,x:1,y:0,width:62,height:62,'data-actor-body':s.bodyKey,'data-tactical-sprite':s.tactical.race+'-'+s.tactical.outfit,'data-tactical-pose':s.tactical.pose,'data-tactical-appearance':s.tactical.appearance}];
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
    const s=spec(hero),sig=JSON.stringify([s,map]);
    if(host.dataset.actorSignature===sig)return;
    host.dataset.actorSignature=sig;host.replaceChildren();
    const svg=set('svg',{viewBox:'0 0 64 64',class:'actor-figure','aria-hidden':'true','data-actor-race':s.race,'data-actor-armor':s.armor},host);
    set('ellipse',{cx:32,cy:34,rx:23,ry:20,fill:'#070b0a',opacity:'.20'},svg);
    // Source body faces down-screen. The map rotates it by the actual heading;
    // character panel remains fixed. No stretching beyond the logical cell.
    const g=set('g',{class:'actor-rig'},svg);
    for(const layer of layers(s,{map}))set('image',layer,g);
    if(map&&s.tactical){
      // Preserve inspection/animation metadata without a second drawn layer.
      for(const [part,p] of [['helmet',s.headPiece],['chest',s.chestPiece],['gloves',s.gloves],['boots',s.boots]])if(p)set('g',{'data-actor-worn':part,'data-actor-material':p.material||'',...(part==='helmet'?{'data-actor-head':s.head}:{})},g);
      for(const h of s.hands)set('g',{'data-actor-held':h.id,'data-actor-gear':h.kind,'data-actor-material':h.material||''},g);
    }
    if(map)svg.classList.add('actor-map');
  }
  window.MareActorVisual={spec,layers,build,raceKey,armorKind};
})();
