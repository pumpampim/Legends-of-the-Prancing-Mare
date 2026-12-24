const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),S=require('./setup'),rev=require('../../tools/art/whiterun-falkreath-haafingar-116.json');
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
   const mill=D.byPreset('auto-15fxh3x'),mg=A.makeGrid(mill).grid,spans=[];for(let y=20;y<=24;y++)for(let x=1;x<mill.w-1;x++)spans.push([x,y,mill.rows[y][x],G.passable(mg,x,y)]);
   const docks=['auto-1cnxvyi','auto-yfnkf7'].map(id=>{const s=D.byPreset(id),g=A.makeGrid(s).grid,ships=s.featureProps.filter(p=>/ship|rowboat/.test(p.type));return {id,ships:ships.map(p=>({type:p.type,n:p.cells.length,blocked:p.cells.every(c=>s.rows[c.y][c.x]==='Q'&&!G.passable(g,c.x,c.y)),waterside:p.cells.some(c=>[[1,0],[-1,0],[0,1],[0,-1]].some(([x,y])=>s.rows[c.y+y]?.[c.x+x]==='W'))})),water:s.rows.join('').match(/W/g)?.length||0,deck:s.rows.join('').match(/k/g)?.length||0}});
   const alpha=[];for(const type of ['wrecked-ship','standing-stone','moored-ship','rowboat-dungeon','sawmill-dungeon']){const img=new Image();img.src=MareMapProps.url(type);await img.decode();const cv=document.createElement('canvas');cv.width=img.naturalWidth;cv.height=img.naturalHeight;const ctx=cv.getContext('2d');ctx.drawImage(img,0,0);const rgba=ctx.getImageData(0,0,cv.width,cv.height).data;let empty=0,solid=0;for(let i=3;i<rgba.length;i+=4){if(rgba[i]===0)empty++;if(rgba[i]>220)solid++}alpha.push([type,empty,solid]);}
   const outdoor=ids.map(id=>D.byPreset(id)).filter(s=>s.outdoor).map(s=>[s.id,s.rows.join('').match(/g/g)?.length||0,s.featureProps.filter(p=>p.char==='p'&&p.cells.length===4).length]);
   return{maps,others:D.list.filter(n=>!ids.includes(n.presetId)).map(n=>pack(['auto-177pwta','auto-1fqoc4u','auto-tc2isn','auto-1hnsipw','auto-yrc03y','auto-9mvjd7','auto-15rmd37','auto-vahz3x','auto-1e34jyf','auto-1f62r37','auto-1lxainm','auto-1g35hob','auto-k2mbwe','auto-1qog8ye','auto-1x13ord','auto-1101lt8','auto-gduhfw','auto-udoyf8','auto-1iuglcq','auto-1vsjdzs','auto-gb0r1r','auto-mpoh1g','auto-ithr28','auto-ouylmu','auto-1nyv518','auto-18my29l','auto-76zbfl','auto-18f9j27','auto-ruzjtj','auto-q0h1ge','auto-j2wi5x','auto-1cknpl8','auto-3fyn57','auto-961itm','auto-1q2dfeh','local-solitude-city-catacombs','auto-aa5hv1','auto-15bn73g','auto-1pchlt3','auto-13156bd','auto-gbppl7','auto-1vlearo','auto-1cp93xb','auto-xnnkix','auto-boohb','auto-8h2hv1','auto-p4pmkl','auto-7u3z11','auto-2ldhqv','auto-sdtr4d','auto-1nu52sv','auto-lxma8r','auto-1p30y0a','auto-wg8onk','auto-pbh9tz','auto-nb33cd','auto-yjsad1','auto-13igsfw','auto-1pcwm1o','auto-1vlwrrd','local-dawnstar-city-quicksilver','local-dawnstar-city-iron-breaker','auto-3zk7s7','auto-yl1k3k','auto-17bmrnm','auto-1hnwp9g','auto-1cnhnk8','auto-r2ay5q','auto-59xttb','auto-c7bibt','auto-reoo28','auto-1tgcmi8','auto-4ek11j','auto-2p52js','auto-67tu7q','auto-iq1eag','auto-1yc1bp','auto-t0wmli','auto-onmoyx','auto-1qbjkzo','auto-1rfeieo','auto-str39w','auto-mb1swv','local-winterhold-college-midden','auto-10dt3tx','auto-5t9emq','auto-p0mqiq','auto-129744m','auto-d709dj','auto-1fqvb4d','auto-1wjgvxa','auto-ectgcr','auto-dd1iw','auto-1tv3h95','auto-tfenjq','auto-6k8fxf','auto-fh21mg','auto-r4tsin','auto-b6bjqj','auto-4zhm4e','auto-1isihms','auto-1g1i6ac','auto-390cjc','auto-q8dx0o','auto-3zn6qn','auto-1gfgyxt','auto-hzccfw','auto-y6gkkq','auto-pj9wev','auto-1psdiid','auto-zs1m2c','auto-1gyigys','auto-1w7gms0','auto-16e5uvu','auto-n0vgmr','auto-1r5yajq','auto-1difbtv','auto-r5wq34','auto-rqevl7','local-karthwasten-city-left-hand','local-karthwasten-city-sanuarach','auto-s05o1r','auto-2myyya','auto-3ug4aa','auto-1192s7r','auto-1qcr7t8','auto-1djziy1','local-darkwater-city-goldenrock','local-kynesgrove-city-steamscorch','auto-1ys9nee','auto-1jjheau','auto-1l6f1wx','auto-oulxpg','auto-1ct09wz','auto-hbf2le','auto-zz1ggi','auto-18hltvq','auto-1tkk2hg','auto-137w9l4','auto-1rafrpn','auto-1fdz2aq','auto-kdoran','auto-176gzkg','auto-priiml','auto-1z3swt','auto-1dauap6','auto-miynq2','auto-iobr05','auto-b5gpg9','auto-z1i62f','auto-1ol0hmr','auto-fncpfp','auto-1mhug6i','auto-tylmo6','auto-hcj1e7','auto-1fxcrxb','auto-1on62id','auto-138zctc','auto-hv3lz4','auto-kgr1x0','auto-m395yv','auto-1xqwffi','auto-1ghc423','auto-bxqz1q','auto-1uhvdix','auto-lgxz5n','auto-6fglwv','auto-vkmz77','auto-39dm1v','auto-17mn6v3','auto-rp39ng','auto-157tiak','auto-1v0susy','auto-jbi7lh','auto-coikof','auto-mkcq7g','auto-117mkto','local-riften-city-jail','local-shors-stone-city-redbelly','auto-17xgyvx','auto-bybvs3','auto-1wyl513','auto-1jmndyy','auto-17785y1','auto-oh9xrp','auto-d4lk4','auto-1qfv72i','auto-1dgb1p2','auto-1uoxkkz','auto-13vlh85','auto-54q3y8','auto-15bc1j','auto-pzdfm0','auto-wrfhnq','auto-1repa6i','auto-tlcrsa','auto-1i7kiro','auto-1qcefp8','auto-1hoz81t','auto-12x60g9','auto-ettpyc','auto-szlmt7','auto-zmap4n','auto-19f07v0','auto-gm0b8f','auto-uszyjr','auto-cqlrqz','auto-18snypt','auto-ncwerw','auto-sll8cq','auto-rpbifs','auto-gktjeu','auto-1tv9pv3','auto-d3low2','auto-9g42m3','auto-qkn6p9','auto-1x43zpq','local-falkreath-city-catacombs'].includes(n.presetId)?D.make(n.id,true):D.get(n.id))),audit:D.audit(),npcAudit:MareNpcCatalog.audit(),spans,docks,alpha,outdoor};
  },ids);
  assert.equal(sha(data.others),rev.otherSha);assert.equal(data.others.length,319);assert.equal(sha(data.maps.map(x=>x.old)),rev.beforeSha);assert.deepEqual(data.audit,[]);assert.deepEqual(data.npcAudit,[]);
  for(const a of data.maps){assert.equal(sha(a.pack),rev.after.find(q=>q.id===a.pack[0]).sha);assert.ok(a.decoded&&a.compatible&&!a.oldWrong&&a.resolvedOld===a.oldRows&&!a.bad.length&&a.source.startsWith('https://primagames.com/'));}
  const [bleak,guldun,monument,hamvir,ritual,green,dark,hunter,road,mill,oar,brine,raven,north,hragg]=data.maps;
  assert.ok(bleak.points.includes('pond')&&bleak.pack[1].join('').match(/W/g).length>=40&&bleak.props.includes('campfire'));
  assert.ok(guldun.points.includes('slope')&&guldun.props.includes('ore-vein')&&guldun.props.includes('chest-closed'));
  assert.ok(monument.props.includes('pillar-nord')&&monument.pack[3].filter(p=>p.type==='rocks').length===6);
  assert.ok(hamvir.props.includes('grave-marker')&&hamvir.props.includes('sarcophagus-closed'));
  assert.ok(ritual.props.includes('standing-stone')&&ritual.points.includes('steps'));
  assert.ok(green.props.includes('tanning')&&hunter.props.includes('tanning')&&road.props.includes('chest-closed')&&dark.points.includes('fall'));
  assert.ok(mill.props.includes('sawmill-dungeon')&&mill.props.includes('chopping-block')&&data.spans.every(([x,y,ch,pass])=>x===26||x===27?ch==='k'&&pass:ch==='W'&&!pass));
  assert.ok(data.docks[0].ships.length===3&&data.docks[0].ships.some(p=>p.type==='wrecked-ship')&&data.docks[0].water>=700&&data.docks[0].deck>=130);
  assert.ok(data.docks[1].ships.length===2&&data.docks[1].water>=200&&data.docks[1].deck>=40);assert.ok(brine.props.filter(x=>x==='lever').length===2&&brine.props.filter(x=>x==='prison-cage').length===2&&brine.props.includes('bookshelf'));
  assert.ok(data.docks.every(d=>d.ships.every(p=>p.blocked&&p.waterside)));
  assert.ok(data.alpha.every(([name,empty,solid])=>empty>100&&solid>100));
  assert.ok(raven.props.includes('prison-cage')&&raven.props.includes('lever')&&north.points.includes('interrogate')&&north.props.includes('prison-cage')&&hragg.points.includes('tower1')&&hragg.points.includes('tower2')&&hragg.props.includes('forge'));
  assert.equal(data.outdoor.length,9);assert.ok(data.outdoor.every(([id,grass,pines])=>grass>50&&pines>=3));
  // Actual GM canvas of all fifteen maps, no extracted reference screenshots.
  await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
  for(const id of ids){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
   await S.until('clear '+id,()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
   await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
   await S.until('map '+id,()=>read().sceneControl?.templateId==='dungeon-'+id&&read().sceneControl.enabled);
   await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);await S.wait(700);
   const screenshot=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
   fs.writeFileSync(path.join(__dirname,'out','dungeon116-'+id+'.png'),Buffer.from(screenshot.split(',')[1],'base64'));
  }
  // Open the maritime cavern explicitly, rather than assuming it was last in the batch.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for harbor player',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-1cnxvyi';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  await S.until('harbor player scene',()=>read().sceneControl?.templateId==='dungeon-auto-1cnxvyi'&&read().sceneControl.enabled);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-dungeon-detail=true][href*="auto-1cnxvyi"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','dungeon116-player.png')});
  // A second real scene verifies that the authored art cannot expose unexplored cells.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for fog',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-fu6udm';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('Darkshade fog enabled',()=>read().sceneControl?.templateId==='dungeon-auto-fu6udm'&&read().sceneControl.fog);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('fog hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored?.length>0&&CloudSync.sceneSnapshot()?.fog?.radius===15);
  const known=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {size:v.grid.w,explored:v.fog.explored.length,all:v.grid.w*v.grid.h};});
  assert.ok(known.explored<known.all);
  // If the previous scene closed on switching, reopen the same frame.
  if(!(await p.locator('#scene-frame').isVisible()))await p.locator('#scene-entry').click();
  const fogFrame=p.frameLocator('#scene-frame');const art=fogFrame.locator('image[data-dungeon-detail=true][href*="auto-fu6udm"]');await art.waitFor();
  const proof=await art.evaluate(el=>{const mask=document.getElementById('detail-known'),area=[...mask.querySelectorAll('rect')].reduce((a,r)=>a+Number(r.getAttribute('width'))*Number(r.getAttribute('height')),0);return {clip:el.getAttribute('clip-path'),area,width:Number(el.getAttribute('width'))};});
  assert.equal(proof.clip,'url(#detail-known)');assert.equal(proof.area/(proof.width/known.size)**2,known.explored);
  await p.screenshot({path:path.join(__dirname,'out','dungeon116-darkshade-fog.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS 15 individually sourced Whiterun, Falkreath and Haafingar maps, old grids unchanged, 319 other maps exact, 15 GM canvases and player fog preview');
 }finally{await H.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
