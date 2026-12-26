const A=require('node:assert/strict'),path=require('node:path'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'named-art',email:'named@x',displayName:'Герой'},{viewport:{width:1440,height:900}});
 const result=await p.evaluate(async()=>{
  finishCreation();updateAll();
  const M=MareItemVisual,source=[...allItems.filter(x=>x.unique||/Уникальн/.test(x.category)),...uniqueWeaponsData],keys=new Map();
  for(const x of source){const id=x.sourceCell&&x.type==='weapon'?x.sourceCell:x.name;if(!keys.has(id))keys.set(id,x);}
  const rows=[...keys.values()].map(x=>({name:x.name,cell:x.sourceCell,slot:x.slot,kind:M.weaponKind(x),variant:M.iconKey(x),url:itemArtUrl(x),data:x}));
  const gear=rows.filter(x=>!['melee','ranged'].includes(x.slot)),weapons=rows.filter(x=>['melee','ranged'].includes(x.slot));
  const relics=allItems.filter(x=>['Амулеты богов','Артефакты Азидала','Броня Мораг Тонг','Маски жрецов','Даэдрические артефакты'].includes(x.category));
  const relicArt=relics.map(x=>({name:x.name,v:M.iconKey(x)})).filter(x=>x.v);
  const icons=new Set([...rows.map(r=>r.url),...relics.map(x=>itemArtUrl(x))].filter(Boolean));
  const missing=[];await Promise.all([...icons].map(async src=>{const im=new Image();im.src=src;try{await im.decode()}catch{missing.push(src)}}));
  const host=document.createElement('div');host.id='named-gear-preview';host.style.cssText='position:fixed;inset:30px auto auto 30px;background:radial-gradient(#30382b,#141915);width:440px;height:680px;z-index:10000';document.body.append(host);
  const sets=['Брурида','Дозорного-дезертира','Туманной заставы','Печати Смерти','древнего вампира','инквизитора'];
  function project(row,id){return{id,name:row.name,armorType:row.data.armorType,material:M.material(row.data),variant:row.variant,visualKind:row.kind,held:true}}
  const failures=[];const used=new Set();let checked=0;
  for(const key of Object.keys(MareFullActorAnchors))for(const r of rows){
   let id=r.slot==='melee'?'meleeWeapon':r.slot==='ranged'?'rangedWeapon':r.slot;
   if(['ring','amulet'].includes(id))continue;
   const [raceId,gender]=key.split('-');const hero=MareSharedActor.sanitize({raceId,gender,equipment:[project(r,id)]});
   if(!hero.equipment.length){failures.push([key,r.name,'missing projection']);continue}
   MareFullActorVisual.build(host,hero);const nodes=[...host.querySelectorAll('svg image')];for(const e of nodes)used.add(e.getAttribute('href'));
   const art=MareActorVisual.layers(MareActorVisual.spec(hero));for(const e of art)used.add(e.href);
   if(!host.querySelector('[data-full-layer]'))failures.push([key,r.name,'no layer']);
   if(/^artifact-table-/.test(r.variant)&&!nodes.some(e=>e.getAttribute('href')?.includes(r.variant)))failures.push([key,r.name,'named weapon fallback']);
   if(/^named-/.test(r.variant)&&!nodes.some(e=>e.getAttribute('href')?.includes(r.variant.replace('-chest',''))))failures.push([key,r.name,'named armor fallback']);
   checked++;
  }
  await Promise.all([...used].map(async src=>{const im=new Image();im.src=src;try{await im.decode()}catch{missing.push(src)}}));
  window.namedPreview=(set,weapon,raceId='nord',gender='male')=>{
   const arm=rows.filter(r=>['helmet','chest','gloves','boots'].includes(r.slot)&&r.name.toLowerCase().includes(set.toLowerCase()));
   const wep=rows.find(r=>r.name===weapon);const hero=MareSharedActor.sanitize({raceId,gender,equipment:[...arm.map(r=>project(r,r.slot)),...(wep?[project(wep,wep.slot==='ranged'?'rangedWeapon':'meleeWeapon')]:[])]});
   MareFullActorVisual.build(host,hero);
   return{layers:[...host.querySelectorAll('[data-full-layer]')].map(e=>e.getAttribute('href')),map:MareActorVisual.layers(MareActorVisual.spec(hero)).map(e=>e.href)};
  };
  return{count:rows.length,namedWeapons:weapons.filter(r=>/^artifact-/.test(r.variant)).length,weapons:weapons.length,gear:gear.length,gearKeys:new Set(gear.map(r=>r.variant)).size,allWithArt:rows.every(r=>!!r.url),relicArt,checked,missing,failures,used:used.size};
 });
 A.equal(result.count,205,JSON.stringify(result));A.equal(result.namedWeapons,62);A.equal(result.weapons,78);A.equal(result.gear,127);A.equal(result.gearKeys,127);A(result.allWithArt);A.deepEqual(result.missing,[]);A.deepEqual(result.failures,[]);A.equal(result.checked,3500);
 for(const [set,w,race,gender] of [['Брурида','Старый меч Хайварра','nord','male'],['Печати смерти','Криогенное копье','argonian','female'],['Дозорного-дезертира','Рукавицы Мастера','orc','male'],['древнего вампира','Лук Анги','dunmer','female'],['Туманной заставы','Сестра','breton','female']]){
  const art=await p.evaluate(([s,w,r,g])=>namedPreview(s,w,r,g),[set,w,race,gender]);A(art.layers.some(x=>x?.includes('named-')),JSON.stringify(art));A(art.layers.some(x=>x?.includes('artifact-table-')),JSON.stringify(art));await p.locator('#named-gear-preview').screenshot({path:path.join(__dirname,'out','named-'+race+'-'+gender+'.png')});
 }
 A.deepEqual(H.issues,[]);console.log('PASS',result.count,'catalog entries;',result.namedWeapons,'unique weapon artworks;',result.gear,'unique armor and jewelry artwork;',result.checked,'body combinations;',result.used,'decoded worn files;',result.relicArt.length,'other relic artwork');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1});
