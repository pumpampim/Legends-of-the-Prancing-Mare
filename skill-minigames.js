/* Tabletop checks remain d20 checks. This presentation adds only a bounded
 * precision modifier; skill and dexterity widen the forgiving timing zone.
 * One explicit commit per challenge, cancellation has no game side effect. */
(function(root){
 'use strict';
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 const modifier=n=>Number.isInteger(n)?clamp(n,-2,2):0;
 function profile(skill,dex,difficulty){
  const level=clamp(Number(skill)||0,0,100),ability=clamp(Number(dex)||0,-5,10),rank=clamp(Number(difficulty)||0,0,4);
  return {half:clamp(.115+level*.0012+ability*.009-rank*.015,.055,.25),period:Math.max(1800,4100-rank*330)};
 }
 function grade(position,center,half){
  const ratio=Math.abs(position-center)/Math.max(.001,half);
  return ratio<=.42?2:ratio<=1?1:ratio<=1.5?0:ratio<=2.25?-1:-2;
 }
 const positionAt=(elapsed,period)=>(1-Math.cos(2*Math.PI*elapsed/period))/2;
 const polar=(angle,r)=>{const a=angle*Math.PI/180;return [150+r*Math.sin(a),130-r*Math.cos(a)];};
 const arc=(a,b,r)=>{const [x,y]=polar(a,r),[xx,yy]=polar(b,r);return 'M '+x+' '+y+' A '+r+' '+r+' 0 '+(Math.abs(b-a)>180?1:0)+' 1 '+xx+' '+yy;};
 const svgEl=(tag,attrs)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
 let active=null;
 const el=(tag,cl,text)=>{const e=document.createElement(tag);if(cl)e.className=cl;if(text!=null)e.textContent=text;return e;};
 function open(kind,options={},commit){
  if(active||!['lock','theft'].includes(kind)||typeof commit!=='function')return false;
  const isLock=kind==='lock',p=profile(options.skill,options.dex,options.difficulty),center=.26+Math.random()*.48;
  const modal=el('dialog','skill-challenge');modal.id='skill-challenge';modal.setAttribute('aria-labelledby','skill-challenge-title');
  const top=el('div','skill-challenge-header'),title=el('h2','',isLock?'Взлом замка':'Карманная кража');title.id='skill-challenge-title';
  const x=el('button','skill-challenge-close','×');x.type='button';x.setAttribute('aria-label','Отменить мини-игру');top.append(title,x);modal.append(top);
  const target=el('p','skill-challenge-target',String(options.label||''));modal.append(target);
  const instructions=el('p','skill-challenge-help',isLock?'Поверни отмычку, когда указатель совпадёт с золотой прорезью.':'Выбери момент, когда указатель попадёт в безопасное окно.');modal.append(instructions);
  const arena=el('div','skill-challenge-arena '+kind);arena.setAttribute('aria-hidden','true');
  let pointer;
  if(isLock){
   const svg=svgEl('svg',{viewBox:'0 0 300 210',class:'skill-lock-dial'});
   const defs=svgEl('defs',{}),metal=svgEl('linearGradient',{id:'skill-lock-metal-gradient',x1:'0%',y1:'0%',x2:'100%',y2:'100%'});
   for(const [offset,color] of [['0%','#b5b2a1'],['28%','#6c7068'],['60%','#40473e'],['100%','#928d79']])metal.append(svgEl('stop',{offset,'stop-color':color}));
   defs.append(metal);svg.append(defs);
   svg.append(svgEl('circle',{cx:150,cy:130,r:66,class:'lock-metal'}),svgEl('circle',{cx:150,cy:130,r:48,class:'lock-inner'}));
   for(const a of [-135,-45,45,135]){const [cx,cy]=polar(a,56);svg.append(svgEl('circle',{cx,cy,r:3,class:'lock-rivet'}));}
   svg.append(svgEl('path',{d:arc(-100,100,92),class:'skill-track'}));
   const a=-100+200*(center-p.half),b=-100+200*(center+p.half),c=-100+200*(center-p.half*.42),d=-100+200*(center+p.half*.42);
   svg.append(svgEl('path',{d:arc(a,b,92),class:'skill-zone'}),svgEl('path',{d:arc(c,d,92),class:'skill-sweet'}));
   svg.append(svgEl('path',{d:'M 150 98 L 150 166 M 144 128 L 156 128',class:'lock-slot'}));
   pointer=svgEl('g',{class:'skill-pick'});pointer.append(svgEl('path',{d:'M 150 179 L 150 45 Q 150 37 159 37 L 164 37',class:'lock-pick-line'}),svgEl('circle',{cx:150,cy:38,r:5,class:'skill-marker'}));svg.append(pointer);arena.append(svg);
  }else{
   const badge=svgEl('svg',{viewBox:'0 0 100 76',class:'skill-purse-symbol'});
   const defs=svgEl('defs',{}),leather=svgEl('linearGradient',{id:'skill-purse-leather',x1:'0%',y1:'0%',x2:'100%',y2:'100%'});
   for(const [offset,color] of [['0%','#a58b5d'],['40%','#73573b'],['100%','#32291f']])leather.append(svgEl('stop',{offset,'stop-color':color}));defs.append(leather);badge.append(defs);
   badge.append(svgEl('path',{d:'M 36 10 Q 50 4 64 10 L 58 22 Q 64 26 70 34 Q 79 46 76 60 Q 72 69 50 70 Q 28 69 24 60 Q 21 46 30 34 Q 36 26 42 22 Z',fill:'url(#skill-purse-leather)',stroke:'#ba9b69','stroke-width':1.4}));
   badge.append(svgEl('path',{d:'M 40 22 Q 50 27 60 22 M 38 24 Q 27 30 31 39 M 59 25 Q 72 31 68 39',fill:'none',stroke:'#c8ab72','stroke-width':2,'stroke-linecap':'round'}));
   badge.append(svgEl('path',{d:'M 45 30 Q 42 44 43 63 M 57 30 Q 61 47 58 64 M 33 46 Q 33 60 39 64',fill:'none',stroke:'#32291f','stroke-width':1.3,opacity:'.6'}));arena.append(badge);
   const track=el('div','skill-theft-track'),zone=el('span','skill-window'),sweet=el('span','skill-window-sweet');
   zone.style.left=((center-p.half)*100)+'%';zone.style.width=(p.half*200)+'%';sweet.style.left=((center-p.half*.42)*100)+'%';sweet.style.width=(p.half*.84*100)+'%';
   pointer=el('span','skill-theft-pointer');track.append(zone,sweet,pointer);arena.append(track);
  }
  modal.append(arena);
  const desc=el('div','skill-challenge-readout','Навык '+Math.round(Number(options.skill)||0)+' · Ловкость '+((Number(options.dex)||0)>=0?'+':'')+(Number(options.dex)||0)+' · к20 с точностью от −2 до +2.');modal.append(desc);
  const note=el('p','skill-challenge-help','Золотое окно облегчает бросок, но не гарантирует успех.');modal.append(note);
  const actions=el('div','skill-challenge-actions'),go=el('button','btn-success',isLock?'Повернуть отмычку':'Попытаться'),plain=el('button','','Обычный бросок (±0)');go.type=plain.type='button';go.id='skill-challenge-commit';plain.id='skill-challenge-plain';actions.append(go,plain);modal.append(actions);
  document.body.append(modal);
  const started=performance.now(),previous=document.activeElement;let raf=0,done=false;
  active={modal,kind};
  function render(now){
   if(done)return;const pos=positionAt(now-started,p.period);arena.dataset.position=String(pos);arena.dataset.center=String(center);arena.dataset.half=String(p.half);
   if(isLock)pointer.setAttribute('transform','rotate('+(-100+200*pos)+' 150 130)');
   else pointer.style.left=(pos*100)+'%';
   raf=requestAnimationFrame(render);
  }
  function finish(use,precision){
   if(done)return;done=true;cancelAnimationFrame(raf);active=null;try{modal.close();}catch{}modal.remove();previous?.focus?.();
   if(use)commit(modifier(precision));else options.onCancel?.();
  }
  go.addEventListener('click',()=>finish(true,grade(positionAt(performance.now()-started,p.period),center,p.half)));
  plain.addEventListener('click',()=>finish(true,0));x.addEventListener('click',()=>finish(false,0));modal.addEventListener('cancel',e=>{e.preventDefault();finish(false,0);});
  modal.showModal();go.focus();raf=requestAnimationFrame(render);return true;
 }
 root.MareSkillChallenge={open,modifier,profile,grade,positionAt,active:()=>!!active};
})(window);
