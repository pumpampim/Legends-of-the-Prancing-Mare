const A=require('node:assert/strict'),P=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession({worldMode:'individual',screen:{viewport:{width:1482,height:768}}}),ref='sessions/'+code,dock=p.locator('#scene-sheet-dock'),list=p.locator('.workshop-ingredient-chooser');
 try{
  // Use real long ingredient names, all their real effects, and one partially
  // learned ingredient so a layout change cannot accidentally disclose knowledge.
  const seeded=await p.evaluate(()=>{
   finishCreation();const entries=Object.entries(window.alchemyIngredients).sort((a,b)=>(b[0].length+b[1].effects.join(' · ').length)-(a[0].length+a[1].effects.join(' · ').length)).slice(0,12);
   for(const [idx,[name,props]] of entries.entries()){addToInventory(name,name,12+idx,props.weight,'Ингредиенты для алхимии');knownIngredientProps[name]=props.effects.map((_,j)=>idx!==entries.length-1||j===0);}
   renderAlchIngredientSelects();updateAll();saveLocalStorage(true);window.stForceSave();
   return entries.map(([name,props],idx)=>({name,known:props.effects.filter((_,j)=>idx!==entries.length-1||j===0)}));
  });
  await gm.evaluate(async()=>{document.getElementById('gg-city-select').value='whiterun';await GmGrid.openCity();});
  const info=await p.evaluate(()=>{const scene=MareCityMaps.get('whiterun-arcadia'),g=MareCityMaps.grid(scene.id),station=MareStations.list(scene.id).find(s=>s.type==='alchemy');for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(GridCore.passable(g,x,y)&&MareStations.nearby(g,{x,y},station))return{station,pos:{sceneId:scene.id,mapVersion:MareCityMaps.sceneVersion(scene.id),x,y}};});A(info);
  await gm.evaluate(([ref,pos])=>firebase.firestore().doc(ref).update({'cityScenes.whiterun.positions.p1':{...pos,rev:1},clockMinute:720,timePeriod:'День'}),[ref,info.pos]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();await p.frameLocator('#scene-frame').locator('[data-station="'+info.station.id+'"]').click();await p.locator('#scene-sheet-dock[data-station-type=alchemy][data-workshop=station]').waitFor();await list.locator('button').first().waitFor();
  A.equal(await list.locator('button').count(),seeded.length);
  const fit=async(width,height,label)=>{
   await p.setViewportSize({width,height});
   await p.evaluate(()=>document.fonts.ready);
   const report=await list.evaluate(el=>{
    const rect=n=>{const r=n.getBoundingClientRect();return{top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height};};
    const buttons=[...el.querySelectorAll('button')],panels=[...document.querySelectorAll('#scene-sheet-dock,.workshop-nav,.workshop-list,.workshop-inspector')];
    return {visible:el.scrollHeight>el.clientHeight,overflow:el.scrollWidth-el.clientWidth,panels:panels.map(n=>({name:n.id||n.className,x:n.scrollWidth-n.clientWidth})),rows:buttons.map(b=>{const r=rect(b),parts=[...b.querySelectorAll('.workshop-ingredient-name,.workshop-ingredient-count,.workshop-ingredient-effects')];return{id:b.dataset.id,...r,parts:parts.map(n=>({className:n.className,text:n.textContent,...rect(n)}))};})};
   });
   A(report.visible,label+' should scroll vertically');A(report.overflow<=1,label+' ingredient list has horizontal scrolling');
   for(const panel of report.panels)A(panel.x<=1,label+' horizontal scroll in '+panel.name+' '+panel.x);
   for(let i=0;i<report.rows.length;i++){
    const row=report.rows[i],source=seeded.find(s=>s.name===row.id);A(source);A(row.height>=44);
    if(i>0)A(row.top>=report.rows[i-1].bottom-0.1,label+' rows overlap '+row.id);
    for(const part of row.parts){A(part.top>=row.top-0.1&&part.bottom<=row.bottom+0.1,label+' child exceeds vertical bounds '+row.id+' '+part.className);A(part.left>=row.left-0.1&&part.right<=row.right+0.1,label+' child exceeds horizontal bounds '+row.id+' '+part.className);}
    const name=row.parts.find(n=>n.className==='workshop-ingredient-name'),count=row.parts.find(n=>n.className==='workshop-ingredient-count'),effects=row.parts.find(n=>n.className==='workshop-ingredient-effects');
    A.equal(name.text,source.name);A.match(count.text,/^×\d+$/);A.equal(effects.text,source.known.join(' · '));A(effects.top>=Math.max(name.bottom,count.bottom),label+' title/quantity overlap effects');
   }
   const first=list.locator('button').first(),id=await first.getAttribute('data-id'),source=seeded.find(s=>s.name===id);await first.click();A.equal(await p.locator('#alch-ing-0').inputValue(),id);A.equal(await first.getAttribute('aria-pressed'),'true');A.equal(await p.locator('.workshop-detail').textContent(),source.known.join(' · '));
   const overflow=await dock.evaluate(e=>[e,...e.querySelectorAll('.workshop-nav,.workshop-list,.workshop-inspector,.workshop-ingredient-chooser')].map(n=>n.scrollWidth-n.clientWidth));A(overflow.every(x=>x<=1),label+' selected ingredient widened panel '+overflow);
   await list.evaluate(e=>{e.scrollTop=0;});
   await p.screenshot({path:P.join(__dirname,'out','alchemy-long-labels-'+label+'.png')});
   // Verify the live action buttons at the bottom of the inspector can
   // actually be reached by scrolling, without spending ingredients.
   for(const action of ['brewPotion()','queueBrew()']){const btn=p.locator('.workshop-inspector button[onclick="'+action+'"]');await btn.scrollIntoViewIfNeeded();await btn.click({trial:true});const b=await btn.boundingBox();A(b&&b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1,label+' inaccessible '+action);}
   if(label==='390x844')await p.screenshot({path:P.join(__dirname,'out','alchemy-long-labels-'+label+'-actions.png')});
   await first.click();A.equal(await p.locator('#alch-ing-0').inputValue(),'');
  };
  await fit(1482,768,'1482x768');await fit(390,844,'390x844');
  // Original filter still narrows by known effects only.
  const q=seeded[0].known[0];await p.locator('#alch-prop-filter').selectOption(q);await p.waitForFunction(q=>[...document.querySelectorAll('.workshop-ingredient')].every(b=>getKnownPropNames(b.dataset.id).includes(q)),q);
  await p.locator('#scene-sheet-dock-back').click();await dock.waitFor({state:'hidden'});A.equal(await p.locator('.workshop-ingredient-chooser').count(),0);
  A.deepEqual(H.issues,[]);console.log('PASS long known alchemy names and effects, nonoverlapping natural row heights, vertical-only lists, real ingredient toggle/filter, desktop and phone');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
