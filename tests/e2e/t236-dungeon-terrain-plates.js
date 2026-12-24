const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession();
 try{
  const result=await gm.evaluate(async()=>{
    const problems=[],themes=new Set(),paths=new Set();
    for(const id of Object.keys(MareDungeonCanonicalProfiles)){
     const s=MareDungeonMaps.get('dungeon-'+id),g=MareSceneData.makeGrid(s).grid;
     themes.add(s.theme);paths.add(s.detailArt);
     try{
      const img=new Image();img.src=MareMapMaterials.artUrl(s.detailArt);await img.decode();
      if(img.naturalWidth!==s.w*32||img.naturalHeight!==s.h*32)problems.push(id+': dimensions');
      if(!MareMapMaterials.detailCompatible(s,g))problems.push(id+': compatible');
      const p=s.points[0],key=GridCore.key(p.x,p.y);
      if(MareMapMaterials.detailCompatible(s,{...g,cells:{...g.cells,[key]:'wall'}}))problems.push(id+': edited grid');
      if(!s.points.every(p=>GridCore.pathFeet(g,s.points[0],p,null,g.w*g.h*5)!==null))problems.push(id+': route');
      const props=MareMapProps.create(s);if(props.filter(p=>p.decor).length<10)problems.push(id+': scenery');
      if(!['auto-1gp7eri','auto-14nlua8'].includes(id)&&props.filter(p=>p.decor&&p.char==='.').some(p=>!GridCore.passable(g,p.x,p.y)))problems.push(id+': clutter collision');
     }catch(e){problems.push(id+': '+e.message);}
    }
    return {problems,themes:[...themes].sort(),paths:paths.size,audit:MareDungeonMaps.audit()};
  });
  assert.equal(result.paths,334);assert.deepEqual(result.themes,['cave','crypt','dwemer','fort','ice','mine']);assert.deepEqual(result.problems,[]);assert.deepEqual(result.audit,[]);
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-9qxxvd';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('mine opened',()=>H.store['sessions/'+code].doc.sceneControl?.templateId==='dungeon-auto-9qxxvd');
  await gm.evaluate(()=>GmGrid.autoPlace());
  await S.until('hero deployed',()=>H.store['sessions/'+code].doc.grid.tokens.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored?.length>0);
  const known=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {size:v.grid.w,explored:v.fog.explored.length,all:v.grid.w*v.grid.h};});
  assert.ok(known.explored<known.all);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-dungeon-detail=true]').waitFor();
  const proof=await f.locator('image[data-dungeon-detail=true]').evaluate(el=>{const mask=document.getElementById('detail-known'),area=[...mask.querySelectorAll('rect')].reduce((a,r)=>a+Number(r.getAttribute('width'))*Number(r.getAttribute('height')),0);return {clip:el.getAttribute('clip-path'),area,width:Number(el.getAttribute('width'))};});
  assert.equal(proof.clip,'url(#detail-known)');assert.equal(proof.area/(proof.width/known.size)**2,known.explored);
  await p.screenshot({path:require('node:path').join(__dirname,'out','mine49-player-fog.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS 334 distinct detailed terrain plates; decode, exact dimensions, editing fallback, routes, all dungeon audits');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
