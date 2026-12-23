const assert=require('node:assert/strict');const S=require('./setup');const fs=require('node:fs');const path=require('node:path');
(async()=>{const {gm,players:[p],H,code}=await S.setupSession({players:[{uid:'p1',name:'Норд',race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:12,wis:12,cha:10}}]});const read=()=>H.store['sessions/'+code].doc;
try{
 await gm.setViewportSize({width:1800,height:1200});await gm.evaluate(()=>openGmTab('combat',{noScroll:true}));
 const maps=[['auto-gx54bb','pinepeak'],['auto-1gp7eri','bleak-falls'],['auto-14nlua8','mzulft'],['auto-9qxxvd','embershard'],['auto-1wwj721','halted-stream'],['auto-qrcrxp','frostflow'],['local-riften-canal-flagon','flagon']];
 for(const [id,file] of maps){
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({sceneControl:{enabled:false},grid:{w:20,h:20,cells:{},tokens:{},runes:{},zones:{}}}),code);
  await S.until('clear test map',()=>!read().sceneControl.enabled&&Object.keys(read().grid.cells).length===0);
  await gm.evaluate(id=>{document.getElementById('gg-scene-template').value='dungeon-'+id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},id);
  await S.until('map '+id,()=>read().sceneControl.enabled&&read().sceneControl.templateId==='dungeon-'+id);
  await gm.waitForFunction(id=>GmGrid._state().grid.templateId==='dungeon-'+id,id);
  await S.wait(1200);
  if(['bleak-falls','mzulft'].includes(file)){const result=await gm.evaluate(async id=>{const s=MareDungeonMaps.get('dungeon-'+id),g=GmGrid._state().grid,img=new Image();img.src=MareMapMaterials.artUrl(s.detailArt);await img.decode();const props=MareMapProps.create(s);const rebuilt=MareSceneData.makeGrid(s).grid;return {w:img.naturalWidth,h:img.naturalHeight,compat:MareMapMaterials.detailCompatible(s,g),fallback:!MareMapMaterials.detailCompatible(s,{...rebuilt,cells:{...rebuilt.cells,[s.points[0].x+'_'+s.points[0].y]:'wall'}}),types:[...new Set(props.map(x=>x.type))],count:props.length};},id);assert.ok(result.w>1600&&result.h>1600);assert.ok(result.compat&&result.fallback);assert.ok(result.count>100);assert.ok(result.types.includes('mushrooms-blue'));assert.ok(result.types.includes(file==='bleak-falls'?'urns':'dwemer-pipes'));}
  const proof=await gm.evaluate(id=>{const s=MareDungeonMaps.get('dungeon-'+id),g=GmGrid._state().grid;return {points:s.points.length,source:s.layoutSource,connected:s.points.every(p=>GridCore.pathFeet(g,s.points[0],p,null,g.w*g.h*5)!==null),canvas:document.getElementById('gg-canvas').toDataURL('image/png')};},id);
  assert.ok(proof.source.startsWith('https://primagames.com/'));assert.ok(proof.connected);assert.ok(proof.points>=3);
  fs.writeFileSync(path.join(__dirname,'out','mare-v25-'+file+'.png'),Buffer.from(proof.canvas.split(',')[1],'base64'));
 }
 assert.deepEqual(H.issues,[]);console.log('PASS actual seven atlas-adapted master canvas previews, named zones and routes, no live data');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1});
