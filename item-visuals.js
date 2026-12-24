/* Cosmetic equipment identity. The public actor projection carries only
 * whitelisted material/type/icon keys, never names, inventory IDs or stats.
 * The same selector is used by the sheet bag, scene inventory and actor rig. */
(function(){
 'use strict';
 const root='img/items/gear/';
 const materials=new Set('hide leather fur iron steel dwarven orcish ebony daedric elven glass stalhrim dragonbone dragonscale chitin nordic cloth lamellar bonemold imperial stormcloak ancient-nord falmer forsworn nightingale'.split(' '));
 const assets=new Set(('ingot-corundum ingot-quicksilver ingot-malachite ore-stalhrim ore-corundum ore-ebony ore-gold ore-silver ore-orcish ore-quicksilver chitin-plate heart-stone salt-common salt-fire salt-frost salt-void iron-sword steel-sword dwarven-sword glass-sword elven-sword orcish-sword ebony-sword daedric-sword dragonbone-sword stalhrim-sword steel-axe orcish-axe iron-mace steel-warhammer wood-bow ebony-bow herb-nirnroot herb-crimson-nirnroot herb-lavender herb-thistle herb-blue-flower herb-red-flower herb-yellow-flower herb-purple-flower herb-tapinella herb-amanita herb-glowing-mushroom herb-fan-mushroom herb-snowberries herb-juniper herb-wheat herb-garlic food-apple food-carrot food-cabbage food-potato food-steak food-poultry food-salmon food-oyster food-apple-pie food-baked-potato food-custard food-honey food-cabbage-soup food-mushroom-soup food-clam-soup food-cheese ore-iron ingot-iron ingot-steel ingot-dwarven ingot-ebony ingot-orcish ore-malachite ore-moonstone ingot-gold ingot-silver gem-ruby gem-emerald gem-sapphire gem-amethyst gem-garnet gem-diamond spear pike kastet katana scimitar greatsword dwarven-axe ebony-mace daedric-dagger elven-bow glass-dagger stalhrim-warhammer iron-shield dwarven-shield daedric-shield quiver '+
 'hide-chest leather-chest fur-chest iron-chest steel-chest dwarven-chest orcish-chest ebony-chest daedric-chest elven-chest glass-chest stalhrim-chest dragonbone-chest dragonscale-chest chitin-chest nordic-chest lamellar-chest bonemold-chest imperial-chest stormcloak-chest ancient-nord-chest falmer-chest forsworn-chest nightingale-chest '+
 'hide-helm iron-helm steel-helm dwarven-helm orcish-helm ebony-helm daedric-helm elven-helm glass-helm dragonbone-helm stalhrim-helm hood steel-gloves daedric-gloves steel-boots leather-boots robe-common robe-destr robe-restor robe-alter robe-illus robe-conj robe-necro robe-archmage dwarven-gloves ebony-gloves orcish-gloves elven-gloves glass-gloves stalhrim-gloves dragonbone-gloves leather-gloves dwarven-boots ebony-boots orcish-boots elven-boots glass-boots stalhrim-boots dragonbone-boots daedric-boots').split(' '));
 const weaponTypes=Object.freeze({
  'dagger':'dagger','onehand:меч':'sword','onehand:топор':'axe','onehand:булава':'mace','onehand:копьё':'spear','onehand:копье':'spear','onehand:кастет':'kastet',
  'twohand_sword':'greatsword','twohand:меч':'greatsword','twohand_axe':'battleaxe','twohand:секира':'battleaxe','twohand:топор':'battleaxe','twohand_hammer':'warhammer','twohand:молот':'warhammer','twohand:пика':'pike','twohand_pike':'pike','twohand:посох':'staff','twohand_staff':'staff','ranged:лук':'bow','ranged:арбалет':'crossbow'
 });
 const norm=v=>String(v||'').toLowerCase().replace(/ё/g,'е');
 const safeMaterial=v=>materials.has(v)?v:null,safeIcon=v=>assets.has(v)?v:null;
 const armorSlots=new Set(['helmet','chest','robe','gloves','boots','shield','circlet']);
 function material(it){
  const n=norm(it?.name);
  if(/ламелляр|ламеляр/.test(n))return 'lamellar';
  if(/костян/.test(n)&&!/дракон|дух|лук|меч|кинжал|топор|молот/.test(n))return 'bonemold';
  if(/имперск/.test(n))return 'imperial';
  if(/братьев бури|братства бури|буревестник/.test(n))return 'stormcloak';
  if(/древн\S*\s+норд|норд\S*\s+древн/.test(n))return 'ancient-nord';
  if(/фалмер/.test(n))return 'falmer';
  if(/изго[еи]/.test(n))return 'forsworn';
  if(/соловь/.test(n))return 'nightingale';
  if(/сталгрим|стальгрим/.test(n))return 'stalhrim';
  if(/даэдр|даедр/.test(n))return 'daedric';
  if(/дракон\S*\s+чешу|чешуйчат\S* дракон|дракон\S*\s+легк/.test(n))return 'dragonscale';
  if(/дракон\S*\s+кост|драконокост|дракон\S*\s+панцир|дракон\S*\s+брон/.test(n))return 'dragonbone';
  if(/эбонит/.test(n))return 'ebony';
  if(/двемер|дворф/.test(n))return 'dwarven';
  if(/орочь|ороч[ьеи]|орихалк/.test(n))return 'orcish';
  if(/стеклян/.test(n))return 'glass';
  if(/эльфий/.test(n))return 'elven';
  if(/хитин/.test(n))return 'chitin';
  if(/нордск\S*\s+резн|резн\S*\s+норд|нордск\S*\s+брон/.test(n))return 'nordic';
  if(/стальн|сталь(?!грим)/.test(n))return 'steel';
  if(/железн/.test(n))return 'iron';
  if(/сыромят|сыромет/.test(n))return 'hide';
  if(/мехов|меховая|меховой/.test(n))return 'fur';
  if(/кожан|соловь|воровск|теней/.test(n))return 'leather';
  if(/одеян|роба|мантия|балахон|одежд|капюшон|колпак/.test(n))return 'cloth';
  const base=(window.allItems||[]).find(x=>x.name===it?.name),raw=norm(it?.material||it?.upgradeMaterial||base?.material);
  // Known improvement material is a bounded visual fallback for a named
  // unique piece whose name does not identify a family.
  if(/кожа|полоск\S*\s+кож/.test(raw))return 'leather';
  if(/сталгрим/.test(raw))return 'stalhrim';
  if(/эбонит/.test(raw))return 'ebony';
  if(/двемер/.test(raw))return 'dwarven';
  if(/орихалк/.test(raw))return 'orcish';
  if(/малахит/.test(raw))return 'glass';
  if(/лунн\S*\s+камен/.test(raw))return 'elven';
  if(/стальн/.test(raw))return 'steel';
  if(/железн/.test(raw))return 'iron';
  if(/хитин/.test(raw))return 'chitin';
  return null;
 }
 function weaponKind(it){
  if(!it)return null;
  if(it.slot==='shield')return 'shield';
  const n=norm(it.name),c=norm(it.category);
  if(/ножн|колчан|держатель|ингредиент|сырье|сырьё|сплав|слиток|руда|свиток/.test(n+' '+c)||it.slot==='sheath')return null;
  if(typeof isKastetItem==='function'&&isKastetItem(it)||/кастет|рукавицы мастера/.test(n))return 'kastet';
  const type=typeof resolveWeaponType==='function'?resolveWeaponType(it):it.weaponType;
  if(weaponTypes[type])return weaponTypes[type];
  if(type==='unarmed')return null;
  if(typeof weaponSheathKind==='function'){
   const k=weaponSheathKind(it);if(k)return k;
  }
  if(it.slot==='ranged')return /арбалет/.test(n)?'crossbow':'bow';
  // Master/catalogue entries can use "weapon" or the table category.
  if(!['melee','weapon'].includes(it.slot)&&!/оруж|одноруч|двуруч|луки|посох|метательн/.test(c))return null;
  if(/пик[аи]/.test(n))return 'pike';
  if(/копь|копъ/.test(n))return 'spear';
  if(/посох/.test(n))return 'staff';
  if(/кинжал/.test(n))return 'dagger';
  if(/секир/.test(n))return 'battleaxe';
  if(/молот/.test(n))return 'warhammer';
  if(/булав/.test(n))return 'mace';
  if(/топор/.test(n))return 'axe';
  if(/двуруч|большой меч/.test(n)&&/меч|клинок/.test(n))return 'greatsword';
  if(/меч|клинок|сабл|ятаган|катан/.test(n))return 'sword';
  return null;
 }
 function armorSlot(it,broad){
  if(armorSlots.has(it?.slot))return it.slot;
  if(broad!=='armor'&&!/броня|доспех|одежда/.test(norm(it?.category)))return null;
  const n=norm(it?.name);
  if(/шлем|капюшон|маска|колпак|шапк/.test(n))return 'helmet';
  if(/перчат|наруч|рукавиц/.test(n))return 'gloves';
  if(/сапог|ботин|обув/.test(n))return 'boots';
  if(/щит/.test(n))return 'shield';
  if(/одеян|роба|мантия|балахон/.test(n))return 'robe';
  return 'chest';
 }
 const resourceIcons=Object.freeze({
  'корень нирна':'herb-nirnroot','алый корень нирна':'herb-crimson-nirnroot','лаванда':'herb-lavender','ветка чертополоха':'herb-thistle','голубой горноцвет':'herb-blue-flower','красный горноцвет':'herb-red-flower','желтый горноцвет':'herb-yellow-flower','лиловый горноцвет':'herb-purple-flower','мора тапинелла':'herb-tapinella','мухомор':'herb-amanita','светящийся гриб':'herb-glowing-mushroom','чешуйчатка':'herb-fan-mushroom','снежные ягоды':'herb-snowberries','ягоды можжевельника':'herb-juniper','пшеница':'herb-wheat','чеснок':'herb-garlic',
  'корундовый слиток':'ingot-corundum','ртутный слиток':'ingot-quicksilver','малахитовый слиток':'ingot-malachite','сталгрим':'ore-stalhrim','корундовая руда':'ore-corundum','эбонитовая руда':'ore-ebony','золотая руда':'ore-gold','серебряная руда':'ore-silver','орихалковая руда':'ore-orcish','ртутная руда':'ore-quicksilver','хитиновая пластина':'chitin-plate','хитин коруса':'chitin-plate','сердечный камень':'heart-stone','соль':'salt-common','огненная соль':'salt-fire','морозная соль':'salt-frost','соль пустоты':'salt-void',
  'железная руда':'ore-iron','железный слиток':'ingot-iron','стальной слиток':'ingot-steel','двемерский слиток':'ingot-dwarven','эбонитовый слиток':'ingot-ebony','орихалковый слиток':'ingot-orcish','малахитовая руда':'ore-malachite','лунный камень':'ore-moonstone','золотой слиток':'ingot-gold','серебряный слиток':'ingot-silver',
  'рубин':'gem-ruby','изумруд':'gem-emerald','сапфир':'gem-sapphire','аметист':'gem-amethyst','гранат':'gem-garnet','бриллиант':'gem-diamond'
 });
 function foodIcon(n){
  if(/яблочн.*пирог/.test(n))return 'food-apple-pie';
  if(/печен.*картоф/.test(n))return 'food-baked-potato';
  if(/пирожн.*заварн/.test(n))return 'food-custard';
  if(/капустн.*суп|суп.*капуст/.test(n))return 'food-cabbage-soup';
  if(/похлебк.*мора тапинел|грибн.*суп|суп.*гриб/.test(n))return 'food-mushroom-soup';
  if(/суп.*моллюск|похлебк.*моллюск/.test(n))return 'food-clam-soup';
  if(/^(яблоко|красное яблоко|зеленое яблоко)$/.test(n))return 'food-apple';
  if(/^морковь$/.test(n))return 'food-carrot';
  if(/^капуста$/.test(n))return 'food-cabbage';
  if(/^картофель$/.test(n))return 'food-potato';
  if(/^(сырая говядина|говядина|конина|оленин[аы])$/.test(n))return 'food-steak';
  if(/^(куриная грудка|фазанья грудка)$/.test(n))return 'food-poultry';
  if(/^(лососина|лосось)$/.test(n))return 'food-salmon';
  if(/^мясо устрицы$/.test(n))return 'food-oyster';
  if(/^пчелиный мед$/.test(n))return 'food-honey';
  if(/^(кусок|круг) .*сыра$/.test(n))return 'food-cheese';
  return null;
 }
 function iconKey(it,broad){
  if(!it)return null;
  const n=norm(it.name),m=material(it),w=weaponKind(it),a=armorSlot(it,broad);
  const resource=resourceIcons[n.replace(/^безупречный /,'')];if(resource&&!it.slot)return resource;
  const food=foodIcon(n);if(food&&!it.slot)return food;
  if(w==='spear'||w==='pike'||w==='kastet'||w==='greatsword'&&m!=='daedric')return w;
  if(w==='sword'&&/катан/.test(n))return 'katana';
  if(w==='sword'&&/сабл|ятаган|скимитар/.test(n))return 'scimitar';
  if(w&&safeIcon(m+'-'+w))return m+'-'+w;
  if(w==='bow'&&/охотнич|деревян/.test(n))return 'wood-bow';
  if(w==='axe'&&m==='dwarven')return 'dwarven-axe';
  if(w==='mace'&&m==='ebony')return 'ebony-mace';
  if(w==='dagger'&&m==='daedric')return 'daedric-dagger';
  if(w==='dagger'&&m==='glass')return 'glass-dagger';
  if(w==='bow'&&m==='elven')return 'elven-bow';
  if(w==='warhammer'&&m==='stalhrim')return 'stalhrim-warhammer';
  if(w==='shield'||a==='shield')return safeIcon(m+'-shield')||null;
  if(a==='chest')return safeIcon(m+'-chest');
  if(a==='robe'){
   if(/архимаг/.test(n))return 'robe-archmage';
   if(/некромант|упокоен|лич/.test(n))return 'robe-necro';
   if(/разрушен/.test(n))return 'robe-destr';
   if(/восстановлен/.test(n))return 'robe-restor';
   if(/изменен/.test(n))return 'robe-alter';
   if(/иллюз/.test(n))return 'robe-illus';
   if(/колдовств|призыв/.test(n))return 'robe-conj';
   return 'robe-common';
  }
  if(a==='helmet'){
   if(/капюшон|колпак|шапк|шляп/.test(n))return 'hood';
   return safeIcon(m+'-helm')||(['leather','fur'].includes(m)?'hide-helm':m==='dragonscale'?'dragonbone-helm':m==='nordic'?'steel-helm':null);
  }
  if(a==='gloves'&&m)return safeIcon(m+'-gloves')||(/steel|iron|nordic/.test(m)?'steel-gloves':/hide|fur|cloth/.test(m)?'leather-gloves':m==='dragonscale'?'dragonbone-gloves':null);
  if(a==='boots'&&m)return safeIcon(m+'-boots')||(/hide|leather|fur|cloth/.test(m)?'leather-boots':/steel|iron|nordic/.test(m)?'steel-boots':m==='dragonscale'?'dragonbone-boots':null);
  if(/колчан/.test(n))return 'quiver';
  return null;
 }
 function url(k){return safeIcon(k)?root+k+'.webp':null;}
 function slotVisual(it,slot){return {material:material(it),visualKind:weaponKind(it),variant:iconKey(it,armorSlots.has(slot)?'armor':null)};}
 window.MareItemVisual={material,weaponKind,iconKey,url,safeIcon,safeMaterial,slotVisual};
})();
