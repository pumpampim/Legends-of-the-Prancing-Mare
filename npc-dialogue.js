/* A published dialogue contains player-visible fiction only. Never put
 * secret GM notes in this collection. Meaningful, authored choices have
 * stable IDs and may issue one active quest or one regional reputation change. */
(function(){
 'use strict';
 const clean=(v,n)=>String(v??'').trim().slice(0,n);
 const questStates=new Set(['absent','exists','active','review','done','abandoned']);
 function condition(raw){
  if(raw==null)return null;if(typeof raw!=='object'||Array.isArray(raw))throw Error('Некорректное условие разговора.');
  const out={};
  for(const key of ['minRep','maxRep'])if(raw[key]!=null){if(!Number.isSafeInteger(raw[key])||Math.abs(raw[key])>1000000)throw Error('Порог репутации должен быть целым числом.');out[key]=raw[key];}
  if(out.minRep!=null&&out.maxRep!=null&&out.minRep>out.maxRep)throw Error('Минимум репутации выше максимума.');
  if(raw.quest!=null){const q=raw.quest;if(!questStates.has(q.state)||!!q.optionId===!!q.id)throw Error('Выберите одно задание и его состояние.');
   if(q.optionId){if(!/^opt-[a-zA-Z0-9-]{8,80}$/.test(q.optionId))throw Error('Неизвестный вариант задания.');out.quest={optionId:q.optionId,state:q.state};}
   else{const id=clean(q.id,240);if(!id||id!==q.id)throw Error('Некорректный ID задания.');out.quest={id,state:q.state};}
  }
  return Object.keys(out).length?out:null;
 }
 const workKind=k=>k==='apprenticeship'||k==='paidWork';
 const reviewKind=k=>workKind(k)||k==='story';
 const sharedStory=c=>c?.quest?.kind==='story'&&c.quest.scope==='world';
 const sharedKey=(npcId,optionId)=>npcId+'|'+optionId;
 function sharedRecord(party,npcId,optionId){return party?.npcStoryState?.[sharedKey(npcId,optionId)]||null;}
 function sharedAvailable(c,npcId,context,worldMinute=null){if(!sharedStory(c))return true;if(!context?.party||!context?.uid)return false;const r=sharedRecord(context.party,npcId,c.id);if(isCommunity(npcId,c.id))return !!r&&r.state==='available'&&(!Number.isSafeInteger(r.openedMinute)||Number.isSafeInteger(worldMinute)&&worldMinute>=r.openedMinute);return !r||r.state==='available';}
 function sharedOwner(party,uid,q){const w=q?.sharedStory,r=w&&party?.npcStoryState?.[w.key];return !!(w&&r&&r.state==='claimed'&&r.uid===uid&&r.questId===q.id);}
 function sharedOptions(doc){const out=[];function scan(rows){for(const c of rows||[]){if(sharedStory(c))out.push(c);scan(c.children);}}scan(doc?.choices);return out;}

 const reviewSession=q=>q?.kind==='story'?q.storySessionKey:q?.workSessionKey;
 const daily=c=>c?.quest?.kind==='paidWork'&&c.quest.workRepeat==='daily';
 const dayOf=m=>Number.isSafeInteger(m)&&m>=0?Math.floor(m/1440):null;
 const optionKey=(c,m)=>daily(c)?c.id+'~day-'+dayOf(m):c.id;
 function hasConditions(doc){return !!doc?.choices?.some(function scan(c){return !!c.when||workKind(c.quest?.kind)||sharedStory(c)||c.children?.some(scan);});}
 function allowed(c,sheet,npcId,view,sessionKey,worldMinute=null,context=null){
  if(!sharedAvailable(c,npcId,context,worldMinute))return false;
  const sharedChildren=(c.children||[]).filter(sharedStory);
  if(sharedChildren.length&&c.when?.quest?.state==='absent'&&sharedChildren.some(x=>x.id===c.when.quest.optionId)&&!sharedChildren.some(x=>sharedAvailable(x,npcId,context,worldMinute)))return false;
  const w=c?.when,work=workKind(c?.quest?.kind);if(!w&&!work)return true;if(!sheet)return false;
  if(work){const quests=sheet.playerQuests||[];
   if(quests.some(q=>workKind(q?.kind)&&q.workSessionKey===sessionKey&&['active','review'].includes(q.status)))return false;
   if(daily(c)&&dayOf(worldMinute)===null)return false;
   const id='npcquest:'+sessionKey+':'+npcId+':'+optionKey(c,worldMinute);
   if(quests.some(q=>q.id===id))return false;
  }
  if(!w)return true;
  if(w.minRep!=null||w.maxRep!=null){const key=region(view);if(!key)return false;const rep=Number(sheet.reputationByRegion?.[key])||0;if(w.minRep!=null&&rep<w.minRep||w.maxRep!=null&&rep>w.maxRep)return false;}
  if(w.quest){const q=w.quest,id=q.optionId?'npcquest:'+sessionKey+':'+npcId+':'+q.optionId:q.id;
   const entry=(sheet.playerQuests||[]).find(x=>x?.id===id);
   if(q.state==='absent')return !entry;if(q.state==='exists')return !!entry;if(!entry||entry.status!==q.state)return false;if(c.teachRecipe&&(entry.kind!=='apprenticeship'||entry.workSessionKey!==sessionKey))return false;
  }
  return true;
 }
 function sanitize(doc){
  if(!doc||doc.version!==1||!Number.isSafeInteger(doc.rev)||doc.rev<1||!Array.isArray(doc.choices)||doc.choices.length>8)throw Error('Некорректный диалог.');
  const greeting=clean(doc.greeting,1200);if(!greeting)throw Error('Введите реплику жителя.');
  const ids=new Set();
  function branch(rows,depth){
   if(!Array.isArray(rows)||rows.length>8||depth>2)throw Error('Ветка диалога: до трёх уровней и восьми ответов на уровень.');
   return rows.map(c=>{
    if(!c||!/^opt-[a-zA-Z0-9-]{8,80}$/.test(c.id)||ids.has(c.id))throw Error('Некорректный или повторяющийся идентификатор выбора.');
    ids.add(c.id);if(ids.size>32)throw Error('В диалоге не больше 32 вариантов.');
    const label=clean(c.label,180),reply=clean(c.reply,1600),delta=Number(c.delta)||0;
    if(!label||!reply||!Number.isSafeInteger(delta)||Math.abs(delta)>100)throw Error('Заполните реплику, ответ и целое изменение репутации.');
    let quest=null;
    if(c.quest?.title){quest={title:clean(c.quest.title,180),desc:clean(c.quest.desc,1600),requirement:clean(c.quest.requirement,1000),reward:clean(c.quest.reward,500)};if(!quest.title)throw Error('Укажите название задания.');
     if(c.quest.kind==='story'){if(!quest.requirement)throw Error('Укажите условие сюжетного задания.');quest.kind='story';if(c.quest.scope!=null&&!['personal','world'].includes(c.quest.scope))throw Error('Неизвестная область поручения.');if(c.quest.scope==='world')quest.scope='world';}else if(c.quest.scope!=null)throw Error('Общее поручение мира доступно только сюжетным заданиям.');
     else if(c.quest.kind!=null){if(!workKind(c.quest.kind))throw Error('Неизвестный вид поручения.');const minutes=c.quest.workMinutes??0;if(!Number.isSafeInteger(minutes)||minutes<0||minutes>43200)throw Error('Укажите длительность работы в целых игровых минутах (0 — решает мастер).');quest.kind=c.quest.kind;quest.workMinutes=minutes;
      if(quest.kind==='paidWork'){const wage=c.quest.workWage,repeat=c.quest.workRepeat;if(!Number.isSafeInteger(wage)||wage<=0||wage>100000||!['once','daily'].includes(repeat))throw Error('Явно укажите положительную оплату и повторяемость работы.');quest.workWage=wage;quest.workRepeat=repeat;}
     }
    }
    const children=c.children==null||Array.isArray(c.children)&&!c.children.length?[]:branch(c.children,depth+1);
    if(daily({quest})&&(children.length||delta))throw Error('Ежедневная подработка — отдельная реплика; не добавляйте повторяемые изменения репутации или вложенные ветки.');
    const when=condition(c.when),teachRecipe=c.teachRecipe==null?null:clean(c.teachRecipe,180);
    if(teachRecipe&&(!(window.recipes||[]).some(r=>r.name===teachRecipe)||when?.quest?.state!=='done'||quest))throw Error('Рецепт можно передать только после завершённого ученичества, отдельной репликой. Выберите существующий рецепт.');
    return {id:c.id,label,reply,delta,quest,...(when?{when}:{}),...(teachRecipe?{teachRecipe}:{}),...(children.length?{children}:{})};
   });
  }
  const choices=branch(doc.choices,0),flat=[];function all(rows){for(const c of rows){flat.push(c);all(c.children||[]);}}all(choices);
  for(const c of flat)if(c.when?.quest?.optionId){const source=flat.find(q=>q.id===c.when.quest.optionId&&q.quest);if(!source)throw Error('Условие ссылается на вариант, который не выдаёт задание.');if(daily(source))throw Error('У ежедневных смен разные задания: выбирайте точный ID отдельной смены из листа.');if(c.teachRecipe&&source.quest.kind!=='apprenticeship')throw Error('Рецепт должен быть связан с заданием «Ученичество».');}
  return {version:1,rev:doc.rev,greeting,choices};
 }
 // Canonical hooks: only premise/goal, original Russian phrasing written for
 // our tabletop. The GM chooses encounter placement, solution and reward.
 // All 29 named premises are supported by the quests fields of holds-data.js;
 // item naming checked against items-data / skill-books-data, adjudication
 // follows both tabletop books. Selected details cross-checked against
 // published Prima guide search excerpts (Favors, Rift, Haafingar, Laid to
 // Rest, Final Descent). No original game dialogue or scripts are copied.
 const loreStories=[
  ['npc-f0682f06cb84','ysolda-tusk','Урок торговли','Как начать торговое дело?','Хочу добиться расположения караванщиков-каджитов. Бивень мамонта помог бы показать, что на меня можно положиться.','Добыть бивень мамонта любым допустимым мастером способом и передать Изольде.'],
  ['npc-1e5fa741777c','amren-sword','Меч семьи Амрена','Ты что-то потерял?','У разбойников оказался меч моего отца. Мне дорога память о нём, но я не хочу оставлять семью без защиты.','Узнать у мастера, где находится меч, разыскать его и вернуть Амрену.'],
  ['npc-15fdeeba9402','carlotta-mikael','Спокойствие на рынке','Тебя кто-то беспокоит?','Бард Микаэль не понимает, что мне не нужны его ухаживания. Поговори с ним так, чтобы он наконец оставил меня в покое.','Поговорить с Микаэлем в «Гарцующей кобыле» и добиться решения в разыгранной с мастером сцене; сообщить Карлотте.'],
  ['npc-0bb5e975c1e7','adrianne-delivery','Меч для управителя','Нужна помощь с поручением?','Я закончила оружие для отца, Провентуса. Мне нужно остаться у кузницы, а в Драконьем пределе ждут доставку.','Получить у Адрианы передаваемый меч по решению мастера, доставить Провентусу Авенничи и сообщить о доставке.'],
  ['npc-818fa4c8cd2d','danica-tree','Благословение природы','Почему дерево в городе увядает?','Златолист (Гилдергрин) теряет жизнь. Нам нужно найти способ восстановить дерево, связанный со священной рощей Кинарет.','Обсудить с Даникой и мастером путь к Великому древу, найти допустимое решение и вернуться с результатом.'],
  ['npc-c4e9b44deb2f','lucan-claw','Золотой коготь','Почему ты тревожишься за лавку?','В лавке была кража. Дорогой мне золотой коготь мог оказаться среди добычи тех, кто направился к Ветреному пику.','Разыскать пропавший коготь на Ветреном пике, разыграть находку с мастером и вернуть Лукану.'],
  ['npc-66a3f234eb21','mjoll-blade','Возвращение Гримсевера','Что случилось в твоём последнем походе?','В двемерских развалинах Мзинчалефта я оставила свой меч. Вернуть его хочется, но повторять тот поход в одиночку я не стану.','Разыскать меч Мьол в Мзинчалефте и вернуть его после разыгранного с мастером похода.'],
  ['npc-05845840cda7','balimund-salts','Огонь кузницы','Для кузницы нужны материалы?','Обычного жара недостаточно для некоторых моих работ. Запас огненной соли почти иссяк.','Собрать и передать Балимунду 10 единиц огненной соли либо согласовать с мастером иной источник жара.'],
  ['npc-d7061bed1d41','madesi-jewelry','Материалы для украшения','Что нужно мастеру-ювелиру?','Для заказанного украшения мне не хватает качественного камня, тёплого оттенка золота и материала для резьбы по кости.','Принести Мадези два безупречных сапфира, золотую руду и бивень мамонта; передачу подтверждает мастер.'],
  ['npc-ec920b6537ee','wylandriah-tools','Забытые принадлежности','Не забыла ли ты что-нибудь в дороге?','Для опыта не хватает двемерской мешалки, орихалкового слитка и большого камня душ. Кажется, я оставила их в разных поселениях во время поездок.','Найти принадлежности Вайландрии на ферме Иварстеда, в таверне Винтерхолда и в «Белом флаконе» Виндхельма по подсказкам мастера.'],
  ['npc-6862dfb27427','wilhelm-barrow','Тайна кургана Иварстеда','Почему здесь избегают кургана?','Жители рассказывают о призраке. Я сомневаюсь, что всё так просто, но проверять курган в одиночку не хочу.','Исследовать курган близ Иварстеда, выяснить источник слухов и вернуться к Вилхельму с доказательством.'],
  ['npc-362834662a74','temba-bears','Медведи у лесопилки','Есть опасность для работников?','Медведи мешают работать возле лесопилки и пугают тех, кто идёт к реке. Помоги уменьшить угрозу.','Доставить Тембе 10 медвежьих шкур, добытых или приобретённых по обычным игровым правилам.'],
  ['npc-d31b53509841','runil-journal','Пропавший дневник Рунила','Не нужна ли помощь с поиском?','Мои записи остались где-то за пределами города. В дневнике моя память о людях и трудных годах; потерять его мне тяжело.','Уточнить у мастера место дневника, разыскать записи и вернуть Рунилу.'],
  ['npc-af925afa3c0f','lod-dog','Собака у дороги','Ты ищешь кого-то?','Около Фолкрита видели одинокую собаку. Хотелось бы выяснить, не нужна ли ей помощь, пока люди в городе спорят о ней.','Найти собаку на дороге за городом и разыграть встречу с мастером; дальнейшую судьбу не определяет сайт.'],
  ['npc-3752bd7f235e','angeline-news','Вести о дочери','Ты ждёшь известий?','Моя дочь ушла служить. Я давно не получала от неё писем; может быть, капитан Алдис знает, где она теперь.','Поговорить с капитаном Алдисом, получить сведения о дочери Анжелины и осторожно передать их матери.'],
  ['npc-ede57c162bd8','sybille-vampires','Опасность для Хаафингара','Есть работа для опытного путешественника?','До дворца доходят известия о вампирах. Прежде чем они доберутся до поселений, кто-то должен разобраться с их убежищем.','Получить у мастера конкретное убежище, разыграть расследование или зачистку и отчитаться Сибилле.'],
  ['npc-fb950eaf1d30','taarie-court','Достойно ярла','Как продвигаются дела в мастерской?','Хочу, чтобы при дворе увидели нашу работу. Если мастер разрешит, примерь наряд и покажись ярлу Элисиф.','Получить наряд у Тари по решению мастера, посетить Элисиф и передать Тари её отзыв.'],
  ['npc-82542a6ab3b5','idgrod-fire','Следы пожара','Почему жители спорят о сгоревшем доме?','У нас случилась трагедия. Городу нужны свидетельства, а не случайные обвинения. Исследуй место и принеси мне то, что действительно узнаешь.','Осмотреть сгоревший дом, опросить свидетелей, разыграть расследование в Морфале; представить ярлу сведения.'],
  ['npc-f36799ec4d82','lami-book','Редкая книга алхимика','Можно помочь с твоими исследованиями?','Мне пригодилась бы старая книга о ремесле алхимиков. Здесь её не найти; возможно, кто-нибудь согласится поискать.','Разыскать книгу «Песнь алхимиков» в указанном мастером месте и передать Лами.'],
  ['npc-b08685affbb2','sadri-ring','Возвращение кольца','Есть дело, о котором не хочется говорить при всех?','Недавно обнаружилась неприятность с одним кольцом: оно принадлежит Виоле Джордано. Хочу исправить ошибку, не усугубляя её.','Решить судьбу кольца и разговор с Виолой с мастером; сообщить Ревину итог.'],
  ['npc-9f94c2d21edd','shahvee-amulet','Утраченный амулет Шави','Что могло бы тебя порадовать?','Я потеряла амулет Зенитара, который долго носила как напоминание о честном труде. Сама не могу покинуть работу надолго.','Найти амулет Шави в указанном мастером месте и вернуть владелице.'],
  ['npc-8661386a938c','torbjorn-arkay','Память семьи','Твоей семье нужна помощь?','Моя жена тяжело переживает утрату. Ей мог бы помочь амулет Аркея, если его удастся найти.','Получить амулет Аркея обычным игровым способом и передать Торбьорну по решению мастера.'],
  ['npc-55269dd46047','frida-ring','Кольцо алхимика','Ты ищешь что-то редкое?','Когда-то в наших краях было кольцо, полезное алхимику. Надеюсь, с его помощью мои старые знания ещё кому-нибудь пригодятся.','Разыскать Кольцо чистых смесей в месте, выбранном мастером, и вернуть Фриде.'],
  ['npc-2c0d67509cdc','rustleif-book','Книга для семьи Рустлейфа','О чём мечтаешь для семьи?','Хочу, чтобы в семье сохранилось хотя бы немного памяти о Хаммерфелле. Мне нужна книга о Сентинеле.','Найти книгу «Ночь над Сентинелом» и передать Рустлейфу; уточнить название по каталогу игры.'],
  ['npc-07f9a15f2159','haran-debt','Долг Ранмира','В таверне есть нерешённое дело?','У Ранмира накопился долг. Я не хочу каждый день спорить о нём при гостях, но и забыть его не могу.','Поговорить с Ранмиром и Харан, согласовать погашение или иное решение долга; итог подтверждает мастер.'],
  ['npc-a346d2dda767','lisbet-statue','Пропавший товар Лисбет','Откуда такие заботы у торговца?','После нападения на груз я не досчиталась важной статуэтки Дибеллы. Для лавки это серьёзная потеря.','Разыскать статуэтку в выбранном мастером месте и вернуть Лисбет.'],
  ['npc-32115d97855d','calcelmo-spider','Препятствие исследователю','Что задерживает исследования?','В раскопах Нчуанд-Зела поселился большой паук. Пока он там, безопасно работать исследователям не получается.','Разыграть с мастером вход в раскопы и устранение угрозы, затем обратиться к Колсельмо.'],
  ['npc-a74b6f4b877b','crescius-mine','Последний спуск','Что случилось с твоим предком в шахте?','Я сомневаюсь в официальном объяснении гибели предка. В старых выработках могут сохраниться записи, но одному мне туда не добраться.','Исследовать шахту Рейвен-Рока и старые руины, найти записи предка и разыграть возвращение с Кресцием.'],
  ['npc-6ae33213e13c','glover-pickaxe','Кирка кузнеца','Нужна помощь с инструментом?','Кресций взял мою старую нордскую кирку. Мне бы очень хотелось получить её обратно, но я не хочу бросать кузницу.','Договориться с Кресцием о возвращении кирки и передать её Гловеру; никакая вещь автоматически не создаётся.']
 ];
 // Small, original local errands, not Skyrim quest reproductions. Each has
 // a named plausible alternate resident and a concrete task. They are
 // initially dormant, emerge on the shared GM clock and can be resolved by
 // another resident only while nobody has accepted the contract.
 const communityStories=[
  ['npc-047cb309dcea','npc-a8f995b1d6ef','whiterun','inn-tables','Подготовка к вечеру','Поможешь приготовить зал к наплыву гостей: проверить столы, принести чистую посуду и пройтись у очага?','Помочь Хульде подготовить зал таверны, разыграть работу и отчитаться.'],
  ['npc-818fa4c8cd2d','npc-d4aab3ca1d31','whiterun','temple-linen','Чистое бельё для храма','После нескольких приёмов больных нужно разобрать и заменить бельё в лечебной части храма.','Помочь Данике с бельём и порядком в храме; выполнение подтверждает мастер.'],
  ['npc-4305c1613c24','npc-7a72da15f381','riverwood','mill-winter-wood','Склад у лесопилки','Часть брёвен ждёт сортировки: нужно отделить рабочие заготовки от дров и освободить проход.','Помочь Гердур упорядочить заготовки у лесопилки; разыграть работу с мастером.'],
  ['npc-77797afa0779','npc-ee0f0ae2ff50','solitude','skeever-goods','Проверка кладовой Смеющейся крысы','Гости прибудут к вечеру, а записи о расходах и остатки в кладовой никак не сходятся. Нужна пара рук для пересчёта запасов.','Помочь Корпулу Винию сверить кладовую с хозяйственными записями.'],
  ['npc-11a5c2f68360','npc-9e83e5cad7c5','solitude','fletcher-strings','Заготовки для лучной лавки','Нужно проверить тетивы и древки в мастерской, чтобы не отдать клиенту повреждённый товар.','Помочь Фиаде проверить заготовки в лучной лавке; брак и оплату определяет мастер.'],
  ['npc-d31b53509841','npc-055479ab8aa4','falkreath','grave-lanterns','Огни у кладбища','После ветра часть фонарей и свечей у дорожек нужно поправить; людям бывает трудно прийти к могилам в сумерках.','Помочь Рунилу подготовить дорожки и фонари кладбища, разыграть с мастером.'],
  ['npc-fee41ddbeb6e','npc-a6eafe56cb50','falkreath','deadmans-bedding','Постели для путников','В нескольких комнатах надо сменить бельё, проверить лавки и подготовить места для поздних гостей.','Помочь Валге Виниции подготовить комнаты таверны.'],
  ['npc-05845840cda7','npc-0b346a7fcbae','riften','smith-sort','Порядок у горна','Заготовки перемешались после большой работы. Помоги отделить готовые детали от того, что ещё нужно ковать.','Помочь Балимунду разобрать заготовки; это не создание новых предметов.'],
  ['npc-93f5ad343fe1','npc-a139f6ff0c71','riften','inn-orders','Вечерние заказы таверны','Сегодня слишком много заказов для одного работника. Помоги сверить столы и разобраться, что уже подали.','Помочь Кираве координировать заказы в «Пчеле и жале».'],
  ['npc-aa484e3239c1','npc-d9c176720db7','morthal','inn-wet-coats','Сушка одежды в Морфале','Из-за сырости путники постоянно просят место у огня. Нужно подготовить сухую площадку и навести порядок вокруг очага.','Помочь Джонне устроить место для мокрой одежды; завершение решает мастер.'],
  ['npc-ee9f20b9eb7d','npc-6013a2e812b1','morthal','mill-path','Проход к лесопилке','После сырой погоды у двора лесопилки накопились ветки и грязь. Надо освободить рабочий проход.','Помочь Йоргену очистить рабочую дорожку лесопилки.'],
  ['npc-a819bd222928','npc-5d992d92f732','windhelm','smith-repair','Проверка инструментов кузницы','При морозной погоде ломается ручной инструмент. Нужно перебрать молотки, клещи и ремни, отметить всё неисправное.','Помочь Онгулу проверить инструменты; не расходовать или создавать предметы автоматически.'],
  ['npc-18392f5c8549','npc-7db281bde9f9','windhelm','warm-room','Тёплый зал для гостей','Путники возвращаются с причалов продрогшими. Нужно приготовиться к вечеру, поправить очаг и сухие места отдыха.','Помочь Эльде и Нильсу подготовить зал таверны.'],
  ['npc-2c0d67509cdc','npc-8ab58b75d00e','dawnstar','forge-snow','Проверка кузничного двора','У входа в кузницу намело снег, а переносить заготовки по скользкому двору опасно.','Помочь Рустлейфу привести двор в безопасное состояние.'],
  ['npc-0975caa1b7a8','npc-f21299944b1c','dawnstar','tavern-lamps','Свет у таверны','Путникам трудно различить вывеску в сумерках. Нужно проверить светильники и порядок у входа.','Помочь Торингу поправить освещение и вход таверны.'],
  ['npc-719d13d35597','npc-07f9a15f2159','winterhold','hearth-wood','Топливо для замёрзшего очага','Северный ветер не даёт остывшему залу согреться. Надо привести запас дров к готовности и проверить очаг.','Помочь Дагуру подготовить запас и очаг; топливо не списывается без разыгровки.'],
  ['npc-c2758c090905','npc-10ffd903096d','winterhold','shop-count','Пересчёт товаров Бирны','Большая часть товара долго стоит на полках. Нужно быстро пересчитать ящики и понять, что действительно можно предложить покупателям.','Помочь Бирне сверить хозяйственные записи с запасами.'],
  ['npc-0138143b3ca6','npc-002e27583fd8','markarth','craft-step','Работа у каменных ступеней','После перевозки материалов проход у мастерской захламлён. Покупатели спотыкаются, а рабочим негде разойтись.','Помочь Горзе освободить проход и разобрать рабочие вещи.'],
  ['npc-34782a4d8735','npc-d8bdb12ab033','markarth','bottles','Тара для лечебной лавки','Часть флаконов надо вымыть и отсортировать; иначе заготовки будут занимать весь стол.','Помочь Ботеле подготовить тару для работы алхимической лавки.'],
  ['npc-51582a478f57','npc-11d58305b942','raven-rock','ash-courtyard','Пепел у входа в таверну','После ветра у входа опять скопился пепел. Нужно привести проход в порядок перед вечерней выручкой.','Помочь Гелдису Садри расчистить вход таверны и разыграть окончание работы.'],
  ['npc-dd1a6786b2cd','npc-b863067cb49f','raven-rock','dry-supplies','Защита запасов от пепла','Мелкий пепел попадает в открытые корзины. Нужно закрыть тару и перенести уязвимые запасы под крышу.','Помочь Милоре защитить припасы; никакой товар не создаётся или не списывается без мастера.'],
  ['npc-8711cabee79f','npc-26fe86dd3b39','skaal','winter-baskets','Запасы для общины Скаалов','Нужно разобрать корзины с зимними припасами и проверить, какие ещё можно использовать.','Помочь Эдле разобрать общинные запасы по её указаниям.']
 ];
 const communityOption=row=>'opt-story-community-'+row[3];
 const communityLookup=new Map(communityStories.map(row=>[sharedKey(row[0],communityOption(row)),row]));
 const isCommunity=(npcId,optionId)=>communityLookup.has(sharedKey(npcId,optionId));
 const storyReward='Награду, проверку условия и помощь жителю подтверждает мастер по правилам настольной игры.';
 function storyBranches(id,slug,title,ask,brief,requirement,community=false){
  const base='opt-story-'+(community?'community-':'')+slug,quest={title,desc:brief,requirement,reward:storyReward,kind:'story',scope:'world'};
  return [
   {id:base+'-ask',label:ask,reply:brief,when:{quest:{optionId:base,state:'absent'}},children:[{id:base,label:'Согласен, возьмусь за дело.',reply:'Хорошо. Согласуй подробности с мастером и возвращайся, когда сможешь сообщить итог.',quest,when:{quest:{optionId:base,state:'absent'}}},{id:base+'-later',label:'Пока не готов.',reply:'Понимаю. Вернись позже, если дело ещё будет актуальным.'}]},
   {id:base+'-progress',label:'Что нужно для дела «'+title+'»?',reply:requirement,when:{quest:{optionId:base,state:'active'}}}
  ];
 }
 // Time-bounded offers use the same persistent reservation as authored story
 // quests. No player inventory / reward / reputation changes in this plan.
 function communityPlan(party,overrides,minute,limit=2){
  if(party?.worldMode!=='individual'||party.status!=='active'||party.gmUid==='solo-master'||!Number.isSafeInteger(minute)||minute<0||limit<1)return [];
  const local=minute%1440;if(![630,735,1185].includes(local))return [];
  const D=window.MareNpcSchedule,C=window.MareNpcCatalog,M=window.MareCityMaps,state=party.npcStoryState||{},day=Math.floor(minute/1440),used=new Set();
  const actual=(id,city)=>{const base=C.get(id),n=base&&D.effective(base,local,overrides);return !!(n&&!n.hidden&&!n.defaultHidden&&!n.child&&!n.ghost&&!C.animal(n)&&n.available!==false&&M.get(n.sceneId)?.cityId===city);};
  const hash=s=>Array.from(s).reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))>>>0,2166136261);
  const actions=[];
  for(const row of communityStories){
   const [npcId,helperId,cityId,,title]=row,optionId=communityOption(row),key=sharedKey(npcId,optionId),r=state[key];
   if(!actual(npcId,cityId))continue;
   if(r?.state==='available'&&Number.isSafeInteger(r.openedMinute)&&minute-r.openedMinute>=2880&&actual(helperId,cityId))actions.push({kind:'communityClosed',key,npcId,helperId,cityId,title,minute,record:{...r,state:'closed',closedMinute:minute,finishedByNpcId:helperId}});
   else if(r?.state==='available'&&!Number.isSafeInteger(r.openedMinute))actions.push({kind:'communityOpened',key,npcId,helperId,cityId,title,minute,record:{...r,openedMinute:minute}});
   else if(!r&&Object.keys(state).length<1000&&actual(helperId,cityId)&&!Object.values(state).some(s=>Number.isSafeInteger(s?.openedMinute)&&Math.floor(s.openedMinute/1440)===day&&communityLookup.get(sharedKey(s.npcId,s.optionId))?.[2]===cityId))actions.push({kind:'communityOpened',key,npcId,helperId,cityId,title,minute,record:{state:'available',npcId,optionId,openedMinute:minute}});
  }
  actions.sort((a,b)=>Number(b.kind==='communityClosed')-Number(a.kind==='communityClosed')||hash(a.key+'|'+day)-hash(b.key+'|'+day));
  return actions.filter(a=>{if(used.has(a.cityId))return false;used.add(a.cityId);return true;}).slice(0,Math.min(limit,1000));
 }
 function communityNotice(n,view,ctx,minute){
  if(!n||!ctx?.party?.npcStoryState||!Number.isSafeInteger(minute))return [];
  const state=ctx.party.npcStoryState,cityId=view?.cityId,inn=window.MareNpcServices?.profile(n)?.type==='innkeeper';
  const rows=communityStories.map(row=>({row,r:state[sharedKey(row[0],communityOption(row))]})).filter(({row,r})=>r&&row[2]===cityId&&(row[0]===n.id||inn)&&Number.isSafeInteger(r.openedMinute)&&r.openedMinute<=minute&&((r.state==='available'&&row[0]!==n.id)||(r.state==='closed'&&r.finishedByNpcId&&r.closedMinute<=minute&&minute-r.closedMinute<=4320)));
  return rows.sort((a,b)=>(b.r.closedMinute??b.r.openedMinute)-(a.r.closedMinute??a.r.openedMinute)).slice(0,3).map(({row,r})=>r.state==='available'?'Местная просьба: '+CName(row[0])+' — «'+row[4]+'».':'«'+row[4]+'» уже решено: помог(ла) '+CName(r.finishedByNpcId)+'.');
 }
 const CName=id=>window.MareNpcCatalog.get(id)?.name||'местный житель';

 function read(doc){if(!doc)return null;return sanitize(doc);}
 function baseline(id){
  const raw=window.MareNpcDialogueDefaults?.[id];if(!raw)return null;
  const [greeting,...pairs]=raw,choices=[];for(let i=0;i<pairs.length;i+=2)choices.push({id:'opt-base-'+id+'-'+i,label:pairs[i],reply:pairs[i+1],delta:0,quest:null});
  const followUps=window.MareNpcDialogueBranches?.[id];
  if(choices[1]&&followUps?.length)choices[1].children=followUps.map(([label,reply],i)=>({id:'opt-base-'+id+'-2-'+i,label,reply,delta:0,quest:null}));
  // Canonical built-in story offers are playable without a GM publishing a custom document.
  // Original quest availability is shared, and story consequences/rewards remain GM-adjudicated.
  if(id==='npc-1c88505a589d'){
   const offer='opt-story-jaree-ra-lights-out';
   choices.push({id:'opt-story-jaree-ra-business',label:'Есть какое-нибудь выгодное дело?',reply:'Есть корабль, которому надо помочь подойти к берегу. Если огонь маяка Солитьюда погаснет, мы сможем добраться до груза. За помощь обещаю долю.',when:{quest:{optionId:offer,state:'absent'}},children:[{id:offer,label:'Согласен. Погашу огонь маяка.',reply:'Отправляйся к маяку и погаси огонь наверху. Когда дело будет сделано, найди меня в Солитьюде.',quest:{title:'Погасить огни',desc:'Джари-Ра предложил помочь с кораблём «Ледоход» в обмен на долю добычи.',requirement:'Погасить огонь маяка Солитьюда, вернуться к Джари-Ра и разыграть дальнейшие события с мастером.',reward:'Обещанная доля добычи; фактический итог определяет мастер.',kind:'story',scope:'world'},when:{quest:{optionId:offer,state:'absent'}}},{id:'opt-story-jaree-ra-refuse',label:'Нет, не буду участвовать.',reply:'Как знаешь. Может, ещё передумаешь.'}]});
   choices.push({id:'opt-story-jaree-ra-progress',label:'Что дальше с нашим делом?',reply:'Если маяк уже погашен, пора встретиться с моей сестрой Диджей у «Ледохода». Согласуй дальнейшие события с мастером.',when:{quest:{optionId:offer,state:'active'}}});
  }
  for(const row of loreStories)if(row[0]===id)choices.push(...storyBranches(...row));
  for(const row of communityStories)if(row[0]===id){const [npcId,,,slug,title,brief,requirement]=row;choices.push(...storyBranches(npcId,slug,title,'Есть сейчас небольшое дело для жителей?',brief,requirement,true));}
  return {...sanitize({version:1,rev:1,greeting,choices}),rev:0};
 }
 function projectChoices(rows,sheet,npcId,view,sessionKey,worldMinute=null,context=null){return rows.filter(c=>allowed(c,sheet,npcId,view,sessionKey,worldMinute,context)).map(c=>({id:optionKey(c,worldMinute),label:c.label+(c.quest?.kind==='paidWork'?' · '+c.quest.workWage+' зол. / '+(c.quest.workMinutes?c.quest.workMinutes+' мин.':'решает мастер'):''),...(c.children?.length?{hasNext:true}:{}),...(c.quest?{questOffer:true}:{}),...(sharedStory(c)?{sharedOffer:true}:{}),...(!c.quest&&(c.delta||c.teachRecipe)?{meaningful:true}:{})}));}
 function projection(doc,sheet,npcId,view,sessionKey,worldMinute=null,context=null){return doc?{rev:doc.rev,greeting:doc.greeting,choices:projectChoices(doc.choices,sheet,npcId,view,sessionKey,worldMinute,context)}:null;}
 // Local inhabited dungeons (guild taverns, mines, prisons) use the actual
 // scoped battle grid, never a caller-provided position or a city assignment.
 function dungeonView(data,uid,v=null){
  const ctl=data?.sceneControl;
  if(!ctl?.enabled||ctl.mode!=='battle'||!MareSceneSession.isMember(data,uid)||data.participants[uid].fallen||Array.isArray(ctl.entryRoster)&&!ctl.entryRoster.includes(uid))return null;
  const d=MareDungeonMaps.list.find(x=>x.id===ctl.templateId&&x.citySceneId),cityId=d&&MareCityMaps.get(d.citySceneId)?.cityId;
  if(!d||!cityId||!MareNpcCatalog.forScene(d.id).length||!MareDungeonMaps.forGrid(d.id,data.grid))return null;
  const token=data.grid?.tokens?.[GridCore.tokenKey('p',uid)];
  if(!token||token.kind!=='p'||token.ref!==uid||!GridCore.passable(data.grid,token.x,token.y))return null;
  v=v||MareSceneSession.status(data,uid);
  if(!v?.pos||v.id!==ctl.id||v.templateId!==d.id||v.pos.x!==token.x||v.pos.y!==token.y)return null;
  return {...v,mode:'dungeon',npcInteraction:true,sceneId:d.id,cityId,positionRev:[v.tick,v.pos.x,v.pos.y,v.used].join(':')};
 }
 function adjacent(v,n){
  return !!(v?.pos&&v.grid&&v.hero?.hp>0&&n&&!n.hidden&&v.sceneId===n.sceneId&&(v.mode==='city'||v.mode==='dungeon'&&v.npcInteraction===true&&GridCore.passable(v.grid,n.x,n.y)&&(!v.fog||v.fog.visible?.includes(GridCore.key(n.x,n.y))))&&GridCore.feet(v.pos,n)<=5&&GridCore.losFigures(v.grid,v.pos,n));
 }
 function visit(data,uid,c,npcDoc){
  const v=MareCitySession.view(data,uid)||dungeonView(data,uid),base=MareNpcCatalog.activeGet(c.npcId);
  if(!v||!base||v.id!==c.id||v.rev!==c.rev||v.positionRev!==c.positionRev||v.sceneId!==c.sceneId)throw Error('Позиция или сцена изменилась.');
  const n=MareNpcSchedule.effective(base,GameClock.heroMinute(data,uid),MareNpcSchedule.read(npcDoc));
  if(!adjacent(v,n))throw Error('Подойди к жителю на 5 футов в прямой видимости.');
  return {v,n};
 }
 const regionKeys=['Вайтран','Рифт','Хаафингар','Хьялмарк','Истмарк','Фолкрит','Предел','Белый Берег','Винтерхолд','Схолстейм'];
 function region(v){
  const hold=MareCityMaps.cities.find(c=>c.id===v.cityId)?.hold?.toLowerCase();
  return regionKeys.find(k=>hold?.includes(k.toLowerCase()))||null;
 }
 function choice(doc,choiceId,rev,sheet,npcId,view,sessionKey,path=[],worldMinute=null,context=null){
  if(!doc||doc.rev!==rev)throw Error('Мастер изменил разговор. Открой его заново.');
  if(!Array.isArray(path)||path.length>2||path.some(id=>typeof id!=='string'))throw Error('Некорректная ветка диалога.');
  const receipts=Array.isArray(sheet.npcDialogueReceipts)?sheet.npcDialogueReceipts:[],receiptFor=id=>sessionKey+':'+npcId+':'+id;
  let rows=doc.choices;const ancestors=[];
  // Validate the entire branch, rather than trusting a client-supplied ID
  // from a deeper node. Consequential ancestors must have been accepted.
  for(const id of path){
   const parent=rows.find(x=>x.id===id);if(!parent?.children?.length)throw Error('Ветка диалога больше недоступна.');
   if(!allowed(parent,sheet,npcId,view,sessionKey,worldMinute,context))throw Error('Условия разговора изменились. Вернись к началу.');
   ancestors.push(parent);
   if((parent.delta||parent.quest||parent.teachRecipe)&&!receipts.includes(receiptFor(parent.id)))throw Error('Сначала прими предыдущее решение в диалоге.');
   rows=parent.children;
  }
  const c=rows.find(x=>optionKey(x,worldMinute)===choiceId);if(!c)throw Error('Выбор или игровой день изменился. Открой разговор заново.');
  if(!allowed(c,sheet,npcId,view,sessionKey,worldMinute,context))throw Error('Условия разговора изменились. Заверши прежнюю смену или вернись к началу.');
  const receipt=receiptFor(optionKey(c,worldMinute));
  const result={reply:c.reply,questTitle:null,repeat:false};
  let reservation=null;
  function finish(patch){
   const next={...sheet,...patch},ctx=reservation?{...context,party:{...context.party,npcStoryState:{...context.party.npcStoryState,[reservation.key]:reservation.record}}}:context,stillAllowed=[...ancestors,c].every(x=>allowed(x,next,npcId,view,sessionKey,worldMinute,ctx));
   const choices=stillAllowed?projectChoices(c.children||[],next,npcId,view,sessionKey,worldMinute,ctx):[];
   if(choices.length)result.followUp={greeting:c.reply,choices,path:[...path,c.id]};
   else if(hasConditions(doc)&&(patch||c.children?.length||!stillAllowed))result.refreshChoices=true;
   return {result,patch,reservation};
  }
  if(!c.delta&&!c.quest&&!c.teachRecipe)return finish(null);
  if(receipts.includes(receipt)){result.repeat=true;return finish(null);}
  if(receipts.length>=3000)throw Error('Лимит сохранённых значимых решений. Попроси мастера проверить лист.');
  const patch={npcDialogueReceipts:[...receipts,receipt]};
  if(c.delta){
   const key=region(view);if(!key)throw Error('Не определено владение для репутации.');
   const old=sheet.reputationByRegion||{},before=Number(old[key])||0,after=before+c.delta;patch.reputationByRegion={...old,[key]:after};result.reputationChange={region:key,before,after,delta:c.delta};
  }
  if(c.quest){
   const id='npcquest:'+receipt,quests=Array.isArray(sheet.playerQuests)?sheet.playerQuests:[];
   if(!quests.some(q=>q.id===id)){
    const work=workKind(c.quest.kind);if(work&&c.quest.workMinutes>0&&!Number.isSafeInteger(worldMinute))throw Error('Попроси мастера запустить общие игровые часы перед началом смены.');
    let shared=null;
    if(sharedStory(c)){const key=sharedKey(npcId,c.id);if(!context?.party?.npcStoryState?.[key]&&Object.keys(context?.party?.npcStoryState||{}).length>=1000)throw Error('Лимит общих поручений мира. Попроси мастера проверить журнал.');if(!sharedAvailable(c,npcId,context,worldMinute))throw Error('Это поручение уже взял другой герой или мир его завершил.');shared={key,npcId,optionId:c.id,sessionKey};reservation={key,record:{state:'claimed',uid:context.uid,questId:id,npcId,optionId:c.id,...(isCommunity(npcId,c.id)&&Number.isSafeInteger(context.party.npcStoryState?.[key]?.openedMinute)?{openedMinute:context.party.npcStoryState[key].openedMinute}:{})}};}
    patch.playerQuests=[...quests,{...c.quest,id,status:'active',guild:null,kind:reviewKind(c.quest.kind)?c.quest.kind:null,...(shared?{sharedStory:shared}:{}),...(c.quest.kind==='story'?{storySessionKey:sessionKey,storyNpcId:npcId}:{}),...(work?{workSessionKey:sessionKey,workNpcId:npcId,workOfferId:c.id,workStartedMinute:Number.isSafeInteger(worldMinute)?worldMinute:null,...(daily(c)?{workDay:dayOf(worldMinute)}:{})}:{})}];result.questTitle=c.quest.title;
   }
  }
  if(c.teachRecipe){
   const names=Array.isArray(sheet.taughtCookRecipes)?sheet.taughtCookRecipes:[],known=Object.hasOwn(sheet.knownCookRecipes||{},c.teachRecipe)||names.includes(c.teachRecipe);
   if(!known)patch.taughtCookRecipes=[...names,c.teachRecipe];
   result.recipeKnowledge={name:c.teachRecipe,added:!known};
  }
  return finish(patch);
 }
 // The economy already owns requests and ordinary trade payments. A
 // journal entry remembers one exact request, not a second paid quest.
 const worldPrefix='wq-';
 function worldId(order){
  let h=2166136261;for(const c of order.item){h=Math.imul(h^c.codePointAt(0),16777619)>>>0;}
  return worldPrefix+order.createdMinute+'-'+order.target+'-'+h.toString(36);
 }
 function worldRows(stock){
  if(!stock||!Array.isArray(stock.items))return [];
  return (stock.worldOrders||[]).filter(o=>typeof o?.item==='string'&&o.item.length>0&&o.item.length<=200&&Number.isSafeInteger(o.target)&&o.target>0&&Number.isSafeInteger(o.createdMinute)&&o.createdMinute>=0).map(o=>({...o,key:worldId(o),need:Math.max(0,o.target-MareNpcEconomy.total(stock.items,o.item))}));
 }
 function worldQuestId(sessionKey,npcId,row){return 'world:'+sessionKey+':'+npcId+':'+row.key;}
 function sameWorld(q,code,npcId,row){const w=q?.worldOrder;return !!w&&w.sessionKey===code&&w.npcId===npcId&&w.item===row.item&&w.createdMinute===row.createdMinute&&w.target===row.target&&q.id===worldQuestId(code,npcId,row);}
 function ownWorld(q,code,npcId){return q?.worldOrder?.sessionKey===code&&q.worldOrder.npcId===npcId;}
 function worldProgress(sheet,stock,code,after=null){
  if(!stock?.npcId)return null;
  const rows=worldRows(stock),quests=Array.isArray(sheet.playerQuests)?sheet.playerQuests:[];let changed=false;
  const next=quests.map(q=>{
   if(q.status!=='active'||!ownWorld(q,code,stock.npcId))return q;
   const row=rows.find(o=>sameWorld(q,code,stock.npcId,o));
   let result=q;
   if(!row||!row.need)result={...q,status:'abandoned',resolution:'Запас пополнен или торговец снял запрос. Дополнительной награды нет.'};
   else if(after){
    const count=MareNpcEconomy.total(after.items||[],row.item),need=Math.max(0,row.target-count);
    if(count>MareNpcEconomy.total(stock.items,row.item)&&need===0)result={...q,status:'done',resolution:'Ты пополнил запас. Оплата получена обычной сделкой.'};
    else if(q.worldOrder.need!==need)result={...q,requirement:'Поставить '+row.item+' · ещё '+need+' шт. (проверено при сделке)',worldOrder:{...q.worldOrder,need}};
   }else if(q.worldOrder.need!==row.need)result={...q,requirement:'Поставить '+row.item+' · ещё '+row.need+' шт. (проверено при разговоре)',worldOrder:{...q.worldOrder,need:row.need}};
   if(result!==q)changed=true;return result;
  });
  return changed?{playerQuests:next}:null;
 }
 // Performing bards are deliberately explicit: bard by class is not a tavern service.
 const bardScenes={
  'npc-c1a4bbf5dd57':'whiterun-bannered-mare','npc-8c26ea6c6177':'riverwood-sleeping-giant',
  'npc-f6205a48f5a7':'ivarstead-vilemyr','npc-1c5b7b149e9b':'falkreath-dead-mans-drink',
  'npc-1bfb0069c6ef':'solitude-winking-skeever','npc-568d0a7569e4':'windhelm-candlehearth',
  'npc-f21299944b1c':'dawnstar-windpeak','npc-eea708d7f18a':'markarth-silver-blood'
 };
 const bardSongs={'bard-ragnar':'Рагнар Рыжий','bard-age':'Эпоха агрессии','bard-oppression':'Эпоха угнетения','bard-dragonborn':'Идёт Довакин','bard-lute':'Мелодия на лютне'};
 const bardPrefix='bard-',bardRoot='bard-request';
 function bardEligible(n){return !!(n&&bardScenes[n.id]===n.sceneId&&!n.hidden&&n.available!==false);}
 function bardCurrent(party,npcId,minute){const r=party?.npcPerformances?.[npcId];return !!(r&&Number.isSafeInteger(minute)&&minute>=r.startMinute&&minute<r.endMinute)?r:null;}
 function bardProjection(n,context,minute){
  if(!bardEligible(n)||!Number.isSafeInteger(minute))return {choices:[],notes:[]};
  const active=bardCurrent(context?.party,n.id,minute);
  if(active)return {choices:[],notes:['Сейчас исполняет: «'+(bardSongs[active.songId]||'Мелодия')+'»']};
  const future=context?.party?.npcPerformances?.[n.id];if(future&&future.startMinute>minute)return {choices:[],notes:['Выступление уже заказано в другое игровое время. Дождись его или обратись к мастеру.']};
  return {choices:[{id:bardRoot,label:'Сыграешь что-нибудь?',hasNext:true}],notes:[]};
 }
 function bardChoose(doc,n,context,view,minute,id,rev,path){
  if(rev!==(doc?.rev??0)||!Array.isArray(path))throw Error('Разговор изменился. Открой его заново.');
  if(!bardEligible(n)||!Number.isSafeInteger(minute)||view.sceneId!==n.sceneId)throw Error('Сейчас бард не выступает.');
  if(context.party?.npcPerformances?.[n.id]?.endMinute>minute)throw Error('Бард уже получил заказ. Дождись окончания выступления.');
  const songs=Object.entries(bardSongs).filter(([id])=>id!=='bard-oppression'||['npc-568d0a7569e4','npc-eea708d7f18a'].includes(n.id));
  if(id===bardRoot&&!path.length)return {result:{followUp:{greeting:'Что сыграть для тебя?',path:[bardRoot],choices:songs.map(([id,label])=>({id,label}))}}};
  if(path.length!==1||path[0]!==bardRoot||!songs.some(([song])=>song===id))throw Error('Этой песни нет в списке барда.');
  const record={npcId:n.id,cityId:view.cityId,sceneId:n.sceneId,songId:id,requestUid:context.uid,startMinute:minute,endMinute:minute+5};
  return {record,result:{reply:'Бард начинает исполнение: «'+bardSongs[id]+'».',refreshChoices:true}};
 }
 function worldProjection(doc,stock,sheet,code,enabled,npcId,view,worldMinute=null,context=null){
  const base=projection(doc,sheet,npcId||stock?.npcId,view,code,worldMinute,context),quests=sheet.playerQuests||[];
  const extra=enabled?worldRows(stock).filter(o=>o.need>0&&Number.isSafeInteger(worldMinute)&&o.createdMinute<=worldMinute&&!quests.some(q=>sameWorld(q,code,stock.npcId,o))).map(o=>({id:o.key,label:'Могу поставить: '+o.item+' (ещё '+o.need+' шт.)',worldOrder:true})):[];
  const active=quests.filter(q=>q.status==='active'&&ownWorld(q,code,stock?.npcId));
  const recentlyClosed=quests.filter(q=>q.status==='abandoned'&&ownWorld(q,code,stock?.npcId)&&q.resolution).slice(-1);
  const jobs=window.MareNpcWorkOffers?.projection(doc,context?.npc,sheet,code,context,worldMinute)||{choices:[],notes:[]};
  const bard=bardProjection(context?.npc,context,worldMinute);
  const notes=[...bard.notes,...active.map(q=>q.requirement),...recentlyClosed.map(q=>q.title+': '+q.resolution),...jobs.notes,...communityNotice(context?.npc,view,context,worldMinute)];
  if(!base&&!extra.length&&!jobs.choices.length&&!bard.choices.length&&!notes.length)return null;
  return {...(base||{rev:0,greeting:'Что привело тебя сюда?',choices:[]}),choices:[...(base?.choices||[]),...extra,...jobs.choices,...bard.choices],...(notes.length?{worldNotice:notes.join(' · ')}:{})};
 }
 function worldChoice(doc,stock,sheet,code,npc,choiceId,rev,path,enabled,worldMinute){
  if(!Array.isArray(path)||path.length||rev!==(doc?.rev??0))throw Error('Разговор изменился. Открой его заново.');
  const row=worldRows(stock).find(o=>o.key===choiceId&&o.need>0&&Number.isSafeInteger(worldMinute)&&o.createdMinute<=worldMinute),quests=sheet.playerQuests||[];
  if(!row||!enabled)return {result:{reply:'Сейчас такой поставки не требуется. Запасы или расписание изменились.',repeat:false,refreshChoices:true},patch:null};
  if(quests.some(q=>sameWorld(q,code,npc.id,row)))return {result:{reply:'Мы уже обсуждали эту поставку.',repeat:true,refreshChoices:true},patch:null};
  const quest={id:worldQuestId(code,npc.id,row),title:'Поставка для '+npc.name+': '+row.item,desc:'Житель ищет товар для своей лавки. Другие поставщики могут выполнить запрос раньше тебя.',requirement:'Поставить '+row.item+' · ещё '+row.need+' шт.',reward:'Обычная оплата при продаже; отдельной награды нет.',guild:null,kind:null,status:'active',worldOrder:{sessionKey:code,npcId:npc.id,item:row.item,target:row.target,createdMinute:row.createdMinute,need:row.need}};
  return {result:{reply:'Принеси нужный товар и продай его мне как обычно. Если раньше его поставит кто-то другой, запрос будет снят.',questTitle:quest.title,repeat:false,refreshChoices:true},patch:{playerQuests:[...quests,quest]}};
 }
 window.MareNpcDialogue={sanitize,read,baseline,projection,hasConditions,allowed,workKind,reviewKind,reviewSession,sharedStory,sharedKey,sharedRecord,sharedOwner,sharedOptions,isCommunity,communityPlan,communityStories,communityOption,loreStories,communityNotice,dungeonView,adjacent,visit,region,choice,worldPrefix,worldRows,worldProgress,worldProjection,worldChoice,bardPrefix,bardEligible,bardChoose,bardCurrent,bardSongs,bardScenes};
})();
