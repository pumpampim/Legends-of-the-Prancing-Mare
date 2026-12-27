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
 const polar=(angle,r)=>{const a=angle*Math.PI/180;return [320+r*Math.sin(a),215-r*Math.cos(a)];};
 const arc=(a,b,r)=>{const [x,y]=polar(a,r),[xx,yy]=polar(b,r);return 'M '+x+' '+y+' A '+r+' '+r+' 0 '+(Math.abs(b-a)>180?1:0)+' 1 '+xx+' '+yy;};
 const svgEl=(tag,attrs)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
 let active=null;
 const el=(tag,cl,text)=>{const e=document.createElement(tag);if(cl)e.className=cl;if(text!=null)e.textContent=text;return e;};
 const signed=n=>(n>0?'+':n<0?'−':'')+Math.abs(n);
 const ranks=['Новичок','Ученик','Адепт','Эксперт'];
 const lockDC=[9,12,15,17];
 // Original vector artwork: wood grain, a forged iron escutcheon, bronze
 // cylinder, a real keyway silhouette, steel pick and leather-wrapped lever.
 // No game screenshots or borrowed textures. The only moving part is the
 // same timing pointer, now taking the shape of the tool in the lock.
 function lockArt(arena,center,half){
  const svg=svgEl('svg',{viewBox:'0 0 640 420',class:'skill-lock-dial','aria-hidden':'true'});
  svg.innerHTML=`
   <defs>
    <linearGradient id="slk-wood" x1="0" x2="1" y1="0" y2=".2"><stop stop-color="#131a19"/><stop offset=".24" stop-color="#393b32"/><stop offset=".49" stop-color="#292d27"/><stop offset=".73" stop-color="#4a4234"/><stop offset="1" stop-color="#141817"/></linearGradient>
    <linearGradient id="slk-rim" x1="0" x2=".8" y1="0" y2="1"><stop stop-color="#b5b6a5"/><stop offset=".18" stop-color="#666b61"/><stop offset=".44" stop-color="#313a35"/><stop offset=".62" stop-color="#181c1b"/><stop offset="1" stop-color="#5a5c50"/></linearGradient>
    <linearGradient id="slk-iron" x2=".75" y2="1"><stop stop-color="#646b5e"/><stop offset=".28" stop-color="#40473f"/><stop offset=".59" stop-color="#30372d"/><stop offset=".84" stop-color="#3d3d34"/><stop offset="1" stop-color="#222622"/></linearGradient>
    <radialGradient id="slk-ring" cx=".28" cy=".2" r=".85"><stop stop-color="#d2d3b9"/><stop offset=".26" stop-color="#9a9e8d"/><stop offset=".67" stop-color="#565d51"/><stop offset=".84" stop-color="#363d36"/><stop offset="1" stop-color="#171c19"/></radialGradient>
    <radialGradient id="slk-brass" cx=".32" cy=".18" r=".87"><stop stop-color="#dec79a"/><stop offset=".3" stop-color="#9c804e"/><stop offset=".71" stop-color="#796036"/><stop offset="1" stop-color="#413521"/></radialGradient>
    <linearGradient id="slk-shank" x1="0" x2="1" y1="0" y2=".7"><stop stop-color="#777b6e"/><stop offset=".24" stop-color="#e4dfc4"/><stop offset=".6" stop-color="#999b88"/><stop offset="1" stop-color="#454a40"/></linearGradient>
    <linearGradient id="slk-leather" x1="0" x2=".3" y1="0" y2="1"><stop stop-color="#a28d67"/><stop offset=".24" stop-color="#6b5841"/><stop offset=".67" stop-color="#362b20"/><stop offset="1" stop-color="#1c1b18"/></linearGradient>
    <radialGradient id="slk-light"><stop stop-color="#c5a070" stop-opacity=".12"/><stop offset=".65" stop-color="#101611" stop-opacity=".05"/><stop offset="1" stop-color="#050809" stop-opacity=".8"/></radialGradient>
    <filter id="slk-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="3" seed="12" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
    <filter id="slk-shadow" x="-25%" y="-25%" width="150%" height="160%"><feDropShadow dx="3" dy="6" stdDeviation="7" flood-color="#020404" flood-opacity=".82"/></filter>
    <clipPath id="slk-plateclip"><rect x="176" y="66" width="288" height="288" rx="8"/></clipPath>
    <clipPath id="slk-ringclip"><circle cx="320" cy="215" r="115"/></clipPath>
   </defs>
   <rect width="640" height="420" fill="url(#slk-wood)"/>
   <g stroke="#131a17" stroke-width="2" fill="none" opacity=".8">
    <path d="M75 0Q82 91 69 175T77 420M149 0Q140 140 151 270T142 420M492 0Q499 158 486 270T496 420M563 0Q552 144 565 260T555 420"/>
    <path d="M81 0V420M153 0V420M498 0V420M573 0V420" stroke="#9e8b65" stroke-opacity=".22"/>
   </g>
   <g fill="none" stroke="#aaa28a" stroke-width="1" stroke-opacity=".09">
    <path d="M24 0Q37 80 22 133T32 246T20 420M46 0Q41 110 52 161T38 310T46 420M103 0Q123 77 103 170T110 300T95 420M125 0Q119 90 132 190T119 420M522 0Q535 92 520 163T533 298T523 420M545 0Q540 75 550 190T545 420M595 0Q584 96 600 184T593 420M619 0Q608 105 621 225T614 420"/>
   </g>
   <rect width="640" height="420" fill="url(#slk-light)"/>
   <rect width="640" height="420" filter="url(#slk-grain)" opacity=".08" style="mix-blend-mode:screen"/>
   <g filter="url(#slk-shadow)">
    <rect x="173" y="63" width="294" height="294" rx="10" fill="#171c19" stroke="#0a0e0e" stroke-width="4"/>
    <rect x="176" y="66" width="288" height="288" rx="8" fill="url(#slk-rim)" stroke="#858978" stroke-width="1"/>
    <rect x="187" y="77" width="266" height="266" rx="6" fill="url(#slk-iron)" stroke="#0c1211" stroke-width="2"/>
    <g clip-path="url(#slk-plateclip)" style="mix-blend-mode:soft-light" opacity=".38"><rect x="176" y="66" width="288" height="288" filter="url(#slk-grain)"/></g>
    <rect x="194" y="84" width="252" height="252" rx="5" fill="none" stroke="#a1a48e" stroke-opacity=".35" stroke-width="1"/>
    <rect x="200" y="90" width="240" height="240" rx="3" fill="none" stroke="#111815" stroke-opacity=".8" stroke-width="2"/>
    <g fill="none" stroke="#8c917b" stroke-opacity=".55" stroke-width="1.7" stroke-linejoin="round">
     <path d="M214 92h24l-12 12 12 12h-24l12-12M426 92h-24l12 12-12 12h24l-12-12M214 328h24l-12-12 12-12h-24l12 12M426 328h-24l12-12-12-12h24l-12 12"/>
     <path d="M207 126l8 9-8 9 8 9-8 9 8 9-8 9M433 126l-8 9 8 9-8 9 8 9-8 9 8 9M207 244l8 9-8 9 8 9-8 9 8 9-8 9M433 244l-8 9 8 9-8 9 8 9-8 9 8 9"/>
    </g>
    <g fill="#282d26" stroke="#9e9e84" stroke-width="1.8">
     <circle cx="196" cy="86" r="9"/><circle cx="444" cy="86" r="9"/><circle cx="196" cy="334" r="9"/><circle cx="444" cy="334" r="9"/>
    </g>
    <g stroke="#a1a38b" stroke-width="1.7" stroke-linecap="round"><path d="M192 83l8 6M440 83l8 6M192 331l8 6M440 331l8 6"/></g>
    <circle cx="320" cy="215" r="117" fill="#0c1110" stroke="#111713" stroke-width="2"/>
    <circle cx="320" cy="215" r="113" fill="url(#slk-ring)" stroke="#b1b5a0" stroke-width="1.6"/>
    <circle cx="320" cy="215" r="105" fill="none" stroke="#1b231f" stroke-opacity=".42" stroke-width="1.3"/>
    <circle cx="320" cy="215" r="94" fill="none" stroke="#c3c6b0" stroke-opacity=".25" stroke-width="1.4"/>
    <g clip-path="url(#slk-ringclip)" opacity=".37" style="mix-blend-mode:soft-light"><rect x="205" y="100" width="230" height="230" filter="url(#slk-grain)"/></g>
    <circle cx="320" cy="215" r="76" fill="#24271f" stroke="#2b3226" stroke-width="3"/>
    <circle cx="320" cy="215" r="73" fill="url(#slk-brass)" stroke="#b09b69" stroke-width="1.4"/>
    <g fill="none" stroke="#d3b57e" stroke-opacity=".28"><circle cx="320" cy="215" r="67"/><circle cx="320" cy="215" r="62"/><circle cx="320" cy="215" r="58"/><circle cx="320" cy="215" r="50"/><circle cx="320" cy="215" r="43"/></g>
    <circle cx="320" cy="215" r="73" fill="none" stroke="#573e25" stroke-opacity=".65" stroke-width="4"/>
    <path d="M320 190a21 21 0 0 1 11 39l4 35-30 0 4-35a21 21 0 0 1 11-39z" fill="#06090a" stroke="#bcb9a0" stroke-width="3"/>
    <path d="M320 195a16 16 0 0 1 8 30l4 34h-24l4-34a16 16 0 0 1 8-30z" fill="#090d0d" stroke="#33382d" stroke-width="1"/>
   </g>
   <g class="skill-lock-tension" transform="rotate(-45 320 215)" filter="url(#slk-shadow)">
    <path d="M316 219l7-1 4 25 6 81-24 0 7-81z" fill="url(#slk-shank)" stroke="#4b5149" stroke-width="1"/>
    <path d="M309 318Q320 309 333 318l9 65q1 10-13 12h-18q-12-1-12-12z" fill="url(#slk-leather)" stroke="#171611" stroke-width="2"/>
    <g fill="none" stroke="#c2ab7b" stroke-opacity=".5" stroke-width="1.4"><path d="M306 330l30 1M304 344l34 1M302 357l38 1M301 370l40 1M303 383l36 1"/></g>
    <path d="M304 390h36" stroke="#887d63" stroke-width="2" opacity=".6"/>
   </g>
  `;
  // The gold target is still the exact same interval and sweet-spot as the
  // check's profile. Draw it as a subtle etched crescent above the keyhole.
  svg.append(svgEl('path',{d:arc(-100,100,163),class:'skill-track'}));
  for(let a=-100;a<=100;a+=10){
   const [x,y]=polar(a,a%20===0?153:157),[xx,yy]=polar(a,168);
   svg.append(svgEl('line',{x1:x,y1:y,x2:xx,y2:yy,class:a%20===0?'skill-dial-tick major':'skill-dial-tick'}));
  }
  const a=-100+200*(center-half),b=-100+200*(center+half),c=-100+200*(center-half*.42),d=-100+200*(center+half*.42);
  svg.append(svgEl('path',{d:arc(a,b,163),class:'skill-zone'}),svgEl('path',{d:arc(c,d,163),class:'skill-sweet'}));
  const pointer=svgEl('g',{class:'skill-pick'});
  pointer.innerHTML=`
    <path d="M316 212Q318 193 318 171L316 72Q316 64 322 62L326 60L329 65L323 69L324 173Q325 196 322 215Z" fill="url(#slk-shank)" stroke="#393e35" stroke-width="1.1"/>
    <path d="M318 171l-2-99Q316 65 323 62l-1 4" stroke="#e9ddbd" stroke-width="1.3" fill="none"/>
    <path d="M314 66L314 42Q314 34 319 34L323 34Q328 34 328 42L328 66Z" fill="url(#slk-leather)" stroke="#26231c" stroke-width="1.2"/>
    <path d="M315 43h12M315 48h12M315 53h12M315 58h12" stroke="#bbac88" stroke-opacity=".5" stroke-width="1"/>
    <path d="M308 52l12-8 12 8-12 8z" class="skill-marker"/>
  `;
  svg.append(pointer);arena.append(svg);return pointer;
 }
 function metric(label,value){
  const m=el('div','skill-metric');m.append(el('span','skill-metric-label',label),el('strong','skill-metric-value',String(value)));return m;
 }
 const itemArt={purse:'ui/pocket-purse.svg',trinket:'ui/gem.webp',valuable:'items/ring.webp',precious:'items/gem.webp',key:'items/key.webp',named:'items/sack.webp',weapon:'items/axe.webp',plant:'items/sack.webp',poison:'items/poison.webp'};
 function theftArt(arena,options,meta,center,half){
  const panel=el('div','skill-theft-panel'),item=el('div','skill-theft-item');
  const label=el('div','skill-theft-item-title','Выбранное действие'),row=el('div','skill-theft-item-row');
  const img=el('img','skill-theft-item-icon');img.src='img/'+(itemArt[meta.itemKind]||itemArt.purse);img.alt='';img.draggable=false;
  row.append(img,el('div','skill-theft-item-name',meta.item||'Предмет'));item.append(label,row,el('div','skill-theft-item-note','Добыча и результат определяются проверкой.'));
  const preview=el('div','skill-theft-preview');preview.setAttribute('aria-hidden','true');
  if(options.portrait&&/^img\/npcs\/npc-[a-z0-9-]+\.webp$/.test(options.portrait)){
   const portrait=el('img','skill-theft-portrait');portrait.src=options.portrait;portrait.alt='';portrait.draggable=false;preview.append(portrait);portrait.onerror=()=>portrait.remove();
  }
  const art=el('img','skill-theft-large-item');art.src=img.src;art.alt='';art.draggable=false;preview.append(art);
  panel.append(item,preview);arena.append(panel);
  const windowTitle=el('div','skill-theft-window-title');
  windowTitle.append(el('span','','Риск'),el('strong','','Безопасное окно'),el('span','','Риск'));arena.append(windowTitle);
  const track=el('div','skill-theft-track');track.setAttribute('aria-hidden','true');
  // Red tones mark the actual negative-precision intervals, not a random
  // visual danger zone. No risk probability is claimed.
  track.style.setProperty('--risk-left',clamp(center-half*1.5,0,1)*100+'%');
  track.style.setProperty('--risk-right',clamp(center+half*1.5,0,1)*100+'%');
  const zone=el('span','skill-window'),sweet=el('span','skill-window-sweet');
  zone.style.left=((center-half)*100)+'%';zone.style.width=(half*200)+'%';sweet.style.left=((center-half*.42)*100)+'%';sweet.style.width=(half*.84*100)+'%';
  const pointer=el('span','skill-theft-pointer');track.append(zone,sweet,pointer);arena.append(track);return pointer;
 }
 function readMeta(kind,options){
  const parts=String(options.label||'').split(' · '),isLock=kind==='lock',rank=Number(options.difficulty),difficulty=parts.find(x=>/^сложность\s+\d+$/i.test(x));
  const dc=options.dc??(difficulty?Number(difficulty.match(/\d+/)[0]):isLock?lockDC[rank]:null);
  if(isLock)return {target:options.target||parts.find(x=>!ranks.includes(x)&&!/^сложность /i.test(x))||'Запертый замок',rank:options.rank||ranks[rank]||parts.find(x=>ranks.includes(x))||'Замок',dc};
  return {target:options.target||parts[0]||'Цель',item:options.item||parts[1]||'Кошелёк',itemKind:options.itemKind||document.getElementById('theft-what')?.value||'purse',dc};
 }
 function open(kind,options={},commit){
  if(active||!['lock','theft'].includes(kind)||typeof commit!=='function')return false;
  const isLock=kind==='lock',p=profile(options.skill,options.dex,options.difficulty),center=.26+Math.random()*.48,meta=readMeta(kind,options);
  const modal=el('dialog','skill-challenge skill-'+kind+'-challenge');modal.id='skill-challenge';modal.setAttribute('aria-labelledby','skill-challenge-title');modal.setAttribute('aria-describedby','skill-challenge-help');
  const top=el('header','skill-challenge-header'),titles=el('div','skill-challenge-titles'),eyebrow=el('div','skill-challenge-eyebrow',isLock?'Замок · проверка ловкости':'Скрытность · проверка ловкости');
  const title=el('h2','',isLock?'Взлом замка':'Карманная кража');title.id='skill-challenge-title';titles.append(eyebrow,title);
  const x=el('button','skill-challenge-close','×');x.type='button';x.setAttribute('aria-label','Отменить мини-игру');top.append(titles,x);modal.append(top);
  const target=el('div','skill-challenge-target',meta.target);modal.append(target);
  const instructions=el('p','skill-challenge-help',isLock?'Дождись, когда отмычка окажется в золотой дуге, и поверни механизм.':'Выбери момент, когда указатель попадёт в безопасное окно.');instructions.id='skill-challenge-help';modal.append(instructions);
  const arena=el('div','skill-challenge-arena '+kind);
  const pointer=isLock?lockArt(arena,center,p.half):theftArt(arena,options,meta,center,p.half);
  const timing=el('div','skill-challenge-timing');timing.setAttribute('aria-hidden','true');
  const timingName=el('span','skill-challenge-timing-name','Точность'),timingValue=el('strong','skill-challenge-timing-value','−2'),timingState=el('span','skill-challenge-timing-state','Мимо окна');
  timing.append(timingName,timingValue,timingState);arena.append(timing);modal.append(arena);
  const metrics=el('div','skill-challenge-readout');
  if(isLock){
   metrics.append(metric('Уровень замка',meta.rank));
   const picks=options.picks??(typeof root.countInInventory==='function'?root.countInInventory('Отмычка'):null);
   if(picks!=null)metrics.append(metric('Отмычки',picks));
  }else if(Number.isInteger(options.witnesses)){
   metrics.append(metric('Свидетели рядом',options.witnesses));
  }
  if(meta.dc!=null)metrics.append(metric('Сложность',meta.dc));
  metrics.append(metric(isLock?'Взлом':'Карманные кражи',Math.round(Number(options.skill)||0)),metric('Ловкость',signed(Number(options.dex)||0)));modal.append(metrics);
  const note=el('p','skill-challenge-help skill-challenge-rules','Бросок к20 остаётся основой: золотое окно даёт до +2 к точности, промах — до −2. '+(isLock?'Провал может сломать отмычку.':'Поимка может повлечь последствия.'));modal.append(note);
  const actions=el('div','skill-challenge-actions'),go=el('button','btn-success',isLock?'Повернуть отмычку':'Попытаться'),plain=el('button','','Обычный бросок (±0)');go.type=plain.type='button';go.id='skill-challenge-commit';plain.id='skill-challenge-plain';actions.append(go,plain);modal.append(actions);
  const keyHelp=el('div','skill-challenge-key-help','Enter — выбранное действие · Esc — отмена');modal.append(keyHelp);
  document.body.append(modal);
  const started=performance.now(),previous=document.activeElement;let raf=0,done=false,lastGrade=null;
  active={modal,kind};
  function render(now){
   if(done)return;const pos=positionAt(now-started,p.period);arena.dataset.position=String(pos);arena.dataset.center=String(center);arena.dataset.half=String(p.half);
   if(isLock)pointer.setAttribute('transform','rotate('+(-100+200*pos)+' 320 215)');
   else pointer.style.left=(pos*100)+'%';
   const current=grade(pos,center,p.half);
   if(current!==lastGrade){
    arena.dataset.grade=String(current);timingValue.textContent=signed(current);timingState.textContent=current===2?'Точный момент':current===1?'В золотом окне':current===0?'Рядом с окном':current===-1?'Промах':'Мимо окна';lastGrade=current;
   }
   raf=requestAnimationFrame(render);
  }
  function finish(use,precision){
   if(done)return;done=true;cancelAnimationFrame(raf);active=null;try{modal.close();}catch{}modal.remove();previous?.focus?.();
   if(use)commit(modifier(precision));else options.onCancel?.();
  }
  // Judge the position actually shown, not a mathematically newer one that
  // has not yet been rendered (especially on a slow phone or a busy frame).
  go.addEventListener('click',()=>finish(true,lastGrade));
  plain.addEventListener('click',()=>finish(true,0));x.addEventListener('click',()=>finish(false,0));modal.addEventListener('cancel',e=>{e.preventDefault();finish(false,0);});
  modal.showModal();go.focus();render(started);return true;
 }
 root.MareSkillChallenge={open,modifier,profile,grade,positionAt,active:()=>!!active};
})(window);
