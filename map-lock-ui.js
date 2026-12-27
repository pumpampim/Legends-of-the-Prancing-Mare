/* Bridge the same character check to an actual mapped chest. All inventory
 * and unlock state is committed by CloudSync; the modal cannot grant loot. */
(function(root){
 'use strict';
 function open(request,live=root.CloudSync?.sceneSnapshot?.()){
  const d=root.CloudSync?.getSessionData?.(),id=String(request?.containerId||''),c=[...(live?.containers||[]),...(live?.doors||[])].find(c=>c.id===id&&!c.searched&&c.inRange&&c.locked);
  if(!d||!c||request.sessionKey!==live.sessionKey||request.id!==live.id||request.rev!==live.rev)throw Error('Подойди к запертому контейнеру на расстояние до 5 футов.');
  const uid=root.CloudSync.getCurrentUid(),attempt='lock-'+crypto.randomUUID(),key=root.MareMapContainers.identity(d.currentDungeon);
  if(typeof inJailNow==='function'&&inJailNow())throw Error('В тюрьме это действие недоступно.');
  if(countInInventory('Отмычка')<=0)throw Error('Нет отмычек в инвентаре.');
  return new Promise((resolve,reject)=>{
   const ok=root.MareSkillChallenge.open('lock',{label:c.label+' · '+c.lockName,target:c.label,rank:c.lockName,dc:[9,12,15,17][c.lockTier],picks:countInInventory('Отмычка'),skill:getSkillRawValue('Взлом'),dex:calcAbilityMod(parseInt(document.getElementById('stat-dex').value)||10),difficulty:c.lockTier,onCancel:()=>resolve({cancelled:true})},async precision=>{
    try{
     const now=root.CloudSync.sceneSnapshot(),party=root.CloudSync.getSessionData(),current=[...(now?.containers||[]),...(now?.doors||[])].find(x=>x.id===id&&x.inRange&&!x.searched&&x.locked);
     if(!current||now.id!==live.id||now.rev!==live.rev||root.MareMapContainers.identity(party.currentDungeon)!==key)throw Error('Положение или замок изменились.');
     const check=root.stMapLockRoll(c.lockTier,precision),result=await root.CloudSync.attemptMapLock({...request,attemptId:attempt,dungeonKey:key,tier:c.lockTier,inspire:party.inspire?.[uid]||null},check);
     if(!result)throw Error('Взлом не подтверждён.');
     diceHistory.unshift({roll:result.roll,dieSize:20,statLabel:'Ловкость',statMod:check.dexMod+check.penalty+check.lockMods,skillLabel:'Взлом ('+c.lockName+')',total:result.total,dc:result.dc,verdict:result.success});
     diceHistory=diceHistory.slice(0,20);renderDiceHistory();
     resolve({success:result.success,text:'к20 '+result.roll+' → '+result.total+' / '+result.dc+' · точность '+(result.precision>0?'+':'')+result.precision+' · '+(result.success?(c.door?'Дверь открыта.':'Замок открыт. Теперь можно обыскать.'):'Провал. Отмычка сломалась.')});
    }catch(e){reject(e);}
   });
   if(!ok)reject(Error('Сначала завершите предыдущую попытку.'));
  });
 }
 function knockQuote(){
  const rows=(customSpells||[]).filter(s=>s.school==='alter'&&!s.isCustom&&/^Стук [1-4]$/.test(s.name)).sort((a,b)=>Number(b.name.slice(-1))-Number(a.name.slice(-1)));
  const spell=rows.find(s=>document.getElementById('card-'+s.id));if(!spell)return null;
  const input=document.getElementById('card-'+spell.id).querySelector('.spell-final-cost');if(!input)return null;
  const cost=Number(input.value);if(!Number.isSafeInteger(cost)||cost<0)return null;
  return {spellId:spell.id,name:spell.name,rank:Number(spell.name.slice(-1)),cost,freeReason:input.dataset.freeReason||''};
 }
 async function knock(request,live=root.CloudSync?.sceneSnapshot?.()){
  const d=root.CloudSync?.getSessionData?.(),id=String(request?.containerId||''),c=[...(live?.containers||[]),...(live?.doors||[])].find(c=>c.id===id&&!c.searched&&c.inRange&&c.locked);
  if(!d||!c||request.sessionKey!==live.sessionKey||request.id!==live.id||request.rev!==live.rev)throw Error('Подойди к запертому контейнеру на расстояние до 5 футов.');
  const q=knockQuote();if(!q)throw Error('Не знаешь ни одного «Стука».');
  if(q.spellId!==request.spellId||q.cost!==request.expectedCost)throw Error('Цена каста изменилась. Выбери действие снова.');
  const block=castBlockReason()||combatActionReason('cast');if(block)throw Error(block);
  if(!castMuteCheck())throw Error('Немота не даёт колдовать.');
  const result=await root.CloudSync.castMapKnock({...request,attemptId:'knock-'+crypto.randomUUID(),dungeonKey:root.MareMapContainers.identity(d.currentDungeon),tier:c.lockTier,turnKey:turnKeyNow(),...q});
  return {success:result.success,text:'«'+result.spell+'» · −'+result.cost+' маны · '+(result.success?(c.door?'Дверь открыта.':'Замок открыт. Теперь можно обыскать.'):'Заклинание слишком слабое для этого замка.')};
 }
 function redirectKnock(){const d=root.CloudSync?.getSessionData?.();if(!root.MareMapContainers?.mapActive(d||{}))return false;
  document.getElementById('scene-entry')?.click();return true;
 }
 root.MareMapLockUi={open,knockQuote,knock,redirectKnock};
})(window);
