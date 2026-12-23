const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const session=()=>H.store['sessions/'+code].doc;
 const cases=[
 {id:'axe',name:'Железный боевой топор',skill:0,perk:7,rank:2,resist:{physical:100},bleed:10,true:0,loss:10},
 {id:'immune',name:'Железный боевой топор',skill:0,perk:7,rank:2,resist:{physical:100,bleed:100},bleed:10,true:0,loss:0},
 {id:'spear',name:'Железное копье',skill:0,perk:6,rank:2,resist:{physical:100,bleed:50},bleed:10,true:10,loss:15},
 {id:'pike',name:'Железная пика',skill:1,perk:2,rank:1,resist:{physical:100,bleed:50},bleed:8,true:8,loss:12},
 {id:'power',name:'Железная секира',skill:1,perk:3,rank:1,power:true,resist:{physical:100},bleed:15,true:0,loss:15}
 ];
 try{
  await pc.evaluate(cases=>{
   finishCreation();for(const c of cases){const p=[...window.weaponRecipes,...window.weaponsNonCraftable].find(i=>i.name===c.name);if(!playerInventory.some(i=>i.name===c.name)) playerInventory.push({...p,itemId:p.name,count:1,slot:'melee',weaponDmg:p.damage});}
  },cases);
  for(const c of cases){
   await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[]}),code);await pc.waitForFunction(()=>!inCombatNow());
   await pc.evaluate(c=>{
    for(const box of document.querySelectorAll('.perk-checkbox[data-skillidx="0"],.perk-checkbox[data-skillidx="1"]'))box.checked=(+box.dataset.skillidx===c.skill && +box.dataset.perkidx===c.perk && +box.dataset.step===c.rank);
    applyPerks();if(!applyItemToSlot(playerInventory.find(i=>i.name===c.name),'melee'))throw Error(c.name);
    document.getElementById('chk-power-attack').checked=!!c.power;saveLocalStorage(true);
   },c);
   await gm.evaluate(([code,c])=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:c.id,name:c.id,curHp:100,maxHp:100,kind:'people',resist:c.resist,statusEffects:[{id:'p',name:'Доп защита',turns:null,res:{physical:25}}]}]}),[code,c]);
   const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));await pc.waitForFunction(([n,id])=>gameTurn===n&&CloudSync.getSessionData()?.enemies?.[0]?.id===id,[t.turn,c.id]);
   await S.until('эффекты обработаны',()=>session().enemyTickDone===session().sessionTickCounter);
   const r=await pc.evaluate(c=>{
    renderAttackTargetSelect();document.getElementById('attack-target-select').value=c.id;document.getElementById('attack-action-select').value='melee';
    const orig=Math.random,dice=[0.99,0];Math.random=()=>dice.length?dice.shift():orig();try{rollPlayerAttack();}finally{Math.random=orig;}
    if(!pendingPlayerAttack)throw Error('miss');attackStepNext();return {calc:window.lastWeaponCombatCalc,perks:{axe:window.perkBonuses.axeBleedDamage,spear:window.perkBonuses.spearBleedDamage,pike:window.perkBonuses.pikeBleedDamage},parts:pendingPlayerAttack.intrinsicHit?.components,true:pendingPlayerAttack.trueDmg,preview:document.getElementById('attack-preview-line').textContent};
   },c);
   assert.deepEqual(r.parts,[{type:'bleed',dmg:c.bleed}],c.id+JSON.stringify(r));assert.equal(r.true,c.true,c.id);assert.match(r.preview,new RegExp('останется ~'+(100-c.loss)+'/'),c.id);
   await pc.evaluate(()=>applyPlayerAttackDamage());await pc.waitForFunction(()=>pendingPlayerAttack===null);
   assert.equal(session().enemies[0].curHp,100-c.loss,c.id);
  }
  assert.deepEqual(H.issues,[]);
  console.log('OK: perk bleed separately resisted, spear and pike true damage unaffected by armor/ward, power scaling preserved');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
