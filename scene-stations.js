/* Only existing authored physical objects/forge landmarks, not a second
 * crafting system. Decoration, named houses and walls confer no access. */
(function(){
 'use strict';
 const types={
  alchemy:['Алхимический стол','alchemy'],enchanter:['Пентаграмма душ','enchanting'],
  'cooking-pot':['Котелок','cooking'],hearth:['Очаг','cooking'],
  forge:['Кузница','smithing'],anvil:['Наковальня','smithing'],
  grindstone:['Точильный камень','smithing'],workbench:['Верстак','smithing'],
  tanning:['Дубильная рама','smithing'],smelter:['Плавильня','smithing']
 };
 function list(sceneId){
  const scene=window.MareCityMaps.get(sceneId);if(!scene)return[];
  const result=[],props=scene.featureProps||[];
  // A hearth in the dining hall or tavern is a cooking location; a decorative
  // fireplace in a bedroom/shop is not a new profession.
  const kitchen=props.some(p=>['bar','cooking-pot'].includes(p.type))||/таверна|трактир|кухн|йоррваскр/i.test(scene.name);
  for(const p of props){
   if(!types[p.type]||p.type==='hearth'&&!kitchen||!p.cells?.length)continue;
   result.push({id:p.type+':'+p.x+':'+p.y,type:p.type,label:types[p.type][0],profession:types[p.type][1],cells:p.cells});
  }
  // Existing open-air forge landmarks are authored next to a fire cell;
  // use the actual forge cell, not a passable marker at arbitrary distance.
  if(!scene.interior)for(const p of scene.points||[]){
   if(!/^(forge|skyforge)$/.test(p.id))continue;
   const cells=[];
   for(let y=p.y-1;y<=p.y+1;y++)for(let x=p.x-1;x<=p.x+1;x++)if(scene.rows[y]?.[x]==='F')cells.push({x,y});
   if(cells.length)result.push({id:'outside:'+p.id,type:'forge',label:p.name,profession:'smithing',cells});
  }
  return result;
 }
 function nearby(grid,pos,s){return !!pos&&s.cells.some(p=>GridCore.feet(pos,p)<=5&&GridCore.losFigures(grid,pos,p));}
 function verify(party,uid,c){
  const v=window.MareCitySession.view(party,uid);
  if(!v||!v.pos||v.hero.hp<=0||v.id!==c.id||v.rev!==c.rev||v.positionRev!==c.positionRev||v.sceneId!==c.sceneId)throw Error('Позиция у станка изменилась. Подойди заново.');
  const s=list(v.sceneId).find(s=>s.id===c.stationId);
  if(!s||!nearby(v.grid,v.pos,s))throw Error('Подойди к станку на 5 футов в прямой видимости.');
  return s;
 }
 window.MareStations={list,nearby,verify};
})();
