const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),S=require('./setup');
const root=path.join(__dirname,'..','..');
(async()=>{
 global.window={};require(path.join(root,'art-data.js'));require(path.join(root,'spell-data.js'));
 const ui=fs.readdirSync(path.join(root,'img/ui')).filter(x=>x.endsWith('.webp'));
 const spell=Object.values(window.spellsData).flatMap(r=>Object.values(r).flat()).map(s=>window.spellArtUrl(s.name));
 A.equal(ui.length,85);A.equal(spell.length,191);A.equal(new Set(spell).size,191);
 for(const [dir,files] of [['ui',ui],['spells',spell.map(x=>x.split('/').pop().split('?')[0])]]){
  const hashes=files.map(n=>{const b=fs.readFileSync(path.join(root,'img',dir,n));A.equal(b.subarray(8,12).toString(),'WEBP');return crypto.createHash('sha256').update(b).digest('hex')});
  A.equal(new Set(hashes).size,files.length,dir+' unique bitmap symbols');
 }
 const {gm,players:[p],H}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Астрид',race:'nord'}],screen:{viewport:{width:1440,height:900}}});
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);addCustomSpell('restor',{id:'icon-heal',school:'restor',name:'Лечение',baseCost:20,desc:'',favorite:true});addCustomSpell('destr',{id:'icon-fire',school:'destr',name:'Пламя',baseCost:30,desc:'',favorite:true});saveSpellsAndRefresh();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity()});
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('.cell.current').waitFor();
  const boot=f.locator('.turn img');await boot.evaluate(e=>e.decode());A.equal(await boot.evaluate(e=>e.naturalWidth),96);A.match(await boot.getAttribute('src'),/boot\.webp\?v=/);
  await p.screenshot({path:path.join(__dirname,'out','icons-desktop-city.png')});
  await f.locator('[data-action=spells]').click();await f.locator('[data-look-key=icon-heal]').click();
  const art=f.locator('.look-spell-heading img');await art.evaluate(e=>e.decode());A.match(await art.getAttribute('src'),/img\/spells\/lechenie\.webp\?v=icons-1030/);A.equal(await art.evaluate(e=>e.naturalWidth),96);
  await p.screenshot({path:path.join(__dirname,'out','icons-desktop-book.png')});
  await p.setViewportSize({width:390,height:844});A.equal(await f.locator('body').evaluate(()=>document.documentElement.scrollWidth),390);await p.screenshot({path:path.join(__dirname,'out','icons-mobile-book.png')});
  await f.locator('#scene-look-close').click();await p.screenshot({path:path.join(__dirname,'out','icons-mobile-city.png')});
  const all=await p.locator('body').evaluate(async(el,urls)=>{let canvas=document.createElement('canvas');canvas.width=canvas.height=96;let ctx=canvas.getContext('2d');const bad=[];for(const url of urls){const im=new Image;im.src=url;try{await im.decode();if(im.naturalWidth!==96||im.naturalHeight!==96)bad.push(url);if(url.includes('/ui/')){ctx.clearRect(0,0,96,96);ctx.drawImage(im,0,0);if(ctx.getImageData(0,0,1,1).data[3]!==0)bad.push(url+' opaque corner')}}catch(e){bad.push(url)}}return bad},[...ui.map(n=>'img/ui/'+n+'?v=icons-1030'),...spell]);
  A.deepEqual(all,[]);A.deepEqual(H.issues,[]);console.log('PASS 85 transparent UI and 191 spell icons, all decoded and distinct; scene movement, spell detail and mobile display');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
