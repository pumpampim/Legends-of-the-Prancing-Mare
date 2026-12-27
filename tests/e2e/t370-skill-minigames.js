const assert=require('node:assert/strict'),path=require('node:path'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('index.html',{uid:'skill-minigame',email:'minigame@x',displayName:'Испытатель'},{viewport:{width:1920,height:1080}});
 await p.waitForFunction(()=>CloudSync.isDataReady());await p.evaluate(()=>{dismissOnboarding();document.getElementById('char-name').value='Испытатель';finishCreation();updateAll();saveLocalStorage(true);stForceSave();openTab({currentTarget:document.querySelector('button[onclick="openTab(event, \'tab10\')"]')},'tab10');});
 await p.locator('#st-save-badge.st-save-saved').waitFor({state:'attached'});await p.evaluate(()=>{addToInventory('Отмычка','Отмычка',3,.1,'Походное снаряжение');updateAll();saveLocalStorage(true);stForceSave();});await p.waitForFunction(()=>countInInventory('Отмычка')===3);
 const model=await p.evaluate(()=>{const C=MareSkillChallenge,a=C.profile(0,0,3),b=C.profile(90,5,3);return {a,b,grades:[.5,.57,.64,.69,.8].map(x=>C.grade(x,.5,.1)),bounded:[C.modifier(-99),C.modifier(99),C.modifier(NaN)]};});
 assert(model.b.half>model.a.half);assert.deepEqual(model.grades,[2,1,0,-1,-2]);assert.deepEqual(model.bounded,[-2,2,0]);
 const snapshot=()=>p.evaluate(()=>({picks:countInInventory('Отмычка'),gold:Number(document.getElementById('char-gold').value),last:diceHistory[0],history:diceHistory.length}));
 const start=await snapshot();assert.equal(start.picks,3);
 // Model a delayed presentation frame without changing the app's difficulty:
 // the later mathematical position would be perfect, but the display still
 // shows the original miss. Commit must score the frame the player saw.
 const delayed=await p.evaluate(()=>{const random=Math.random,now=performance.now.bind(performance),descriptor=Object.getOwnPropertyDescriptor(performance,'now');let score=null;try{Math.random=()=>.5;MareSkillChallenge.open('lock',{skill:0,dex:0,difficulty:0},v=>score=v);const arena=document.querySelector('.skill-challenge-arena'),shown=+arena.dataset.grade;Object.defineProperty(performance,'now',{configurable:true,value:()=>now()+MareSkillChallenge.profile(0,0,0).period/4});document.getElementById('skill-challenge-commit').click();return {shown,score};}finally{Math.random=random;if(descriptor)Object.defineProperty(performance,'now',descriptor);else delete performance.now;}});
 assert.deepEqual(delayed,{shown:-2,score:-2});assert.deepEqual(await snapshot(),start);
 // Use Playwright virtual animation time for precision assertions. A real
 // Chromium frame can otherwise skip the narrow +2 interval under CI load.
 await p.clock.install();
 async function seekAccurate(commit=false){
  const next=await p.evaluate(()=>Date.now()+5000);
  await p.clock.pauseAt(next);
  try{
   for(let i=0;i<270;i++){
    const grade=await p.evaluate(()=>Number(document.querySelector('.skill-challenge-arena')?.dataset.grade));
    if(grade===2){
     if(commit)await p.evaluate(()=>document.getElementById('skill-challenge-commit').click());
     return;
    }
    await p.clock.runFor(16);
   }
   assert.fail('Rendered pointer never reached +2 in a full animation period');
  }finally{await p.clock.resume();}
 }
 const lock=p.locator('button[onclick="stOpenLockChallenge()"]'),theft=p.locator('button[onclick="stOpenTheftChallenge()"]'),box=p.locator('#skill-challenge');
 await lock.click();await box.waitFor();
 const inspectVisual=async(kind,width,height)=>{
  const facts=await box.evaluate((d,{kind,width,height})=>{const b=d.getBoundingClientRect(),a=d.querySelector('.skill-challenge-arena'),commit=d.querySelector('#skill-challenge-commit'),plain=d.querySelector('#skill-challenge-plain');return {width:b.width,height:b.height,scroll:d.scrollWidth>Math.ceil(d.clientWidth)+1,commit:commit.getBoundingClientRect().height,plain:plain.getBoundingClientRect().height,visible:getComputedStyle(a).display!=='none',type:a.classList.contains(kind),images:[...d.querySelectorAll('img')].every(i=>i.complete&&i.naturalWidth>0),picks:[...d.querySelectorAll('.skill-metric')].some(m=>m.textContent.includes('Отмычки3'))};},{kind,width,height});
  assert(facts.width<=width&&facts.height<=height&&!facts.scroll&&facts.commit>=44&&facts.plain>=44&&facts.type&&facts.visible&&facts.images);
  if(kind==='lock')assert(facts.picks);
 };
 await inspectVisual('lock',1920,1080);
 assert.equal(await box.locator('svg.skill-lock-dial .skill-lock-tension').count(),1);
 assert.equal(await box.locator('svg.skill-lock-dial .skill-pick').count(),1);
 await seekAccurate();
 await p.screenshot({path:path.join(__dirname,'out','lock-minigame-desktop.png')});
 await box.locator('.skill-challenge-close').click();assert.equal(await box.count(),0);assert.deepEqual(await snapshot(),start);
 async function accurate(){
  await seekAccurate(true);
  await box.waitFor({state:'detached'});
 }
 await p.setViewportSize({width:390,height:844});await p.locator('#lock-tier').selectOption('0');await lock.click();await box.waitFor();await inspectVisual('lock',390,844);await p.screenshot({path:path.join(__dirname,'out','lock-minigame-mobile.png')});await p.setViewportSize({width:1920,height:1080});await p.evaluate(()=>Math.random=()=>.99);await accurate();const won=await snapshot();assert.equal(won.picks,3);assert.equal(won.last.roll,20);assert.equal(won.last.verdict,true);assert.match(await p.locator('#lock-result').innerText(),/\+ 2 \(точность мини-игры\)/);
 await p.locator('#lock-tier').selectOption('3');await lock.click();await box.waitFor();await p.evaluate(()=>Math.random=()=>0);await accurate();const failed=await snapshot();assert.equal(failed.picks,2);assert.equal(failed.last.roll,1);assert.equal(failed.last.verdict,false);assert.equal(failed.last.dc,17);assert.match(await p.locator('#lock-result').innerText(),/\+ 2 \(точность мини-игры\)/);assert.match(await p.locator('#lock-result').innerText(),/Отмычка сломалась/);
 await p.setViewportSize({width:390,height:844});await p.locator('#theft-victim').selectOption('beggar');await p.locator('#theft-victim-name').fill('Бренуин');await p.locator('#theft-what').selectOption('purse');await p.locator('#theft-town').uncheck();
 await theft.click();await box.waitFor();await p.locator('.skill-theft-large-item').evaluate(i=>i.decode());await inspectVisual('theft',390,844);
 assert.match(await box.locator('.skill-theft-item-name').textContent(),/Кошелёк/);
 assert.match(await box.locator('.skill-theft-large-item').getAttribute('src'),/img\/ui\/pocket-purse\.svg$/);
 await p.screenshot({path:path.join(__dirname,'out','pickpocket-minigame-mobile.png')});
 const before=await snapshot();await p.evaluate(()=>Math.random=()=>.99);await accurate();const stolen=await snapshot();assert(stolen.gold>before.gold);assert.equal(stolen.last.roll,20);assert.equal(stolen.last.verdict,true);assert.match(await p.locator('#theft-result').innerText(),/точность мини-игры \+2/);
 // Explicit ordinary tabletop roll remains available (no extra modifier).
 await p.locator('#lock-tier').selectOption('0');await lock.click();await box.waitFor();await p.locator('#skill-challenge-plain').click();assert.doesNotMatch(await p.locator('#lock-result').innerText(),/точность мини-игры/);
 assert.equal(await p.evaluate(()=>MareSkillChallenge.active()),false);assert.deepEqual(H.issues,[]);
 console.log('PASS hybrid lock and pocket timing UI, character skill scales window, actual d20 and bounded precision, failed expert breaks one pick, cancellation no change, ordinary check, Skyrim-like original lock & purse, desktop and mobile fit');
 }finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
