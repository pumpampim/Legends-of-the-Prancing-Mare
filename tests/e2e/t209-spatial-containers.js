const assert=require('node:assert/strict');const S=require('./setup');const path=require('node:path');
const person=(uid,name)=>({uid,name,race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:12,wis:12,cha:10}});
(async()=>{const {gm,players:[p,k],code,H}=await S.setupSession({players:[person('p1','Норд'),person('p2','Редгард')]});const read=()=>H.store['sessions/'+code].doc;const gold=uid=>Number(H.store['characters/'+uid].doc.gold)||0;
try{
 for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 const template=await gm.evaluate(()=>{const t=MareDungeonMaps.list.find(x=>x.name==='Ветреный пик');return MareDungeonMaps.get(t.id);});
 const dg={presetId:template.id.slice('dungeon-'.length),name:template.name,openedAt:12345,lootTaken:[],items:[{id:'chest-test',label:'Большой сундук',gold:17,items:[]},{id:'urn-test',label:'Урна',gold:8,items:[]},{id:'barrel-test',label:'Бочка',gold:4,items:[]}]};
 await gm.evaluate(([code,dg])=>firebase.firestore().doc('sessions/'+code).update({currentDungeon:dg}),[code,dg]);await S.until('loot data',()=>read().currentDungeon?.items.length===3);
 await gm.evaluate(id=>{document.getElementById('gg-scene-template').value=id;document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();},template.id);
 await S.until('positions',()=>read().grid?.mapContainers?.positions.length===3);
 const a=read().grid.mapContainers.positions.find(c=>c.id==='chest-test');
 const proof=await gm.evaluate(([d,a])=>{
   const g=d.grid,s=MareDungeonMaps.get(d.sceneControl.templateId),base=MareSceneData.makeGrid(s).grid,entry=s.points.find(p=>p.id==='entry'),end=s.points.find(p=>p.id==='encounter');
   const old=GridCore.reachable(base,entry,null,g.w*g.h*5),fresh=GridCore.reachable(g,entry,null,g.w*g.h*5);
   const spots=[...fresh].map(v=>{const [x,y]=v.split('_').map(Number);return{x,y};});
   const near=spots.filter(p=>GridCore.feet(a,p)<=5&&GridCore.losFigures(g,p,a)),far=spots.find(p=>GridCore.feet(a,p)>35);
   const spare=spots.find(p=>{if(GridCore.feet(a,p)<35)return false;try{MareMapContainers.move(d,'barrel-test',p.x,p.y);return true;}catch{return false;}});
   return {old:old.size,fresh:fresh.size,connected:GridCore.pathFeet(g,entry,end,null,g.w*g.h*5)!=null,pass:GridCore.passable(g,a.x,a.y),sight:GridCore.seeThrough(g,a.x,a.y),near,far,spare};
 },[read(),a]);
 assert.equal(proof.old-proof.fresh,3);assert.equal(proof.connected,true);assert.equal(proof.pass,false);assert.equal(proof.sight,true);assert.ok(proof.far&&proof.near.length>=2&&proof.spare);
 await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.containers);assert.equal((await p.evaluate(()=>CloudSync.sceneSnapshot().containers)).length,0);
 await gm.evaluate(p=>GmGrid._place('p_p1',p.x,p.y),proof.far);await S.until('far p1',()=>read().grid.tokens.p_p1);
 const before=gold('p1');await assert.rejects(p.evaluate(()=>CloudSync.takeFromDungeon('chest-test')),/5 фт/);assert.equal(gold('p1'),before);
 const old=read().grid.mapContainers.positions.find(c=>c.id==='barrel-test');await gm.evaluate(p=>GmGrid.placeContainer('barrel-test',p.x,p.y),proof.spare);
 await S.until('barrel moved',()=>read().grid.mapContainers.positions.some(c=>c.id==='barrel-test'&&c.x===proof.spare.x&&c.y===proof.spare.y));
 if(old.x!==proof.spare.x||old.y!==proof.spare.y)assert.equal(read().grid.cells[old.x+'_'+old.y],undefined);
 await gm.evaluate(p=>GmGrid._place('p_p1',p.x,p.y),proof.near[0]);await S.until('near p1',()=>read().grid.tokens.p_p1.x===proof.near[0].x&&read().grid.tokens.p_p1.y===proof.near[0].y);
 await gm.evaluate(p=>GmGrid._place('p_p2',p.x,p.y),proof.near[1]);await S.until('near p2',()=>read().grid.tokens.p_p2);
 for(const a of [p,k])await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.containers.some(c=>c.id==='chest-test'&&c.inRange));
 await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('[data-map-container="chest-test"][data-container-searched=false]').waitFor({state:'attached'});
 await f.locator('[data-loot-container=chest-test]').waitFor();
 const plate=await f.locator('[data-dungeon-detail=true]').count();assert.equal(plate,1);
 const explored=await p.evaluate(()=>CloudSync.sceneSnapshot().fog.explored);
 const clipped=await f.locator('#detail-known').evaluate(el=>[...el.querySelectorAll('rect')].flatMap(r=>{const x=Number(r.getAttribute('x'))/48,y=Number(r.getAttribute('y'))/48,w=Number(r.getAttribute('width'))/48;return Array.from({length:w},(_,i)=>(x+i)+'_'+y)}));
 assert.deepEqual(clipped.sort(),explored.slice().sort());
 const total=gold('p1')+gold('p2'),results=await Promise.allSettled([p.evaluate(()=>CloudSync.takeFromDungeon('chest-test')),k.evaluate(()=>CloudSync.takeFromDungeon('chest-test'))]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(gold('p1')+gold('p2'),total+17);assert.deepEqual(read().currentDungeon.lootTaken,['chest-test']);
 await f.locator('[data-map-container="chest-test"][data-container-searched=true]').waitFor({state:'attached'});assert.equal(await f.locator('[data-loot-container=chest-test]').count(),0);
 assert.ok((await f.locator('[data-map-container=chest-test]').getAttribute('href')).includes('chest-empty.webp'));
 await p.reload();await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.containers.some(c=>c.id==='chest-test'&&c.searched));
 await p.locator('#scene-entry').click();await f.locator('[data-map-container="chest-test"][data-container-searched=true]').waitFor({state:'attached'});
 await p.screenshot({path:path.join(__dirname,'out','mare-v25-loot.png')});
 const urn=read().grid.mapContainers.positions.find(c=>c.id==='urn-test');
 const near=await gm.evaluate(([g,c])=>{for(let y=c.y-1;y<=c.y+1;y++)for(let x=c.x-1;x<=c.x+1;x++){const q={x,y};if(GridCore.feet(q,c)<=5&&GridCore.passable(g,x,y)&&GridCore.losFigures(g,q,c)&&!Object.values(g.tokens).some(t=>t.x===x&&t.y===y))return q;}},[read().grid,urn]);assert.ok(near);
 await gm.evaluate(q=>GmGrid._place('p_p1',q.x,q.y),near);await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.containers.some(c=>c.id==='urn-test'&&c.inRange));
 const urnGold=gold('p1');await f.locator('[data-loot-container=urn-test]').click();await S.until('urn via UI',()=>read().currentDungeon.lootTaken.includes('urn-test')&&gold('p1')===urnGold+8);
 // The same existing master terrain tool closes and opens an actual
 // door and the player's visible artwork follows the transaction.
 const door=await gm.evaluate(([g,t])=>{
   const full=MareDungeonMaps.get(t.id);
   for(let y=0;y<full.rows.length;y++)for(let x=0;x<full.rows[y].length;x++){
    if(!['D','O'].includes(full.rows[y][x])||g.cells[x+'_'+y]==='container'||Object.values(g.tokens).some(t=>t.x===x&&t.y===y))continue;
    for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){const q={x:x+dx,y:y+dy};if(GridCore.passable(g,q.x,q.y)&&!Object.values(g.tokens).some(t=>t.x===q.x&&t.y===q.y))return{x,y,q};}
   }
 },[read().grid,template]);assert.ok(door);
 await gm.evaluate(d=>GmGrid._place('p_p1',d.q.x,d.q.y),door);await S.until('near door',()=>read().grid.tokens.p_p1.x===door.q.x&&read().grid.tokens.p_p1.y===door.q.y);
 await gm.evaluate(d=>GmGrid._paint(d.x,d.y,'door'),door);await S.until('closed door',()=>read().grid.cells[door.x+'_'+door.y]==='door');
 await f.locator('[data-map-prop$="-closed"][data-prop-id$=":'+door.x+'_'+door.y+'"]').waitFor({state:'attached'});
 await gm.evaluate(d=>GmGrid._paint(d.x,d.y,'openDoor'),door);await S.until('opened door',()=>read().grid.cells[door.x+'_'+door.y]==='openDoor');
 await f.locator('[data-map-prop$="-open"][data-prop-id$=":'+door.x+'_'+door.y+'"]').waitFor({state:'attached'});
 assert.equal(await f.locator('[data-dungeon-detail=true]').count(),1);
 await gm.evaluate(()=>GmGrid.disableScene());await p.waitForFunction(()=>!CloudSync.sceneSnapshot());await p.evaluate(()=>CloudSync.takeFromDungeon('barrel-test'));assert.ok(read().currentDungeon.lootTaken.includes('barrel-test'));
 await gm.evaluate(()=>{window.confirm=()=>true;return closeDungeonSession();});await S.until('cleanup',()=>!read().currentDungeon&&!read().grid.mapContainers);assert.ok(!Object.values(read().grid.cells).includes('container'));
 assert.deepEqual(H.issues,[]);console.log('PASS 3 placed containers, connected path, no sight block, hidden loot, distance 5ft, GM relocation, atomic concurrent two players, frame UI and old mode, reload and cleanup');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1});
