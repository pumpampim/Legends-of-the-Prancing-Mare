const assert=require('node:assert/strict'),S=require('./setup');(async()=>{
 const {gm,H,code}=await S.setupSession({worldMode:'individual'}),read=()=>H.store['sessions/'+code].doc;
 try{
  const catalog=await gm.evaluate(()=>MareNpcServices.profiles()),available=catalog.filter(p=>p.cityId&&!p.conditional),holds=[...new Set(available.map(p=>p.hold))];
  assert.equal(holds.length,10);assert.ok(available.length>=100);
  for(const hold of holds){await gm.evaluate(h=>{document.getElementById('merchant-hold-select').value=h;renderMerchantTypeSelect();return openHoldMerchants();},hold);}
  const missing=available.filter(p=>!H.store['sessions/'+code+'/npcMerchantStocks/'+p.npcId]?.doc.items?.length).map(p=>p.name);
  assert.deepEqual(missing,[]);const dir=read().merchantDirectory;assert.equal(Object.keys(dir).length,available.length);assert(Object.values(dir).every(s=>!('items' in s)));
  assert(Object.values(dir).every(s=>Number.isSafeInteger(H.store['sessions/'+code+'/npcMerchantStocks/'+s.npcId].doc.gold)));
  // Directory stays small compared to a single all-stock session document.
  const bytes=Buffer.byteLength(JSON.stringify(dir));assert.ok(bytes<100000);
  assert.deepEqual(H.issues,[]);
  console.log('PASS independently stocked '+available.length+' public merchants across all 10 holds; directory '+bytes+' bytes, '+catalog.length+' catalog profiles including conditional/dungeon');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
