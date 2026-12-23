// Adapted tactical layouts (not extracted Bethesda geometry). Verified named
// landmarks derive from the project's original workbook/preset descriptions
// and official Prima atlas. The master controls traps, enemies and story.
(function(){
 const profiles={};
 const root='https://primagames.com/eguides/elder-scrolls-v-skyrim-special-edition-eguide/the-atlas/';
 function add(id,theme,size,nodes,edges,source,sections=[]){
  profiles[id]={theme,size,nodes,edges,source:(source.endsWith('/primary-locations')?root.replace('-special-edition',''):root)+source,sections};
 }
 // Format: id, label, x, y, rx, ry, shape, optional scenery tags.
 // Distances are an original 5-foot tactical adaptation, not a tracing.
 add('auto-gx54bb','cave',[21,20],[
 ['entry','Вход с уступа',10,17,2,2,'oval'],['den','Медвежья пещера',10,10,6,5,'oval',['bones','ore']],['encounter','Внутренний уступ',14,6,3,2,'oval'],
 ],[['entry','den'],['den','encounter']], 'hold-9-the-rift/overview',['Пещера']);
 add('auto-1gp7eri','crypt',[54,64],[
 ['entry','Храм: вход',24,59,3,2,'box'],['bandit-hall','Зал с костром',24,50,6,4,'box',['fire']],['pillars','Зал вращающихся колонн',12,43,5,4,'box',['pillars']],['spider','Паутина и спуск',18,34,5,4,'oval',['web']],['embalming','Погребальные помещения',36,34,6,4,'box',['tombs']],['waterfall','Подземный водопад',38,23,7,5,'oval',['water','bridge']],['sanctum','Святилище: галерея',26,19,5,4,'box'],['claw','Дверь с когтем',15,12,4,3,'box',['pillars']],['encounter','Зал Стены Слова',30,6,9,4,'oval',['wordwall','tombs']],['exit','Обратный выход',45,6,3,2,'oval']
 ],[['entry','bandit-hall'],['bandit-hall','pillars'],['pillars','spider'],['spider','embalming'],['embalming','waterfall'],['waterfall','sanctum'],['sanctum','claw'],['claw','encounter'],['encounter','exit']], 'hold-8-falkreath-hold/818-bleak-falls-barrow',['Храм','Святилище']);
 add('auto-9qxxvd','mine',[40,42],[
 ['entry','Вход в шахту',7,37,3,2,'oval'],['guard','Караульная пещера',10,30,4,3,'oval',['fire']],['bridge','Подъёмный мост',22,28,5,4,'oval',['water','bridge']],['lever','Рычаг моста',30,33,3,2,'oval'],['prison','Клетки и кладовая',30,18,4,4,'box',['prison']],['forge','Кузница',19,14,5,3,'oval',['forge','ore']],['encounter','Водопад и бандитская пещера',12,7,6,4,'oval',['water','ore']],['exit','Задний выход',30,5,3,2,'oval']
 ],[['entry','guard'],['guard','bridge'],['bridge','lever'],['bridge','prison'],['prison','forge'],['forge','encounter'],['encounter','exit']], 'hold-8-falkreath-hold/831-embershard-mine',['Железная шахта']);
 add('auto-1wwj721','mine',[43,42],[
 ['entry','Вход в укреплённый лагерь',20,37,4,2,'box'],['camp','Двор лагеря с вышками',20,29,10,6,'box',['fire','tower']],['pit','Яма с кольями',35,29,3,3,'oval',['pit']],['mine','Вход в шахту',20,19,3,2,'oval'],['guard','Караул и выработка',12,13,4,3,'oval',['ore']],['encounter','Большая пещера с кузницей',27,8,7,5,'oval',['forge','ore','bed']],['exit','Обратный проход',37,5,2,2,'oval']
 ],[['entry','camp'],['camp','mine'],['mine','guard'],['guard','encounter'],['encounter','exit']], 'hold-6-whiterun-hold/617-halted-stream-camp',['Лагерь','Шахта']);
 add('auto-14nlua8','dwemer',[60,67],[
 ['entry','Главный вход Мзулфта',22,62,4,3,'box'],['research','Пункт исследователей',22,52,5,4,'box',['gear']],['cavern','Солнечный грот',9,40,6,5,'oval',['ore']],['pistons','Галерея поршней над провалом',30,39,9,5,'box',['gear','bridge']],['boilery','Котельная',43,29,8,5,'box',['gear','pipes']],['falmer','Пролом в пещеру фалмеров',52,17,5,5,'oval'],['aedrome','Эйдром',32,16,8,6,'box',['gear']],['key-room','Зал автомата и ключа',14,17,5,4,'box',['gear']],['encounter','Окулярий',32,5,8,4,'oval',['oculory','gear']],['exit','Выход с уровня',49,5,3,2,'box']
 ],[['entry','research'],['research','cavern'],['cavern','pistons'],['pistons','boilery'],['boilery','falmer'],['falmer','aedrome'],['aedrome','key-room'],['aedrome','encounter'],['encounter','exit']], 'hold-7-eastmarch/725-mzulft',['Руины','Котельная','Эйдром','Окулярий']);
 add('auto-1o9roux','dwemer',[59,66],[
 ['entry','Ледниковые руины',12,61,6,3,'oval',['ice']],['expedition','Зона экспедиции',12,50,5,4,'box'],['machinery','Двемерские механизмы',26,45,7,4,'box',['gear','pipes']],['animonculory','Анимонкулорий',43,35,7,5,'box',['gear']],['shaft','Большой подземный спуск',29,25,9,6,'oval',['stairs','bridge']],['camp','Лагерь фалмеров',12,19,6,4,'oval',['fire']],['cathedral','Собор Альфтанда',27,9,8,5,'box',['gear']],['encounter','Механизм перехода в Чёрный Предел',45,6,7,4,'box',['oculory']],['lift','Подъёмник на поверхность',53,15,3,3,'box']
 ],[['entry','expedition'],['expedition','machinery'],['machinery','animonculory'],['animonculory','shaft'],['shaft','camp'],['camp','cathedral'],['cathedral','encounter'],['encounter','lift']], 'hold-4-winterhold-hold/413-alftand',['Ледниковые руины','Анимонкулорий','Собор']);
 add('auto-oaa9h9','crypt',[48,52],[
 ['entry','Раскопки Коллегии',15,47,5,3,'oval'],['dig','Раскопанный зал',15,38,7,4,'box',['tombs']],['amulet','Галерея артефактов',30,33,6,4,'box'],['pillars','Головоломка колонн',34,21,6,4,'box',['pillars']],['crypt','Погребальные комнаты',13,17,6,5,'box',['tombs']],['encounter','Камера Ока Магнуса',25,6,8,4,'oval',['oculory']],['exit','Выход из святилища',42,6,3,3,'box']
 ],[['entry','dig'],['dig','amulet'],['amulet','pillars'],['pillars','crypt'],['crypt','encounter'],['encounter','exit']], 'hold-4-winterhold-hold/412-saarthal',['Раскопки','Саартал']);
 add('auto-9r50zw','crypt',[37,43],[
 ['entry','Вход со статуей Исграмора',18,38,5,3,'box',['statue']],['hall','Зал Соратников',18,29,7,4,'box',['tombs']],['spiders','Пещерная галерея',9,20,5,4,'oval',['web']],['shrine','Святилище Предвестников',27,16,6,4,'box',['fire','altar']],['encounter','Гробница Исграмора',18,6,7,4,'box',['tombs']],['exit','Галерея к выходу',31,7,3,2,'box']
 ],[['entry','hall'],['hall','spiders'],['spiders','shrine'],['shrine','encounter'],['encounter','exit'],['exit','entry']], 'hold-4-winterhold-hold/411-ysgramors-tomb',['Гробница']);
 add('auto-1qbsk1w','crypt',[42,49],[
 ['entry','Входная пещера',10,44,4,3,'oval'],['pit','Провал и затопленный зал',12,35,6,4,'oval',['water']],['web','Паучий проход',27,30,4,3,'oval',['web']],['pillars','Галерея колонн',30,20,6,4,'box',['pillars']],['hall','Погребальные комнаты',10,18,6,4,'box',['tombs']],['encounter','Зал Сигдиса',22,6,8,4,'box',['water','bridge','tombs']],['exit','Подъём к выходу',36,5,3,2,'box']
 ],[['entry','pit'],['pit','web'],['web','pillars'],['pillars','hall'],['hall','encounter'],['encounter','exit']], 'hold-9-the-rift/primary-locations',['Зал Гейрмунда']);
 add('local-riften-canal-ratway','fort',[34,34],[
 ['entry','Вход с канала',7,30,2,2,'box'],['sewer','Канализационный проход',7,21,3,4,'box',['water']],['hall','Нижняя галерея',19,19,4,3,'box'],['bridge','Перемычка и боковой проход',26,12,4,3,'box',['bridge']],['encounter','Проход к Буйной фляге',14,5,6,3,'box'],['exit','Скрытая лестница',26,5,2,2,'box']
 ],[['entry','sewer'],['sewer','hall'],['hall','bridge'],['bridge','encounter'],['encounter','exit']], 'hold-9-the-rift/hold-capital-riften',['Крысиная нора']);
 add('local-riften-canal-flagon','fort',[29,23],[
 ['entry','Вход из Крысиной норы',14,19,3,2,'box'],['encounter','Круглый зал Буйной фляги',14,10,10,6,'oval',['water','bar']],['guild','Проход в Цистерну',14,3,3,2,'box'],['side','Боковая галерея',24,11,3,2,'box']
 ],[['entry','encounter'],['encounter','guild'],['encounter','side']], 'hold-9-the-rift/hold-capital-riften',['Буйная фляга']);
 add('local-markarth-city-cidna','mine',[37,35],[
 ['entry','Караульный пост у входа',14,30,5,3,'box',['prison']],['mine','Главная выработка',14,20,7,4,'oval',['ore']],['vein','Серебряная жила',5,12,3,3,'oval',['ore']],['camp','Жилой участок заключённых',25,15,6,4,'oval',['bed']],['encounter','Камера Маданаха',27,6,4,3,'box'],['exit','Тайный ход в руины',12,5,3,2,'oval']
 ],[['entry','mine'],['mine','vein'],['mine','camp'],['camp','encounter'],['encounter','exit']], 'hold-5-the-reach/hold-capital-markarth',['Шахта-тюрьма']);
 add('local-raven-rock-city-mine','mine',[48,49],[
 ['entry','Воронья Скала: шахта',17,44,5,3,'oval',['ore']],['work','Выработки эбонита',17,35,6,4,'oval',['ore']],['tomb','Пролом в нордскую гробницу',32,29,7,4,'box',['water','tombs']],['hall','Затопленный зал',30,17,7,5,'box',['water']],['encounter','Проход в Курган Бладскал',14,6,7,4,'box',['wordwall','tombs']],['exit','Галерея выхода',40,6,3,3,'oval']
 ],[['entry','work'],['work','tomb'],['tomb','hall'],['hall','encounter'],['encounter','exit']], 'solstheim-southern-ash-lands/raven-rock',['Шахта','Древняя гробница']);
 add('auto-11frj3t','ice',[38,40],[
 ['entry','Ледяной вход',8,35,3,2,'oval'],['cavern','Первый грот',8,26,5,4,'oval'],['bridge','Мост над впадиной',21,22,6,3,'oval',['bridge']],['lab','Алхимическая лаборатория',30,16,5,4,'oval',['laboratory']],['encounter','Большая камера ритуалов',16,6,7,4,'oval',['altar','prison']],['exit','Обратный уступ',5,9,3,3,'oval']
 ],[['entry','cavern'],['cavern','bridge'],['bridge','lab'],['lab','encounter'],['encounter','exit'],['exit','cavern']],'hold-4-winterhold-hold/primary-locations',['Ледяная пещера']);
 add('auto-qrcrxp','ice',[34,37],[
 ['entry','Жилой этаж маяка',16,32,5,3,'box',['bed','fire']],['store','Кладовая',25,27,3,3,'box',['crates']],['stairs','Подвальный спуск',11,23,3,3,'box',['stairs']],['hive','Глубокая ледяная пещера',10,13,5,4,'oval'],['encounter','Большой грот под маяком',23,6,7,4,'oval'],['tower','Лестница к огню маяка',27,31,3,2,'box',['fire']]
 ],[['entry','store'],['entry','stairs'],['stairs','hive'],['hive','encounter'],['store','tower']],'hold-4-winterhold-hold/primary-locations',['Маяк','Пещеры под маяком']);
 add('auto-106gz54','crypt',[43,49],[
 ['entry','Вход и винтовой спуск',16,44,4,3,'box',['stairs']],['levers','Галерея рычагов',16,35,5,3,'box',['pillars']],['lab','Комната алхимика',30,30,4,3,'box',['laboratory']],['claw','Дверь Сапфирового когтя',30,19,4,3,'box'],['crypt','Погребальные залы',12,16,6,4,'box',['tombs']],['encounter','Стена Слова',25,6,7,4,'box',['wordwall','tombs']],['exit','Обратный проход',37,7,3,2,'box']
 ],[['entry','levers'],['levers','lab'],['lab','claw'],['claw','crypt'],['crypt','encounter'],['encounter','exit']],'hold-9-the-rift/primary-locations',['Курган','Глубинный зал']);
 add('auto-4bvzsn','cave',[54,61],[
 ['entry','Входной грот',12,56,4,3,'oval'],['fire','Грот с кострищем',12,46,6,4,'oval',['fire']],['trap','Каменная камера',28,40,5,4,'box',['prison']],['cliff','Пещерные уступы',42,31,6,5,'oval',['water','bridge']],['lab','Галерея фалмеров',20,28,5,4,'oval',['laboratory']],['dwarven','Древняя двемерская дорога',14,16,6,4,'box',['gear','pipes']],['encounter','Грот у водопада',32,7,8,4,'oval',['water']],['exit','Возвратный проход',47,10,3,3,'oval']
 ],[['entry','fire'],['fire','trap'],['trap','cliff'],['cliff','lab'],['lab','dwarven'],['dwarven','encounter'],['encounter','exit'],['exit','cliff']],'hold-9-the-rift/primary-locations',['Пещера','Переправа Толвальда']);
 add('auto-7mewli','crypt',[50,57],[
 ['entry','Верхний храм',15,52,5,3,'box',['fire']],['halls','Крипты',15,42,6,4,'box',['tombs']],['cavern','Большой глубинный грот',31,31,10,7,'oval',['water','bridge']],['wall','Стена Слова у водопада',12,26,5,4,'oval',['wordwall','water']],['gates','Галерея с тремя воротами',37,18,6,3,'box',['pillars']],['encounter','Святилище рога',25,6,7,4,'box',['altar']],['exit','Возвращение к выходу',44,6,3,3,'box']
 ],[['entry','halls'],['halls','cavern'],['cavern','wall'],['cavern','gates'],['gates','encounter'],['encounter','exit']],'hold-2-hjaalmarch/216-ustengrav',['Устенгрев','Глубины']);
 add('auto-1p76q5h','crypt',[39,43],[
 ['entry','Вход в древний храм',12,38,4,3,'box'],['hall','Зал с обманным сундуком',12,27,7,4,'box',['wordwall','pit']],['stairs','Верхние галереи',27,27,5,3,'box',['stairs']],['prison','Подземные клетки',26,14,5,4,'box',['prison']],['encounter','Лаборатория колдуна',10,8,5,4,'box',['laboratory']],['exit','Короткий выход',8,19,3,2,'box']
 ],[['entry','hall'],['hall','stairs'],['stairs','prison'],['prison','encounter'],['encounter','exit'],['exit','hall']],'hold-6-whiterun-hold/609-rannveigs-fast',['Обитель','Нижняя тюрьма']);
 add('auto-p094a9','crypt',[34,35],[
 ['entry','Вход семейной гробницы',16,30,3,2,'box'],['corridor','Связующий коридор',16,23,4,3,'box'],['crypt','Древние погребения',7,17,5,4,'box',['tombs','web']],['secret','Тайный ход у медвежьего знака',25,16,4,3,'box',['pillars']],['encounter','Большой зал предков',16,6,7,4,'box',['tombs','altar']]
 ],[['entry','corridor'],['corridor','crypt'],['crypt','encounter'],['crypt','secret'],['secret','encounter']],'hold-6-whiterun-hold/636-hillgrunds-tomb',['Семейная крипта']);
 add('auto-1k9kgy8','fort',[50,57],[
 ['entry','Подземный вход башни',12,52,4,3,'box',['stairs']],['prison','Тюремные камеры',12,42,6,5,'box',['prison']],['hall','Главный зал крепости',28,33,8,5,'box',['fire']],['chapel','Разрушенная часовня',12,26,6,4,'box',['altar']],['lab','Рабочая комната магов',40,24,5,4,'box',['laboratory']],['library','Круглая библиотека',30,15,7,5,'oval',['crates']],['encounter','Ритуальная камера башни',17,6,7,4,'oval',['altar']],['exit','Тайный выход к вестибюлю',43,6,3,3,'box']
 ],[['entry','prison'],['prison','hall'],['hall','chapel'],['hall','lab'],['lab','library'],['library','encounter'],['encounter','exit']],'hold-6-whiterun-hold/629-fellglow-keep',['Подземелья','Крепость','Ритуальная камера']);
 add('auto-26yge1','crypt',[31,33],[
 ['entry','Ступени древнего лагеря',15,28,4,3,'box',['stairs']],['camp','Нижняя терраса',15,19,7,4,'box',['fire','bed']],['forge','Лунная кузница в куполе',10,8,5,4,'oval',['forge']],['encounter','Внутренние помещения',23,8,4,4,'box',['crates']],['exit','Центральная лестница',23,17,2,2,'box',['stairs']]
 ],[['entry','camp'],['camp','forge'],['camp','encounter'],['encounter','exit'],['exit','camp']],'hold-6-whiterun-hold/616-silent-moons-camp',['Наружный лагерь','Руины']);
 window.MareDungeonCanonicalProfiles=profiles;
})();
