/* Minimal cosmetic participant projection. Never send another player's
 * inventory, item IDs, descriptions, stats or hidden spell list to the scene. */
(function(){
 'use strict';
 const races=new Set('nord breton imperial bosmer altmer dunmer orc redguard khajiit argonian'.split(' '));
 const slots=new Set(['helmet','circlet','chest','robe','gloves','boots','meleeWeapon','meleeWeaponOffhand','rangedWeapon','shield']);
 const weapons=new Set('dagger sword axe mace greatsword battleaxe warhammer bow crossbow staff kastet shield spear pike'.split(' '));
 const boundKinds={'Призванный меч':'sword','Призванный кинжал':'dagger','Призванная секира':'battleaxe','Призванный лук':'bow'};
 function boundHands(sheet){
  const ranged=sheet.activeWep==='ranged',slot=ranged?'ranged':'melee',name=ranged?sheet.wepRName:sheet.wepMName;
  const s=(sheet.activeSummons||[]).find(x=>x.category==='weapon'&&x.equipSlot===slot&&x.name===name&&boundKinds[x.name]&&(x.turnsRemaining==null||Number(x.turnsRemaining)>0));
  return s?[{id:ranged?'rangedWeapon':'meleeWeapon',name:s.name,visualKind:boundKinds[s.name],held:true,bound:true}]:[];
 }
 function sanitize(profile){
  if(!profile||typeof profile!=='object')return null;
  const seen=new Set(),equipment=[];
  for(const item of Array.isArray(profile.equipment)?profile.equipment:[]){
   if(!slots.has(item?.id)||seen.has(item.id))continue;seen.add(item.id);
   const id=item.id,armorType=/тяж[ёе]л|^heavy$/i.test(item.armorType||'')?'Тяжёлая':/л[ёе]гк|^light$/i.test(item.armorType||'')?'Лёгкая':'';
   const g={id};if(id==='chest'||id==='gloves'||id==='boots'||id==='helmet')g.armorType=armorType;
   const material=window.MareItemVisual?.safeMaterial(item.material),variant=window.MareItemVisual?.safeIcon(item.variant);
   if(material)g.material=material;if(variant)g.variant=variant;
   if(id==='helmet')g.name=/капюшон|маск/i.test(item.name||'')?'Капюшон':'Шлем';
   if(['meleeWeapon','meleeWeaponOffhand','rangedWeapon','shield'].includes(id)){if(!weapons.has(item.visualKind)||item.held===false)continue;g.visualKind=item.visualKind;g.held=true;if(item.bound===true)g.bound=true;}
   equipment.push(g);
  }
  const raceId=races.has(profile.raceId)?profile.raceId:'nord',gender=profile.gender==='female'?'female':'male',appearanceId=window.MareActorAppearance?.normalize(profile.appearanceId,raceId,gender)||'default';
  return {raceId,gender,appearanceId,equipment};
 }
 function fromSheet(sheet){
  if(!sheet)return null;const eq=sheet.equippedSlots||{},inventory=Array.isArray(sheet.inventory)?sheet.inventory:[];
  const ranged=sheet.activeWep==='ranged'&&(eq.rangedWeapon||sheet.wepRName&&Number(sheet.wepRDmg)>0),main=ranged?'rangedWeapon':'meleeWeapon',left=ranged?null:eq.shield?'shield':'meleeWeaponOffhand';
  const gear=[];
  for(const id of slots){
   const it=inventory.find(i=>i.itemId===eq[id]&&Number(i.count)>0);if(!it)continue;
   if(['meleeWeapon','meleeWeaponOffhand','rangedWeapon','shield'].includes(id)&&id!==main&&id!==left)continue;
   const prototype=(window.allItems||[]).find(x=>x.name===it.name),visual=window.MareItemVisual?.slotVisual(it,id)||{};
   gear.push({id,name:it.name,armorType:it.armorType||prototype?.armorType,...visual,held:true});
  }
  for(const b of boundHands(sheet)){const i=gear.findIndex(g=>g.id===b.id);if(i>=0)gear.splice(i,1);gear.push(b);}
  return sanitize({raceId:sheet.race,gender:sheet.gender,appearanceId:sheet.appearanceId,equipment:gear});
 }
 window.MareSharedActor={fromSheet,sanitize,boundHands};
})();
