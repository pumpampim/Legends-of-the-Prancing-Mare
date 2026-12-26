const assert=require('node:assert/strict'),path=require('node:path'),H=require('./lib');
(async()=>{await H.launch();try{
 const p=await H.openPage('game-scene.html',{uid:'griphero',email:'grip@x',displayName:'Герой'},{viewport:{width:1440,height:1000}});
 await p.locator('#scene-character-btn').click();
 const pane=p.locator('#scene-character'),figure=pane.locator('[data-full-actor-race]');
 await figure.waitFor({state:'visible'});
 await p.evaluate(async()=>{await Promise.all([...document.querySelectorAll('#scene-character svg image')].map(e=>{const im=new Image();im.src=e.getAttribute('href');return im.decode()}));});
 await pane.screenshot({path:path.join(__dirname,'out','paperdoll-grip-demo.png')});
 const demo=await figure.evaluate(e=>({helm:e.querySelector('[data-full-layer=head]').getAttribute('href'),sword:e.querySelector('[data-actor-held=meleeWeapon]').getAttribute('href'),grip:e.querySelector('[data-actor-held=meleeWeapon]').getAttribute('data-grip-anchor'),fingers:!!e.querySelector('[data-full-grip=meleeWeapon]')}));
 assert(demo.helm.endsWith('/iron-helm.webp'));assert(demo.sword.endsWith('/iron-sword.webp'));assert.equal(demo.grip,'85,274');assert(demo.fingers);
 const issues=await p.evaluate(()=>{
  const host=document.createElement('div');host.id='rig-test';document.body.append(host);
  const errors=[];
  for(const [key,a] of Object.entries(MareFullActorAnchors)){
   const [raceId,gender]=key.split('-');
   MareFullActorVisual.build(host,{raceId,gender,equipment:[{id:'helmet',name:'Железный шлем',material:'iron',variant:'iron-helm'},{id:'meleeWeapon',visualKind:'sword',material:'iron',variant:'iron-sword'},{id:'meleeWeaponOffhand',visualKind:'dagger',material:'glass',variant:'glass-dagger'}]});
   for(const [i,id] of ['meleeWeapon','meleeWeaponOffhand'].entries()){
    const weapon=host.querySelector('[data-actor-held='+id+']'),grip=host.querySelector('[data-full-grip='+id+']');
    if(weapon?.getAttribute('data-grip-anchor')!==a.grips[i].join(',')||!grip||!(weapon.compareDocumentPosition(grip)&Node.DOCUMENT_POSITION_FOLLOWING))errors.push(key+':'+id);
   }
   if(host.querySelector('[data-full-layer=head]')?.getAttribute('data-head-anchor')!==a.head.slice(0,2).join(','))errors.push(key+':head');
  }
  host.remove();return errors;
 });assert.deepEqual(issues,[]);
 assert.deepEqual(H.issues,[]);
 console.log('PASS demo material-specific helm and sword, measured face and grips with finger occlusion on all twenty bodies');
 }finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
