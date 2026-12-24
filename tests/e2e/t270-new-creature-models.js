const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession();
 const names=['Нетч','Щетиноспин','Рыба-убийца','Ледяной атронах','Грозовой атронах','Гигантский морозный паук','Пепельный прыгун'];
 const slugs=['netch','boar','slaughterfish','frost-atronach','storm-atronach','giant-frostbite-spider'];
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{window.modelDraws=[];const draw=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(im,...args){if(this.canvas.id==='gg-canvas'&&im?.src?.includes('/img/scenes/actors/enemy-'))window.modelDraws.push(im.src);return draw.call(this,im,...args);};});
  await gm.evaluate(()=>{openGmTab('combat',{noScroll:true});document.getElementById('gg-scene-template').value='whiterun-city';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  const expected=await gm.evaluate(async ([code,names])=>{
    const ref=firebase.firestore().doc('sessions/'+code),d=(await ref.get()).data(),grid=d.grid,used=new Set();
    const center=MareCityMaps.get('whiterun-city').points.find(v=>v.id==='market');
    function at(size){for(let y=center.y-4;y<=center.y+4;y++)for(let x=center.x-5;x<=center.x+5;x++){
      const cells=[];for(let j=y;j<y+size;j++)for(let i=x;i<x+size;i++)cells.push({x:i,y:j});
      if(cells.every(c=>GridCore.passable(grid,c.x,c.y)&&!used.has(GridCore.key(c.x,c.y)))){cells.forEach(c=>used.add(GridCore.key(c.x,c.y)));return {x,y,size};}
    }throw Error('no room');}
    const enemies=names.map((name,i)=>({id:'extra'+i,name,curHp:100,maxHp:100,curMp:0,maxMp:0,dmg:10,speed:30}));
    const hero=GridCore.passable(grid,center.x,center.y)?{x:center.x,y:center.y,size:1}:at(1);used.add(GridCore.key(hero.x,hero.y));
    const tokens={'p_p1':{kind:'p',ref:'p1',...hero}};
    enemies.slice().sort((a,b)=>GridCore.defaultSize(b.name)-GridCore.defaultSize(a.name)).forEach(e=>{tokens['e_'+e.id]={kind:'e',ref:e.id,...at(GridCore.defaultSize(e.name))};});
    await ref.update({enemies,grid:{...grid,tokens}});return tokens;
  },[code,names]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.tokens?.length===8);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('[data-enemy-actor]').first().waitFor();
  const actual=await f.locator('body').evaluate(async()=>{
    const imgs=[...document.querySelectorAll('[data-enemy-actor]')],bad=[];for(const img of imgs){try{await img.decode();if(img.naturalWidth!==256||img.naturalHeight!==256)bad.push(img.src);}catch{bad.push(img.src);}}
    const portraits=[];for(const img of imgs){const slug=img.dataset.enemyActor;const n=Object.keys(ENEMY_ART).find(k=>ENEMY_ART[k]===slug);const a=new Image();a.src=enemyArtUrl(n);await a.decode();portraits.push({slug,width:a.naturalWidth,height:a.naturalHeight,updated:a.src.endsWith('?v=8.2')});}
    return {portraits,slugs:imgs.map(i=>i.dataset.enemyActor).sort(),bad,fallback:!!document.querySelector('[data-token-key="e_extra6"] img:not([data-enemy-actor])'),count:MareEnemyActor.ready.length};
  });
  assert.deepEqual(actual.slugs,slugs.slice().sort());assert.deepEqual(actual.bad,[]);assert.ok(actual.fallback);assert.equal(actual.count,42);assert.equal(actual.portraits.length,6);assert.ok(actual.portraits.every(p=>p.width===320&&p.height===320&&p.updated));
  await gm.waitForFunction(slugs=>slugs.every(s=>window.modelDraws.some(url=>url.includes('/enemy-'+s+'.webp'))),slugs);
  assert.deepEqual(H.store['sessions/'+code].doc.grid.tokens,expected);
  assert.deepEqual(await p.evaluate(()=>Array.from({length:6},(_,i)=>CloudSync.sceneSnapshot().tokens.find(t=>t.key==='e_extra'+i).size)),[1,1,1,2,2,3]);
  await p.mouse.move(3,3);
  const crowd=await f.locator('body').evaluate(()=>[...document.querySelectorAll('.other-token.crowded-label')].map(n=>{
    const span=n.querySelector('span'),r=span.getBoundingClientRect();
    return{name:n.title,span:span.textContent,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,limit:parseFloat(getComputedStyle(span).maxWidth)};
  }));
  assert.ok(crowd.length>=3);assert.ok(crowd.every(n=>n.name===n.span&&n.width<=n.limit+1),'full title and actual computed gap width');
  for(let i=0;i<crowd.length;i++)for(let j=i+1;j<crowd.length;j++){
    const a=crowd[i],b=crowd[j];
    assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1||Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<=1,'labels overlap: '+a.name+' / '+b.name);
  }
  await p.screenshot({path:path.join(__dirname,'out','creature82-player.png')});
  const canvas=await gm.evaluate(()=>document.getElementById('gg-canvas').toDataURL('image/png'));
  fs.writeFileSync(path.join(__dirname,'out','creature82-gm.png'),Buffer.from(canvas.split(',')[1],'base64'));
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).get().then(d=>firebase.firestore().doc('sessions/'+code).update({enemies:d.data().enemies.map(e=>e.id==='extra5'?{...e,curHp:0}:e)})),code);
  await f.locator('[data-token-key="e_extra5"].dead').waitFor();assert.equal(await f.locator('[data-token-key="e_extra5"] [data-enemy-actor]').count(),0);
  assert.deepEqual(H.issues,[]);
  console.log('PASS six source-matched creature models and updated 320px portraits, master canvas uses same models, big token geometry unchanged, death and portrait fallback');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
