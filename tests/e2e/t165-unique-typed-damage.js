const assert = require('node:assert/strict');
const S = require('./setup');
(async () => {
    const { gm, players: [pc], H, code } = await S.setupSession();
    const session = () => H.store['sessions/' + code].doc;
    const cases = [
      {id:'sister',name:'Сестра',slot:'melee',parts:[{type:'bleed',dmg:15}],resist:{physical:100,bleed:20},loss:12},
      {id:'old-sword',name:'Старый меч Хайварра',slot:'melee',parts:[{type:'true',dmg:15}],resist:{physical:100},loss:15},
      {id:'elements',name:'Окин',slot:'melee',parts:[{type:'fire',dmg:30},{type:'frost',dmg:30},{type:'shock',dmg:30}],resist:{physical:100,magic:10,fire:40,frost:90,shock:0},loss:42},
      {id:'bow',name:'Лук Анги',slot:'ranged',parts:[{type:'frost',dmg:10}],resist:{physical:100,frost:40},loss:6},
      {id:'zephyr',name:'Зефир',slot:'ranged',parts:[{type:'frost',dmg:15}],resist:{physical:100,frost:40},loss:9},
      {id:'beast',name:'Лук охоты',slot:'ranged',kind:'animal',parts:[{type:'physical',dmg:20}],resist:{},bonus:20},
      {id:'living',name:'Лук охоты',slot:'ranged',kind:'people',parts:[],resist:{},bonus:0},
      {id:'nord',name:'Вересковый гейс',slot:'melee',race:'Норд',parts:[{type:'physical',dmg:10}],resist:{},bonus:10},
      {id:'unknown-race',name:'Вересковый гейс',slot:'melee',parts:[],resist:{},bonus:0},
      {id:'cold-goldur',name:'Чёрный лук Голдура',slot:'ranged',parts:[{type:'frost',dmg:20}],resist:{physical:80,arrow:20,frost:50},loss:10},
      {id:'ice-machines',name:'Ледяная ярость',slot:'melee',kind:'automaton',parts:[{type:'frost',dmg:40}],resist:{physical:100,frost:50},loss:20},
      {id:'ice-people',name:'Ледяная ярость',slot:'melee',kind:'people',parts:[],resist:{physical:100},loss:0},
      {id:'mechanism',name:'Нулевая шестерня',slot:'melee',kind:'automaton',parts:[{type:'physical',dmg:35}],resist:{},bonus:35},
      {id:'chance',name:'Дубинка защитка',slot:'melee',parts:[{type:'fire',dmg:25},{type:'shock',dmg:25}],dice:[0.99,0,0.2,0.8,0.2],resist:{physical:100},loss:50},
      {id:'restore',name:'Бальшой Молат',slot:'melee',parts:[],resist:{physical:100},loss:0,mana:true},
      {id:'miss',name:'Сестра',slot:'melee',miss:true,parts:[],resist:{},loss:0}
    ];
    try {
      await pc.evaluate(cases => {
        finishCreation();
        const arrows = {itemId:"arrow-test",name:"Стрела для теста",count:10,ammoDmg:1,weight:0};
        const quiver = {itemId:"quiver-test",name:"Колчан для стрел",count:1,sheathKind:"quiverArrows"};
        playerInventory.push(arrows,quiver); sheathEquip("belt1",quiver.itemId); equippedSlots.ammo=arrows.itemId;
        for (const c of cases) {
          if (playerInventory.some(i=>i.name===c.name)) continue;
          const p = window.uniqueWeaponsData.find(i=>i.name===c.name);
          playerInventory.push({itemId:p.name,name:p.name,count:1,slot:p.slot,weaponType:p.weaponType,weaponDmg:p.damage,weight:p.weight,effect:'старое описание'});
        }
      },cases);
      await gm.evaluate(([code,cases])=>firebase.firestore().doc('sessions/'+code).update({
        enemies:cases.map(c=>({id:c.id,name:c.id,curHp:100,maxHp:100,resist:c.resist,kind:c.kind||'people',corpseRace:c.race||''}))
      }),[code,cases]);
      await pc.waitForFunction(n=>CloudSync.getSessionData()?.enemies?.length===n,cases.length);
      const turn=async()=>{
        const result=await gm.evaluate(()=>gmAdvanceTurn('turn'));
        assert.equal(result.skipped,false);
        await pc.waitForFunction(n=>gameTurn===n,result.turn);
        await S.until('эффекты обработаны',()=>session().enemyTickDone===session().sessionTickCounter);
      };
      for(let i=0;i<cases.length;i++){
        const c=cases[i]; if(i) await turn();
        assert.equal(await pc.evaluate(c=>applyItemToSlot(playerInventory.find(j=>j.name===c.name),c.slot),c),true,c.id);
        await pc.evaluate(()=>saveLocalStorage(true));
        await turn();
        const actual=await pc.evaluate(c=>{
          renderAttackTargetSelect();
          document.getElementById('attack-target-select').value=c.id;
          document.getElementById('attack-action-select').value=c.slot;
          const orig=Math.random,dice=c.dice|| (c.miss?[0,0.99]:[0.99,0,0.2,0.99]);
          if(c.mana){document.getElementById('cur-mp').value=0;updateVitalBars();saveLocalStorage(true);}
          Math.random=()=>dice.length?dice.shift():orig();
          try{rollPlayerAttack();}finally{Math.random=orig;}
          if(!pendingPlayerAttack)return null;
          attackStepNext();
          return {base:pendingPlayerAttack.dmg,parts:pendingPlayerAttack.intrinsicHit?.components||[],preview:document.getElementById('attack-preview-line').textContent};
        },c);
        if(c.miss){assert.equal(actual,null,c.id);continue;}
        assert.ok(actual,c.id);
        assert.deepEqual(actual.parts,c.parts,c.id);
        if(c.bonus!=null)c.loss=Math.round(actual.base)+c.bonus;
        assert.match(actual.preview,new RegExp('останется ~'+(100-c.loss)+'/'),c.id);
        await pc.evaluate(()=>{applyPlayerAttackDamage();applyPlayerAttackDamage();});
        await pc.waitForFunction(()=>pendingPlayerAttack===null);
        assert.equal(session().enemies[i].curHp,100-c.loss,c.id);
        if(c.mana)assert.equal(await pc.evaluate(()=>+document.getElementById('cur-mp').value),20);
      }
      await pc.reload();
      await pc.waitForFunction(()=>CloudSync.isDataReady());
      for(const c of cases){const e=session().enemies.find(e=>e.id===c.id);assert.equal(e.curHp,100-c.loss,c.id+' after reload');}
      await pc.waitForFunction(cases=>CloudSync.isDataReady()&&cases.every(c=>CloudSync.getSessionData()?.enemies?.find(e=>e.id===c.id)?.curHp===100-c.loss),cases);
      assert.deepEqual(H.issues,[]);
      console.log('OK: bleed, true, three elements, bow, miss, old inventory, duplicate confirmation and reload');
    } finally {await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
