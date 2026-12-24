// Display only; sources use the actual grid/radius and permitted cells.
(function(){
 const colors={torch:{rgb:[255,180,77],strength:.46},candle:{rgb:[255,207,129],strength:.43},magic:{rgb:[112,196,255],strength:.59},manual:{rgb:[255,190,102],strength:.48},decorative:{rgb:[255,153,66],strength:.37},arcane:{rgb:[112,172,255],strength:.40},fungus:{rgb:[83,163,216],strength:.22}};
 const props={forge:'decorative',hearth:'decorative','cooking-pot':'decorative',smelter:'decorative',brazier:'decorative',campfire:'decorative',lantern:'decorative','dunmer-lantern':'decorative','shrine-azura':'candle','shrine-boethiah':'candle','shrine-mephala':'candle','ritual-altar':'candle','mushrooms-blue':'fungus',shrine:'candle',alchemy:'candle',enchanter:'arcane','telvanni-staff-table':'arcane','winterhold-focus':'arcane','winterhold-garden':'fungus'};
 function ambient(s,period){if(s?.dungeon&&s.surface!=='dirt'&&s.theme!=='wild'&&s.theme!=='ash'){
   // Authored terrain already contains shaded materials. Avoid a second
   // heavy universal wash, preserving legibility and local atmosphere.
   // This is a visual overlay only; visibility remains GridCore/fog.
   if(s.detailArt)return ({ice:{rgb:[11,25,48],opacity:.20},cave:{rgb:[12,23,26],opacity:.18},mine:{rgb:[26,20,16],opacity:.17},crypt:{rgb:[17,21,31],opacity:.18},dwemer:{rgb:[28,23,18],opacity:.14},fort:{rgb:[23,22,25],opacity:.15}})[s.theme]||{rgb:[9,17,29],opacity:.20};
   return {rgb:[9,17,29],opacity:.30};
  }if(s?.interior)return null;return ({'Ночь':{rgb:[13,25,57],opacity:.43},'Вечер':{rgb:[70,36,28],opacity:.18},'Утро':{rgb:[91,66,34],opacity:.10}})[period]||null;}
 function decorative(s){if(!s)return [];return window.MareMapProps.create(s).filter(p=>props[p.type]).map(p=>({x:p.x,y:p.y,radius:p.type==='hearth'?20:p.type==='mushrooms-blue'?5:15,kind:props[p.type],decorative:true}));}
 function sourceCells(grid,lamp,visible){return [...window.GridCore.visibleCells(grid,lamp,Number(lamp.radius)||0)].filter(k=>!visible||visible.has(k));}
 function runs(cells){const rows=new Map();for(const k of cells){const [x,y]=k.split('_').map(Number);if(!rows.has(y))rows.set(y,[]);rows.get(y).push(x);}const out=[];for(const [y,xs] of rows){xs.sort((a,b)=>a-b);let start=xs[0],end=start;for(let i=1;i<xs.length;i++)if(xs[i]===end+1)end++;else{out.push({x:start,y,w:end-start+1});start=end=xs[i];}out.push({x:start,y,w:end-start+1});}return out;}
 const featherCache=new Map();
 function feather(cells,cs){
   if(!cells.length)return null;const sig=cs+':'+cells.slice().sort().join(';');if(featherCache.has(sig))return featherCache.get(sig);
   const rr=runs(cells),x0=Math.min(...rr.map(r=>r.x)),y0=Math.min(...rr.map(r=>r.y)),x1=Math.max(...rr.map(r=>r.x+r.w)),y1=Math.max(...rr.map(r=>r.y+1));
   const cv=document.createElement('canvas'),source=document.createElement('canvas'),w=(x1-x0)*cs,h=(y1-y0)*cs;cv.width=source.width=w;cv.height=source.height=h;
   const sc=source.getContext('2d'),c=cv.getContext('2d');sc.fillStyle='white';for(const r of rr)sc.fillRect((r.x-x0)*cs,(r.y-y0)*cs,r.w*cs,cs);
   c.filter='blur('+Math.max(1,cs*.28)+'px)';c.drawImage(source,0,0);c.filter='none';c.globalCompositeOperation='destination-in';c.drawImage(source,0,0);
   const v={image:cv,x:x0*cs,y:y0*cs,w,h,url:cv.toDataURL()};featherCache.set(sig,v);if(featherCache.size>100)featherCache.delete(featherCache.keys().next().value);return v;
 }
 function paintFeather(c,cells,cs,cx,cy,r,color){const m=feather(cells,cs);if(!m)return;const cv=document.createElement('canvas');cv.width=m.w;cv.height=m.h;const ctx=cv.getContext('2d'),grad=ctx.createRadialGradient(cx-m.x,cy-m.y,0,cx-m.x,cy-m.y,r);for(const [offset,op] of [[0,color.strength],[.37,color.strength*.64],[.72,color.strength*.22],[1,0]])grad.addColorStop(offset,'rgba('+color.rgb.join(',')+','+op+')');ctx.fillStyle=grad;ctx.fillRect(0,0,m.w,m.h);ctx.globalCompositeOperation='destination-in';ctx.drawImage(m.image,0,0);c.drawImage(cv,m.x,m.y);}
 window.MareMapLighting={ambient,decorative,sourceCells,runs,feather,paintFeather,palette:k=>colors[k]||colors.manual};
})();
