const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),S=require('./setup'),rev=require('../../tools/art/final-334.json');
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
   const cat=D.byPreset('local-falkreath-city-catacombs'),cg=A.makeGrid(cat).grid,entry=cat.artRooms[0],opening=cat.breaches[0],firstRoom=cat.featureProps.filter(p=>Math.abs(p.x-entry.x)<=entry.rx&&Math.abs(p.y-entry.y)<=entry.ry);
   const otherRooms=cat.artRooms.slice(1).map(r=>({name:r.name,tags:r.tags,inside:cat.featureProps.filter(p=>((p.x-r.x)/r.rx)**2+((p.y-r.y)/r.ry)**2<=1).map(p=>p.type)}));
   const pairs=[['auto-rpbifs','auto-1tv9pv3'],['auto-d3low2','auto-9g42m3'],['auto-1x43zpq','auto-qkn6p9']].map(([n,s])=>{
    const a=D.byPreset(n),b=D.byPreset(s),flip=(p)=>[a.w-1-p.x,a.h-1-p.y],k=p=>JSON.stringify([p.type,p.char,[...p.cells.map(c=>[c.x,c.y])].sort()]);
    const ap=MareMapProps.create(a).map(p=>JSON.stringify([p.type,p.char,p.cells.map(flip).sort()])).sort(),bp=MareMapProps.create(b).map(k).sort();
    const exit=a.points.find(p=>p.id==='exit'),entry=b.points.find(p=>p.id==='entry');return{source:b.pairOf===a.id,group:a.pairGroup===b.pairGroup,rows:b.rows.join('/')===a.rows.slice().reverse().map(r=>[...r].reverse().join('')).join('/'),props:JSON.stringify(ap)===JSON.stringify(bp),ends:JSON.stringify(flip(exit))===JSON.stringify([entry.x,entry.y]),oldIds:D.make(a.id,true).points.every(p=>a.points.some(q=>q.id===p.id))&&D.make(b.id,true).points.every(p=>b.points.some(q=>q.id===p.id)),portals:a.portals.length===0&&b.portals.length===0};
   });
   const first=firstRoom.map(p=>p.type),footprints=Object.fromEntries(firstRoom.map(p=>[p.type,p.cells.length])),door=cat.rows[opening.y].slice(opening.x-opening.rx,opening.x+opening.rx+1);
   const gapWalk=G.passable(cg,opening.x,opening.y),blocking=firstRoom.filter(p=>!p.decor).every(p=>p.cells.every(c=>!G.passable(cg,c.x,c.y)||p.char==='F'));
   const onlyExit=(()=>{const closed={...cg,cells:{...cg.cells}};for(let x=opening.x-opening.rx-1;x<=opening.x+opening.rx+1;x++)closed.cells[G.key(x,opening.y)]='wall';return G.pathFeet(closed,cat.points.find(p=>p.id==='entry'),cat.points.find(p=>p.id==='west'),null,cg.w*cg.h*5)===null;})();
   const rooms=cat.artRooms.length,linked=D.linked('falkreath-city','catacombs')?.presetId;
   return{scheduleAudit:MareNpcSchedule.auditDestinations(),first,footprints,otherRooms,rooms,linked,door,gapWalk,blocking,onlyExit,pairs,maps,others:D.list.filter(n=>!ids.includes(n.presetId)).map(n=>pack(D.get(n.id))),audit:D.audit(),npcAudit:MareNpcCatalog.audit()};
  },ids);
  assert.equal(sha(data.others),rev.otherSha);assert.equal(data.others.length,323);assert.deepEqual(data.scheduleAudit,[]);assert.equal(sha(data.maps.map(x=>x.old)),rev.beforeSha);assert.deepEqual(data.audit,[]);assert.deepEqual(data.npcAudit,[]);
  for(const a of data.maps){assert.equal(sha(a.pack),rev.after.find(q=>q.id===a.pack[0]).sha);assert.ok(a.decoded&&a.compatible&&!a.oldWrong&&a.resolvedOld===a.oldRows&&!a.bad.length&&(a.source.startsWith('https://primagames.com/')||a.pack[0]==='dungeon-local-falkreath-city-catacombs'&&a.source==='project-author-approved'),a.pack[0]);}
  const pick=id=>data.maps.find(x=>x.pack[0]==='dungeon-'+id);
  const pts=(id,...names)=>names.every(name=>pick(id).points.includes(name));
  assert.equal(data.maps.length,11);assert.equal(data.rooms,5);assert.equal(data.linked,'local-falkreath-city-catacombs');
  assert.ok(['hearth','cooking-pot','table-round','bed-single','bookshelf','bench','rug','crates','barrel','wardrobe','chair'].every(p=>data.first.includes(p)));
  assert.equal(data.footprints['bed-single'],2);assert.equal(data.footprints['table-round'],4);assert.equal(data.footprints.rug,4);assert.equal(data.footprints.hearth,2);assert.equal(data.otherRooms.length,4);assert.ok(data.otherRooms.every(r=>r.tags.includes('ruined')&&!r.inside.includes('bed-single')&&!r.inside.includes('cooking-pot')&&!r.inside.includes('hearth')));
  assert.ok(data.gapWalk&&data.onlyExit&&data.blocking&&!/[DO]/.test(data.door));
  assert.ok(data.pairs.every(p=>Object.values(p).every(Boolean)));
  assert.ok(pts('auto-ncwerw','traps','hall','lower','platform','encounter')&&pick('auto-ncwerw').props.includes('enchanter'));
  assert.ok(pts('auto-sll8cq','first','wide','side','exit')&&pick('auto-sll8cq').props.filter(p=>p==='ore-vein').length===3);
  assert.ok(pts('auto-d3low2','central','junction','south-nook','overlook')&&pick('auto-d3low2').props.filter(p=>p==='lever').length>=3);
  // Actual GM canvas of all eleven maps, no extracted reference screenshots.
  await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
  for(const id of ids){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
   await S.until('clear '+id,()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
   await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
   await S.until('map '+id,()=>read().sceneControl?.templateId==='dungeon-'+id&&read().sceneControl.enabled);
   await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);await S.wait(700);
   const screenshot=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
   fs.writeFileSync(path.join(__dirname,'out','dungeon334-'+id+'.png'),Buffer.from(screenshot.split(',')[1],'base64'));
  }
  // Wait for the player subscription to receive the author-approved catacombs.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for harbor player',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-local-falkreath-city-catacombs';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  await S.until('harbor player scene',()=>read().sceneControl?.templateId==='dungeon-local-falkreath-city-catacombs'&&read().sceneControl.enabled);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.waitForFunction(()=>{const v=CloudSync.sceneSnapshot();return v?.templateId==='dungeon-local-falkreath-city-catacombs'&&v.grid.w===67&&v.grid.h===57&&v.tokens.some(t=>t.own);});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-dungeon-detail=true][href*="local-falkreath-city-catacombs"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','dungeon334-player.png')});
  // A second real scene verifies that the authored art cannot expose unexplored cells.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for fog',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-local-falkreath-city-catacombs';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('Catacombs fog enabled',()=>read().sceneControl?.templateId==='dungeon-local-falkreath-city-catacombs'&&read().sceneControl.fog);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('fog hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.templateId==='dungeon-local-falkreath-city-catacombs'&&CloudSync.sceneSnapshot()?.fog?.explored?.length>0&&CloudSync.sceneSnapshot()?.fog?.radius===15);
  const known=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {size:v.grid.w,explored:v.fog.explored.length,all:v.grid.w*v.grid.h};});
  assert.ok(known.explored<known.all);
  // If the previous scene closed on switching, reopen the same frame.
  if(!(await p.locator('#scene-frame').isVisible()))await p.locator('#scene-entry').click();
  const fogFrame=p.frameLocator('#scene-frame');const art=fogFrame.locator('image[data-dungeon-detail=true][href*="local-falkreath-city-catacombs"]');await art.waitFor();
  const proof=await art.evaluate(el=>{const mask=document.getElementById('detail-known'),area=[...mask.querySelectorAll('rect')].reduce((a,r)=>a+Number(r.getAttribute('width'))*Number(r.getAttribute('height')),0);return {clip:el.getAttribute('clip-path'),area,width:Number(el.getAttribute('width'))};});
  assert.equal(proof.clip,'url(#detail-known)');assert.equal(proof.area/(proof.width/known.size)**2,known.explored);
  await p.screenshot({path:path.join(__dirname,'out','dungeon334-catacombs-fog.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS 10 atlas adaptations + 1 original five-room catacomb, 3 exact paired views, 323 other maps exact, old grids unchanged, 11 GM canvases and player fog preview');
 }finally{await H.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
