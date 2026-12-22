const S = require('./setup');
(async () => {
  const { gm, players, code, H, wait } = await S.setupSession({});
  const [p1] = players;
  await gm.evaluate(() => firebase.firestore().collection('characters').doc('p1').update({ guildsData: { 'Гильдия воров': { member: true, orders: 4 } } }));
  await wait(1500);
  const g0=Number(H.store['characters/p1'].doc.gold);
  await p1.evaluate(()=>{playerQuests.push({id:'qa',title:'A',guild:'Гильдия воров',status:'review'},{id:'qb',title:'B',guild:'Гильдия воров',status:'review'});saveLocalStorage(true);});
  await S.until('quests saved',()=>H.store['characters/p1'].doc.playerQuests?.some(q=>q.id==='qb'));
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({questDecisions:[{uid:'p1',questId:'qa',ok:true},{uid:'p1',questId:'qb',ok:true}]}),code);
  await S.until('guild milestone',()=>H.store['characters/p1'].doc.guildsData['Гильдия воров'].orders===6);
  const c=H.store['characters/p1'].doc,r={goldGain:Number(c.gold)-g0,hoods:c.inventory.filter(i=>/Умелого вора/.test(i.name)).map(i=>i.name+'×'+i.count)};
  if(r.goldGain!==500||r.hoods.length!==4||r.hoods.some(i=>!i.endsWith('×1')))throw Error('Incorrect milestone: '+JSON.stringify(r));
  console.log(JSON.stringify(r), 'cloud orders', JSON.stringify(H.store['characters/p1'].doc.guildsData));
  await H.close();
})();
