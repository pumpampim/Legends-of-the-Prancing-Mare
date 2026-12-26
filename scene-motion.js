/* Presentation only: interpolate verified positions over the existing grid.
 * Nothing here modifies a token, clock, move budget, dice or Firestore. */
(function(){
 'use strict';
 const G=()=>window.GridCore, reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const active=new Map(), actions=new Map();
 function cancel(map,node){const a=map.get(node);if(a){for(const x of a)x.cancel();map.delete(node);}}
 function reset(){for(const node of new Set([...active.keys(),...actions.keys()])){cancel(active,node);cancel(actions,node);node.removeAttribute('data-motion');}}
 function route(grid,from,to,blocked,limit=120){
  if(!grid||!from||!to||from.x===to.x&&from.y===to.y)return null;
  return G().pathRoute(grid,from,to,blocked,limit);
 }
 function play(map,node,targets){cancel(map,node);const a=targets.filter(Boolean);if(!a.length)return;map.set(node,a);Promise.allSettled(a.map(x=>x.finished)).then(()=>{if(map.get(node)===a){map.delete(node);node.removeAttribute('data-motion');}});}
 function walk(node,grid,previous,next,opts={}){
  cancel(active,node);node.removeAttribute('data-motion');if(reduced()||!node.animate)return false;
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
  const strike=role==='source'&&['melee','pure'].includes(kind),cast=role==='source'&&!strike&&kind!=='ranged';
  let frames,duration;
  if(strike){frames=[{transform:'translateY(0) rotate(0deg)'},{transform:'translateY(-2px) rotate(-8deg)',offset:.22},{transform:'translateY(7px) rotate(8deg)',offset:.43},{transform:'translateY(1px) rotate(0deg)',offset:.68},{transform:'none'}];duration=420;}
  else if(role==='source'&&kind==='ranged'){frames=[{transform:'none'},{transform:'translateY(-3px) scale(.96)',offset:.3},{transform:'translateY(2px)',offset:.5},{transform:'none'}];duration=360;}
  else if(cast){frames=[{transform:'none'},{transform:'translateY(-3px) scale(1.05)',offset:.36},{transform:'translateY(1px)',offset:.62},{transform:'none'}];duration=530;}
  else if(['heal','ward','summon','control'].includes(kind)){frames=[{transform:'none'},{transform:'translateY(-3px) scale(1.07)',offset:.45},{transform:'none'}];duration=510;}
  else {frames=[{transform:'none'},{transform:'translateY(-3px) rotate(4deg) scale(.94)',offset:.18},{transform:'translateY(1px) rotate(-2deg)',offset:.42},{transform:'none'}];duration=360;}
  node.dataset.motion=role==='source'?(strike?'strike':kind==='ranged'?'draw':'cast'):'impact';
  const wave=rig.animate(frames,{duration,delay,easing:'ease-out'}),turn=role==='source'&&figure&&source&&target&&(source.x!==target.x||source.y!==target.y)?figure.animate([{transform:`rotate(${direction}deg)`},{transform:`rotate(${direction}deg)`}],{duration,easing:'linear'}):null;
  play(actions,node,[wave,turn]);
 }
 window.MareMotion={walk,gesture,route,reset,cancelWalk:node=>{cancel(active,node);if(node.dataset.motion==='walk')node.removeAttribute('data-motion');}};
})();
