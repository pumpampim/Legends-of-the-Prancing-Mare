const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),S=require('./setup'),rev=require('../../tools/art/rift-295.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc;
 const ids=rev.ids;
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await gm.evaluate(async ids=>{
   const D=MareDungeonMaps,M=MareMapMaterials,G=GridCore,A=MareSceneData,pack=s=>[s.id,s.rows,s.points,s.featureProps,s.layoutRevision],maps=[];
   for(const id of ids){
    const s=D.get('dungeon-'+id),old=D.make(s.id,true),g=A.makeGrid(s).grid,oldGrid=A.makeGrid(old).grid,seen=G.reachable(g,s.points[0],null,g.w*g.h*5),bad=[];
    for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
    const im=new Image();im.src=M.artUrl(s.detailArt);await im.decode();
    maps.push({pack:pack(s),old:pack(old),newSize:[g.w,g.h],oldSize:[oldGrid.w,oldGrid.h],decoded:im.naturalWidth===g.w*32&&im.naturalHeight===g.h*32,
      compatible:M.detailCompatible(s,g),oldWrong:M.detailCompatible(s,oldGrid),resolvedOld:D.forGrid(s.id,oldGrid).rows.join('/'),oldRows:old.rows.join('/'),bad,
      props:MareMapProps.create(s).map(o=>o.type),points:s.points.map(q=>q.id),source:s.layoutSource});
   }
   const forge=D.byPreset('auto-157tiak'),fg=A.makeGrid(forge).grid,f=forge.featureProps.find(p=>p.type==='forge');
   const lava=forge.lavaPools.map(p=>({terrain:forge.rows[p.y][p.x],blocked:!G.passable(fg,p.x,p.y)}));
   const span=D.byPreset('auto-1uhvdix'),sg=A.makeGrid(span).grid,bridges=MareMapProps.create(span).filter(p=>p.type==='bridge-stone'&&p.cells.length>=10).map(p=>({cells:p.cells.length,walk:p.cells.every(c=>G.passable(sg,c.x,c.y)),url:MareMapProps.structureUrl(p).startsWith('data:image/svg+xml')}));
   const ore=['auto-fncpfp','auto-1mhug6i','local-shors-stone-city-redbelly'].map(id=>D.byPreset(id).featureProps.filter(q=>q.type==='ore-vein').length);
   return{scheduleAudit:MareNpcSchedule.auditDestinations(),lava,forgeCells:f.cells.length,forgeBlocked:f.cells.every(c=>!G.passable(fg,c.x,c.y)),bridges,ore,maps,others:D.list.filter(n=>!ids.includes(n.presetId)).map(n=>pack(['auto-17xgyvx','auto-bybvs3','auto-1wyl513','auto-1jmndyy','auto-17785y1','auto-oh9xrp','auto-d4lk4','auto-1qfv72i','auto-1dgb1p2','auto-1uoxkkz','auto-13vlh85','auto-54q3y8','auto-15bc1j','auto-pzdfm0','auto-wrfhnq','auto-1repa6i','auto-tlcrsa','auto-1i7kiro','auto-1qcefp8','auto-1hoz81t','auto-12x60g9','auto-ettpyc','auto-szlmt7','auto-zmap4n','auto-19f07v0','auto-gm0b8f','auto-uszyjr','auto-cqlrqz','auto-18snypt','auto-ncwerw','auto-sll8cq','auto-rpbifs','auto-gktjeu','auto-1tv9pv3','auto-d3low2','auto-9g42m3','auto-qkn6p9','auto-1x43zpq','local-falkreath-city-catacombs'].includes(n.presetId)?D.make(n.id,true):D.get(n.id))),audit:D.audit(),npcAudit:MareNpcCatalog.audit()};
  },ids);
  assert.equal(sha(data.others),rev.otherSha);assert.equal(data.others.length,304);assert.deepEqual(data.scheduleAudit,[]);assert.equal(sha(data.maps.map(x=>x.old)),rev.beforeSha);assert.deepEqual(data.audit,[]);assert.deepEqual(data.npcAudit,[]);
  for(const a of data.maps){assert.equal(sha(a.pack),rev.after.find(q=>q.id===a.pack[0]).sha);assert.ok(a.decoded&&a.compatible&&!a.oldWrong&&a.resolvedOld===a.oldRows&&!a.bad.length&&a.source.startsWith('https://primagames.com/'),a.pack[0]);}
  const pick=id=>data.maps.find(x=>x.pack[0]==='dungeon-'+id);
  const pts=(id,...names)=>names.every(name=>pick(id).points.includes(name));
  const count=(d,c)=>(d.pack[1].join('').match(new RegExp(c,'g'))||[]).length;
  assert.equal(data.maps.length,30);assert.deepEqual(data.ore,[3,3,3]);
  assert.ok(pts('auto-1ol0hmr','well','poison','refectory','claw','balcony')&&pick('auto-1ol0hmr').points.length===21);
  assert.ok(pts('auto-6fglwv','bar','brew','cell','coffin','grand','encounter')&&count(pick('auto-6fglwv'),'W')>20);
  assert.ok(pts('local-riften-city-jail','court','store','barracks','upper','lower','secret','ratway'));
  assert.ok(pts('auto-157tiak','lift','resonators','forge-entry','west-lava','east-lava')&&data.forgeCells===16&&data.forgeBlocked&&data.lava.every(x=>x.terrain==='W'&&x.blocked));
  assert.ok(data.bridges.length&&data.bridges.every(b=>b.walk&&b.url));
  // Actual GM canvas of all thirty maps, no extracted reference screenshots.
  await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
  for(const id of ids){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
   await S.until('clear '+id,()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
   await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
   await S.until('map '+id,()=>read().sceneControl?.templateId==='dungeon-'+id&&read().sceneControl.enabled);
   await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);await S.wait(700);
   const screenshot=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
   fs.writeFileSync(path.join(__dirname,'out','dungeon295-'+id+'.png'),Buffer.from(screenshot.split(',')[1],'base64'));
  }
  // Open the maritime cavern explicitly, rather than assuming it was last in the batch.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for harbor player',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-157tiak';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  await S.until('harbor player scene',()=>read().sceneControl?.templateId==='dungeon-auto-157tiak'&&read().sceneControl.enabled);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-dungeon-detail=true][href*="auto-157tiak"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','dungeon295-player.png')});
  // A second real scene verifies that the authored art cannot expose unexplored cells.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for fog',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-1ol0hmr';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('Forelhost fog enabled',()=>read().sceneControl?.templateId==='dungeon-auto-1ol0hmr'&&read().sceneControl.fog);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('fog hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored?.length>0&&CloudSync.sceneSnapshot()?.fog?.radius===15);
  const known=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {size:v.grid.w,explored:v.fog.explored.length,all:v.grid.w*v.grid.h};});
  assert.ok(known.explored<known.all);
  // If the previous scene closed on switching, reopen the same frame.
  if(!(await p.locator('#scene-frame').isVisible()))await p.locator('#scene-entry').click();
  const fogFrame=p.frameLocator('#scene-frame');const art=fogFrame.locator('image[data-dungeon-detail=true][href*="auto-1ol0hmr"]');await art.waitFor();
  const proof=await art.evaluate(el=>{const mask=document.getElementById('detail-known'),area=[...mask.querySelectorAll('rect')].reduce((a,r)=>a+Number(r.getAttribute('width'))*Number(r.getAttribute('height')),0);return {clip:el.getAttribute('clip-path'),area,width:Number(el.getAttribute('width'))};});
  assert.equal(proof.clip,'url(#detail-known)');assert.equal(proof.area/(proof.width/known.size)**2,known.explored);
  await p.screenshot({path:path.join(__dirname,'out','dungeon295-forelhost-fog.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS 30 individually sourced Rift maps, old grids unchanged, 304 other maps exact, 30 GM canvases and player fog preview');
 }finally{await H.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
