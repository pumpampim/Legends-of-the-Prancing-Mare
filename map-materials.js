(function(){
 const root='img/scenes/materials/',revision='cc0-69';
 const artUrl=p=>p+'?v='+revision,url=k=>artUrl(root+k+'.webp');
 function material(theme,surface){return ({crypt:'crypt',cave:'cave',mine:'mine',dwemer:'dwemer',fort:'stone',ice:'ice',wild:'grass',ash:'ash',windhelm:'snow',winterhold:'snow',dawnstar:'snow',snow:'snow',markarth:'dwemer',falkreath:'grass',riften:'wood',morthal:'dirt'})[theme]||({wood:'wood',dirt:'dirt',snow:'snow',stone:'stone'})[surface]||'stone';}
 function floorMaterial(theme,surface){const base=material(theme,surface);return ['stone','crypt','cave','mine','dwemer','ice','ash','grass','dirt'].includes(base)?'mixed-'+base:base;}
 function floorForChar(theme,surface,ch){return ch==='g'?(theme==='ice'?'mixed-ice':theme==='ash'?'mixed-ash':'mixed-grass'):ch==='d'?'mixed-dirt':ch==='n'?'mixed-ice':ch==='k'||ch==='s'&&surface==='wood'?'wood':floorMaterial(theme,surface);}
 function period(k){return k.startsWith('mixed-')?[6,6]:k==='wood'?[4,2]:['grass','dirt','snow','ice','cave','rock','ash','tree','water'].includes(k)?[3,3]:[2,2];}
 const materialForTerrain={wall:'wall',rock:'rock',tree:'tree',water:'water',bush:'grass',door:'wood',openDoor:'wood',furniture:'wood'};
 const masks=new Map(),smooth=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);};
 function naturalMask(s,g,seen=null,kind='rock'){
  if(!s?.dungeon)return null;
  const G=window.GridCore,rows=[];
  for(let y=0;y<g.h;y++){let row='';for(let x=0;x<g.w;x++){const k=G.key(x,y),ch=s.rows[y]?.[x],t=g.cells[k],known=!seen||seen.has(k);row+=!known?'x':(kind==='water'?t==='water':ch==='c'&&t==='rock')?'r':!t&&G.passable(g,x,y)?'.':'x';}rows.push(row);}
  const sig=kind+':'+rows.join('/');if(!rows.some(r=>r.includes('r')))return null;if(masks.has(sig))return masks.get(sig);
  const d=12,w=g.w*d,h=g.h*d,rock=document.createElement('canvas'),shadow=document.createElement('canvas'),rim=document.createElement('canvas');rock.width=shadow.width=rim.width=w;rock.height=shadow.height=rim.height=h;
  const rc=rock.getContext('2d'),sc=shadow.getContext('2d'),ic=rim.getContext('2d'),r=rc.createImageData(w,h),sh=sc.createImageData(w,h),ri=ic.createImageData(w,h);
  const at=(x,y)=>rows[Math.max(0,Math.min(g.h-1,y))][Math.max(0,Math.min(g.w-1,x))]==='r'?1:0;
  for(let py=0;py<h;py++)for(let px=0;px<w;px++){
    const k=(py*w+px)*4,tx=Math.floor(px/d),ty=Math.floor(py/d);if(rows[ty][tx]==='x')continue;
    const X=(px+.5)/d,Y=(py+.5)/d,x=X-.5+.13*Math.sin(X*1.72+Y*2.39)+.045*Math.sin(X*7.7-Y*3.1),y=Y-.5+.13*Math.sin(Y*1.95-X*2.11)+.04*Math.sin(Y*7.1+X*3.7);
    const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,q=at(a,b)*(1-u)*(1-v)+at(a+1,b)*u*(1-v)+at(a,b+1)*(1-u)*v+at(a+1,b+1)*u*v;
    const alpha=smooth((q-.26)/.44),shade=smooth((q-.035)/.31)*(1-alpha)*.71,rimlight=smooth((q-.40)/.20)*(1-smooth((q-.77)/.19))*(.23+.13*Math.sin(X*3.1+Y*2.7));
    r.data[k]=r.data[k+1]=r.data[k+2]=255;r.data[k+3]=Math.round(255*alpha);sh.data[k]=7;sh.data[k+1]=12;sh.data[k+2]=13;sh.data[k+3]=Math.round(255*shade);ri.data[k]=kind==='water'?115:122;ri.data[k+1]=kind==='water'?152:122;ri.data[k+2]=kind==='water'?155:108;ri.data[k+3]=Math.round(255*rimlight);
  }
  rc.putImageData(r,0,0);sc.putImageData(sh,0,0);ic.putImageData(ri,0,0);
  const value={rock,shadow,rim,rockUrl:rock.toDataURL(),shadowUrl:shadow.toDataURL(),rimUrl:rim.toDataURL(),rows,kind};masks.set(sig,value);if(masks.size>6)masks.delete(masks.keys().next().value);return value;
 }
 const caveMask=(s,g,seen=null)=>naturalMask(s,g,seen,'rock'),waterMask=(s,g,seen=null)=>naturalMask(s,g,seen,'water');
 const baked=new Map();
 function paintNatural(c,s,g,cs,texture,kind){
  const mask=naturalMask(s,g,null,kind);if(!mask)return false;const w=g.w*cs,h=g.h*cs;let cached=baked.get(kind);
  if(!cached||cached.mask!==mask||cached.cs!==cs||cached.texture!==texture){
   const image=document.createElement('canvas');image.width=w;image.height=h;const ctx=image.getContext('2d');
   if(texture){const pat=ctx.createPattern(texture,'repeat'),[cols,rs]=period(kind==='water'?'water':'mixed-rock');if(pat?.setTransform)pat.setTransform(new DOMMatrix().scale(cols*cs/texture.naturalWidth,rs*cs/texture.naturalHeight));ctx.fillStyle=pat||'#505954';}
   else ctx.fillStyle=kind==='water'?'#34545f':'#505954';
   ctx.fillRect(0,0,w,h);if(kind==='rock'){ctx.fillStyle='rgba(10,17,20,.54)';ctx.fillRect(0,0,w,h);}
   ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask.rock,0,0,w,h);cached={mask,cs,texture,image};baked.set(kind,cached);
  }
  c.drawImage(mask.shadow,0,0,w,h);c.drawImage(cached.image,0,0);c.drawImage(mask.rim,0,0,w,h);return true;
 }
 const paintCave=(c,s,g,cs,texture)=>paintNatural(c,s,g,cs,texture,'rock'),paintWater=(c,s,g,cs,texture)=>paintNatural(c,s,g,cs,texture,'water');
 let fogCache=null;
 function fogEdge(g,known){
   if(!known?.size)return null;const G=window.GridCore,sig=g.w+'x'+g.h+':'+[...known].sort().join(';');if(fogCache?.sig===sig)return fogCache.url;
   const d=10,w=g.w*d,h=g.h*d,cv=document.createElement('canvas');cv.width=w;cv.height=h;const c=cv.getContext('2d'),img=c.createImageData(w,h),at=(x,y)=>known.has(G.key(x,y))?1:0;
   for(let py=0;py<h;py++)for(let px=0;px<w;px++){const k=(py*w+px)*4,tx=Math.floor(px/d),ty=Math.floor(py/d);if(!at(tx,ty))continue;if(at(tx-1,ty)&&at(tx+1,ty)&&at(tx,ty-1)&&at(tx,ty+1)&&at(tx-1,ty-1)&&at(tx+1,ty-1)&&at(tx-1,ty+1)&&at(tx+1,ty+1))continue;const X=(px+.5)/d-.5,Y=(py+.5)/d-.5,x=Math.floor(X),y=Math.floor(Y),u=X-x,v=Y-y,q=at(x,y)*(1-u)*(1-v)+at(x+1,y)*u*(1-v)+at(x,y+1)*(1-u)*v+at(x+1,y+1)*u*v;img.data[k]=11;img.data[k+1]=16;img.data[k+2]=15;img.data[k+3]=Math.round(255*(1-smooth((q-.5)/.4)));}
   c.putImageData(img,0,0);const url=cv.toDataURL();fogCache={sig,url};return url;
 }
 function detailCompatible(s,g,known=null){
   if(!s?.detailArt)return false;const base=window.MareSceneData.makeGrid(s).grid;if(base.w!==g.w||base.h!==g.h)return false;
   const keys=new Set([...Object.keys(g.cells||{}),...Object.keys(base.cells||{})]);
   for(const k of keys){if(known&&!known.has(k))continue;const a=base.cells[k],b=g.cells[k];if(a===b||['door','openDoor'].includes(a)&&['door','openDoor'].includes(b)||!a&&b==='container')continue;return false;}return true;
 }
 window.MareMapMaterials={detailCompatible,material,url,artUrl,materialForTerrain,floorMaterial,floorForChar,period,caveMask,waterMask,paintCave,paintWater,fogEdge};
})();
