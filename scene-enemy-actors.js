/* Only genuinely authored top-down models. Other monsters retain their
 * existing portrait marker rather than an incorrectly labelled species. */
(function(){
 'use strict';
 const ready=new Set(['wolf','bear','frostbite-spider','troll','draugr','skeleton','snow-wolf','cave-bear','frost-troll','dwarven-spider','dwarven-sphere','falmer-warrior','dwarven-centurion','chaurus','spriggan','ice-wraith','death-hound','dragon-priest','dog','horse','cow','goat','chicken','rabbit','skeever','mudcrab','fox','elk','horker','mammoth','sabre-cat','snow-sabre-cat','snow-bear','snow-fox','stag','doe','netch','boar','slaughterfish','frost-atronach','storm-atronach','giant-frostbite-spider']);
 function sprite(name){const slug=window.enemyArtSlug?.(name);return ready.has(slug)?'img/scenes/actors/enemy-'+slug+'.webp':'';}
 window.MareEnemyActor={sprite,ready:[...ready]};
})();
