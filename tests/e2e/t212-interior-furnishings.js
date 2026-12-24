const assert=require('node:assert/strict');
const H=require('./lib');const {walkCity}=require('./map-walk');const path=require('node:path');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'interior27',email:'interior@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});
 await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const a=await f.locator('body').evaluate(async()=>{
  const M=MareCityMaps,P=MareMapProps,G=GridCore,scenes=M.scenes.filter(s=>s.interior),profiles=scenes.filter(s=>(s.geometryRevision||0)>=3),bad=[];
  for(const s of profiles){
   const g=M.grid(s.id),entry=s.points.find(p=>p.id==='entry'),props=P.create(s);
   if(s.layoutSkipped.length)bad.push(s.id+': overlap');
   for(let y=1;y<s.h-1;y++)for(let x=1;x<s.w-1;x++)if(G.passable(g,x,y)&&G.pathFeet(g,entry,{x,y},null,g.w*g.h*5)===null)bad.push(s.id+': inaccessible '+x+','+y);
   for(const prop of s.featureProps)if(!props.some(v=>v.type===prop.type&&v.x===prop.x&&v.y===prop.y&&v.cells.length===prop.cells.length))bad.push(s.id+': missing '+prop.type);
  }
  const n=t=>P.create(M.get(t)).map(o=>o.type),inn=n('whiterun-bannered-mare'),lab=n('whiterun-arcadia'),forge=n('whiterun-warmaidens');
  const assets='hearth bar table-round table-long bench chair bed-single bookshelf barrel-stack rug alchemy-counter alchemy forge anvil grindstone workbench weapon-rack armor-stand merchant-shelf pantry-table timber-pillars bed-double chest candle'.split(' ');
  for(const k of assets){const im=new Image();im.src='img/scenes/objects/interior/'+k+'.webp';await im.decode();if(im.naturalWidth<1||im.naturalHeight<1)bad.push(k);}
  return {count:scenes.length,profiles:profiles.length,bad,inn,lab,forge,rev:M.sceneVersion('whiterun-bannered-mare'),root:M.sceneVersion('whiterun-city'),audit:M.audit()};
 });
 assert.equal(a.count,214);assert.equal(a.profiles,120);assert.deepEqual(a.bad,[]);assert.deepEqual(a.audit,[]);
 assert.equal(a.rev,3);assert.equal(a.root,2);
 const migration=await p.evaluate(()=>{const M=MareCityMaps;  const old={status:'active',partyPos:{name:'Вайтран',hold:'Вайтран'},sceneControl:{id:'migration',rev:0,enabled:true,mode:'city',cityId:'whiterun',cityVersion:M.version},participants:{p:{name:'Игрок',curHp:100,maxHp:100,speed:30}},cityScenes:{whiterun:{positions:{p:{sceneId:'whiterun-bannered-mare',mapVersion:1,x:11,y:14,rev:4}}}}};
return MareCitySession.view(old,'p').canEnter});assert.equal(migration,true);
 for(const type of ['bar','hearth','table-long','table-round','bench','chair','bed-single','cooking-pot','pillar-nord','stairs-wood'])assert.ok(a.inn.includes(type),type);
 for(const type of ['counter','bookshelf','alchemy'])assert.ok(a.lab.includes(type),type);
 for(const type of ['forge','anvil','workbench','grindstone','tanning'])assert.ok(a.forge.includes(type),type);
 for(const [scene,door,name] of [['whiterun-city','bannered-mare','Гарцующая кобыла'],['whiterun-city','arcadia','Котелок Аркадии'],['whiterun-city','warmaidens','Дом воительницы'],['solitude-city','winking-skeever','Таверна Смеющаяся крыса'],['riften-city','bee-barb','Таверна (Пчела и Жало)']]){
  await f.locator('#scene-select').selectOption(scene);
  const target=await f.locator('body').evaluate((_,[s,d])=>MareCityMaps.get(s).portals.find(x=>x.id==='door-'+d),[scene,door]);
  await walkCity(f,target.x,target.y);
  await f.locator('[data-portal="door-'+door+'"]').click();assert.equal(await f.locator('#scene-title').textContent(),name);
  await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('#scene-fit').click();
  await p.screenshot({path:path.join(__dirname,'out','interior27-'+door+'.png')});
  await f.locator('[data-portal="exit"]').click();
 }
 await p.close();assert.deepEqual(H.issues,[]);
 console.log('PASS 120 furnished interior plans, all walkable cells connected, 24 alpha assets decode, 214 interior scenes, version migration, five real player door routes');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
