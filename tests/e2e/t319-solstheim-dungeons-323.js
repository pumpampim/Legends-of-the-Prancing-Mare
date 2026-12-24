const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),S=require('./setup'),rev=require('../../tools/art/solstheim-323.json');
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
   const stones=['auto-wrfhnq','auto-1repa6i','auto-tlcrsa','auto-1i7kiro','auto-1qcefp8','auto-1hoz81t'].map(id=>{const s=D.byPreset(id),g=A.makeGrid(s).grid,ps=s.featureProps.filter(p=>p.type==='earth-stone'||p.type==='pillar-nord');return{count:ps.filter(p=>p.type==='earth-stone').length,pillars:ps.filter(p=>p.type==='pillar-nord').length,blocked:ps.every(p=>p.cells.every(c=>!G.passable(g,c.x,c.y)))}});
   const deposit=D.byPreset('auto-bybvs3'),dg=A.makeGrid(deposit).grid,ore=deposit.featureProps.filter(p=>p.type==='stalhrim-deposit');
   const throne=D.byPreset('auto-cqlrqz'),tg=A.makeGrid(throne).grid,t=throne.featureProps.find(p=>p.type==='ice-throne');
   const air=D.byPreset('auto-zmap4n'),ag=A.makeGrid(air).grid,w=air.featureProps.find(p=>p.type==='airship-wreck');
   const ships=['auto-1uoxkkz','auto-13vlh85','auto-54q3y8'].map(id=>{const s=D.byPreset(id),g=A.makeGrid(s).grid;return{deck:s.rows.join('').split('k').length-1,water:s.rows.join('').split('W').length-1,walk:s.rows.every((r,y)=>[...r].every((c,x)=>c!=='k'||G.passable(g,x,y))),notStretched:!MareMapProps.create(s).some(p=>p.type.startsWith('bridge-')&&p.cells.length>20)}});
   const mount=['auto-17785y1','auto-oh9xrp','auto-d4lk4','auto-1qfv72i'].map(id=>{const s=D.byPreset(id),g=A.makeGrid(s).grid;return {ridge:s.ridgeTerrain,cliffs:s.rows.join('').split('c').length-1,blocked:s.rows.every((r,y)=>[...r].every((c,x)=>c!=='c'||!G.passable(g,x,y)))}});
   return{scheduleAudit:MareNpcSchedule.auditDestinations(),stones,ore:ore.length,oreBlocked:ore.every(p=>p.cells.every(c=>!G.passable(dg,c.x,c.y))),throne:t.cells.length,throneBlocked:t.cells.every(c=>!G.passable(tg,c.x,c.y)),airship:w.cells.length,airshipBlocked:w.cells.every(c=>!G.passable(ag,c.x,c.y)),ships,mount,maps,others:D.list.filter(n=>!ids.includes(n.presetId)).map(n=>pack(['auto-18snypt','auto-ncwerw','auto-sll8cq','auto-rpbifs','auto-gktjeu','auto-1tv9pv3','auto-d3low2','auto-9g42m3','auto-qkn6p9','auto-1x43zpq','local-falkreath-city-catacombs'].includes(n.presetId)?D.make(n.id,true):D.get(n.id))),audit:D.audit(),npcAudit:MareNpcCatalog.audit()};
  },ids);
  assert.equal(sha(data.others),rev.otherSha);assert.equal(data.others.length,306);assert.deepEqual(data.scheduleAudit,[]);assert.equal(sha(data.maps.map(x=>x.old)),rev.beforeSha);assert.deepEqual(data.audit,[]);assert.deepEqual(data.npcAudit,[]);
  for(const a of data.maps){assert.equal(sha(a.pack),rev.after.find(q=>q.id===a.pack[0]).sha);assert.ok(a.decoded&&a.compatible&&!a.oldWrong&&a.resolvedOld===a.oldRows&&!a.bad.length&&a.source.startsWith('https://primagames.com/'),a.pack[0]);}
  const pick=id=>data.maps.find(x=>x.pack[0]==='dungeon-'+id);
  const pts=(id,...names)=>names.every(name=>pick(id).points.includes(name));
  const count=(d,c)=>(d.pack[1].join('').match(new RegExp(c,'g'))||[]).length;
  assert.equal(data.maps.length,28);assert.equal(data.ore,10);assert.ok(data.oreBlocked&&data.throne===6&&data.throneBlocked&&data.airship===20&&data.airshipBlocked);
  assert.ok(data.stones.every(p=>p.count===1&&p.pillars===6&&p.blocked));
  assert.ok(data.mount.every(p=>p.ridge&&p.cliffs>500&&p.blocked));
  assert.ok(data.ships.every(p=>p.deck>100&&p.water>500&&p.walk&&p.notStretched));
  assert.ok(pts('auto-17xgyvx','alarms','west','center','east','alcove')&&pick('auto-17xgyvx').props.includes('alchemy')&&pick('auto-17xgyvx').props.includes('enchanter'));
  assert.ok(pts('auto-cqlrqz','first','wide','side','encounter')&&pts('auto-19f07v0','falls','mouth','encounter')&&count(pick('auto-19f07v0'),'W')>50);
  assert.ok(pts('auto-pzdfm0','porch','main','stairs','encounter')&&pick('auto-pzdfm0').props.includes('grindstone'));
  assert.ok(pick('auto-1wyl513').props.filter(p=>p==='standing-stone').length===6&&pick('auto-uszyjr').props.filter(p=>p==='tanning').length===2&&count(pick('auto-1jmndyy'),'W')>1000);
  // Actual GM canvas of all twenty-eight maps, no extracted reference screenshots.
  await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
  for(const id of ids){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
   await S.until('clear '+id,()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
   await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
   await S.until('map '+id,()=>read().sceneControl?.templateId==='dungeon-'+id&&read().sceneControl.enabled);
   await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);await S.wait(700);
   const screenshot=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
   fs.writeFileSync(path.join(__dirname,'out','dungeon323-'+id+'.png'),Buffer.from(screenshot.split(',')[1],'base64'));
  }
  // Wait for the player subscription to receive the new ship before opening the scene.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for harbor player',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-13vlh85';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  await S.until('harbor player scene',()=>read().sceneControl?.templateId==='dungeon-auto-13vlh85'&&read().sceneControl.enabled);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.waitForFunction(()=>{const v=CloudSync.sceneSnapshot();return v?.templateId==='dungeon-auto-13vlh85'&&v.grid.w===52&&v.grid.h===43&&v.tokens.some(t=>t.own);});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-dungeon-detail=true][href*="auto-13vlh85"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','dungeon323-player.png')});
  // A second real scene verifies that the authored art cannot expose unexplored cells.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear for fog',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-17xgyvx';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('Thrond fog enabled',()=>read().sceneControl?.templateId==='dungeon-auto-17xgyvx'&&read().sceneControl.fog);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('fog hero deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.templateId==='dungeon-auto-17xgyvx'&&CloudSync.sceneSnapshot()?.fog?.explored?.length>0&&CloudSync.sceneSnapshot()?.fog?.radius===15);
  const known=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {size:v.grid.w,explored:v.fog.explored.length,all:v.grid.w*v.grid.h};});
  assert.ok(known.explored<known.all);
  // If the previous scene closed on switching, reopen the same frame.
  if(!(await p.locator('#scene-frame').isVisible()))await p.locator('#scene-entry').click();
  const fogFrame=p.frameLocator('#scene-frame');const art=fogFrame.locator('image[data-dungeon-detail=true][href*="auto-17xgyvx"]');await art.waitFor();
  const proof=await art.evaluate(el=>{const mask=document.getElementById('detail-known'),area=[...mask.querySelectorAll('rect')].reduce((a,r)=>a+Number(r.getAttribute('width'))*Number(r.getAttribute('height')),0);return {clip:el.getAttribute('clip-path'),area,width:Number(el.getAttribute('width'))};});
  assert.equal(proof.clip,'url(#detail-known)');assert.equal(proof.area/(proof.width/known.size)**2,known.explored);
  await p.screenshot({path:path.join(__dirname,'out','dungeon323-thrond-fog.png')});
  assert.deepEqual(H.issues,[]);console.log('PASS 28 individually sourced Solstheim maps, old grids unchanged, 306 other maps exact, 28 GM canvases and player fog preview');
 }finally{await H.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
