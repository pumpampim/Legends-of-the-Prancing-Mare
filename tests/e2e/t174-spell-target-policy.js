const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession({players:[
  {uid:'p1',name:'Маг',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:16,wis:14,cha:10}},
  {uid:'p2',name:'Союзник',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:10,wis:10,cha:10}}
 ]});
 try{
  const c=[['restor','Быстрое лечение'],['restor','Излечение от ран'],['restor','Малый оберег'],['alter','Дубовая плоть'],['alter','Магическая броня'],['alter','Магическая броня на цель'],['alter','Трансмутация мускулы на себя'],['alter','Трансмутация мускулы на цель'],['illus','Невидимость'],['restor','Исцеляющие руки'],['conj','Призванный меч'],['destr','Огненная руна'],['destr','Молния'],['illus','Страх']];
  const result=await pc.evaluate(c=>{
   finishCreation();for(const [school,name] of c) learnSpellIntoBook(school,name);
   activeSummons.push({id:'living',category:'pet',name:'Волк',kind:'animal',curHp:10,maxHp:100,permanent:true});
   const rows=[];
   for(const [school,name] of c){
    const id=customSpells.find(s=>s.name===name).id;
    const sel=document.querySelector('#card-'+id+' .spell-target-select');populateSpellTargetSelect(sel);
    const opts=[...sel.options].map(x=>x.value);
    const mode=spellCardTargetMode(name);
    if(mode==='any'){rows.push({name,opts,mode});continue;}
    const bad=['self','placement','battle'].includes(mode)?['ally:p2','summon:living','weapon:melee','']:['self','summon:living','ally:missing','ally:p1',''];
    for(const target of bad){
      sel.add(new Option('Устаревшая цель',target));sel.value=target;
      document.getElementById('cur-mp').value=900;
      const snapshot=()=>({mp:+document.getElementById('cur-mp').value,hp:+document.getElementById('cur-hp').value,active:JSON.stringify(activeTimedEffects),progress:JSON.stringify(skillProgress),attack:combatMarks.attack});
      const before=snapshot();castCustomSpell(id,false);rows.push({name,target,opts,mode,before,after:snapshot()});
    }
   }
   return rows;
  },c);
  for(const r of result){
   if(['self','placement','battle'].includes(r.mode)){assert.deepEqual(r.opts,['self'],r.name);assert.deepEqual(r.after,r.before,r.name+' '+r.target);}
   else if(r.mode==='ally'){assert.deepEqual(r.opts,['','ally:p2'],r.name);assert.deepEqual(r.after,r.before,r.name+' '+r.target);}
   else if(r.name==='Исцеляющие руки')assert.ok(r.opts.includes('self')&&r.opts.includes('ally:p2')&&r.opts.includes('summon:living'));
  }
  assert.deepEqual(H.issues,[]);
  console.log('OK: personal spells only self; other-player spells only other live participants; stale invalid options do not spend mana, action, skill progress; healing remains flexible');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
