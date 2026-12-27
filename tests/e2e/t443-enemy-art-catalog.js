const A=require('node:assert/strict'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('gm.html',{uid:'enemy-art-review',email:'gm@x',displayName:'Мастер'});
 const res=await p.evaluate(async()=>{
  const issues=[],portraits=new Set(),sprites=new Set();let pending=[],species=0;
  for(const enemy of enemiesData){
   const slug=enemyArtSlug(enemy.name),url=enemyArtUrl(enemy.name),sprite=MareEnemyActor.sprite(enemy.name);
   if(!slug)issues.push([enemy.name,'unknown art catalog key']);else species++;
   if(!url){pending.push(enemy.name);continue;}portraits.add(url);if(sprite)sprites.add(sprite);
   for(const suffix of [' 2',' (лидер)',' №3'])if(enemyArtSlug(enemy.name+suffix)!==slug)issues.push([enemy.name,'numbered actor lost its species']);
  }
  for(const custom of ['Волкодав','Бандитский тайник','Скелетированный ключ','Медведьков'])if(enemyArtSlug(custom))issues.push([custom,'misidentified custom actor']);
  for(const url of [...portraits,...sprites]){const image=new Image();image.src=url;try{await image.decode();if(image.naturalWidth<64||image.naturalHeight<64)issues.push([url,'tiny or empty image']);}catch{issues.push([url,'missing image']);}}
  return {issues,pending,species,portraits:portraits.size,sprites:sprites.size,count:enemiesData.length};
 });A.deepEqual(res.issues,[]);A.equal(res.species,res.count);A.deepEqual(res.pending,[]);A.ok(res.portraits===109);A.ok(res.sprites===108);A.deepEqual(H.issues,[]);console.log('PASS',res.count,'actual enemies;',res.portraits,'portrait assets;',res.sprites,'dedicated map assets; pending:',res.pending.join(',')||'none');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
