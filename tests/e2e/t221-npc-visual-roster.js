const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),H=require('./lib'),{walkCity}=require('./map-walk');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'npc-roster',email:'p@x',displayName:'Игрок'},{viewport:{width:1440,height:1000}});
 await p.evaluate(()=>{dismissOnboarding();finishCreation();});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 const d=await f.locator('body').evaluate(async()=>{
  const C=MareNpcCatalog,err=C.audit(),p=C.list.filter(n=>n.hasPortrait);
  for(const n of p){try{const image=new Image();image.src=C.portraitUrl(n);await image.decode();if(image.naturalWidth<=0||image.naturalWidth>320)err.push(n.id);}catch{err.push(n.id)}}
  for(const race of ['human','redguard','elf','orc','argonian','khajiit','dunmer','altmer'])for(const gear of ['cloth','light','heavy','robe']){const image=new Image();image.src='img/scenes/actors/'+race+'-'+gear+'-female.webp';try{await image.decode();if(image.naturalWidth!==232)err.push(image.src);}catch{err.push(image.src);}}
  const a=C.get('npc-4bfef109ad68'),b=C.get('npc-5e1d99a6051b'),j=C.list.filter(n=>n.name==='Атар'),children=C.list.filter(n=>['Фротар','Нелкир','Фианна','Герда'].includes(n.name));
  return {landmarks:C.landmarks.map(n=>n.id),total:C.list.length,physical:C.active.length,placed:C.list.filter(n=>n.sceneId).length,unplaced:C.list.filter(n=>!n.sceneId).length,portraits:p.map(n=>n.id).sort(),err,arcadia:a,belethor:b,atar:j.length,split:children.length};
 });
 assert.equal(d.total,539);assert.equal(d.physical,538);assert.equal(d.placed,539);assert.equal(d.unplaced,0);const files=fs.readdirSync(path.join(__dirname,'../../img/npcs')).filter(x=>/^npc-.*\.webp$/.test(x)).map(x=>x.replace(/\.webp$/,'')).sort();assert.ok(d.portraits.length>=78);assert.deepEqual(d.portraits,files);assert.deepEqual(d.err,[]);assert.deepEqual(d.landmarks,['npc-3167dd76c3c8']);assert.equal(d.arcadia.sceneId,'whiterun-arcadia');assert.equal(d.arcadia.gender,'female');assert.equal(d.belethor.sceneId,'whiterun-belethor');assert.equal(d.atar,2);assert.equal(d.split,4);
 await f.locator('#scene-select').selectOption('whiterun-city');await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('[data-npc-id]').first().waitFor();
 const pos=()=>f.locator('.cell.current').getAttribute('data-cell');const old=await pos();
 // Right-clicking an NPC cell inspects but never moves the hero.
 const first=await f.locator('body').evaluate(()=>MareNpcSchedule.forScene('whiterun-city',720,{}).find(n=>n.hasPortrait));assert.ok(first);
 await f.locator('[data-cell="'+first.x+'_'+first.y+'"]').click({button:'right'});await f.locator('#scene-npc-card').waitFor();assert.equal(await f.locator('#scene-npc-name').textContent(),first.name);assert.equal(await pos(),old);
 await f.locator('#scene-npc-portrait img').evaluate(i=>i.decode());await p.screenshot({path:path.join(__dirname,'out','npc34-whiterun.png')});await f.locator('#scene-npc-close').click();
 const gate=await f.locator('body').evaluate(()=>MareCityMaps.get('whiterun-city').portals.find(p=>p.toScene==='whiterun-arcadia'));assert.ok(gate);
 await walkCity(f,gate.x,gate.y);await f.locator('[data-portal="'+gate.id+'"]').click();
 await f.locator('[data-npc-id="npc-4bfef109ad68"]').waitFor();await f.locator('[data-cell="'+d.arcadia.x+'_'+d.arcadia.y+'"]').click({button:'right'});
 await f.locator('#scene-npc-card').waitFor();assert.equal(await f.locator('#scene-npc-name').textContent(),'Аркадия');await p.screenshot({path:path.join(__dirname,'out','npc34-arcadia.png')});
 await f.locator('#scene-npc-close').click();
 const placeholder=await f.locator('body').evaluate(()=>MareNpcCatalog.active.map(n=>MareNpcSchedule.effective(n,720,{})).find(n=>n?.sceneId&&!n.sceneId.startsWith('dungeon-')&&!n.hasPortrait));assert.ok(placeholder);
 const entry=await f.locator('body').evaluate((_,id)=>{const root=id.split('-')[0]+'-city';if(root===id)return {root};const gate=MareCityMaps.get(root)?.portals?.find(p=>p.toScene===id);return {root,gate};},placeholder.sceneId);
 await f.locator('#scene-select').selectOption(entry.root);
 if(entry.root!==placeholder.sceneId){assert.ok(entry.gate,'placeholder indoor scene must have real entrance');await walkCity(f,entry.gate.x,entry.gate.y);await f.locator('[data-portal="'+entry.gate.id+'"]').click();}
 await f.locator('[data-npc-id="'+placeholder.id+'"]').waitFor();await f.locator('[data-cell="'+placeholder.x+'_'+placeholder.y+'"]').click({button:'right'});
 await f.locator('#scene-npc-card').waitFor();assert.match(await f.locator('#scene-npc-portrait').textContent(),/Временный образ/);
 await p.screenshot({path:path.join(__dirname,'out','npc34-placeholder.png')});
 await p.close();assert.deepEqual(H.issues,[]);
 console.log('PASS 539 stored roster records, 538 physical NPCs and one legacy alias, 539 placed/0 unplaced, source harbour ship separated, '+d.portraits.length+' exact referenced portrait assets decode, canon Arcadia/Belethor, split names, neutral placeholders, no movement write');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
