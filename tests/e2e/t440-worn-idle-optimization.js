const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'idle-model-optimization',email:'idle@x',displayName:'Герой'});
 const res=await p.evaluate(async()=>{finishCreation();updateAll();const host=document.createElement('div');document.body.append(host);const issues=[],assets=[];
  for(const key of Object.keys(MareFullActorAnchors)){const [raceId,gender]=key.split('-'),pack=MareWornActorVisual.packs[raceId],atlas=pack.source.base.href;
   MareFullActorVisual.build(host,MareSharedActor.sanitize({raceId,gender,equipment:[]}));const tile=host.querySelector('[data-idle-tile=true]')?.getAttribute('href');if(!tile){issues.push([key,'idle tile missing']);continue}
   const [a,b]=[new Image(),new Image()];a.src=atlas;b.src=tile;await Promise.all([a.decode(),b.decode()]);const w=Math.floor(a.naturalWidth/4),h=a.naturalHeight/2,row=gender==='female'?1:0;
   const pixels=(im,sx,sy)=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const c=canvas.getContext('2d');c.drawImage(im,sx,sy,w,h,0,0,w,h);return c.getImageData(0,0,w,h).data;};
   const x=pixels(a,0,row*h),y=pixels(b,0,0);if(x.some((v,i)=>v!==y[i]))issues.push([key,'different decoded artwork']);assets.push([atlas,tile]);
   MareFullActorVisual.build(host,MareSharedActor.sanitize({raceId,gender,equipment:[{id:'meleeWeapon',held:true,visualKind:'greatsword',material:'iron',variant:'greatsword'}]}));
   if(host.querySelector('[data-idle-tile]')||host.querySelector('[data-authored-surface]')?.getAttribute('href')!==atlas)issues.push([key,'held pose did not use registered atlas']);
  }return {issues,assets};
 });A.equal(res.assets.length,20);A.deepEqual(res.issues,[]);A.deepEqual(H.issues,[]);let orig=0,tile=0;for(const [a,b] of res.assets){const q=fs.statSync(path.join(__dirname,'../..',a)).size,r=fs.statSync(path.join(__dirname,'../..',b)).size;orig+=q;tile+=r;A.ok(r<q*.5,b);}console.log('PASS 20 idle figures pixel-exact to original decoded atlas; held poses unchanged; cold encoded bytes',orig,'→',tile,(100*(1-tile/orig)).toFixed(1)+'% smaller');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
