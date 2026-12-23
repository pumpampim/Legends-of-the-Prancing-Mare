const assert=require('node:assert/strict');
const S=require('./setup');
const person=(uid,name,race)=>({uid,name,race,sign:'warrior',stats:{str:16,dex:12,con:14,int:18,wis:16,cha:10}});
(async()=>{
 const {gm,players:[p,k],code,H}=await S.setupSession({players:[person('p1','Норд','nord'),person('p2','Каджит','khajiit')]});
 const read=()=>H.store['sessions/'+code].doc;
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await S.until('light profiles',()=>read().participants.p1.sceneLightProfile&&read().participants.p2.sceneLightProfile?.night);
  const names=await p.evaluate(()=>{
    for(const n of ['Свет свечи','Магический свет'])learnSpellIntoBook('alter',n);
    addToInventory('Факел','Факел',1,1,'Походное снаряжение','',{type:'misc'});
    updateAll();saveLocalStorage(true);
    return Object.fromEntries(customSpells.map(s=>[s.name,s.id]));
  });
  assert.ok(names['Свет свечи']&&names['Магический свет']);
  await S.until('torch in inventory',()=>read().participants.p1.sceneLightProfile.torchPresent);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('fog open',()=>read().sceneControl.fog);
  // Open generic flat field with two players far apart.
  await gm.evaluate(()=>GmGrid._place('p_p1',5,5));await S.until('p1 placed',()=>read().grid.tokens.p_p1);
  await gm.evaluate(()=>GmGrid._place('p_p2',25,25));await S.until('p2 placed',()=>read().grid.tokens.p_p2);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.radius===15);
  await k.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.radius===60);
  await p.setViewportSize({width:390,height:844});
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-torch-toggle').click();
  assert.equal(await f.locator('body').evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.radius===30);
  assert.equal(read().participants.p1.sceneTorch,true);
  const seen=await p.evaluate(()=>CloudSync.sceneSnapshot().fog.explored.length);
  await f.locator('#scene-torch-toggle').click();await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.radius===15);
  assert.ok((await p.evaluate(()=>CloudSync.sceneSnapshot().fog.explored.length))>=seen,'earlier exploration retained when light extinguished');
  await p.locator('#scene-close').click();
  const cast=async n=>p.evaluate(async id=>{
    document.getElementById('cur-mp').value=300;
    const sel=document.querySelector('#card-'+id+' .spell-target-select');populateSpellTargetSelect(sel);sel.value='self';
    await castCustomSpell(id,false);saveLocalStorage(true);
    const eff=activeTimedEffects.find(e=>e.effectName===customSpells.find(s=>s.id===id).name);return eff&&{id:eff.id,turns:eff.turnsRemaining};
  },names[n]);
  const candle=await cast('Свет свечи');assert.equal(candle.turns,10);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.radius===30);
  // A magic light cast creates a one-time placement action. The existing
  // spell timer, not a second payment, controls its expiry.
  await p.evaluate(()=>{combatMarks={};});
  const magic=await cast('Магический свет');assert.equal(magic.turns,12);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.lightActions?.magelightReady);
  await p.locator('#scene-entry').click();await f.locator('#scene-magic-light').click();await f.locator('[data-cell="11_5"]').click();
  await S.until('magelight placed',()=>read().grid.lights?.['magic-p1']?.x===11);
  assert.equal(read().grid.lights['magic-p1'].radius,30);
  await p.waitForFunction(()=>!CloudSync.sceneSnapshot()?.lightActions?.magelightReady);
  const mp=await p.evaluate(()=>Number(document.getElementById('cur-mp').value));assert.equal(mp,220);
  await p.locator('#scene-close').click();
  await p.evaluate(()=>{activeTimedEffects=activeTimedEffects.filter(e=>!['Свет свечи','Магический свет'].includes(e.effectName));updateAll();saveLocalStorage(true);});
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.radius===15);
  assert.ok(!(await p.evaluate(()=>CloudSync.sceneSnapshot().fog.lights)).some(l=>l.x===11&&l.y===5));
  assert.deepEqual(H.issues,[]);
  console.log('PASS 15ft normal, 30ft torch/candle, 60ft night vision, 12-turn stationary magelight, inventory validation and retained exploration');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
