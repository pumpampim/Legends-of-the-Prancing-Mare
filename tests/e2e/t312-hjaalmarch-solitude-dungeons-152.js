const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),S=require('./setup'),rev=require('../../tools/art/hjaalmarch-solitude-152.json');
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
   const ship=D.byPreset('auto-udoyf8'),sg=A.makeGrid(ship).grid;
   const boat=ship.featureProps.find(p=>p.type==='rowboat-dungeon');
   const shipProof={blocked:boat.cells.every(c=>ship.rows[c.y][c.x]==='Q'&&!G.passable(sg,c.x,c.y)),waterside:boat.cells.some(c=>[[1,0],[-1,0],[0,1],[0,-1]].some(([x,y])=>ship.rows[c.y+y]?.[c.x+x]==='W'))};
   const gorge=D.byPreset('auto-76zbfl'),gg=A.makeGrid(gorge).grid,spans=[];for(let x=1;x<gorge.w-1;x++){const near=Math.abs(x-30)<=2,dy=near?0:Math.round(3*Math.sin((x-30)*.12)),fat=near?0:Math.round(1.5*(1+Math.cos(x*.36)));for(let y=30+dy-fat;y<=34+dy+fat;y++)spans.push([x,y,gorge.rows[y][x],G.passable(gg,x,y)]);}
   const image=new Image();image.src=MareMapProps.url('bromjunaar-shrine');await image.decode();const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;let empty=0,solid=0;for(let i=3;i<rgba.length;i+=4){if(rgba[i]===0)empty++;if(rgba[i]>220)solid++;}
   return{linked:D.linked('solitude-city','catacombs')?.presetId,alpha:[empty,solid],maps,others:D.list.filter(n=>!ids.includes(n.presetId)).map(n=>pack(['auto-aa5hv1','auto-15bn73g','auto-1pchlt3','auto-13156bd','auto-gbppl7','auto-1vlearo','auto-1cp93xb','auto-xnnkix','auto-boohb','auto-8h2hv1','auto-p4pmkl','auto-7u3z11','auto-2ldhqv','auto-sdtr4d','auto-1nu52sv','auto-lxma8r','auto-1p30y0a','auto-wg8onk','auto-pbh9tz','auto-nb33cd','auto-yjsad1','auto-13igsfw','auto-1pcwm1o','auto-1vlwrrd','local-dawnstar-city-quicksilver','local-dawnstar-city-iron-breaker','auto-3zk7s7','auto-yl1k3k','auto-17bmrnm','auto-1hnwp9g','auto-1cnhnk8','auto-r2ay5q','auto-59xttb','auto-c7bibt','auto-reoo28','auto-1tgcmi8','auto-4ek11j','auto-2p52js','auto-67tu7q','auto-iq1eag','auto-1yc1bp','auto-t0wmli','auto-onmoyx','auto-1qbjkzo','auto-1rfeieo','auto-str39w','auto-mb1swv','local-winterhold-college-midden','auto-10dt3tx','auto-5t9emq','auto-p0mqiq','auto-129744m','auto-d709dj','auto-1fqvb4d','auto-1wjgvxa','auto-ectgcr','auto-dd1iw','auto-1tv3h95','auto-tfenjq','auto-6k8fxf','auto-fh21mg','auto-r4tsin','auto-b6bjqj','auto-4zhm4e','auto-1isihms','auto-1g1i6ac','auto-390cjc','auto-q8dx0o','auto-3zn6qn','auto-1gfgyxt','auto-hzccfw','auto-y6gkkq','auto-pj9wev','auto-1psdiid','auto-zs1m2c','auto-1gyigys','auto-1w7gms0','auto-16e5uvu','auto-n0vgmr','auto-1r5yajq','auto-1difbtv','auto-r5wq34','auto-rqevl7','local-karthwasten-city-left-hand','local-karthwasten-city-sanuarach','auto-s05o1r','auto-2myyya','auto-3ug4aa','auto-1192s7r','auto-1qcr7t8','auto-1djziy1','local-darkwater-city-goldenrock','local-kynesgrove-city-steamscorch','auto-1ys9nee','auto-1jjheau','auto-1l6f1wx','auto-oulxpg','auto-1ct09wz','auto-hbf2le','auto-zz1ggi','auto-18hltvq','auto-1tkk2hg','auto-137w9l4','auto-1rafrpn','auto-1fdz2aq','auto-kdoran','auto-176gzkg','auto-priiml','auto-1z3swt','auto-1dauap6','auto-miynq2','auto-iobr05','auto-b5gpg9','auto-z1i62f','auto-1ol0hmr','auto-fncpfp','auto-1mhug6i','auto-tylmo6','auto-hcj1e7','auto-1fxcrxb','auto-1on62id','auto-138zctc','auto-hv3lz4','auto-kgr1x0','auto-m395yv','auto-1xqwffi','auto-1ghc423','auto-bxqz1q','auto-1uhvdix','auto-lgxz5n','auto-6fglwv','auto-vkmz77','auto-39dm1v','auto-17mn6v3','auto-rp39ng','auto-157tiak','auto-1v0susy','auto-jbi7lh','auto-coikof','auto-mkcq7g','auto-117mkto','local-riften-city-jail','local-shors-stone-city-redbelly','auto-17xgyvx','auto-bybvs3','auto-1wyl513','auto-1jmndyy','auto-17785y1','auto-oh9xrp','auto-d4lk4','auto-1qfv72i','auto-1dgb1p2','auto-1uoxkkz','auto-13vlh85','auto-54q3y8','auto-15bc1j','auto-pzdfm0','auto-wrfhnq','auto-1repa6i','auto-tlcrsa','auto-1i7kiro','auto-1qcefp8','auto-1hoz81t','auto-12x60g9','auto-ettpyc','auto-szlmt7','auto-zmap4n','auto-19f07v0','auto-gm0b8f','auto-uszyjr','auto-cqlrqz','auto-18snypt','auto-ncwerw','auto-sll8cq','auto-rpbifs','auto-gktjeu','auto-1tv9pv3','auto-d3low2','auto-9g42m3','auto-qkn6p9','auto-1x43zpq','local-falkreath-city-catacombs'].includes(n.presetId)?D.make(n.id,true):D.get(n.id))),audit:D.audit(),npcAudit:MareNpcCatalog.audit(),shipProof,spans};
  },ids);
  assert.equal(sha(data.others),rev.otherSha);assert.equal(data.others.length,313);assert.ok(data.alpha.every(n=>n>100));assert.equal(sha(data.maps.map(x=>x.old)),rev.beforeSha);assert.deepEqual(data.audit,[]);assert.deepEqual(data.npcAudit,[]);
  for(const a of data.maps){assert.equal(sha(a.pack),rev.after.find(q=>q.id===a.pack[0]).sha);assert.ok(a.decoded&&a.compatible&&!a.oldWrong&&a.resolvedOld===a.oldRows&&!a.bad.length&&a.source.startsWith('https://primagames.com/'));}
  const [sky,elder,ice,lab,dead,folg,meeko,crab,snow,apprentice,lord,gorge,lift,giants,valk,kjen,mov,oro,chill,brood,catacombs]=data.maps;
  const count=(d,c)=>(d.pack[1].join('').match(new RegExp(c,'g'))||[]).length;
  assert.ok(sky.props.includes('word-wall')&&sky.props.includes('ritual-altar')&&elder.props.includes('word-wall'));
  assert.ok(ice.points.includes('deck')&&ice.points.includes('encounter')&&count(ice,'W')>400&&count(ice,'k')>100&&data.shipProof.blocked&&data.shipProof.waterside);
  assert.equal(lab.points.length,21);assert.ok(['dome','maze','valkygg','dragon','chasm','thoroughfare','wisp','tribune','encounter'].every(n=>lab.points.includes(n))&&lab.props.includes('bromjunaar-shrine')&&lab.pack[3].find(p=>p.type==='bromjunaar-shrine').cells.length>=15&&lab.props.includes('enchanter')&&lab.props.includes('alchemy')&&lab.props.includes('word-wall')&&count(lab,'W')>100);
  assert.ok(dead.points.includes('claw')&&dead.points.includes('bard')&&dead.points.includes('treasury')&&dead.props.includes('word-wall')&&dead.props.includes('enchanter'));
  assert.ok(folg.props.filter(x=>x==='lever').length>=4&&folg.points.includes('glyphs')&&folg.points.includes('mirror')&&folg.props.includes('word-wall'));
  assert.ok(meeko.props.includes('bedroll')&&crab.props.includes('table-round')&&count(crab,'W')>100);
  assert.ok(snow.points.includes('prison')&&snow.points.includes('library')&&snow.props.includes('alchemy')&&snow.props.includes('prison-cage')&&snow.props.includes('enchanter'));
  assert.ok(apprentice.props.includes('standing-stone')&&count(apprentice,'W')>200&&lord.props.includes('standing-stone'));
  assert.ok(data.spans.every(([x,y,ch,pass])=>x===30||x===31?ch==='k'&&pass:ch==='W'&&!pass)&&gorge.props.includes('tanning')&&gorge.points.includes('chief'));
  assert.ok(lift.props.includes('dwemer-gear')&&lift.props.includes('lever')&&giants.props.includes('campfire')&&giants.points.includes('cove'));
  assert.ok(valk.points.includes('exit')&&valk.props.includes('prison-cage')&&valk.props.includes('alchemy')&&kjen.props.includes('grave-marker'));
  assert.ok(mov.props.includes('alchemy')&&mov.points.includes('bedrooms')&&oro.points.includes('treasure')&&oro.props.includes('chest-closed'));
  assert.ok(chill.points.includes('pen')&&chill.props.includes('prison-cage')&&chill.props.includes('throne')&&count(chill,'W')>20&&brood.points.includes('fall')&&brood.props.includes('ore-vein')&&count(brood,'W')>30);
  assert.equal(data.linked,'local-solitude-city-catacombs');assert.ok(catacombs.points.includes('cellar')&&catacombs.props.includes('sarcophagus-closed')&&catacombs.source.endsWith('hold-capital-solitude'));
  // Actual GM canvas of all twenty-one maps, no extracted reference screenshots.
  await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
  for(const id of ids){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
   await S.until('clear '+id,()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
   await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
   await S.until('map '+id,()=>read().sceneControl?.templateId==='dungeon-'+id&&read().sceneControl.enabled);
   await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);await S.wait(700);
   const screenshot=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
   fs.writeFileSync(path.join(__dirname,'out','dungeon152-'+id+'.png'),Buffer.from(screenshot.split(',')[1],'base64'));
  }
  // Open the maritime cavern explicitly, rather than assuming it was last in the batch.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for harbor player',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-1iuglcq';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  await S.until('harbor player scene',()=>read().sceneControl?.templateId==='dungeon-auto-1iuglcq'&&read().sceneControl.enabled);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-dungeon-detail=true][href*="auto-1iuglcq"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','dungeon152-player.png')});
  // A second real scene verifies that the authored art cannot expose unexplored cells.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for fog',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-961itm';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('Chillwind fog enabled',()=>read().sceneControl?.templateId==='dungeon-auto-961itm'&&read().sceneControl.fog);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('fog hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored?.length>0&&CloudSync.sceneSnapshot()?.fog?.radius===15);
  const known=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {size:v.grid.w,explored:v.fog.explored.length,all:v.grid.w*v.grid.h};});
  assert.ok(known.explored<known.all);
  // If the previous scene closed on switching, reopen the same frame.
  if(!(await p.locator('#scene-frame').isVisible()))await p.locator('#scene-entry').click();
  const fogFrame=p.frameLocator('#scene-frame');const art=fogFrame.locator('image[data-dungeon-detail=true][href*="auto-961itm"]');await art.waitFor();
  const proof=await art.evaluate(el=>{const mask=document.getElementById('detail-known'),area=[...mask.querySelectorAll('rect')].reduce((a,r)=>a+Number(r.getAttribute('width'))*Number(r.getAttribute('height')),0);return {clip:el.getAttribute('clip-path'),area,width:Number(el.getAttribute('width'))};});
  assert.equal(proof.clip,'url(#detail-known)');assert.equal(proof.area/(proof.width/known.size)**2,known.explored);
  await p.screenshot({path:path.join(__dirname,'out','dungeon152-chillwind-fog.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS 21 individually sourced Hjaalmarch and Solitude maps, old grids unchanged, 313 other maps exact, 21 GM canvases and player fog preview');
 }finally{await H.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
