const assert=require('node:assert/strict');const H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'subcell',email:'p@x',displayName:'Игрок'},{viewport:{width:1440,height:960}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const r=await f.locator('body').evaluate(()=>{
   const s=MareDungeonMaps.get('dungeon-auto-9qxxvd'),g=MareSceneData.makeGrid(s).grid,before=JSON.stringify(g),M=MareMapMaterials,G=GridCore,mask=M.caveMask(s,g),water=M.waterMask(s,g);
   const visible=G.visibleCells(g,s.points[0],15),partial=M.caveMask(s,g,visible);
   const pix=m=>m.rock.getContext('2d').getImageData(0,0,m.rock.width,m.rock.height).data;
   const transition=[mask,water].every(m=>m&&pix(m).some((n,i)=>i%4===3&&n>0&&n<255));
   let hidden=true;if(partial){const a=pix(partial),d=partial.rock.width/g.w;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(!visible.has(G.key(x,y)))for(let dy=0;dy<d;dy++)for(let dx=0;dx<d;dx++)if(a[((y*d+dy)*partial.rock.width+x*d+dx)*4+3])hidden=false;}
   const end=s.points.find(p=>p.id==='encounter');return {transition,hidden,unchanged:before===JSON.stringify(g),path:G.pathFeet(g,s.points[0],end,null,g.w*g.h*5),fogEdge:!!M.fogEdge(g,visible)};
 });
 assert.equal(r.transition,true);assert.equal(r.hidden,true);assert.equal(r.unchanged,true);assert.ok(r.path>0);assert.ok(r.fogEdge);assert.deepEqual(H.issues,[]);console.log('PASS rounded rock/water and fog-edge masks, hidden cells alpha zero, unchanged route and collision');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1});
