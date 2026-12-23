const S=require('./setup');const assert=require('node:assert/strict');
(async()=>{const {players:[p],H}=await S.setupSession();try{
const out=await p.evaluate(()=>{
 finishCreation();window.alert=()=>{};window.confirm=()=>true;
 let n=0,raw=0,other=0,errors=[];
 for(const [name,ing] of Object.entries(cookingIngredients)){
   const item=allItems.find(i=>i.name===name); if(!item){errors.push(name+' catalogue');continue}
   const edible=/^(Еда|Готовый продукт|Напиток)/.test(ing.category);
   const v={...item,itemId:name,count:1};
   if(isFoodItem(v)!==edible)errors.push(name+' classification');
   if(!edible)continue;n++;
   playerInventory=[];activeTimedEffects=[];godDay={light:0,heavy:0};addToInventory(name,name,1,item.weight,item.category,item.effect||'',{price:item.price,type:item.type});
   const hp=document.getElementById('cur-hp');hp.value=100;eatAnyFood(name);
   if(countInInventory(name)!==0)errors.push(name+' not consumed');
   if(isRawMeat(name)){raw++;if(+hp.value!==90)errors.push(name+' raw hp '+hp.value);}
   else other++;
 }
 const honey=allItems.find(i=>i.name==='Пчелиный мёд');playerInventory=[];activeTimedEffects=[];addToInventory(honey.name,honey.name,1,honey.weight,honey.category,honey.effect);
 eatAnyFood(honey.name);
 return {n,raw,other,errors,honey:getActiveEffectBonuses().hp};
});
assert.deepEqual(out.errors,[]);assert.equal(out.n,91);assert.equal(out.raw,44);assert.equal(out.other,47);assert.equal(out.honey,2);assert.deepEqual(H.issues,[]);console.log(out);
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1})
