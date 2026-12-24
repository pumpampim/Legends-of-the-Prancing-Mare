const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),S=require('./setup'),rev=require('../../tools/art/eastmarch-rift-265.json');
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
   const D2=D.byPreset('auto-18hltvq'),tree=D2.featureProps.find(p=>p.type==='gildergreen'),rootCells=D2.featureProps.filter(p=>p.type==='swamp-roots'),tg=A.makeGrid(D2).grid;
   const treeBlocked=tree.cells.every(c=>!G.passable(tg,c.x,c.y)),rootBlocked=rootCells.every(p=>p.cells.every(c=>!G.passable(tg,c.x,c.y)));
   const pond=D.byPreset('auto-priiml'),pondG=A.makeGrid(pond).grid,f=pond.shallowCauseway,sub=pond.subsurface;
   const traversable=(r)=>Array.from({length:r.h},(_,y)=>Array.from({length:r.w},(_,x)=>G.passable(pondG,r.x+x,r.y+y))).flat().every(Boolean);
   const branches=D.byPreset('auto-iobr05'),bg=A.makeGrid(branches).grid,hub=branches.points.find(p=>p.id==='hub');
   const bothBranches=['ruins','catacombs','return-ruins','return-cat'].every(id=>G.pathFeet(bg,hub,branches.points.find(p=>p.id===id),null,bg.w*bg.h*5)!==null);
   const lost=D.byPreset('auto-1tkk2hg'),lg=A.makeGrid(lost).grid,bridges=MareMapProps.create(lost).filter(p=>p.type.startsWith('bridge-')&&p.cells.length>=20).map(p=>({cells:p.cells.length,walk:p.cells.every(c=>G.passable(lg,c.x,c.y)),struct:p.structure,url:MareMapProps.structureUrl(p).startsWith('data:image/svg+xml')}));
   return{scheduleAudit:MareNpcSchedule.auditDestinations(),treeCells:tree.cells.length,rootCount:rootCells.length,treeBlocked,rootBlocked,pondCutaway:traversable(f)&&traversable(sub),bothBranches,bridges,maps,others:D.list.filter(n=>!ids.includes(n.presetId)).map(n=>pack(['auto-z1i62f','auto-1ol0hmr','auto-fncpfp','auto-1mhug6i','auto-tylmo6','auto-hcj1e7','auto-1fxcrxb','auto-1on62id','auto-138zctc','auto-hv3lz4','auto-kgr1x0','auto-m395yv','auto-1xqwffi','auto-1ghc423','auto-bxqz1q','auto-1uhvdix','auto-lgxz5n','auto-6fglwv','auto-vkmz77','auto-39dm1v','auto-17mn6v3','auto-rp39ng','auto-157tiak','auto-1v0susy','auto-jbi7lh','auto-coikof','auto-mkcq7g','auto-117mkto','local-riften-city-jail','local-shors-stone-city-redbelly','auto-17xgyvx','auto-bybvs3','auto-1wyl513','auto-1jmndyy','auto-17785y1','auto-oh9xrp','auto-d4lk4','auto-1qfv72i','auto-1dgb1p2','auto-1uoxkkz','auto-13vlh85','auto-54q3y8','auto-15bc1j','auto-pzdfm0','auto-wrfhnq','auto-1repa6i','auto-tlcrsa','auto-1i7kiro','auto-1qcefp8','auto-1hoz81t','auto-12x60g9','auto-ettpyc','auto-szlmt7','auto-zmap4n','auto-19f07v0','auto-gm0b8f','auto-uszyjr','auto-cqlrqz','auto-18snypt','auto-ncwerw','auto-sll8cq','auto-rpbifs','auto-gktjeu','auto-1tv9pv3','auto-d3low2','auto-9g42m3','auto-qkn6p9','auto-1x43zpq','local-falkreath-city-catacombs'].includes(n.presetId)?D.make(n.id,true):D.get(n.id))),audit:D.audit(),npcAudit:MareNpcCatalog.audit()};
  },ids);
  assert.equal(sha(data.others),rev.otherSha);assert.equal(data.others.length,314);assert.deepEqual(data.scheduleAudit,[]);assert.equal(sha(data.maps.map(x=>x.old)),rev.beforeSha);assert.deepEqual(data.audit,[]);assert.deepEqual(data.npcAudit,[]);
  for(const a of data.maps){assert.equal(sha(a.pack),rev.after.find(q=>q.id===a.pack[0]).sha);assert.ok(a.decoded&&a.compatible&&!a.oldWrong&&a.resolvedOld===a.oldRows&&!a.bad.length&&a.source.startsWith('https://primagames.com/'),a.pack[0]);}
  const [broken,steam,cradle,refuge,boethiah,crag,uttering,elder,lost,snap,atronach,traitor,river,witch,mara,bone,gallows,morv,angar,avan]=data.maps;
  const count=(d,c)=>(d.pack[1].join('').match(new RegExp(c,'g'))||[]).length;
  assert.ok(!broken.props.includes('campfire')&&steam.props.includes('cart')&&steam.points.includes('wagon')&&cradle.pack[3].filter(q=>q.type==='rocks'&&q.cells.length===9).length===2);
  assert.equal(refuge.pack[3].filter(q=>q.type==='grave-marker').length,3);assert.ok(boethiah.props.includes('shrine-boethiah')&&boethiah.props.includes('alchemy')&&boethiah.props.includes('enchanter'));
  assert.ok(crag.points.includes('book')&&crag.props.includes('alchemy')&&crag.props.includes('enchanter')&&uttering.points.includes('left')&&uttering.points.includes('right')&&uttering.props.includes('banner'));
  assert.equal(data.treeCells,25);assert.equal(data.rootCount,4);assert.ok(data.treeBlocked&&data.rootBlocked&&count(elder,'W')>100);
  assert.ok(lost.points.includes('falls')&&lost.points.includes('barracks')&&lost.props.includes('bar')&&lost.props.includes('prison-cage')&&data.bridges.length&&data.bridges.every(b=>b.walk&&b.url&&b.struct.treads>=3));
  assert.ok(snap.props.includes('prison-cage')&&snap.props.includes('alchemy')&&snap.props.includes('enchanter')&&atronach.props.includes('standing-stone'));
  assert.ok(traitor.points.includes('roof')&&river.props.includes('tanning')&&witch.props.includes('bedroll')&&mara.props.includes('rowboat-dungeon')&&mara.props.filter(p=>p==='prison-cage').length>=2&&count(mara,'W')>300&&data.pondCutaway);
  assert.ok(bone.props.includes('word-wall')&&gallows.pack[3].filter(q=>q.type==='tanning').length===5&&gallows.props.includes('prison-cage'));
  assert.ok(morv.props.includes('forge')&&morv.props.includes('workbench')&&morv.props.includes('tanning')&&morv.points.includes('torture'));
  assert.ok(data.bothBranches&&angar.props.includes('word-wall')&&angar.points.includes('hub')&&avan.points.includes('assembly')&&avan.points.includes('boiler')&&avan.props.includes('alchemy')&&avan.props.includes('dwemer-pipes'));
  // Actual GM canvas of all twenty maps, no extracted reference screenshots.
  await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
  for(const id of ids){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
   await S.until('clear '+id,()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
   await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
   await S.until('map '+id,()=>read().sceneControl?.templateId==='dungeon-'+id&&read().sceneControl.enabled);
   await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);await S.wait(700);
   const screenshot=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
   fs.writeFileSync(path.join(__dirname,'out','dungeon265-'+id+'.png'),Buffer.from(screenshot.split(',')[1],'base64'));
  }
  // Open the maritime cavern explicitly, rather than assuming it was last in the batch.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for harbor player',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-18hltvq';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  await S.until('harbor player scene',()=>read().sceneControl?.templateId==='dungeon-auto-18hltvq'&&read().sceneControl.enabled);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-dungeon-detail=true][href*="auto-18hltvq"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','dungeon265-player.png')});
  // A second real scene verifies that the authored art cannot expose unexplored cells.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for fog',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-1tkk2hg';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('Lost Knife fog enabled',()=>read().sceneControl?.templateId==='dungeon-auto-1tkk2hg'&&read().sceneControl.fog);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('fog hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored?.length>0&&CloudSync.sceneSnapshot()?.fog?.radius===15);
  const known=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {size:v.grid.w,explored:v.fog.explored.length,all:v.grid.w*v.grid.h};});
  assert.ok(known.explored<known.all);
  // If the previous scene closed on switching, reopen the same frame.
  if(!(await p.locator('#scene-frame').isVisible()))await p.locator('#scene-entry').click();
  const fogFrame=p.frameLocator('#scene-frame');const art=fogFrame.locator('image[data-dungeon-detail=true][href*="auto-1tkk2hg"]');await art.waitFor();
  const proof=await art.evaluate(el=>{const mask=document.getElementById('detail-known'),area=[...mask.querySelectorAll('rect')].reduce((a,r)=>a+Number(r.getAttribute('width'))*Number(r.getAttribute('height')),0);return {clip:el.getAttribute('clip-path'),area,width:Number(el.getAttribute('width'))};});
  assert.equal(proof.clip,'url(#detail-known)');assert.equal(proof.area/(proof.width/known.size)**2,known.explored);
  await p.screenshot({path:path.join(__dirname,'out','dungeon265-lost-knife-fog.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS 20 individually sourced Eastmarch/Rift maps, old grids unchanged, 314 other maps exact, 20 GM canvases and player fog preview');
 }finally{await H.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
