const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,H}=await S.setupSession({players:[]});
 try{
  const result=await gm.evaluate(()=>{
   const C=MareNpcCatalog,R=MareNpcSchedule,G=GridCore,M=MareCityMaps,S=MareStations;
   const stations=[],badStatic=[],blocked=new Map();
   for(const scene of M.scenes){
    const list=S.list(scene.id);if(!list.length)continue;
    const {grid,entry}=MareSceneData.makeGrid(scene),seen=G.reachable(grid,entry,null,grid.w*grid.h*5);
    for(const s of list){
     const choices=new Set;
     for(const c of s.cells)for(let y=c.y-1;y<=c.y+1;y++)for(let x=c.x-1;x<=c.x+1;x++){
      const k=G.key(x,y);if(seen.has(k)&&S.nearby(grid,{x,y},s))choices.add(scene.id+'|'+k);
     }
     if(!choices.size)badStatic.push([scene.id,s.id]);
     stations.push({key:scene.id+'|'+s.id,choices:[...choices]});
    }
   }
   for(let minute=0;minute<1440;minute++){
    const occupied=new Set;
    for(const n of C.list){const now=R.effective(n,minute);if(now.sceneId&&!now.hidden)occupied.add(now.sceneId+'|'+G.key(now.x,now.y));}
    for(const s of stations)if(s.choices.length&&s.choices.every(k=>occupied.has(k))&&!blocked.has(s.key))blocked.set(s.key,minute);
   }
   return {count:stations.length,badStatic,blocked:[...blocked]};
  });
  assert.ok(result.count>=160);
  assert.deepEqual(result.badStatic,[],'inaccessible physical station');
  assert.deepEqual(result.blocked,[],'scheduled NPCs block all station interaction cells');
  console.log('PASS '+result.count+' physical workstations accessible for every one of 1440 game minutes');
  assert.deepEqual(H.issues,[]);
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
