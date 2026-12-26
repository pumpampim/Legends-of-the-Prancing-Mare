/* Shared, source-driven wilderness tables and batch generator. The old
 * character-sheet controls still use these exact same tables. */
(function(){
 'use strict';
    const INGREDIENT_CORPSE_ONLY = new Set([
        'Глаз саблезуба', 'Жир тролля', 'Зубы ледяного привидения', 'Икра рыбы-убийцы',
        'Клешня грязевого краба', 'Клык саблезуба', 'Коготь ворожеи', 'Кровавый венец',
        'Медвежьи когти', 'Паучье яйцо', 'Перья ворожеи', 'Прах вампира', 'Сердце даэдра',
        'Ухо фалмера', 'Хвост злокрыса', 'Человеческое сердце', 'Человечье мясо',
        'Эльфийское ухо', 'Язык дракона', 'Чешуя рыбы-убийцы', 'Толчёный бивень мамонта',
        'Эктоплазма', 'Прах Берита', 'Жареная злокрысья кожа',
        // Дополнено: эти ингредиенты падают с существ (в луте врагов они уже прописаны: Великан, атронахи,
        // Корус, двемерские механизмы, Горелый сприган, Изгои-«вересковые сердца», скелеты/драугры) и
        // продаются алхимиками, но раньше ещё и «находились» кнопкой сбора — в том числе, например,
        // древесина горелого сприггана в Вайтране.
        'Палец великана', 'Огненная соль', 'Морозная соль', 'Соль пустоты', 'Яйцо коруса', 'Двемерское масло',
        'Древесина горелого сприггана', 'Живица сприггана', 'Костная мука', 'Вересковое сердце',
        'Клюв ястреба', 'Перья ястреба', 'Большие рога', 'Маленькие рога',
        // Новые по таблице алхимии: добыча с существ (рыба-икра, корус, пепельные твари, кабан).
        'Лососевая икра', 'Усик коруса-охотника', 'Желе пепельного прыгуна', 'Кабаний клык', 'Пепел порождения'
    ]);
    const INGREDIENT_REGION_TAGS = {
        'Лес': ['Лаванда', 'Пчела', 'Медовые соты', 'Пчелиное гнездо', 'Ягоды можжевельника', 'Чеснок',
                 'Голубой горноцвет', 'Красный горноцвет', 'Лиловый горноцвет', 'Большие рога', 'Маленькие рога',
                 'Клюв ястреба', 'Перья ястреба', 'Древесина горелого сприггана', 'Живица сприггана'],
        'Болото': ['Болотный стручок', 'Бесовский гриб', 'Мора тапинелла', 'Гниль Намиры', 'Ядовитый колокольчик',
                    'Паслён', 'Бородатый мох', 'Стержневой корень', 'Собачий корень', 'Ползучая лоза', 'Травяной стручок'],
        'Горы': ['Морозная мириам', 'Морозная соль', 'Снежные ягоды', 'Огненная соль', 'Соль пустоты'],
        'Побережье': ['Морской жёлудь', 'Сиродильский лопатохвост', 'Хисткарп', 'Абесинский окунь',
                       'Серебристый окунь', 'Бойцовая рыбка', 'Жемчужина', 'Маленькая жемчужина'],
        'Равнина': ['Пшеница', 'Соль', 'Куриное яйцо', 'Вересковое сердце']
    };
    const INGREDIENT_HOLD_TAGS = {
        'Вайтран': ['Большие рога', 'Маленькие рога', 'Лаванда', 'Голубой горноцвет', 'Лиловый горноцвет',
                     'Пушица', 'Торакс светлячка', 'Крыло синей бабочки', 'Крыло монарха', 'Пшеница'],
        'Винтерхолд': ['Снежные ягоды', 'Травяной стручок'],
        'Белый берег (Данстар)': ['Травяной стручок', 'Снежные ягоды'],
        'Рифт': ['Пчелиное гнездо', 'Медовые соты', 'Яйцо соснового дрозда', 'Собачий корень', 'Пчела',
                  'Хисткарп', 'Сиродильский лопатохвост', 'Серебристый окунь', 'Абесинский окунь', 'Бойцовая рыбка',
                  'Голубой горноцвет', 'Лиловый горноцвет', 'Красный горноцвет', 'Чешуйчатка', 'Пшеница'],
        'Фолкрит': ['Яйцо соснового дрозда', 'Голубой горноцвет', 'Лиловый горноцвет', 'Красный горноцвет',
                     'Паслён', 'Ветка чертополоха', 'Торакс светлячка', 'Крыло синей бабочки'],
        'Истмарк (Виндхельм)': ['Виноград джазби', 'Голубой горноцвет', 'Лиловый горноцвет', 'Красный горноцвет',
                                  'Снежные ягоды', 'Ветка чертополоха', 'Пшеница'],
        'Солитьюд (Хаафингар)': ['Клюв ястреба', 'Перья ястреба', 'Собачий корень', 'Ядовитый колокольчик',
                                   'Лаванда', 'Травяной стручок', 'Ветка чертополоха', 'Пшеница'],
        'Хьялмарк (Морфал)': ['Собачий корень', 'Ядовитый колокольчик', 'Оранжевая стрекоза', 'Синяя стрекоза',
                                'Гигантский лишайник', 'Лаванда', 'Крыло синей бабочки', 'Торакс светлячка', 'Травяной стручок'],
        'Маркарт (Предел)': ['Бородатый мох', 'Ягоды можжевельника', 'Лаванда', 'Двемерское масло'],
        'Схолстейм': ['Древесина горелого сприггана']
    };
    const NIGHT_ONLY_INGREDIENTS = new Set([
        'Мухомор', 'Светящийся гриб', 'Лунный сахар', 'Крыло лунного мотылька', 'Паслён', 'Светящаяся пыль'
    ]);
    const WINTER_UNAVAILABLE_INGREDIENTS = new Set([
        'Голубой горноцвет', 'Красный горноцвет', 'Лиловый горноцвет', 'Ягоды можжевельника',
        'Лаванда', 'Пчела', 'Медовые соты', 'Пчелиное гнездо', 'Крыло синей бабочки',
        'Крыло монарха', 'Оранжевая стрекоза', 'Синяя стрекоза', 'Виноград джазби',
        'Ветка чертополоха', 'Паслён', 'Ядовитый колокольчик'
    ]);
 const KINDS={hunt:'Охота',fish:'Рыбалка',gather:'Сбор трав и грибов'};
 const DEFAULT_REGION={'Вайтран':'Равнина','Фолкрит':'Лес','Рифт':'Лес','Солитьюд (Хаафингар)':'Побережье','Хьялмарк (Морфал)':'Болото','Белый берег (Данстар)':'Побережье','Истмарк (Виндхельм)':'Горы','Винтерхолд':'Горы','Маркарт (Предел)':'Горы','Схолстейм':'Лес'};
 const regionFor=(hold,party)=>window.resolveHuntHold?.(party?.currentHold)===hold&&Object.hasOwn(INGREDIENT_REGION_TAGS,party.currentRegion)?party.currentRegion:DEFAULT_REGION[hold]||'Лес';
 function gate(p,uid){
  if(p?.worldMode!=='individual'||p.gmUid==='solo-master'||!MareSceneSession.isMember(p,uid)||GameClock.now(p)==null)return null;
  const v=MareCitySession.view(p,uid),entry=v&&MareCitySession.entryFor(p,v.cityId,uid),city=v&&MareCitySession.validCity(v.cityId);
  if(!v?.pos||!entry||!city||v.sceneId!==entry.sceneId||v.hero?.hp<=0||GridCore.feet(v.pos,entry)>5||!GridCore.losFigures(v.grid,v.pos,entry))return null;
  if((p.enemies||[]).some(e=>Number(e.curHp)>0)&&p.grid?.tokens?.[GridCore.tokenKey('p',uid)])return null;
  const hold=window.resolveHuntHold(city.hold)||city.hold;
  return {cityId:v.cityId,sceneId:v.sceneId,sessionId:v.id,rev:v.rev,positionRev:v.positionRev,hold,region:regionFor(hold,p),weather:p.currentWeather||'clear',minute:GameClock.heroNow(p,uid)};
 }
 function verify(p,uid,c){const g=gate(p,uid);if(!g||g.cityId!==c.cityId||g.sceneId!==c.sceneId||g.sessionId!==c.id||g.rev!==c.rev||g.positionRev!==c.positionRev)throw Error('Подойди к выходу города на 5 футов.');return g;}
 const gameKey=s=>[s.gameYear,s.gameMonth,s.gameDayNum].join('-');
 function budget(s,p){
  const key=gameKey(s),state=s.restState?.key===key?{...s.restState,acts:{...(s.restState.acts||{})}}:{key,n:0,acts:{}};
  const f=state.forage?{...state.forage}:{rolls:0,pool:0};state.forage=f;
  const max=Number.isInteger(p.playerLimits?.forageRolls)&&p.playerLimits.forageRolls>=0?p.playerLimits.forageRolls:3;
  return {state,rolls:Number(f.rolls)||0,pool:Number(f.pool)||0,max,unlimited:max===0&&!(f.rolls>0)};
 }
 function spend(s,p,kind,count){
  if(!Object.hasOwn(KINDS,kind)||!Number.isSafeInteger(count)||count<1||count>36)throw Error('Выбери от 1 до 36 попыток.');
  const b=budget(s,p);if(!b.unlimited&&b.pool<count)throw Error('Недостаточно попыток добычи.');
  if(!b.unlimited)b.state.forage.pool=b.pool-count;
  b.state.acts[kind]=(Number(b.state.acts[kind])||0)+count;return b.state;
 }
 const COLD=['Винтерхолд','Белый берег (Данстар)','Истмарк (Виндхельм)','Хьялмарк (Морфал)'];
 const isColdHold=hold=>COLD.includes(hold);
 function water(region,hold,rnd=Math.random){
  if(region==='Подземелье')return 'underground';
  if(region==='Горы')return 'freezing';
  if(region==='Побережье'&&isColdHold(hold))return 'freezing';
  if(['Винтерхолд','Белый берег (Данстар)'].includes(hold))return 'freezing';
  if(region==='Болото')return 'lake';
  if(region==='Равнина')return rnd()<.6?'stream':'lake';
  return rnd()<.5?'lake':'stream';
 }
 function fishPool(w,weather){const RW={common:6,uncommon:3,rare:1},out=[];for(const f of window.fishData||[]){let weight=0;for(const [hw,hweather,rarity] of f.habitats)if(hw===w&&(hweather==='any'||hweather===weather))weight=Math.max(weight,RW[rarity]||1);if(weight)out.push({fish:f,weight});}return out;}
 function herbPool(region,hold,period,winter){
  const names=Object.keys(window.alchemyIngredients||{}).filter(n=>!INGREDIENT_CORPSE_ONLY.has(n)&&!window.fishNames?.has(n)),pool=[];
  for(const name of names){if(NIGHT_ONLY_INGREDIENTS.has(name)&&period!=='Ночь'||winter&&WINTER_UNAVAILABLE_INGREDIENTS.has(name))continue;const weight=1+(INGREDIENT_REGION_TAGS[region]?.includes(name)?2:0)+(INGREDIENT_HOLD_TAGS[hold]?.includes(name)?2:0);for(let i=0;i<weight;i++)pool.push(name);}return pool;
 }
 function bonuses(s){
  const herb=!!(s.takenPerks||[]).some(p=>p.s===15&&p.p===6&&p.taken>0),c=s.supernaturalState?.cult,lich=s.supernaturalState?.lich,d=Number(s.gameYear)*360+Number(s.gameMonth)*30+Number(s.gameDayNum);
  const conflict=lich&&(lich.stage>=1||lich.perks?.pact)||s.paladin?.perks?.p1&&!s.paladin.abandoned;
  const hunt=c&&c.god==='hircine'&&c.perks?.[0]&&c.perks?.[1]&&!c.fallen&&!c.banned&&!c.abandoned&&s.faithGod===c.god&&(c.lastOffer==null||d-c.lastOffer<=(window.CULT_OFFER_DAYS||14))&&!conflict?10:0;
  return {herb,hunt};
 }
 function rng(seed){let n=2166136261;for(const c of String(seed))n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return ()=>{n=(n+0x6D2B79F5)>>>0;let t=n;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
 function draw(kind,g,s,count,catalog,rnd=Math.random){
  const {herb,hunt}=bonuses(s),rows=new Map(),add=(name,qty,defaults={},useCatalog=true)=>{const it=(useCatalog?catalog.find(i=>i.name===name):null)||defaults,old=rows.get(name);if(old)old.qty+=qty;else rows.set(name,{name,qty,category:it.category||defaults.category||'',weight:it.weight||defaults.weight||.1,price:it.price||defaults.price||1,effect:''});},animals=[],period=GameClock.period(g.minute),winter=[11,0,1].includes(Number(s.gameMonth));
  let empty=0;
  for(let i=0;i<count;i++){
   if(kind==='hunt'){const result=window.rollHunt(g.hold,g.region,rnd);if(result.nothing){empty++;continue;}animals.push(result.animal);for(const d of result.drops)add(d.name,d.qty+(hunt&&rnd()*100<hunt?1:0),{weight:.5,category:'Шкуры'});}
   else if(kind==='fish'){const w=water(g.region,g.hold,rnd),pool=fishPool(w,['rain','storm'].includes(g.weather)?'rain':'clear');if(!pool.length||rnd()<.2){empty++;continue;}let r=rnd()*pool.reduce((a,b)=>a+b.weight,0),pick=pool[0];for(const f of pool){r-=f.weight;if(r<=0){pick=f;break;}}add(pick.fish.name,1,{weight:pick.fish.weight||.25,category:'Сырые продукты',price:pick.fish.price||1});}
   else if(kind==='gather'){const pool=herbPool(g.region,g.hold,period,winter);if(!pool.length){empty++;continue;}const n=1+Math.floor(rnd()*3);for(let j=0;j<n;j++){const name=pool[Math.floor(rnd()*pool.length)],info=window.alchemyIngredients[name];add(name,herb?2:1,{weight:info.weight||.1,category:'Ингредиенты для алхимии',price:info.price||1},false);}}
  }
  return {loot:[...rows.values()],animals,empty};
 }
 window.MareWildernessRules={INGREDIENT_CORPSE_ONLY,INGREDIENT_REGION_TAGS,INGREDIENT_HOLD_TAGS,NIGHT_ONLY_INGREDIENTS,WINTER_UNAVAILABLE_INGREDIENTS,KINDS,gate,verify,budget,spend,isColdHold,water,fishPool,herbPool,bonuses,rng,draw};
})();
