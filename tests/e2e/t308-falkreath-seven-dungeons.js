const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),S=require('./setup'),rev=require('../../tools/art/falkreath-dungeons-1019.json');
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
   const v=D.byPreset('auto-1c7v5kz'),vg=A.makeGrid(v).grid,spans=[];for(let y=28;y<=34;y++)for(let x=26;x<=42;x++)spans.push([x,y,v.rows[y][x],G.passable(vg,x,y)]);
   return{maps,others:D.list.filter(n=>!ids.includes(n.presetId)).map(n=>pack(['auto-12j7cwl','auto-vpos0m','auto-14g1ode','auto-z7t73p','auto-1puurjm','auto-1apripo','auto-tkluue','auto-12b9ec8','auto-1w72ia0','auto-1hg9dbd','auto-uawizl','auto-1m4dalw','auto-1x73rm','auto-x0yf9f','auto-1xh5nu1','auto-lks1kf','auto-a3pdi6','auto-7kgidi','auto-vnr1ok','auto-50a6u3','auto-pn2qrd','auto-fu6udm','auto-dqkim6','auto-1bzs2ab','auto-15fxh3x','auto-1cnxvyi','auto-yfnkf7','auto-1htwrwy','auto-18f7oxg','auto-15qctv4','auto-177pwta','auto-1fqoc4u','auto-tc2isn','auto-1hnsipw','auto-yrc03y','auto-9mvjd7','auto-15rmd37','auto-vahz3x','auto-1e34jyf','auto-1f62r37','auto-1lxainm','auto-1g35hob','auto-k2mbwe','auto-1qog8ye','auto-1x13ord','auto-1101lt8','auto-gduhfw','auto-udoyf8','auto-1iuglcq','auto-1vsjdzs','auto-gb0r1r','auto-mpoh1g','auto-ithr28','auto-ouylmu','auto-1nyv518','auto-18my29l','auto-76zbfl','auto-18f9j27','auto-ruzjtj','auto-q0h1ge','auto-j2wi5x','auto-1cknpl8','auto-3fyn57','auto-961itm','auto-1q2dfeh','local-solitude-city-catacombs','auto-aa5hv1','auto-15bn73g','auto-1pchlt3','auto-13156bd','auto-gbppl7','auto-1vlearo','auto-1cp93xb','auto-xnnkix','auto-boohb','auto-8h2hv1','auto-p4pmkl','auto-7u3z11','auto-2ldhqv','auto-sdtr4d','auto-1nu52sv','auto-lxma8r','auto-1p30y0a','auto-wg8onk','auto-pbh9tz','auto-nb33cd','auto-yjsad1','auto-13igsfw','auto-1pcwm1o','auto-1vlwrrd','local-dawnstar-city-quicksilver','local-dawnstar-city-iron-breaker','auto-3zk7s7','auto-yl1k3k','auto-17bmrnm','auto-1hnwp9g','auto-1cnhnk8','auto-r2ay5q','auto-59xttb','auto-c7bibt','auto-reoo28','auto-1tgcmi8','auto-4ek11j','auto-2p52js','auto-67tu7q','auto-iq1eag','auto-1yc1bp','auto-t0wmli','auto-onmoyx','auto-1qbjkzo','auto-1rfeieo','auto-str39w','auto-mb1swv','local-winterhold-college-midden','auto-10dt3tx','auto-5t9emq','auto-p0mqiq','auto-129744m','auto-d709dj','auto-1fqvb4d','auto-1wjgvxa','auto-ectgcr','auto-dd1iw','auto-1tv3h95','auto-tfenjq','auto-6k8fxf','auto-fh21mg','auto-r4tsin','auto-b6bjqj','auto-4zhm4e','auto-1isihms','auto-1g1i6ac','auto-390cjc','auto-q8dx0o','auto-3zn6qn','auto-1gfgyxt','auto-hzccfw','auto-y6gkkq','auto-pj9wev','auto-1psdiid','auto-zs1m2c','auto-1gyigys','auto-1w7gms0','auto-16e5uvu','auto-n0vgmr','auto-1r5yajq','auto-1difbtv','auto-r5wq34','auto-rqevl7','local-karthwasten-city-left-hand','local-karthwasten-city-sanuarach','auto-s05o1r','auto-2myyya','auto-3ug4aa','auto-1192s7r','auto-1qcr7t8','auto-1djziy1','local-darkwater-city-goldenrock','local-kynesgrove-city-steamscorch','auto-1ys9nee','auto-1jjheau','auto-1l6f1wx','auto-oulxpg','auto-1ct09wz','auto-hbf2le','auto-zz1ggi','auto-18hltvq','auto-1tkk2hg','auto-137w9l4','auto-1rafrpn','auto-1fdz2aq','auto-kdoran','auto-176gzkg','auto-priiml','auto-1z3swt','auto-1dauap6','auto-miynq2','auto-iobr05','auto-b5gpg9','auto-z1i62f','auto-1ol0hmr','auto-fncpfp','auto-1mhug6i','auto-tylmo6','auto-hcj1e7','auto-1fxcrxb','auto-1on62id','auto-138zctc','auto-hv3lz4','auto-kgr1x0','auto-m395yv','auto-1xqwffi','auto-1ghc423','auto-bxqz1q','auto-1uhvdix','auto-lgxz5n','auto-6fglwv','auto-vkmz77','auto-39dm1v','auto-17mn6v3','auto-rp39ng','auto-157tiak','auto-1v0susy','auto-jbi7lh','auto-coikof','auto-mkcq7g','auto-117mkto','local-riften-city-jail','local-shors-stone-city-redbelly','auto-17xgyvx','auto-bybvs3','auto-1wyl513','auto-1jmndyy','auto-17785y1','auto-oh9xrp','auto-d4lk4','auto-1qfv72i','auto-1dgb1p2','auto-1uoxkkz','auto-13vlh85','auto-54q3y8','auto-15bc1j','auto-pzdfm0','auto-wrfhnq','auto-1repa6i','auto-tlcrsa','auto-1i7kiro','auto-1qcefp8','auto-1hoz81t','auto-12x60g9','auto-ettpyc','auto-szlmt7','auto-zmap4n','auto-19f07v0','auto-gm0b8f','auto-uszyjr','auto-cqlrqz','auto-18snypt','auto-ncwerw','auto-sll8cq','auto-rpbifs','auto-gktjeu','auto-1tv9pv3','auto-d3low2','auto-9g42m3','auto-qkn6p9','auto-1x43zpq','local-falkreath-city-catacombs'].includes(n.presetId)?D.make(n.id,true):D.get(n.id))),audit:D.audit(),npcAudit:MareNpcCatalog.audit(),spans};
  },ids);
  assert.equal(sha(data.others),rev.otherSha);assert.equal(data.others.length,327);assert.equal(sha(data.maps.map(x=>x.old)),rev.beforeSha);assert.deepEqual(data.audit,[]);assert.deepEqual(data.npcAudit,[]);
  for(const a of data.maps){assert.equal(sha(a.pack),rev.after.find(q=>q.id===a.pack[0]).sha);assert.ok(a.decoded&&a.compatible&&!a.oldWrong&&a.resolvedOld===a.oldRows&&!a.bad.length&&a.source.startsWith('https://primagames.com/'));}
  const [twilight,bile,knife,ilinalta,cracked,blood,neugrad]=data.maps;
  assert.ok(twilight.points.includes('light')&&twilight.points.includes('offering')&&twilight.points.includes('blade')&&twilight.props.includes('alchemy'));
  assert.ok(bile.props.includes('forge')&&bile.props.includes('smelter')&&bile.props.includes('workbench')&&bile.props.filter(x=>x==='ore-vein').length>=6);
  assert.ok(knife.points.includes('grand')&&knife.points.includes('back')&&knife.props.filter(x=>x==='alchemy').length===2&&knife.props.includes('tanning'));
  assert.ok(ilinalta.points.includes('flood')&&ilinalta.points.includes('deluge')&&ilinalta.props.includes('alchemy')&&ilinalta.props.includes('enchanter'));assert.ok(ilinalta.pack[1].join('').match(/W/g).length>=100);
  assert.ok(cracked.points.includes('north')&&cracked.points.includes('front')&&cracked.points.includes('roof')&&cracked.props.filter(x=>x==='lever').length>=3);
  // The rope bridge is drawn in the authored plate over actual k cells; the water-only prop pass deliberately adds no stretched bridge sprite.
  assert.ok(blood.points.includes('bridge')&&blood.points.includes('pit')&&blood.props.includes('prison-cage')&&blood.props.includes('enchanter'));
  assert.ok(neugrad.points.includes('lake')&&neugrad.points.includes('prison')&&neugrad.props.includes('anvil')&&neugrad.props.includes('workbench'));assert.ok(neugrad.pack[1].join('').match(/W/g).length>=50);
  assert.ok(data.spans.every(([x,y,ch,pass])=>x===34||x===35?ch==='k'&&pass:ch==='c'&&!pass),'Only the actual rope deck may cross its gap');
  // Actual GM canvas of all seven maps, no extracted reference screenshots.
  await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
  for(const id of ids){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
   await S.until('clear '+id,()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
   await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
   await S.until('map '+id,()=>read().sceneControl?.templateId==='dungeon-'+id&&read().sceneControl.enabled);
   await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);await S.wait(700);
   const screenshot=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
   fs.writeFileSync(path.join(__dirname,'out','dungeon1019-'+id+'.png'),Buffer.from(screenshot.split(',')[1],'base64'));
  }
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-dungeon-detail=true][href*="auto-10119ud"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','dungeon1019-player.png')});
  // A second real scene verifies that the authored art cannot expose unexplored cells.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for fog',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-n016u';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('Twilight fog enabled',()=>read().sceneControl?.templateId==='dungeon-auto-n016u'&&read().sceneControl.fog);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('fog hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored?.length>0&&CloudSync.sceneSnapshot()?.fog?.radius===15);
  const known=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {size:v.grid.w,explored:v.fog.explored.length,all:v.grid.w*v.grid.h};});
  assert.ok(known.explored<known.all);
  // If the previous scene closed on switching, reopen the same frame.
  if(!(await p.locator('#scene-frame').isVisible()))await p.locator('#scene-entry').click();
  const fogFrame=p.frameLocator('#scene-frame');const art=fogFrame.locator('image[data-dungeon-detail=true][href*="auto-n016u"]');await art.waitFor();
  const proof=await art.evaluate(el=>{const mask=document.getElementById('detail-known'),area=[...mask.querySelectorAll('rect')].reduce((a,r)=>a+Number(r.getAttribute('width'))*Number(r.getAttribute('height')),0);return {clip:el.getAttribute('clip-path'),area,width:Number(el.getAttribute('width'))};});
  assert.equal(proof.clip,'url(#detail-known)');assert.equal(proof.area/(proof.width/known.size)**2,known.explored);
  await p.screenshot({path:path.join(__dirname,'out','dungeon1019-twilight-fog.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS seven individually sourced Falkreath maps, old grids unchanged, 327 other maps exact, seven GM canvases and player fog preview');
 }finally{await H.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
