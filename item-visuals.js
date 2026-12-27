/* Cosmetic equipment identity. The public actor projection carries only
 * whitelisted material/type/icon keys, never names, inventory IDs or stats.
 * The same selector is used by the sheet bag, scene inventory and actor rig. */
(function(){
 'use strict';
 const root='img/items/gear/';
 const materials=new Set('hide leather fur iron steel dwarven orcish ebony daedric elven glass stalhrim dragonbone dragonscale chitin nordic cloth lamellar bonemold imperial stormcloak ancient-nord falmer forsworn nightingale'.split(' '));
 const assets=new Set(('ingot-corundum ingot-quicksilver ingot-malachite ore-stalhrim ore-corundum ore-ebony ore-gold ore-silver ore-orcish ore-quicksilver chitin-plate heart-stone salt-common salt-fire salt-frost salt-void iron-sword steel-sword dwarven-sword glass-sword elven-sword orcish-sword ebony-sword daedric-sword dragonbone-sword stalhrim-sword steel-axe orcish-axe iron-mace steel-warhammer wood-bow ebony-bow herb-nirnroot herb-crimson-nirnroot herb-lavender herb-thistle herb-blue-flower herb-red-flower herb-yellow-flower herb-purple-flower herb-tapinella herb-amanita herb-glowing-mushroom herb-fan-mushroom herb-snowberries herb-juniper herb-wheat herb-garlic food-apple food-carrot food-cabbage food-potato food-steak food-poultry food-salmon food-oyster food-apple-pie food-baked-potato food-custard food-honey food-cabbage-soup food-mushroom-soup food-clam-soup food-cheese ore-iron ingot-iron ingot-steel ingot-dwarven ingot-ebony ingot-orcish ore-malachite ore-moonstone ingot-gold ingot-silver gem-ruby gem-emerald gem-sapphire gem-amethyst gem-garnet gem-diamond spear pike kastet katana scimitar greatsword dwarven-axe ebony-mace daedric-dagger elven-bow glass-dagger stalhrim-warhammer iron-shield dwarven-shield daedric-shield quiver '+
 'hide-chest leather-chest fur-chest iron-chest steel-chest dwarven-chest orcish-chest ebony-chest daedric-chest elven-chest glass-chest stalhrim-chest dragonbone-chest dragonscale-chest chitin-chest nordic-chest lamellar-chest bonemold-chest imperial-chest stormcloak-chest ancient-nord-chest falmer-chest forsworn-chest nightingale-chest '+
 'ancient-nord-helm imperial-helm nordic-helm nightingale-helm lamellar-helm bonemold-helm chitin-helm dragonscale-helm falmer-helm forsworn-helm stormcloak-helm fur-helm hide-helm iron-helm steel-helm dwarven-helm orcish-helm ebony-helm daedric-helm elven-helm glass-helm dragonbone-helm stalhrim-helm hood steel-gloves daedric-gloves steel-boots leather-boots robe-common robe-destr robe-restor robe-alter robe-illus robe-conj robe-necro robe-archmage dwarven-gloves ebony-gloves orcish-gloves elven-gloves glass-gloves stalhrim-gloves dragonbone-gloves leather-gloves dwarven-boots ebony-boots orcish-boots elven-boots glass-boots stalhrim-boots dragonbone-boots daedric-boots').split(' '));
 assets.add('clean-staff');
 for(const k of ['iron-axe','iron-dagger','iron-battleaxe'])assets.add(k);
 const exactIronClose=Object.freeze({axe:'железный боевой топор',dagger:'железный кинжал',battleaxe:'железная секира'});
 for(const m of ['azidal','morag-tong','moon','mistwatch','butcher','ancient-vampire','inquisitor','brurid'])assets.add(m+'-chest');
 for(const m of ['dragonbane','chillrend','windshear','mehrunes','nightingale-blade','umbra','bloodskal','miraak','wuuthrad','volendrung','nightingale-bow','auriel','froki','zephyr','gauldur-drain','gauldur-frost'])assets.add('artifact-'+m);
 // Individually painted material-specific head, hand and foot pieces.
 for(const m of 'iron hide fur cloth nordic lamellar bonemold chitin imperial stormcloak ancient-nord falmer forsworn nightingale dragonscale'.split(' '))for(const limb of ['gloves','boots'])assets.add(m+'-'+limb);
 const weaponTypes=Object.freeze({
  'dagger':'dagger','onehand:меч':'sword','onehand:топор':'axe','onehand:булава':'mace','onehand:копьё':'spear','onehand:копье':'spear','onehand:кастет':'kastet',
  'twohand_sword':'greatsword','twohand:меч':'greatsword','twohand_axe':'battleaxe','twohand:секира':'battleaxe','twohand:топор':'battleaxe','twohand_hammer':'warhammer','twohand:молот':'warhammer','twohand:пика':'pike','twohand_pike':'pike','twohand:посох':'staff','twohand_staff':'staff','ranged:лук':'bow','ranged:арбалет':'crossbow'
 });
 const norm=v=>String(v||'').toLowerCase().replace(/ё/g,'е');
 // Original individually authored table gear. Only visual identity, never mechanical data.
 const tableArtCells=new Set('b23 b24 b25 b26 b27 d23 d24 d25 d26 d27 d28 f23 f24 f25 f26 f27 c23 c24 c25 c26 c27 c28 g23 g24 g25 g26 g27 g28 g29 f28 e24 e26 h23 a24 h24 a25 h25 a26 a27 h27 h28 a29 a30 a31 a32 a33'.split(' '));
 for(const key of tableArtCells)assets.add('artifact-table-'+key);
 const namedSets=[
  [/брурид/,'brurid','iron'],[/дезертира стражи рассвета/,'dawn-deserter','lamellar'],[/дозорного-дезертира/,'vigilant-deserter','steel'],[/хранителя/,'guardian','steel'],
  [/туманной заставы/,'mistwatch','lamellar'],[/мясника/,'butcher','chitin'],[/линви/,'linwe','leather'],[/ингола/,'yngol','nordic'],
  [/охотника серебряной руки/,'silver-hand','nordic'],[/разорителя/,'ravager','nordic'],[/пенитус окулатус/,'penitus','imperial'],[/джари-ра/,'jaree-ra','leather'],
  [/древнего вампира/,'ancient-vampire','ebony'],[/инквизитора/,'inquisitor','glass'],[/дикая охота|дикой охоты|фолкритских лесов|наручи выделки|сапоги слежки/,'wild-hunt','leather'],
  [/понихиды|плакальщика|могильщика|сапоги печали/,'mourner','steel'],[/ядовитого сознания|ядовитой защиты|ядовара|сапоги сбора/,'poison-guard','leather'],
  [/шлем ветров|броня мороза|перчатки метели|сапоги буранов/,'frost','steel'],[/мародера/,'marauder','leather'],[/черного стража/,'blackguard','leather'],[/печати смерти/,'deathbrand','stalhrim'],
  [/азидалов(?:а|ы)?/,'azidal','steel'],[/мор(?:а|о)г тонг/,'morag-tong','leather'],[/^лунн(?:ый|ая|ые) (?:шлем|броня|перчатки|сапоги)/,'moon','elven']
 ];
 for(const [,key] of namedSets)for(const slot of ['helm','chest','gloves','boots'])assets.add('named-'+key+'-'+slot);
 assets.add('named-ravager-closed-helm');assets.add('robe-hermit');
 const namedShields=Object.freeze({'стойкость':'steadfast','тарч кровожадности':'bloodlust','бастион':'bastion','этериевый щит':'aetherial','равновесие':'equilibrium','щит налетчика':'raider','щит дезертира стражи рассвета':'dawn-deserter','гордыня':'pride','печаль исграмора':'ysgramor','щит инквизитора':'inquisitor'});
 for(const key of Object.values(namedShields))assets.add('named-'+key+'-shield');
 const relicArt=Object.freeze({"амулет зенитара":"jewel-zenithar-amulet","амулет стендарра":"jewel-stendarr-amulet","амулет джулианоса":"jewel-julianos-amulet","амулет мары":"jewel-mara-amulet","амулет дибеллы":"jewel-dibella-amulet","амулет кинарет":"jewel-kynareth-amulet","амулет аркея":"jewel-arkay-amulet","амулет талоса":"jewel-talos-amulet","амулет акатоша":"jewel-akatosh-amulet","азидалово кольцо волшебства":"jewel-azidal-arcana-ring","азидалово кольцо некромантии":"jewel-azidal-necro-ring","кольцо кхаджита":"jewel-khajiit-ring","кольцо эпидемии":"jewel-epidemic-ring","кольцо очищающего света":"jewel-cleansing-light-ring","кольцо намиры":"jewel-namira-ring","чернильное око провидца":"jewel-seer-circlet","маска азидала":"named-priest-azidal-helm","закрисош":"named-priest-zahkriisos-helm","дукан":"named-priest-dukaan-helm","серый капюшон ноктюрнал":"named-nocturnal-cowl-helm","шкура спасителя":"named-savior-hide-chest","оковы отверженных":"named-outcast-shackles-gloves","одеяние упокоения":"robe-repose","ваббаджек":"artifact-relic-wabbajack","зеркало квандри":"artifact-relic-quandri-mirror","рубиновый тронный кинжал":"artifact-relic-throne-dagger","огненный спектр разрушения":"artifact-relic-fire-spectrum","кубок бесконечного хмеля":"artifact-relic-endless-hops"});
 for(const k of Object.values(relicArt))assets.add(k);

 const canonicalVisualType=Object.freeze({onehand_spear:'spear','onehand:копье':'spear',onehand_dagger:'dagger',dagger:'dagger',onehand_sword:'sword','onehand:меч':'sword',onehand_mace:'mace','onehand:булава':'mace',onehand_axe:'axe','onehand:топор':'axe',twohand_greatsword:'greatsword',twohand_sword:'greatsword',twohand_battleaxe:'battleaxe',twohand_axe:'battleaxe',twohand_warhammer:'warhammer',twohand_hammer:'warhammer',pike:'pike','twohand:пика':'pike',twohand_pike:'pike',staff:'staff','twohand:посох':'staff',twohand_staff:'staff',bow:'bow',ranged:'bow',crossbow:'crossbow','ranged:арбалет':'crossbow','onehand:кастет':'kastet'});
 function tableWeapon(it,n,w){
  const list=window.uniqueWeaponsData||[],id=String(it.itemId||it.id||'').split('#')[0],type=canonicalVisualType[norm(it.weaponType)]||w;
  const matches=list.filter(e=>norm(e.name)===n||e.id&&e.id===id);
  const found=matches.length===1?matches[0]:matches.find(e=>e.id===id)||matches.find(e=>canonicalVisualType[norm(e.weaponType)]===type);
  const cell=norm(found?.sourceCell||it.sourceCell);
  return tableArtCells.has(cell)&&found?'artifact-table-'+cell:null;
 }

 const jewelryArt=Object.freeze({"кольцо брурида":"jewel-brurid-ring","черная кровь":"jewel-black-blood-ring","кольцо муири":"jewel-muiri-ring","кольцо инстинка":"jewel-instinct-ring","ярость пустыни":"jewel-desert-rage-ring","кольцо луны":"jewel-moon-ring","кольцо льва":"jewel-lion-ring","кольцо охоты":"jewel-hunt-ring","кольцо беглеца":"jewel-fugitive-ring","вампирическое кольцо сильда":"jewel-sild-ring","кольцо кадака мезальфа":"jewel-kadak-ring","кольцо охотника":"jewel-hunter-ring","фамильное кольцо серебряной крови":"jewel-silver-blood-ring","зов битвы":"jewel-call-of-battle-ring","проворство":"jewel-agility-ring","хитрая уловка":"jewel-cunning-ring","перст забытых рун":"jewel-forgotten-runes-ring","могильный холод":"jewel-grave-cold-ring","амулет концентрации":"jewel-concentration-amulet","амулет гремучих змей":"jewel-rattlesnake-amulet","амулет некроманта":"jewel-necromancer-amulet","высвобожденное электричество":"jewel-electricity-amulet","амулет кин":"jewel-kyne-amulet","головоломка мзарка":"jewel-mzark-puzzle-amulet","амулет голдура":"jewel-gauldur-amulet","оберег знаний":"jewel-knowledge-amulet","подвеска плута":"jewel-rogue-amulet","око войны":"jewel-eye-of-war-amulet","ядро резонанса":"jewel-resonance-core-amulet","амулет куралмила":"jewel-curalmil-amulet"});
 for(const k of Object.values(jewelryArt))assets.add(k);
 const safeMaterial=v=>materials.has(v)?v:null,safeIcon=v=>assets.has(v)?v:null;
 const armorSlots=new Set(['helmet','chest','robe','gloves','boots','shield','circlet']);
 function material(it){
  const n=norm(it?.name);
  const named=namedSets.find(([r])=>r.test(n));if(named)return named[2];
  if(/ламелляр|ламеляр|туманной заставы|дезертира стражи рассвета/.test(n))return 'lamellar';
  if(/мор(?:а|о)г тонг|налетчик/.test(n))return 'leather';
  if(/азидал|дозорного-дезертира|хранителя|волчь/.test(n))return 'steel';
  if(/брурид/.test(n))return 'iron';
  if(/мясника/.test(n))return 'chitin';
  if(/инквизитор/.test(n))return 'glass';
  if(/древнего вампира/.test(n))return 'ebony';
  if(/лунная броня/.test(n))return 'elven';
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
  if(/одеян|роба|мантия|балахон|одежд|капюшон|колпак/.test(n)||/одежда/.test(norm(it?.armorType)))return 'cloth';
  const base=(window.allItems||[]).find(x=>x.name===it?.name),raw=norm(it?.material||it?.upgradeMaterial||base?.material);
  // Known improvement material is a bounded visual fallback for a named
  // unique piece whose name does not identify a family.
  if(/ламелляр|ламеляр/.test(raw))return 'lamellar';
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
  if(n==='ваббаджек')return 'staff';if(n==='зеркало квандри')return 'mace';
  if(/ножн|колчан|держатель|ингредиент|сырье|сырьё|сплав|слиток|руда|свиток/.test(n+' '+c)||it.slot==='sheath')return null;
  if(typeof isKastetItem==='function'&&isKastetItem(it)||/кастет|рукавицы мастера/.test(n))return 'kastet';
  const type=typeof resolveWeaponType==='function'?resolveWeaponType(it):it.weaponType;
  if(weaponTypes[type])return weaponTypes[type];
  if(canonicalVisualType[norm(type)])return canonicalVisualType[norm(type)];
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
  const n=norm(it.name).replace(/\s*\[[^\]]+\]$/,''),m=material(it),w=weaponKind(it),a=armorSlot(it,broad);
  if(jewelryArt[n]&&(it.slot==='ring'||it.slot==='amulet'||it.slot==='neck'))return jewelryArt[n];
  if(relicArt[n])return relicArt[n];
  if(w||it.slot==='melee'||it.slot==='ranged'){const artwork=tableWeapon(it,n,w);if(artwork)return artwork;}
  if((w==='shield'||a==='shield')&&namedShields[n])return 'named-'+namedShields[n]+'-shield';
  if(a==='robe'&&/рваный балахон отшельника/.test(n))return 'robe-hermit';
  if(a&&['helmet','chest','gloves','boots'].includes(a)){
   const set=namedSets.find(([r])=>r.test(n));
   if(set)return 'named-'+set[1]+(set[1]==='ravager'&&a==='helmet'&&/закрытый/.test(n)?'-closed':'')+'-'+(a==='helmet'?'helm':a);
  }
  const resource=resourceIcons[n.replace(/^безупречный /,'')];if(resource&&!it.slot)return resource;
  const food=foodIcon(n);if(food&&!it.slot)return food;
  if(w){const artifact=[[/волкодав|dragonbane/,'dragonbane'],[/клык кулака скорби|chillrend/,'chillrend'],[/буря без ветра|windshear/,'windshear'],[/бритва мерунеса/,'mehrunes'],[/клинок соловья|соловьиный клинок/,'nightingale-blade'],[/^умбра$/,'umbra'],[/клинок скала|bloodskal/,'bloodskal'],[/меч мирака/,'miraak'],[/вутрад|wuuthrad/,'wuuthrad'],[/волендрунг/,'volendrung'],[/лук соловья|соловьиный лук/,'nightingale-bow'],[/лук аурьеля/,'auriel'],[/лук фроки/,'froki'],[/^зефир$/,'zephyr'],[/лук голдир.*дрейнспелл/,'gauldur-drain'],[/лук голдур/,'gauldur-frost']].find(([q])=>q.test(n));if(artifact)return 'artifact-'+artifact[1];}
  if(w==='staff')return 'clean-staff';
  if(w==='spear'||w==='pike'||w==='kastet'||w==='greatsword'&&m!=='daedric')return w;
  if(w==='sword'&&/катан/.test(n))return 'katana';
  if(w==='sword'&&/сабл|ятаган|скимитар/.test(n))return 'scimitar';
  // These authored close-weapon assets are exact catalog silhouettes; never
  // let a named relic inherit them merely because its upgrade material is iron.
  if(w&&m==='iron'&&Object.hasOwn(exactIronClose,w)){
   const base=n.replace(/\s*\((?:хорошее|качественное|отличное|безупречное|эпическое|легендарное)\)$/,'');
   if(base===exactIronClose[w]&&!it.unique&&!/уникальн|даэдрическ/.test(norm(it.category)))return 'iron-'+w;
  }else if(w&&safeIcon(m+'-'+w))return m+'-'+w;
  if(w==='bow'&&/охотнич|деревян/.test(n))return 'wood-bow';
  if(w==='axe'&&m==='dwarven')return 'dwarven-axe';
  if(w==='mace'&&m==='ebony')return 'ebony-mace';
  if(w==='dagger'&&m==='daedric')return 'daedric-dagger';
  if(w==='dagger'&&m==='glass')return 'glass-dagger';
  if(w==='bow'&&m==='elven')return 'elven-bow';
  if(w==='warhammer'&&m==='stalhrim')return 'stalhrim-warhammer';
  if(w==='shield'||a==='shield')return safeIcon(m+'-shield')||null;
  if(a==='chest'){
   const named=[[/азидал/,'azidal'],[/мор(?:а|о)г тонг/,'morag-tong'],[/лунная броня/,'moon'],[/туманной заставы/,'mistwatch'],[/мясника/,'butcher'],[/древнего вампира/,'ancient-vampire'],[/инквизитор/,'inquisitor'],[/брурид/,'brurid']].find(([q])=>q.test(n));
   return named?named[1]+'-chest':safeIcon(m+'-chest');
  }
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
   if(/капюшон|колпак|шапк|шляп/.test(n))return ['nightingale','fur','stormcloak','forsworn'].includes(m)?m+'-helm':'hood';
   return safeIcon(m+'-helm')||(['leather','fur'].includes(m)?'hide-helm':m==='dragonscale'?'dragonbone-helm':m==='nordic'?'steel-helm':null);
  }
  if(a==='gloves'&&m)return safeIcon(m+'-gloves')||(/steel|iron|nordic/.test(m)?'steel-gloves':/hide|fur|cloth/.test(m)?'leather-gloves':m==='dragonscale'?'dragonbone-gloves':null);
  if(a==='boots'&&m)return safeIcon(m+'-boots')||(/hide|leather|fur|cloth/.test(m)?'leather-boots':/steel|iron|nordic/.test(m)?'steel-boots':m==='dragonscale'?'dragonbone-boots':null);
  if(/колчан/.test(n))return 'quiver';
  if(w&&(/уникальн|даэдрическ/.test(norm(it.category))||it.unique)){const byKind={axe:'steel-axe',battleaxe:'dwarven-axe',bow:'wood-bow',sword:'steel-sword',dagger:'glass-dagger',mace:'iron-mace',warhammer:'steel-warhammer',spear:'spear',pike:'pike',staff:'clean-staff',greatsword:'greatsword',kastet:'kastet'};return safeIcon(byKind[w]);}
  return null;
 }
 function url(k){return safeIcon(k)?root+k+'.webp':null;}
 function slotVisual(it,slot){return {material:material(it),visualKind:weaponKind(it),variant:iconKey(it,armorSlots.has(slot)?'armor':null)};}
 window.MareItemVisual={material,weaponKind,iconKey,url,safeIcon,safeMaterial,slotVisual};
})();
