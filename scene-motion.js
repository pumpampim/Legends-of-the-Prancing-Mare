/* Presentation only: interpolate verified positions over the existing grid.
 * Nothing here modifies a token, clock, move budget, dice or Firestore. */
(function(){
 'use strict';
 const G=()=>window.GridCore, reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const active=new Map(), actions=new Map();
 function cancel(map,node){const a=map.get(node);if(a){for(const x of a)x.cancel();map.delete(node);}}
 function reset(){for(const node of new Set([...active.keys(),...actions.keys()])){cancel(active,node);cancel(actions,node);node.removeAttribute('data-motion');node.removeAttribute('data-motion-style');}}
 function route(grid,from,to,blocked,limit=120){
  if(!grid||!from||!to||from.x===to.x&&from.y===to.y)return null;
  return G().pathRoute(grid,from,to,blocked,limit);
 }
 function play(map,node,targets){cancel(map,node);const a=targets.filter(Boolean);if(!a.length)return;map.set(node,a);Promise.allSettled(a.map(x=>x.finished)).then(()=>{if(map.get(node)===a){map.delete(node);if(!active.has(node)&&!actions.has(node)){node.removeAttribute('data-motion');node.removeAttribute('data-motion-style');}}});}
 function walk(node,grid,previous,next,opts={}){
  cancel(active,node);if(!actions.has(node)){node.removeAttribute('data-motion');node.removeAttribute('data-motion-style');}if(reduced()||!node.animate)return false;
  const path=route(grid,previous,next,opts.blocked,opts.limit||120);if(!path||path.length<2)return false;
  const size=Number(opts.cell)||48,steps=path.length-1,duration=Math.min(1450,Math.max(170,steps*105));
  const frames=path.map((p,i)=>({transform:`translate(${(p.x-next.x)*size}px,${(p.y-next.y)*size}px)`,offset:i/steps}));
  node.dataset.motion='walk';
  const travel=node.animate(frames,{duration,easing:'linear'});
  const rig=node.querySelector('.actor-rig')||node.querySelector('.actor-creature')||node.querySelector('.npc-animal');
  const rhythm=rig?.animate([{transform:'translateY(0)'},{transform:'translateY(-1.8px) rotate(1.7deg)'},{transform:'translateY(0)'},{transform:'translateY(-1.8px) rotate(-1.7deg)'},{transform:'translateY(0)'}],{duration:Math.max(150,duration/Math.max(1,steps)),iterations:Math.max(1,steps),easing:'ease-in-out'});
  play(active,node,[travel,rhythm]);return true;
 }
 function gesture(node,kind,role,source,target,delay=0){
  if(!node||reduced()||!node.animate)return;
  cancel(actions,node);
  const rig=node.querySelector('.actor-rig')||node.querySelector('.actor-creature')||node.querySelector('i');if(!rig)return;
  const figure=node.querySelector('.actor-figure')||node.querySelector('.actor-creature img');
  const direction=source&&target?Math.atan2(target.x-source.x,target.y-source.y)*-180/Math.PI:0;
  const gear=[...node.querySelectorAll('[data-actor-held][data-actor-gear]')].map(e=>({id:e.dataset.actorHeld,visualKind:e.dataset.actorGear,held:true}));
  // A pose follows the visible grip; it does not select or execute an attack.
  const sourceRole=role==='source';
  const style=sourceRole?window.MareCombatFX?.equipmentStyle(gear.length||node.id==='scene-token'||node.dataset.tokenKey?.startsWith('p_')?gear:undefined,['melee','ranged'].includes(kind)?kind:undefined,kind):null;
  const draw=sourceRole&&(kind==='ranged'||['arrow','bolt'].includes(style)),strike=sourceRole&&!draw&&(['melee','pure','miss'].includes(kind)),cast=sourceRole&&!strike&&!draw;
  let frames,duration;
  const pose=(transform,offset)=>({transform,offset});
  const swing={
   slash:[420,[pose('translateY(-2px) rotate(-12deg)',.19),pose('translateY(6px) rotate(12deg)',.40),pose('translateY(1px) rotate(3deg)',.7)]],
   cleave:[470,[pose('translateY(-4px) rotate(-16deg)',.22),pose('translateY(6px) rotate(15deg)',.42),pose('translateY(1px) rotate(5deg)',.72)]],
   thrust:[390,[pose('translateY(-3px) scale(.98)',.17),pose('translateY(9px) scaleY(1.03)',.37),pose('translateY(2px)',.64)]],
   crush:[460,[pose('translateY(-4px) scale(1.02) rotate(-5deg)',.22),pose('translateY(6px) scaleY(.95)',.44),pose('translateY(2px)',.57)]],
   fist:[350,[pose('translateY(-2px) rotate(-5deg)',.14),pose('translateY(6px) rotate(8deg)',.36),pose('translateY(1px) rotate(-3deg)',.60)]],
   double:[480,[pose('translateY(-3px) rotate(-10deg)',.16),pose('translateY(6px) rotate(12deg)',.34),pose('translateY(1px) rotate(-9deg)',.50),pose('translateY(4px) rotate(8deg)',.65)]],
   strike:[420,[pose('translateY(-2px) rotate(-8deg)',.22),pose('translateY(7px) rotate(8deg)',.40),pose('translateY(1px)',.68)]]
  };
  if(strike){const seq=swing[style]||swing.strike;duration=seq[0];frames=[pose('none',0),...seq[1],pose('none',1)];}
  else if(draw){duration=style==='bolt'?300:360;frames=[pose('none',0),pose('translateY(-3px) scale(.96)',.22),pose('translateY(2px)',style==='bolt'?.27:.34),pose('none',1)];}
  else if(cast){duration=480;frames=[pose('none',0),pose('translateY(-2px) scale(1.04)',.16),pose('translateY(2px) scale(1.02)',.24),pose('translateY(0)',.62),pose('none',1)];}
  else if(['heal','ward','summon','control'].includes(kind)){frames=[pose('none',0),pose('translateY(-3px) scale(1.07)',.45),pose('none',1)];duration=510;}
  else {frames=[pose('none',0),pose('translateY(-3px) rotate(4deg) scale(.94)',.18),pose('translateY(1px) rotate(-2deg)',.42),pose('none',1)];duration=360;}
  node.dataset.motion=sourceRole?(strike?'strike':draw?'draw':'cast'):'impact';
  node.dataset.motionStyle=sourceRole?(style||(strike?'strike':draw?'arrow':'cast')):kind;
  const wave=rig.animate(frames,{duration,delay,easing:'ease-out'}),turn=role==='source'&&figure&&source&&target&&(source.x!==target.x||source.y!==target.y)?figure.animate([{transform:`rotate(${direction}deg)`},{transform:`rotate(${direction}deg)`}],{duration,easing:'linear'}):null;
  play(actions,node,[wave,turn]);
 }
 window.MareMotion={walk,gesture,route,reset,cancelWalk:node=>{cancel(active,node);if(node.dataset.motion==='walk'){node.removeAttribute('data-motion');node.removeAttribute('data-motion-style');}}};
})();
