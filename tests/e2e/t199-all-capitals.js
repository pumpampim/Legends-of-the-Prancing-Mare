const assert=require('node:assert/strict');
const {walkCity}=require('./map-walk');
const H=require('./lib');
const path=require('node:path');
(async()=>{
 await H.launch();
 try{
  for(const [width,height,touch] of [[1400,900,false],[390,844,true]]){
   const p=await H.openPage('index.html',{uid:'all-capitals-'+width,email:'city@x',displayName:'Игрок'},{viewport:{width,height},touch});
   await p.evaluate(()=>{dismissOnboarding();finishCreation();});
   const data=await p.evaluate(()=>{
    const maps=MareCityMaps;
    return {audit:maps.audit(),scenes:maps.scenes.length,cities:maps.cities.map(c=>{const s=maps.get(c.root),p=s.portals.find(p=>maps.get(p.toScene)?.interior);return {id:c.id,name:c.name,root:c.root,entry:s.points.find(p=>p.id===s.entry),portal:p,dest:maps.get(p.toScene).name,validWorld:!!window.HoldsMap?.SETTLE?.[c.hold]?.[c.name]};})};
   });
   assert.equal(data.cities.length,27);assert.equal(data.scenes,248);assert.deepEqual(data.audit,[]);
   assert.ok(data.cities.every(c=>c.validWorld));
   const arrival=await p.evaluate(()=>{
    const d={status:'active',partyPos:{name:'Порт Виндхельма',hold:'Истмарк (Виндхельм)'},sceneControl:{id:'test',rev:0,enabled:true,mode:'city',cityId:'windhelm',cityVersion:MareCityMaps.version},participants:{test:{name:'Тест',curHp:100,maxHp:100,speed:30}}};
    const view=MareCitySession.view(d,'test'),plan=MareCitySession.plan(d,'test',{action:'enter',id:'test',rev:0,cityId:'windhelm',positionRev:null});
    return {scene:view.sceneId,entered:plan.position.sceneId};
   });
   assert.deepEqual(arrival,{scene:'windhelm-docks',entered:'windhelm-docks'});
   const tap=l=>touch?l.tap():l.click();
   await tap(p.locator('#scene-entry'));const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
   const cities=width===1400?data.cities:data.cities.filter(c=>['riften','windhelm','winterhold'].includes(c.id));
   for(const c of cities){
    await f.locator('#scene-select').selectOption(c.root);
    await f.locator('[data-cell="'+c.entry.x+'_'+c.entry.y+'"].current').waitFor();
    assert.equal(await f.locator('#scene-title').textContent(),c.name);
    await walkCity(f,c.portal.x,c.portal.y,tap);
    await tap(f.locator('[data-portal="'+c.portal.id+'"]'));
    assert.equal(await f.locator('#scene-title').textContent(),c.dest);
    await tap(f.locator('[data-portal="exit"]'));
    assert.equal(await f.locator('#scene-title').textContent(),c.name);
    await tap(f.locator('#scene-fit'));
    const dims=await f.locator('.viewport').evaluate(v=>({w:v.clientWidth,h:v.clientHeight,sw:v.scrollWidth,sh:v.scrollHeight}));
    assert.ok(dims.sw<=dims.w+1&&dims.sh<=dims.h+1,c.name+' '+JSON.stringify(dims));
    if(width===1400)await p.screenshot({path:path.join(__dirname,'out','city-'+c.id+'.png')});
    console.log('PASS',width,c.name,c.dest);
   }
   await tap(p.locator('#scene-close'));assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),false);
   await p.close();
  }
  assert.deepEqual(H.issues,[]);
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
