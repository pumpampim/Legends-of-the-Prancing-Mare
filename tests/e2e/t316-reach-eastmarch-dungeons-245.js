const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),S=require('./setup'),rev=require('../../tools/art/reach-eastmarch-245.json');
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
   const structure=['auto-16e5uvu','auto-s05o1r','auto-1192s7r'].map(id=>{
     const m=D.byPreset(id),g=A.makeGrid(m).grid;
     const bs=MareMapProps.create(m).filter(p=>p.type.startsWith('bridge-')&&p.cells.length>=5);
     return {id,bridges:bs.map(p=>({type:p.type,cells:p.cells.length,struct:p.structure,walk:p.cells.every(c=>G.passable(g,c.x,c.y)),url:MareMapProps.structureUrl(p).startsWith('data:image/svg+xml')}))};
   });
   const shaft=D.byPreset('auto-s05o1r'),g=A.makeGrid(shaft).grid,hole=shaft.voids[0],voidLeak=[];
   for(let y=hole.y-hole.ry;y<=hole.y+hole.ry;y++)for(let x=hole.x-hole.rx;x<=hole.x+hole.rx;x++)if(((x-hole.x)/hole.rx)**2+((y-hole.y)/hole.ry)**2<=1.05&&G.passable(g,x,y))voidLeak.push([x,y]);
   const pure=D.byPreset('auto-1w7gms0'),submerged=pure.submergedProps.map(q=>({water:pure.rows[q.y][q.x]==='W',loot:MareMapProps.byCell(pure,q.x,q.y)?.type==='chest-closed'}));
   const mineLinks=[['left-hand-mine-city','left-hand'],['karthwasten-city','sanuarach'],['darkwater-city','goldenrock'],['kynesgrove-city','steamscorch']].map(([a,b])=>D.linked(a,b)?.presetId);
   const staticNpcs=['npc-78926246d5b6-karthwasten','npc-87526552c11f','npc-47b5f86c0276','npc-d4eb5092e5d2'].map(id=>{const n=MareNpcCatalog.get(id);return {scene:n.sceneId,pos:[n.x,n.y],valid:MareNpcSchedule.validPosition(n)};});
   const workers=['npc-47b5f86c0276','npc-abf83b0a0822','npc-1a7baa07adae','npc-dba7cbe05a29'].map(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),12*60,{});return {scene:n.sceneId,valid:MareNpcSchedule.validPosition(n)};});
   return{scheduleAudit:MareNpcSchedule.auditDestinations(),structure,voidLeak,submerged,mineLinks,staticNpcs,workers,maps,others:D.list.filter(n=>!ids.includes(n.presetId)).map(n=>pack(['auto-1ys9nee','auto-1jjheau','auto-1l6f1wx','auto-oulxpg','auto-1ct09wz','auto-hbf2le','auto-zz1ggi','auto-18hltvq','auto-1tkk2hg','auto-137w9l4','auto-1rafrpn','auto-1fdz2aq','auto-kdoran','auto-176gzkg','auto-priiml','auto-1z3swt','auto-1dauap6','auto-miynq2','auto-iobr05','auto-b5gpg9','auto-z1i62f','auto-1ol0hmr','auto-fncpfp','auto-1mhug6i','auto-tylmo6','auto-hcj1e7','auto-1fxcrxb','auto-1on62id','auto-138zctc','auto-hv3lz4','auto-kgr1x0','auto-m395yv','auto-1xqwffi','auto-1ghc423','auto-bxqz1q','auto-1uhvdix','auto-lgxz5n','auto-6fglwv','auto-vkmz77','auto-39dm1v','auto-17mn6v3','auto-rp39ng','auto-157tiak','auto-1v0susy','auto-jbi7lh','auto-coikof','auto-mkcq7g','auto-117mkto','local-riften-city-jail','local-shors-stone-city-redbelly','auto-17xgyvx','auto-bybvs3','auto-1wyl513','auto-1jmndyy','auto-17785y1','auto-oh9xrp','auto-d4lk4','auto-1qfv72i','auto-1dgb1p2','auto-1uoxkkz','auto-13vlh85','auto-54q3y8','auto-15bc1j','auto-pzdfm0','auto-wrfhnq','auto-1repa6i','auto-tlcrsa','auto-1i7kiro','auto-1qcefp8','auto-1hoz81t','auto-12x60g9','auto-ettpyc','auto-szlmt7','auto-zmap4n','auto-19f07v0','auto-gm0b8f','auto-uszyjr','auto-cqlrqz','auto-18snypt','auto-ncwerw','auto-sll8cq','auto-rpbifs','auto-gktjeu','auto-1tv9pv3','auto-d3low2','auto-9g42m3','auto-qkn6p9','auto-1x43zpq','local-falkreath-city-catacombs'].includes(n.presetId)?D.make(n.id,true):D.get(n.id))),audit:D.audit(),npcAudit:MareNpcCatalog.audit()};
  },ids);
  assert.equal(sha(data.others),rev.otherSha);assert.equal(data.others.length,313);assert.deepEqual(data.scheduleAudit,[]);assert.equal(sha(data.maps.map(x=>x.old)),rev.beforeSha);assert.deepEqual(data.audit,[]);assert.deepEqual(data.npcAudit,[]);
  for(const a of data.maps){assert.equal(sha(a.pack),rev.after.find(q=>q.id===a.pack[0]).sha);assert.ok(a.decoded&&a.compatible&&!a.oldWrong&&a.resolvedOld===a.oldRows&&!a.bad.length&&a.source.startsWith('https://primagames.com/'),a.pack[0]);}
  const [overlook,cradle,bleak,reachwater,pure,darkfall,cabin,crater,eyrie,fourskull,lover,left,sanuarach,kagrenzel,stony,ansilvund,mistwatch,amol,prison,golden,steam]=data.maps;
  const count=(d,c)=>(d.pack[1].join('').match(new RegExp(c,'g'))||[]).length;
  assert.ok(overlook.props.includes('tent')&&overlook.points.includes('slope')&&cradle.points.includes('base')&&bleak.points.includes('wrap'));
  assert.ok(reachwater.points.includes('spire')&&reachwater.points.includes('ivory')&&count(reachwater,'W')>100);
  assert.ok(count(pure,'W')>150&&data.submerged.length===2&&data.submerged.every(q=>q.water&&!q.loot));
  assert.ok(darkfall.points.includes('hidden')&&darkfall.points.includes('portal')&&darkfall.props.includes('statue')&&darkfall.props.includes('web'));
  assert.ok(cabin.props.includes('tanning')&&crater.props.includes('word-wall')&&eyrie.props.includes('dwemer-gear')&&fourskull.props.includes('ritual-altar')&&lover.props.includes('standing-stone'));
  assert.deepEqual([left,sanuarach,golden,steam].map(m=>m.pack[3].filter(p=>p.type==='ore-vein').length),[5,7,4,7]);
  assert.deepEqual(data.mineLinks,['local-karthwasten-city-left-hand','local-karthwasten-city-sanuarach','local-darkwater-city-goldenrock','local-kynesgrove-city-steamscorch']);
  assert.ok(data.staticNpcs.every(n=>n.valid));assert.deepEqual(data.staticNpcs.map(n=>n.pos),[[17,17],[16,17],[15,16],[15,17]]);
  assert.ok(data.workers.every(n=>n.valid));assert.deepEqual(data.workers.map(n=>n.scene),['dungeon-local-kynesgrove-city-steamscorch','dungeon-local-kynesgrove-city-steamscorch','dungeon-local-darkwater-city-goldenrock','dungeon-local-darkwater-city-goldenrock']);
  assert.deepEqual(data.voidLeak,[]);assert.ok(count(kagrenzel,'W')>150&&kagrenzel.points.includes('orb')&&kagrenzel.points.includes('shaft')&&stony.points.includes('upper'));
  assert.ok(data.structure.every(a=>a.bridges.length&&a.bridges.every(b=>b.walk&&b.url&&b.struct.treads>=3)));assert.equal(data.structure[1].bridges[0].type,'bridge-stone');
  assert.equal(ansilvund.pack[3].filter(q=>q.type==='puzzle-pillar').length,4);assert.ok(ansilvund.points.includes('rising')&&ansilvund.props.includes('enchanter')&&ansilvund.props.includes('alchemy'));
  assert.ok(['north','west','encounter'].every(p=>mistwatch.points.includes(p))&&amol.points.includes('breach')&&amol.props.includes('forge')&&amol.props.includes('enchanter')&&prison.points.includes('hatch')&&prison.props.includes('prison-cage'));
  // Actual GM canvas of all twenty-one maps, no extracted reference screenshots.
  await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
  for(const id of ids){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
   await S.until('clear '+id,()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
   await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
   await S.until('map '+id,()=>read().sceneControl?.templateId==='dungeon-'+id&&read().sceneControl.enabled);
   await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);await S.wait(700);
   const screenshot=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
   fs.writeFileSync(path.join(__dirname,'out','dungeon245-'+id+'.png'),Buffer.from(screenshot.split(',')[1],'base64'));
  }
  // Open the maritime cavern explicitly, rather than assuming it was last in the batch.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for harbor player',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-s05o1r';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  await S.until('harbor player scene',()=>read().sceneControl?.templateId==='dungeon-auto-s05o1r'&&read().sceneControl.enabled);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-dungeon-detail=true][href*="auto-s05o1r"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','dungeon245-player.png')});
  // A second real scene verifies that the authored art cannot expose unexplored cells.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for fog',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-16e5uvu';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('Darkfall fog enabled',()=>read().sceneControl?.templateId==='dungeon-auto-16e5uvu'&&read().sceneControl.fog);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('fog hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored?.length>0&&CloudSync.sceneSnapshot()?.fog?.radius===15);
  const known=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {size:v.grid.w,explored:v.fog.explored.length,all:v.grid.w*v.grid.h};});
  assert.ok(known.explored<known.all);
  // If the previous scene closed on switching, reopen the same frame.
  if(!(await p.locator('#scene-frame').isVisible()))await p.locator('#scene-entry').click();
  const fogFrame=p.frameLocator('#scene-frame');const art=fogFrame.locator('image[data-dungeon-detail=true][href*="auto-16e5uvu"]');await art.waitFor();
  const proof=await art.evaluate(el=>{const mask=document.getElementById('detail-known'),area=[...mask.querySelectorAll('rect')].reduce((a,r)=>a+Number(r.getAttribute('width'))*Number(r.getAttribute('height')),0);return {clip:el.getAttribute('clip-path'),area,width:Number(el.getAttribute('width'))};});
  assert.equal(proof.clip,'url(#detail-known)');assert.equal(proof.area/(proof.width/known.size)**2,known.explored);
  await p.screenshot({path:path.join(__dirname,'out','dungeon245-darkfall-fog.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS 21 individually sourced Reach/Eastmarch maps, old grids unchanged, 313 other maps exact, 21 GM canvases and player fog preview');
 }finally{await H.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
