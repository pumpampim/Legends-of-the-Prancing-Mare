const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[mage,ally],H,code}=await S.setupSession({players:[
  {uid:'p1',name:'Маг',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:16,wis:14,cha:10}},
  {uid:'p2',name:'Союзник',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:10,wis:10,cha:10}}
 ]});
 const sess=()=>H.store['sessions/'+code].doc;
 const sheet=uid=>H.store['characters/'+uid].doc;
 const ward=uid=>sheet(uid).activeTimedEffects?.find(e=>e.ward);
 const queue=()=>sess().participants.p2.pendingStatusEffects||[];
 const tick=()=>sess().sessionTickCounter||0;
 const send=e=>gm.evaluate(([code,e])=>firebase.firestore().doc('sessions/'+code).update({'participants.p2.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion(e)}),[code,e]);
 try {
  const id=await mage.evaluate(()=>{
   finishCreation();learnSpellIntoBook('restor','Малый оберег');
   const i=skillNames.indexOf('Восстановление'),j=fullPerksManifest['Восстановление'].findIndex(p=>p.name==='Двойное восстановление');
   document.querySelector('#perk-'+i+'-'+j+'-1').checked=true;applyPerks();updateAll();saveLocalStorage(true);
   return customSpells.find(s=>s.name==='Малый оберег').id;
  });
  await ally.evaluate(()=>{finishCreation();updateAll();document.getElementById('cur-mp').value=10;saveLocalStorage(true);});
  await S.until('ally sheet',()=>sheet('p2').wardResistBase&&Number(sheet('p2').vitals[1])===10);
  const baseRes=sheet('p2').resistances.physical;
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'mage',name:'Враг',curHp:500,maxHp:500,curMp:1000,maxMp:1000,weaponDmg:40,spells:[{name:'Молния',dmg:40,cost:10}]}]}),code);
  await mage.waitForFunction(()=>inCombatNow());
  async function cast(target,enhanced){
    return mage.evaluate(([id,target,enhanced])=>{
      const sel=document.querySelector('#card-'+id+' .spell-target-select');populateSpellTargetSelect(sel);sel.value=target;
      document.getElementById('cur-mp').value=200;castCustomSpell(id,enhanced);
      return Number(document.getElementById('cur-mp').value);
    },[id,target,enhanced]);
  }
  async function advance({waitAlly=true}={}){
    const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));await mage.waitForFunction(n=>gameTurn===n,t.turn);
    if(waitAlly)await ally.waitForFunction(n=>gameTurn===n,t.turn);
  }
  let wardTemplate;
  for(const [enh,cap] of [[false,40],[true,88]]){
   await cast('self',enh);
   await S.until('self ward',()=>ward('p1')?.ward.left===cap);
   assert.equal(ward('p1').turnsRemaining,1);
   assert.equal(ward('p1').ward.endsAtTick,tick()+1);
   if(enh)wardTemplate=JSON.parse(JSON.stringify(ward('p1')));
   await advance();await S.until('self ward expires',()=>!ward('p1'));
  }
  // All wards are caster-only. A stale/forged target option is also refused.
  const refused=await mage.evaluate(id=>{
    const sel=document.querySelector('#card-'+id+' .spell-target-select');populateSpellTargetSelect(sel);
    const listed=[...sel.options].some(o=>o.value==='ally:p2');
    sel.add(new Option('Устаревшая цель','ally:p2'));sel.value='ally:p2';
    document.getElementById('cur-mp').value=200;
    const state=()=>({mp:+document.getElementById('cur-mp').value,action:combatMarks.attack,xp:JSON.stringify(skillProgress)});
    const before=state();castCustomSpell(id,true);return {listed,before,after:state()};
  },id);
  assert.equal(refused.listed,false);assert.deepEqual(refused.before,refused.after);assert.equal(queue().length,0);
  // Old saves may still contain an incoming ward payload. Preserve receipt
  // idempotency/expiry coverage without enabling any new allied cast.
  const legacy=(id)=>({...wardTemplate,id,ward:{...wardTemplate.ward,endsAtTick:tick()+1}});
  H.sleep(ally);await send(legacy('legacy-ward-1'));
  await S.until('legacy ward queued',()=>queue().some(e=>e.ward));
  const effect=queue().find(e=>e.ward);
  assert.equal(effect.ward.left,88);assert.equal(effect.ward.endsAtTick,tick()+1);
  assert.equal(effect.turnsRemaining,1);
  H.wake(ally);
  await S.until('atomic ally ward',()=>ward('p2')?.ward.left===88&&!queue().length);
  await ally.waitForFunction(()=>activeTimedEffects.some(e=>e.ward?.left===88));
  await S.until('master resistance reflects armor',()=>sheet('p2').resistances.physical>baseRes);
  const remaining=await ally.evaluate(()=>{const w=activeTimedEffects.find(e=>e.ward);gridAoeHit({dmg:40,dmgType:'shock',from:'Площадная молния'});return w.ward.left;});
  assert.equal(remaining,48);
  await S.until('absorbed ward saved',()=>ward('p2')?.ward.left===48);
  await send(effect);await S.until('duplicate cleared',()=>!queue().length);
  assert.equal(ward('p2').ward.left,48);
  await ally.reload();await ally.waitForFunction(()=>CloudSync.isDataReady()&&activeTimedEffects.some(e=>e.ward?.left===48));
  // Disconnected sheet still holds the old ward; GM must not use it after its deadline.
  H.sleep(ally);await advance({waitAlly:false});
  assert.equal(ward('p2').ward.left,48);
  const phys=await mage.evaluate(([sheet,code,tick])=>StCombat.wardPhysicalResist(sheet,code,tick),[sheet('p2'),code,tick()]);
  assert.equal(phys,baseRes);
  const hp=Number(sheet('p2').vitals[0]),mp=Number(sheet('p2').vitals[1]);
  const res=await S.gmAttack(gm,'mage','p2','spell:0',{tries:20});
  assert.ok(res.some(r=>r.hit));
  await S.until('expired shield no longer absorbs',()=>Number(sheet('p2').vitals[0])<hp);
  assert.equal(Number(sheet('p2').vitals[1]),mp);
  H.wake(ally);await S.until('expired ward removed after reconnect',()=>!ward('p2'));
  // An actual cast delivered after the next turn is obsolete.
  // Hold session reads at the fake server, including retries of transactions
  // that had already started before the ally went offline.
  const releaseReads=H.holdReads(ally,'sessions/'+code);
  H.sleep(ally);
  try {
   await send(legacy('legacy-ward-2'));await S.until('late ward queued',()=>queue().some(e=>e.ward));
   const late=queue().find(e=>e.ward);assert.equal(late.ward.endsAtTick,tick()+1);
   await advance({waitAlly:false});await S.until('deadline committed',()=>tick()>=late.ward.endsAtTick);
   assert.equal(ward('p2'),undefined,'offline ally did not apply the queued ward');
  } finally {releaseReads();H.wake(ally);}
  await S.until('expired queue acknowledged',()=>!queue().length);
  assert.equal(ward('p2'),undefined);
  await send(legacy('legacy-ward-3'));
  await S.until('new legacy receipt after expiry',()=>ward('p2')?.ward.left===88);
  console.log('PASS ordinary/enhanced self, ally cast refused, legacy ward receipt, duplicate no refill, reconnect, offline expiry at GM, late delivery and fresh ID');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
