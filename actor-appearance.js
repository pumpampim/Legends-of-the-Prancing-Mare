/* Cosmetic identity only. A fixed recipe per race and sex, not mutable stat
 * modifiers. Assets are original illustrations, and arbitrary paths/URLs never
 * enter the character sheet or the shared actor projection. */
(function(){
 'use strict';
 const races='nord breton imperial bosmer altmer dunmer orc redguard khajiit argonian'.split(' '),root='img/scenes/actors/appearance/';
 const alternatives={
  nord:{male:'Тёмные волосы и короткая борода',female:'Медные косы'},
  breton:{male:'Тёмные кудри и щетина',female:'Каштановые кудри'},
  imperial:{male:'Короткая тёмная стрижка',female:'Тёмное каре'},
  bosmer:{male:'Медные волосы',female:'Медная причёска'},
  altmer:{male:'Золотые собранные волосы',female:'Золотая причёска'},
  dunmer:{male:'Тёмно-рыжая стрижка',female:'Бордовая стрижка'},
  orc:{male:'Гребень и бритые виски',female:'Тёмные косы'},
  redguard:{male:'Короткие косы и борода',female:'Собранные кудри'},
  khajiit:{male:'Золотистая полосатая морда',female:'Серебристая пятнистая морда'},
  argonian:{male:'Бирюзовая чешуя головы и гребень',female:'Изумрудная чешуя головы и шипы'}
 };
 // A user may import an older save or a hand-edited profile. Unknown races,
 // genders and appearance ids never select an external or untested asset.
 const veterans={nord:{male:'Седые волосы и густая борода',female:'Пепельные косы и шрам'},breton:{male:'Светло-каштановые волосы и усы',female:'Зрелое лицо, светлая стрижка'},imperial:{male:'Зрелое лицо и седые виски',female:'Зрелое лицо, собранные волосы'},bosmer:{male:'Бритые виски и шрам',female:'Тёмные волосы и веснушки'},altmer:{male:'Серебряные волосы',female:'Серебряная причёска'},dunmer:{male:'Белые волосы и шрам',female:'Белая причёска и шрам'},orc:{male:'Шрам, широкая челюсть',female:'Короткая тёмная стрижка и шрам'},redguard:{male:'Седая борода, бритая голова',female:'Короткие тёмные кудри'},khajiit:{male:'Тёмная морда со светлой отметиной',female:'Тёмная полосатая морда'},argonian:{male:'Оливковая чешуя головы и светлые рога',female:'Тёмная чешуя головы и светлый гребень'}};
 const wanderers={"nord":{"male":"Светлая короткая стрижка и шрам","female":"Светлые косы и шрам"},"breton":{"male":"Светло-каштановые кудри","female":"Каштановые кудри и отметина"},"imperial":{"male":"Длинные тёмные волосы","female":"Тёмные волосы и тонкий шрам"},"bosmer":{"male":"Каштановые зачёсанные волосы","female":"Рыжие волосы и лесной узор"},"altmer":{"male":"Светлые косы и золотые глаза","female":"Светлые собранные косы"},"dunmer":{"male":"Белые кудри и шрам","female":"Бордовые волосы и узор"},"orc":{"male":"Длинные тёмные волосы","female":"Косы и узоры висков"},"redguard":{"male":"Бритая голова и шрам","female":"Косы с золотыми украшениями"},"khajiit":{"male":"Светло-серебристая морда","female":"Светлая пятнистая морда"},"argonian":{"male":"Оливковая голова и охристые рога","female":"Оливковый узор чешуи головы"}};
 const warpaint={"nord":{"male":"Синяя боевая роспись","female":"Синяя роспись и косы"},"breton":{"male":"Тонкие шрамы на лице","female":"Тонкий шрам на щеке"},"imperial":{"male":"Шрам над бровью","female":"Короткая стрижка и шрам"},"bosmer":{"male":"Зелёный лесной узор","female":"Зелёная роспись и косы"},"altmer":{"male":"Золотая отметина у глаза","female":"Золотая отметина и косы"},"dunmer":{"male":"Белые косы и красная роспись","female":"Белые волосы и красная роспись"},"orc":{"male":"Охристая боевая роспись","female":"Охристые полосы и косы"},"redguard":{"male":"Тёмная роспись на щеке","female":"Узор на щеке и косы"},"khajiit":{"male":"Рыже-полосатая морда","female":"Пятнистая морда со шрамом"},"argonian":{"male":"Красноватая чешуя головы","female":"Медная чешуя головы и гребень"}};
 const keyOf=(race,gender)=>(races.includes(race)?race:'nord')+'-'+(gender==='female'?'female':'male');
 const options=(race,gender)=>{const key=keyOf(race,gender),[r,g]=key.split('-');return [{id:'default',title:'Классический облик'},{id:'alternate',title:alternatives[r][g],src:root+key+'-alternate.webp'},{id:'veteran',title:veterans[r][g],src:root+key+'-veteran.webp'},{id:'wanderer',title:wanderers[r][g],src:root+key+'-wanderer.webp'},{id:'warpaint',title:warpaint[r][g],src:root+key+'-warpaint.webp'}];};
 const normalize=(id,race,gender)=>options(race,gender).some(o=>o.id===id)?id:'default';
 const ratios={'nord-male':.780,'breton-male':.831,'imperial-male':.695,'bosmer-male':.839,'altmer-male':.821,'dunmer-male':.826,'orc-male':.760,'redguard-male':.788,'khajiit-male':.819,'argonian-male':.941,'nord-female':.808,'breton-female':.915,'imperial-female':.929,'bosmer-female':.790,'altmer-female':.826,'dunmer-female':.856,'orc-female':.806,'redguard-female':.909,'khajiit-female':.767,'argonian-female':.904};
 const veteranRatios={'nord-male':.760,'breton-male':.813,'imperial-male':.760,'bosmer-male':.794,'altmer-male':.851,'dunmer-male':.801,'orc-male':.841,'redguard-male':.774,'khajiit-male':.815,'argonian-male':.849,'nord-female':.882,'breton-female':.835,'imperial-female':.897,'bosmer-female':.879,'altmer-female':.861,'dunmer-female':.900,'orc-female':.850,'redguard-female':.805,'khajiit-female':.814,'argonian-female':.908};
 const extraRatios={"wanderer":{"nord-male":0.721,"breton-male":0.863,"imperial-male":0.871,"bosmer-male":0.838,"altmer-male":0.834,"dunmer-male":0.786,"orc-male":0.921,"redguard-male":0.75,"khajiit-male":0.806,"argonian-male":1.031,"nord-female":0.805,"breton-female":0.914,"imperial-female":0.944,"bosmer-female":0.829,"altmer-female":0.849,"dunmer-female":0.887,"orc-female":0.921,"redguard-female":0.982,"khajiit-female":0.777,"argonian-female":0.978},"warpaint":{"nord-male":0.829,"breton-male":0.861,"imperial-male":0.707,"bosmer-male":0.835,"altmer-male":0.833,"dunmer-male":0.831,"orc-male":0.83,"redguard-male":0.863,"khajiit-male":0.825,"argonian-male":0.97,"nord-female":0.826,"breton-female":0.917,"imperial-female":0.712,"bosmer-female":0.843,"altmer-female":0.843,"dunmer-female":0.861,"orc-female":0.871,"redguard-female":0.933,"khajiit-female":0.781,"argonian-female":0.928}};
 const ratio=(key,id)=>(id==='veteran'?veteranRatios:extraRatios[id]||ratios)[key]||.8;
 const chosen=(hero,key)=>{const [r,g]=key.split('-');return options(r,g).find(o=>o.id===normalize(hero?.appearanceId,r,g));};
 const current=()=>{const r=document.getElementById('char-race')?.value,g=document.getElementById('char-gender')?.value;return normalize(document.getElementById('char-appearance')?.value,r,g);};
 function populate(race,gender,id){const select=document.getElementById('char-appearance');if(!select)return 'default';const opt=options(race,gender),value=normalize(id??select.value,race,gender),key=keyOf(race,gender);if(select.dataset.appearanceKey!==key){select.replaceChildren(...opt.map(x=>new Option(x.title,x.id)));select.dataset.appearanceKey=key;}select.value=value;return value;}
 // Head sprites terminate at the original neckline. Helmet/hood visuals stay
 // coherent and conceal the alternative until removed, never paint on top.
 function authoredHead(hero,key,frame){
  const a=chosen(hero,key);if(!a?.src||frame.helmet)return null;
  const beast=/^(khajiit|argonian)-/.test(key),h=frame.headY+(beast?1:0)-5,w=h*ratio(key,a.id);
  return {src:a.src,preset:a.id,x:frame.headX-w/2,y:2,width:w,height:h};
 }
 function fallbackHead(hero,key,s,a){const p=chosen(hero,key);if(!p?.src||s.head&&s.head!=='circlet')return null;
  const [cx,top,bottom]=a.head,fit=window.MareFullActorFit?.bodies[key],span=fit?.headSpan||[cx-30,cx+30],xMin=Math.min(span[0]-5,cx-37),xMax=Math.max(span[1]+5,cx+37),neck=fit?.neck||[cx-20,cx+20],y=top-1,h=bottom-top+14,w=h*ratio(key,p.id);
  const mask=`M ${xMin} -2 H ${xMax} V ${bottom-14} Q ${neck[1]+4} ${bottom+1} ${neck[1]-1} ${bottom+10} H ${neck[0]+1} Q ${neck[0]-4} ${bottom+1} ${xMin} ${bottom-14} Z`;
  return {src:p.src,preset:p.id,x:cx-w/2,y,width:w,height:h,mask};
 }
 window.MareActorAppearance={keyOf,options,normalize,chosen,current,populate,authoredHead,fallbackHead};
})();
