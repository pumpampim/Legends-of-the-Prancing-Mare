const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),S=require('./setup'),rev=require('../../tools/art/reach-224.json');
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
   const structure=['auto-1wjgvxa','auto-1isihms','auto-1gfgyxt','auto-y6gkkq'].map(id=>{
     const m=D.byPreset(id),g=A.makeGrid(m).grid;
     const bs=MareMapProps.create(m).filter(p=>p.type.startsWith('bridge-')&&p.cells.length>=10);
     return {id,bridges:bs.map(p=>({type:p.type,cells:p.cells.length,struct:p.structure,walk:p.cells.every(c=>G.passable(g,c.x,c.y)),url:MareMapProps.structureUrl(p).startsWith('data:image/svg+xml')}))};
   });
   const divided=D.byPreset('auto-1wjgvxa'),dg=A.makeGrid(divided).grid;
   // Every path through the central ravine must use the actual drawbridge.
   const closed={...dg,cells:{...dg.cells}};for(let y=1;y<divided.h-1;y++)for(let x=20;x<=29;x++)if(divided.rows[y][x]==='k')closed.cells[G.key(x,y)]='rock';
   const blocksCrossing=G.pathFeet(closed,divided.points.find(p=>p.id==='west'),divided.points.find(p=>p.id==='east'),null,dg.w*dg.h*5)===null;
   const tonal=D.byPreset('auto-y6gkkq'),room=tonal.artRooms.find(r=>r.id==='tonal');
   const resonators=tonal.featureProps.filter(p=>p.type==='dwemer-gear'&&Math.abs(p.x-room.x)<=room.rx&&Math.abs(p.y-room.y)<=room.ry).length;
   return{scheduleAudit:MareNpcSchedule.auditDestinations(),structure,blocksCrossing,resonators,maps,others:D.list.filter(n=>!ids.includes(n.presetId)).map(n=>pack(['auto-pj9wev','auto-1psdiid','auto-zs1m2c','auto-1gyigys','auto-1w7gms0','auto-16e5uvu','auto-n0vgmr','auto-1r5yajq','auto-1difbtv','auto-r5wq34','auto-rqevl7','local-karthwasten-city-left-hand','local-karthwasten-city-sanuarach','auto-s05o1r','auto-2myyya','auto-3ug4aa','auto-1192s7r','auto-1qcr7t8','auto-1djziy1','local-darkwater-city-goldenrock','local-kynesgrove-city-steamscorch','auto-1ys9nee','auto-1jjheau','auto-1l6f1wx','auto-oulxpg','auto-1ct09wz','auto-hbf2le','auto-zz1ggi','auto-18hltvq','auto-1tkk2hg','auto-137w9l4','auto-1rafrpn','auto-1fdz2aq','auto-kdoran','auto-176gzkg','auto-priiml','auto-1z3swt','auto-1dauap6','auto-miynq2','auto-iobr05','auto-b5gpg9','auto-z1i62f','auto-1ol0hmr','auto-fncpfp','auto-1mhug6i','auto-tylmo6','auto-hcj1e7','auto-1fxcrxb','auto-1on62id','auto-138zctc','auto-hv3lz4','auto-kgr1x0','auto-m395yv','auto-1xqwffi','auto-1ghc423','auto-bxqz1q','auto-1uhvdix','auto-lgxz5n','auto-6fglwv','auto-vkmz77','auto-39dm1v','auto-17mn6v3','auto-rp39ng','auto-157tiak','auto-1v0susy','auto-jbi7lh','auto-coikof','auto-mkcq7g','auto-117mkto','local-riften-city-jail','local-shors-stone-city-redbelly','auto-17xgyvx','auto-bybvs3','auto-1wyl513','auto-1jmndyy','auto-17785y1','auto-oh9xrp','auto-d4lk4','auto-1qfv72i','auto-1dgb1p2','auto-1uoxkkz','auto-13vlh85','auto-54q3y8','auto-15bc1j','auto-pzdfm0','auto-wrfhnq','auto-1repa6i','auto-tlcrsa','auto-1i7kiro','auto-1qcefp8','auto-1hoz81t','auto-12x60g9','auto-ettpyc','auto-szlmt7','auto-zmap4n','auto-19f07v0','auto-gm0b8f','auto-uszyjr','auto-cqlrqz','auto-18snypt','auto-ncwerw','auto-sll8cq','auto-rpbifs','auto-gktjeu','auto-1tv9pv3','auto-d3low2','auto-9g42m3','auto-qkn6p9','auto-1x43zpq','local-falkreath-city-catacombs'].includes(n.presetId)?D.make(n.id,true):D.get(n.id))),audit:D.audit(),npcAudit:MareNpcCatalog.audit()};
  },ids);
  assert.equal(sha(data.others),rev.otherSha);assert.equal(data.others.length,310);assert.deepEqual(data.scheduleAudit,[]);assert.equal(sha(data.maps.map(x=>x.old)),rev.beforeSha);assert.deepEqual(data.audit,[]);assert.deepEqual(data.npcAudit,[]);
  for(const a of data.maps){assert.equal(sha(a.pack),rev.after.find(q=>q.id===a.pack[0]).sha);assert.ok(a.decoded&&a.compatible&&!a.oldWrong&&a.resolvedOld===a.oldRows&&!a.bad.length&&a.source.startsWith('https://primagames.com/'),a.pack[0]);}
  const [karth,camp,druadach,broken,sungard,harmug,sundered,crone,rebel,soljund,eagle,bruca,blind,liar,reachcliff,gloom,crossing,peryite,hag,hagrock,deepwood,lost,ragnvald,ark]=data.maps;
  const count=(d,c)=>(d.pack[1].join('').match(new RegExp(c,'g'))||[]).length;
  assert.equal(karth.props.filter(x=>x==='puzzle-pillar').length,3);assert.ok(karth.points.includes('tiles')&&count(karth,'k')>5&&camp.points.includes('craft')&&camp.props.includes('tanning'));
  assert.ok(druadach.props.includes('prison-cage')&&broken.points.includes('cell')&&broken.points.includes('rampart')&&sungard.points.includes('sewer')&&sungard.points.includes('muster'));
  assert.equal(harmug.props.filter(x=>x==='lever').length,4);assert.ok(harmug.props.includes('alchemy')&&harmug.props.includes('enchanter'));
  assert.ok(data.blocksCrossing&&data.structure.every(a=>a.bridges.length&&a.bridges.every(b=>b.walk&&b.url&&b.struct.treads>=3)));assert.equal(data.structure[1].bridges[0].type,'bridge-stone');
  assert.ok(crone.props.includes('word-wall')&&rebel.points.includes('pedestal')&&soljund.points.includes('hole')&&soljund.props.includes('smelter')&&eagle.points.includes('upper'));
  assert.ok(bruca.props.includes('tanning')&&blind.points.includes('cell')&&blind.props.includes('prison-cage')&&liar.props.includes('bar')&&liar.props.filter(x=>x==='prison-cage').length>=2);
  assert.ok(reachcliff.points.includes('walkway')&&gloom.points.includes('hive')&&count(gloom,'W')>20&&count(crossing,'W')>300&&peryite.props.includes('alchemy'));
  assert.ok(hag.points.includes('secret')&&hag.props.includes('word-wall')&&hagrock.points.includes('aqueduct')&&deepwood.points.includes('vale')&&lost.props.includes('word-wall')&&ragnvald.points.includes('saerek')&&ragnvald.points.includes('torsten'));
  assert.equal(data.resonators,5);assert.equal(data.structure[3].bridges.length,2);assert.ok(ark.points.includes('tonal')&&ark.points.includes('zephyr')&&count(ark,'W')>50);
  // Actual GM canvas of all twenty-four maps, no extracted reference screenshots.
  await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
  for(const id of ids){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
   await S.until('clear '+id,()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
   await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
   await S.until('map '+id,()=>read().sceneControl?.templateId==='dungeon-'+id&&read().sceneControl.enabled);
   await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);await S.wait(700);
   const screenshot=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
   fs.writeFileSync(path.join(__dirname,'out','dungeon224-'+id+'.png'),Buffer.from(screenshot.split(',')[1],'base64'));
  }
  // Open the maritime cavern explicitly, rather than assuming it was last in the batch.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for harbor player',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-y6gkkq';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  await S.until('harbor player scene',()=>read().sceneControl?.templateId==='dungeon-auto-y6gkkq'&&read().sceneControl.enabled);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-dungeon-detail=true][href*="auto-y6gkkq"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','dungeon224-player.png')});
  // A second real scene verifies that the authored art cannot expose unexplored cells.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for fog',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-10dt3tx';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('Karthspire fog enabled',()=>read().sceneControl?.templateId==='dungeon-auto-10dt3tx'&&read().sceneControl.fog);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('fog hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored?.length>0&&CloudSync.sceneSnapshot()?.fog?.radius===15);
  const known=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {size:v.grid.w,explored:v.fog.explored.length,all:v.grid.w*v.grid.h};});
  assert.ok(known.explored<known.all);
  // If the previous scene closed on switching, reopen the same frame.
  if(!(await p.locator('#scene-frame').isVisible()))await p.locator('#scene-entry').click();
  const fogFrame=p.frameLocator('#scene-frame');const art=fogFrame.locator('image[data-dungeon-detail=true][href*="auto-10dt3tx"]');await art.waitFor();
  const proof=await art.evaluate(el=>{const mask=document.getElementById('detail-known'),area=[...mask.querySelectorAll('rect')].reduce((a,r)=>a+Number(r.getAttribute('width'))*Number(r.getAttribute('height')),0);return {clip:el.getAttribute('clip-path'),area,width:Number(el.getAttribute('width'))};});
  assert.equal(proof.clip,'url(#detail-known)');assert.equal(proof.area/(proof.width/known.size)**2,known.explored);
  await p.screenshot({path:path.join(__dirname,'out','dungeon224-karthspire-fog.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS 24 individually sourced Reach maps, old grids unchanged, 310 other maps exact, 24 GM canvases and player fog preview');
 }finally{await H.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
