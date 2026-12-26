/* The original craft functions still own recipes, resource consumption and
 * skill progress. In a map-initiated visit perform a fresh positional check
 * immediately before entering the original operation. Old sheet mode stays. */
(function(){
 'use strict';
 let current=null,busy=false;
 const panel=()=>document.getElementById('station-visit');
 function message(text){const e=document.getElementById('station-visit-message');if(e)e.textContent=text;}
 function duration(station){const d=window.CloudSync?.getSessionData?.();if(!window.GameClock?.personalEnabled(d))return '';const r=GameClock.getRates(d),by={alchemy:r.alchemy+' мин. за попытку',hearth:r.cookSimple+' / '+r.cookComplex+' мин. за блюдо (до 3 / от 4 видов продуктов)','cooking-pot':r.cookSimple+' / '+r.cookComplex+' мин. за блюдо (до 3 / от 4 видов продуктов)',tanning:r.smelt+' мин. за операцию',smelter:r.smelt+' мин. за операцию',forge:r.smithSmall+' / '+r.smithLarge+' / '+r.smithHeavy+' мин. за изделие',anvil:r.smithSmall+' / '+r.smithLarge+' / '+r.smithHeavy+' мин. за изделие',grindstone:r.temper+' мин. за улучшение',workbench:r.temper+' мин. за улучшение',enchanter:r.enchant+' мин. зачарование, '+r.disenchant+' мин. распыление, '+r.staff+' мин. посох'};return by[station?.type]?' Личное время: '+by[station.type]+'.':'';}
 function open(command,station){
  current={command:{...command},station};const p=panel();p.hidden=false;
  document.getElementById('station-visit-title').textContent=station.label+' · посещение станка';
  message('Положение проверяется перед каждым действием. Все рецепты и материалы прежние.'+duration(station));
  const link=document.querySelector('.tab-link[onclick*="tab7"]');if(link)openTab({currentTarget:link},'tab7');
  const body=document.getElementById('prof-body-'+station.profession);
  if(body&&!body.classList.contains('open'))window.toggleProfession(station.profession);
  if(station.type==='tanning'||station.type==='smelter')document.getElementById('smelting-box').open=true;
  p.scrollIntoView({block:'start'});
 }
 function leave(returnToMap){if(busy)return;current=null;panel().hidden=true;if(window.MareSceneDock?.isOpen('station')){window.MareSceneDock.restore('station');if(!returnToMap)window.MareSceneDock.closeScene();return;}if(returnToMap)document.getElementById('scene-entry').click();}
 function allowed(action,args,station){
  if(action==='smeltItem')return window.smeltingRecipes?.[args[0]]?.place===station.type;
  if(action==='temperItem'){
   const it=playerInventory.find(i=>i.itemId===document.getElementById('temper-item-select')?.value);
   return station.type===(it&&isWeaponSlot(it.slot)?'grindstone':'workbench');
  }
  const map={cookFood:['hearth','cooking-pot'],brewPotion:['alchemy'],queueBrew:['alchemy'],craftSmithingItem:['forge','anvil'],enchantItem:['enchanter'],disenchantItem:['enchanter'],createStaff:['enchanter'],createMagicStaff:['enchanter']};
  return map[action]?.includes(station.type);
 }
 function wrap(name){
  const original=window[name];if(typeof original!=='function')return;
  window[name]=function(...args){
   if(!current){
    const C=window.CloudSync,party=C?.getSessionData?.(),view=C?.sceneSnapshot?.();
    if(C?.isInSession?.()&&party?.roadByUid?.[C.getCurrentUid?.()]){alert('В пути нет станка. Сначала остановитесь.');return false;}
    if(C?.isInSession?.()&&party?.status==='active'&&party.worldMode==='individual'&&view?.mode==='city'){
     alert('Подойди к подходящему станку на карте и открой профессию через него.');return false;
    }
    return original.apply(this,args);
   }
   if(busy)return;
   const visit=current;
   if(!allowed(name,args,visit.station)){message('Для этого действия нужен другой станок. Вернись на карту.');return false;}
   busy=true;
   return window.CloudSync.checkStation(visit.command).then(s=>{
    if(current!==visit||!allowed(name,args,s))throw Error('Станок изменился.');
    message('Станок доступен. Используется обычное действие профессии.'+duration(s));
    return original.apply(this,args);
   }).catch(e=>{message(e.message||'Нет подтверждения позиции.');return false;}).finally(()=>{busy=false;});
  };
 }
 for(const name of ['cookFood','brewPotion','queueBrew','craftSmithingItem','smeltItem','temperItem','enchantItem','disenchantItem','createStaff','createMagicStaff'])wrap(name);
 window.MareStationVisit={open,leave,get:()=>current};
})();
