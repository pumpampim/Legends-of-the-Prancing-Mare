const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc;
 const ids=['auto-1pig8nj','auto-1khjjcz','auto-1axraqc','auto-kuly0s','auto-1i2hr0x','auto-ug3rw6'];
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await gm.evaluate(async ids=>{
   const D=MareDungeonMaps,M=MareMapMaterials,G=GridCore,A=MareSceneData,pack=s=>[s.id,s.rows,s.points,s.featureProps,s.layoutRevision];
   const maps=[];
   for(const id of ids){
    const s=D.get('dungeon-'+id),old=D.make(s.id,true),g=A.makeGrid(s).grid,oldGrid=A.makeGrid(old).grid;
    const seen=G.reachable(g,s.points[0],null,g.w*g.h*5),bad=[];
    for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
    const img=new Image();img.src=M.artUrl(s.detailArt);await img.decode();
    maps.push({old:pack(old),newSize:[g.w,g.h],oldSize:[oldGrid.w,oldGrid.h],decoded:img.naturalWidth===g.w*32&&img.naturalHeight===g.h*32,
      ambient:MareMapLighting.ambient(s,'Ночь').opacity,legacyAmbient:MareMapLighting.ambient(old,'День').opacity,compatible:M.detailCompatible(s,g),oldWrong:M.detailCompatible(s,oldGrid),resolvedOld:D.forGrid(s.id,oldGrid).rows.join('/'),oldRows:old.rows.join('/'),
      bad,points:s.points.map(p=>p.id),props:MareMapProps.create(s).map(o=>o.type),source:s.layoutSource});
   }
   const later=['auto-1cme3in','auto-merhd8','auto-u5wfz6','auto-1nwl2n7','auto-cic5k1','auto-1smefwc','auto-hqostp','auto-29xk9h','auto-14xx7mv','auto-1o7rx8f','auto-h2artz','auto-1oxr5um','auto-yh97te','auto-1leflpm','auto-26pmpy','auto-1u0qa8l','auto-18fbxl5','auto-3fxjvo','auto-1uvmr2v','auto-1y64a6m','auto-1yt8scc','auto-1m2l125','auto-e2e75k','auto-f9b0iv','auto-mja535','auto-1sz9wz8','auto-yjkv7a','local-raven-rock-city-morvayn-tomb','local-raven-rock-city-ulen-tomb','local-raven-rock-city-prison','local-whiterun-city-underforge','local-whiterun-city-dungeon','auto-c5g162','auto-9whrmd','auto-q3isp4','auto-129p8i','auto-avisp','auto-12tfql8','auto-1w5j85t','auto-1w6xym9','auto-brwd9w','auto-53i0z5','auto-1xif3qq','auto-n016u','auto-12yn4me','auto-1cb4ry9','auto-g3f3my','auto-2jrlfr','auto-1c7v5kz','auto-10119ud','auto-12j7cwl','auto-vpos0m','auto-14g1ode','auto-z7t73p','auto-1puurjm','auto-1apripo','auto-tkluue','auto-12b9ec8','auto-1w72ia0','auto-1hg9dbd','auto-uawizl','auto-1m4dalw','auto-1x73rm','auto-x0yf9f','auto-1xh5nu1','auto-lks1kf','auto-a3pdi6','auto-7kgidi','auto-vnr1ok','auto-50a6u3','auto-pn2qrd','auto-fu6udm','auto-dqkim6','auto-1bzs2ab','auto-15fxh3x','auto-1cnxvyi','auto-yfnkf7','auto-1htwrwy','auto-18f7oxg','auto-15qctv4','auto-177pwta','auto-1fqoc4u','auto-tc2isn','auto-1hnsipw','auto-yrc03y','auto-9mvjd7','auto-15rmd37','auto-vahz3x','auto-1e34jyf','auto-1f62r37','auto-1lxainm','auto-1g35hob','auto-k2mbwe','auto-1qog8ye','auto-1x13ord','auto-1101lt8','auto-gduhfw','auto-udoyf8','auto-1iuglcq','auto-1vsjdzs','auto-gb0r1r','auto-mpoh1g','auto-ithr28','auto-ouylmu','auto-1nyv518','auto-18my29l','auto-76zbfl','auto-18f9j27','auto-ruzjtj','auto-q0h1ge','auto-j2wi5x','auto-1cknpl8','auto-3fyn57','auto-961itm','auto-1q2dfeh','local-solitude-city-catacombs','auto-aa5hv1','auto-15bn73g','auto-1pchlt3','auto-13156bd','auto-gbppl7','auto-1vlearo','auto-1cp93xb','auto-xnnkix','auto-boohb','auto-8h2hv1','auto-p4pmkl','auto-7u3z11','auto-2ldhqv','auto-sdtr4d','auto-1nu52sv','auto-lxma8r','auto-1p30y0a','auto-wg8onk','auto-pbh9tz','auto-nb33cd','auto-yjsad1','auto-13igsfw','auto-1pcwm1o','auto-1vlwrrd','local-dawnstar-city-quicksilver','local-dawnstar-city-iron-breaker','auto-3zk7s7','auto-yl1k3k','auto-17bmrnm','auto-1hnwp9g','auto-1cnhnk8','auto-r2ay5q','auto-59xttb','auto-c7bibt','auto-reoo28','auto-1tgcmi8','auto-4ek11j','auto-2p52js','auto-67tu7q','auto-iq1eag','auto-1yc1bp','auto-t0wmli','auto-onmoyx','auto-1qbjkzo','auto-1rfeieo','auto-str39w','auto-mb1swv','local-winterhold-college-midden','auto-10dt3tx','auto-5t9emq','auto-p0mqiq','auto-129744m','auto-d709dj','auto-1fqvb4d','auto-1wjgvxa','auto-ectgcr','auto-dd1iw','auto-1tv3h95','auto-tfenjq','auto-6k8fxf','auto-fh21mg','auto-r4tsin','auto-b6bjqj','auto-4zhm4e','auto-1isihms','auto-1g1i6ac','auto-390cjc','auto-q8dx0o','auto-3zn6qn','auto-1gfgyxt','auto-hzccfw','auto-y6gkkq','auto-pj9wev','auto-1psdiid','auto-zs1m2c','auto-1gyigys','auto-1w7gms0','auto-16e5uvu','auto-n0vgmr','auto-1r5yajq','auto-1difbtv','auto-r5wq34','auto-rqevl7','local-karthwasten-city-left-hand','local-karthwasten-city-sanuarach','auto-s05o1r','auto-2myyya','auto-3ug4aa','auto-1192s7r','auto-1qcr7t8','auto-1djziy1','local-darkwater-city-goldenrock','local-kynesgrove-city-steamscorch','auto-1ys9nee','auto-1jjheau','auto-1l6f1wx','auto-oulxpg','auto-1ct09wz','auto-hbf2le','auto-zz1ggi','auto-18hltvq','auto-1tkk2hg','auto-137w9l4','auto-1rafrpn','auto-1fdz2aq','auto-kdoran','auto-176gzkg','auto-priiml','auto-1z3swt','auto-1dauap6','auto-miynq2','auto-iobr05','auto-b5gpg9','auto-z1i62f','auto-1ol0hmr','auto-fncpfp','auto-1mhug6i','auto-tylmo6','auto-hcj1e7','auto-1fxcrxb','auto-1on62id','auto-138zctc','auto-hv3lz4','auto-kgr1x0','auto-m395yv','auto-1xqwffi','auto-1ghc423','auto-bxqz1q','auto-1uhvdix','auto-lgxz5n','auto-6fglwv','auto-vkmz77','auto-39dm1v','auto-17mn6v3','auto-rp39ng','auto-157tiak','auto-1v0susy','auto-jbi7lh','auto-coikof','auto-mkcq7g','auto-117mkto','local-riften-city-jail','local-shors-stone-city-redbelly','auto-17xgyvx','auto-bybvs3','auto-1wyl513','auto-1jmndyy','auto-17785y1','auto-oh9xrp','auto-d4lk4','auto-1qfv72i','auto-1dgb1p2','auto-1uoxkkz','auto-13vlh85','auto-54q3y8','auto-15bc1j','auto-pzdfm0','auto-wrfhnq','auto-1repa6i','auto-tlcrsa','auto-1i7kiro','auto-1qcefp8','auto-1hoz81t','auto-12x60g9','auto-ettpyc','auto-szlmt7','auto-zmap4n','auto-19f07v0','auto-gm0b8f','auto-uszyjr','auto-cqlrqz','auto-18snypt','auto-ncwerw','auto-sll8cq','auto-rpbifs','auto-gktjeu','auto-1tv9pv3','auto-d3low2','auto-9g42m3','auto-qkn6p9','auto-1x43zpq','local-falkreath-city-catacombs'];
   return {maps,others:D.list.filter(n=>!ids.includes(n.presetId)).map(n=>pack(later.includes(n.presetId)?D.make(n.id,true):D.get(n.id)))};
  },ids);
  const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  assert.equal(sha(data.others),'927d3e7ec04e8d50d21c2ec965b4b03ba679cd3e605bee1406e1c54c3778a49c');
  assert.equal(sha(data.maps.map(m=>m.old)),'79d1ebee683c98abfe64bfb16ad12bce42337cc34538cb9b6cea8dbfbc6dba3a');
  assert.ok(data.maps.every(m=>m.decoded&&m.ambient<=.20&&m.legacyAmbient===.30&&m.compatible&&!m.oldWrong&&m.resolvedOld===m.oldRows&&!m.bad.length&&m.source.startsWith('https://primagames.com/')));
  assert.ok(data.maps[0].props.includes('alchemy')&&data.maps[0].props.includes('enchanter')&&data.maps[0].props.includes('statue'));
  assert.ok(data.maps[1].props.includes('bones')&&data.maps[1].props.includes('mushrooms-blue'));
  assert.ok(data.maps[2].props.includes('bar')&&data.maps[2].props.includes('prison-cage')&&data.maps[2].points.includes('betting'));
  assert.ok(data.maps[3].props.filter(x=>x==='birch').length>=5&&data.maps[3].props.includes('word-wall')&&data.maps[3].props.includes('grindstone'));
  assert.ok(data.maps[4].points.includes('south')&&data.maps[4].points.includes('north')&&data.maps[4].points.includes('gate'));
  assert.ok(data.maps[5].props.includes('forge')&&data.maps[5].points.includes('balcony')&&data.maps[5].points.includes('bridge'));
  await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
  for(const id of ids){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
   await S.until('clear '+id,()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
   await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
   await S.until('map '+id,()=>read().sceneControl?.templateId==='dungeon-'+id&&read().sceneControl.enabled);
   await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);await S.wait(800);
   const screenshot=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
   fs.writeFileSync(path.join(__dirname,'out','dungeon76-'+id+'.png'),Buffer.from(screenshot.split(',')[1],'base64'));
  }
  // Real player on last new map; no copy of an earlier concept image.
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');
  await f.locator('image[data-dungeon-detail=true][href*="auto-ug3rw6"]').waitFor();await f.locator('#scene-fit').click();
  await p.screenshot({path:path.join(__dirname,'out','dungeon76-player.png')});
  await f.locator('#scene-center').click();
  for(let i=0;i<5;i++)await f.locator('#scene-zoom-in').click();
  await f.locator('#scene-center').click();
  await S.until('camera reaches hero',()=>f.locator('#scene-token').evaluate(el=>{const a=el.getBoundingClientRect(),b=document.getElementById('scene-viewport').getBoundingClientRect();return a.width>0&&a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;}));
  await p.screenshot({path:path.join(__dirname,'out','dungeon76-player-close.png')});
  assert.deepEqual(H.issues,[]);
  console.log('PASS six source-adapted maps; all reachable cells, exact old grids, unchanged 328 other plans, six actual GM canvases and player rendering');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
