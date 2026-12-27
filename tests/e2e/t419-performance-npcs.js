const assert=require('node:assert/strict'),H=require('./lib'),{createHash}=require('node:crypto');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'npc-perf',email:'npc@x',displayName:'Игрок'},{viewport:{width:390,height:844},touch:true});
 const c=await p.context().newCDPSession(p);await c.send('Emulation.setCPUThrottlingRate',{rate:4});
 const result=await p.evaluate(()=>{
  const S=MareNpcSchedule,C=MareNpcCatalog,D=MareSceneData;let grids=0;const old=D.makeGrid;D.makeGrid=(...args)=>{grids++;return old(...args);};
  const start=performance.now(),first=S.forScene('whiterun-city',720,{}),firstMs=Math.round(performance.now()-start),firstGrids=grids;
  D.makeGrid=old;
  // The unfiltered effective() projection is the oracle for forScene().
  // Check all populated scenes at both opening/closing boundaries and
  // selected routine times; also validate master transfers and hiding.
  const custom={};const moved=C.list.find(n=>n.sceneId==='solitude-city'),hidden=first[0],root=MareCityMaps.get('whiterun-city');
  custom[moved.id]={position:S.position(root.id,root.points.find(p=>p.id===root.entry).x,root.points.find(p=>p.id===root.entry).y)};
  if(hidden)custom[hidden.id]={hidden:true};
  const checks=[],times=[undefined,0,360,600,719,720,780,1080,1200,1439];
  for(const [m,overrides] of [...times.map(m=>[m,{}]),[720,custom]]){
   const all=C.list.map(n=>S.effective(n,m,overrides)),group=new Map();
   for(const n of all)if(!n.hidden){if(!group.has(n.sceneId))group.set(n.sceneId,[]);group.get(n.sceneId).push(n);}
   for(const [id,expected] of group){const actual=S.forScene(id,m,overrides);if(JSON.stringify(actual)!==JSON.stringify(expected))return {error:'projection differs at '+id+' / '+String(m)};}
   if(S.forScene('does-not-exist',m,overrides).length)return {error:'unknown scene unexpectedly populated'};
   checks.push(all.map(n=>[n.id,n.sceneId,n.x,n.y,n.hidden,n.available,n.activity,n.routineKind,n.custom]));
  }
  return {firstMs,firstGrids,firstResidents:first.length,npcCount:C.list.length,times:checks.length,checks};
 });
 assert.equal(result.error,undefined);assert(result.firstResidents>5);if(!process.env.BENCH_BASELINE)assert(result.firstGrids<80,`first city touched ${result.firstGrids} map grids`);
 const {checks,...metrics}=result;
 console.log(JSON.stringify({...metrics,digest:createHash('sha256').update(JSON.stringify(checks)).digest('hex')}));assert.deepEqual(H.issues,[]);
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
