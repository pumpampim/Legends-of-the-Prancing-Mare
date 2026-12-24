// Карты городов 0.4–0.5. Авторские схематичные карты, не оригинальные игровые
// файлы и не точный масштаб. Стабильные идентификаторы для будущих NPC/услуг.
(function () {
    const D=window.MareSceneData,G=window.GridCore,scenes=[],cache=new Map();
    const cities=[
        {id:'solitude',name:'Солитьюд',hold:'Солитьюд (Хаафингар)',root:'solitude-city'},
        {id:'falkreath',name:'Фолкрит',hold:'Фолкрит',root:'falkreath-city'},
        {id:'whiterun',name:'Вайтран',hold:'Вайтран',root:'whiterun-city'},
        {id:'riften',name:'Рифтен',hold:'Рифт',root:'riften-city'},
        {id:'windhelm',name:'Виндхельм',hold:'Истмарк (Виндхельм)',root:'windhelm-city',arrivals:{'Порт Виндхельма':{sceneId:'windhelm-docks',pointId:'docks'},'Пригород Виндхельма':{sceneId:'windhelm-docks',pointId:'stables'}}},
        {id:'markarth',name:'Маркарт',hold:'Маркарт (Предел)',root:'markarth-city'},
        {id:'morthal',name:'Морфал',hold:'Хьялмарк (Морфал)',root:'morthal-city'},
        {id:'dawnstar',name:'Данстар',hold:'Белый берег (Данстар)',root:'dawnstar-city'},
        {id:'winterhold',name:'Винтерхолд',hold:'Винтерхолд',root:'winterhold-city'}
    ];
    function make(cityId,id,name,subtitle,w,h,surface,base,theme,interior=false){
        return {cityId,id,name,subtitle,w,h,surface,theme,interior,speedFt:30,rows:Array.from({length:h},()=>Array(w).fill(base)),points:[],portals:[],buildings:[],entry:'entry'};
    }
    function rect(s,x,y,w,h,char){
        if(x<0||y<0||x+w>s.w||y+h>s.h)throw Error('Прямоугольник выходит за карту: '+s.id);
        for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)s.rows[j][i]=char;
    }
    function point(s,id,name,x,y,labelX=x,labelY=y-.4){
        if(s.points.some(p=>p.id===id))throw Error('Повтор точки '+s.id+':'+id);
        s.points.push({id,name,x,y,labelX,labelY});
    }
    function connect(a,idA,labelA,xA,yA,b,idB,labelB,xB,yB){
        a.portals.push({id:idA,label:labelA,x:xA,y:yA,toScene:b.id,toPortal:idB});
        b.portals.push({id:idB,label:labelB,x:xB,y:yB,toScene:a.id,toPortal:idA});
    }
    function seal(s){s.rows=s.rows.map(row=>row.join(''));scenes.push(s);return s;}
    // Различимые планировки по назначению; точные интерьеры оригинала
    // будут доводиться отдельным контентным проходом.
    const interiors={
        tavern:{w:16,h:11,surface:'wood',furniture:[[2,2,4,1],[9,2,5,1],[4,5,2,2],[9,5,2,2],[2,8,2,1],[12,8,2,1]],hearth:[13,4]},
        shop:{w:11,h:8,surface:'wood',furniture:[[2,1,7,1],[1,3,1,3],[8,3,2,1],[6,5,2,1]]},
        alchemy:{w:12,h:9,surface:'wood',furniture:[[2,1,8,1],[1,3,2,2],[8,3,3,2],[3,6,2,1]]},
        smith:{w:12,h:9,surface:'stone',furniture:[[2,2,4,1],[8,2,2,2],[2,6,2,1]],hearth:[9,5]},
        palace:{w:20,h:14,surface:'stone',furniture:[[7,2,6,2],[2,5,2,4],[16,5,2,4],[5,10,2,1],[13,10,2,1]]},
        chapel:{w:14,h:11,surface:'stone',furniture:[[5,2,4,2],[2,5,3,1],[9,5,3,1],[2,7,3,1],[9,7,3,1]]},
        house:{w:10,h:8,surface:'wood',furniture:[[2,2,2,2],[7,2,2,2],[2,6,2,1]],hearth:[8,5]},
        warehouse:{w:14,h:10,surface:'wood',furniture:[[1,2,3,2],[10,2,3,2],[2,6,2,2],[10,6,2,2]]},
        ship:{w:10,h:13,surface:'wood',furniture:[[2,2,2,2],[6,2,2,2],[2,8,2,2],[6,8,2,2]]},
        farm:{w:11,h:8,surface:'wood',furniture:[[2,2,3,1],[7,2,2,2],[2,6,2,1]],hearth:[8,5]}
    };
    // Authored ground-floor layouts. Exact 3D geometry is not reproduced:
    // room relationships, characteristic furnishings and the original atmosphere
    // are adapted to the game's 5-foot grid.
    function restyleInterior(cfg,out,b){
        const id=b.stableSceneId||out.cityId+'-'+b.id,kind=b.kind||'house',w=cfg.w,h=cfg.h;
        const P=(type,x,y,w=1,h=1,char='Q',opts={})=>({type,x,y,w,h,char,...opts});
        const N=(id,name,x,y)=>[id,name,x,y];
        const central=(name,hasAlchemy=false)=>{
            const cx=Math.floor(w/2),top=Math.max(2,Math.floor(h*.25)),bottom=h-3;
            const fireY=Math.max(4,Math.floor(h*.46)),fireH=Math.max(2,Math.floor(h*.24));
            const right=w-5,left=2;
            let f=[P('bar',cx-2,2,5,1),P('bookshelf',cx-3,1,6,1),P('barrel',w-2,1),P('hearth',cx-1,fireY,2,fireH,'F'),
                P('table-long',left,top+2,3,2),P('bench',left,top+1,3,1),P('bench',left,top+4,3,1),
                P('table-round',right,top+2,2,2),P('chair',right+2,top+3),P('table-long',right,bottom,3,1),
                P('bed-single',1,1,1,2),P('bed-single',w-2,2,1,2)];
            if(hasAlchemy)f.push(P('alchemy',2,h-2,1,1));
            const partitions=[[1,3,1,1],[w-3,4,2,1]];
            return {f,partitions,notable:[N('bar',name,cx,3),N('hearth','Очаг',cx,fireY-1),N('rooms','Комнаты',w-3,2)],decor:[['rug',cx-2,h-3,4,2],['rug',2,1,2,2]]};
        };
        const bars={
          'riverwood-sleeping-giant':'Стойка Оргнара','falkreath-dead-mans-drink':'Стойка Валги','riften-bee-barb':'Стойка Киравы',
          'dawnstar-windpeak':'Стойка Торинга','morthal-moorside':'Стойка Йонны','winterhold-frozen-hearth':'Стойка Дагура',
          'rorikstead-frostfruit':'Стойка Мралки','ivarstead-vilemyr':'Стойка Вильгельма','kynesgrove-braidwood':'Стойка Иддры',
          'dragon-bridge-four-shields':'Стойка Файды','dawnstar-outskirts-nightgate':'Стойка Хадринга',
        };
        // Three independent Pale sites: source taproom, three guest
        // rooms and cellar, plus modest farm and mill-worker houses.
        if(id==='dawnstar-outskirts-nightgate')return {surface:'wood',artVersion:'4',revision:4,f:[
          P('bar',6,2,6,1),P('bookshelf',5,1,7,1),P('barrel',13,2),P('hearth',10,6,2,2,'F'),P('cooking-pot',12,6),
          P('table-long',2,4,3,2),P('bench',2,6,3,1),P('table-round',15,4,2,2),P('chair',17,4),P('table-long',15,8,3,1),P('bench',15,9,2,1),
          P('bed-single',1,12,2,2),P('chest',3,13),P('bed-single',6,12,2,2),P('chest',8,13),P('bed-single',17,12,2,2),P('chest',19,13),
          P('stairs-wood',19,5,2,3,'s'),P('crates',19,2,2,1),P('sacks',19,3)
        ],partitions:[[1,10,3,1],[5,10,3,1],[9,10,1,1],[5,11,1,4],[10,11,1,3],[14,10,3,1],[18,10,3,1],[14,11,1,4]],notable:[N('bar','Стойка Хадринга',8,3),N('hearth','Большой очаг',10,5),N('rooms','Три комнаты постояльцев',11,11)],decor:[['rug',8,8,4,2]]};
        if(id==='nightgate-cellar')return {surface:'stone',artVersion:'3',revision:3,f:[
          P('barrel',2,2,2,2),P('crates',5,2,2,1),P('sacks',2,6),P('hay',3,6,2,1),P('barrel',7,7),P('stairs-wood',2,8,2,2,'s'),
          P('bed-single',11,2,2,3),P('bookshelf',12,1,2,1),P('table-round',13,5),P('chair',12,5),P('bed-double',10,8,3,2),P('wardrobe',14,8,1,2),P('chest',12,10)
        ],partitions:[[9,1,1,2],[9,4,1,3],[10,7,3,1],[14,7,1,1]],notable:[N('stores','Погреб с запасами',5,5),N('gourmet-room','Комната постоянного постояльца',11,6),N('owner-room','Спальня хозяина',11,9)],decor:[['rug',11,5,3,2]]};
        if(id==='dawnstar-outskirts-loreius')return {surface:'wood',artVersion:'4',revision:4,f:[
          P('bed-double',2,1,2,2),P('chest',2,4),P('wardrobe',2,6,1,2),P('hearth',10,2,2,1,'F'),
          P('table-long',7,5,3,2),P('bench',7,7,3,1),P('sacks',11,6),P('crates',11,7,2,1),P('bookshelf',4,1,3,1)
        ],notable:[N('home','Дом Лорея и Крюрви',5,4),N('hearth','Очаг',9,3),N('stores','Запасы урожая',10,8)],decor:[['rug',4,5,2,2]]};
        if(id==='dawnstar-outskirts-anga')return {surface:'wood',artVersion:'4',revision:4,f:[
          P('bed-single',2,1,2,2),P('wardrobe',4,1,1,2),P('chest',2,4),P('hearth',9,2,2,1,'F'),P('table-round',6,5,2,2),P('chair',8,5),P('barrel',9,6),P('sacks',2,7)
        ],notable:[N('home','Дом Аэри',5,4),N('hearth','Очаг',9,3),N('stores','Припасы лесопилки',8,7)],decor:[['rug',5,7,2,1]]};
        if(id==='angas-mill-common')return {surface:'wood',artVersion:'3',revision:3,f:[
          P('bed-single',2,1,2,3),P('bed-single',11,1,2,3),P('chest',2,5),P('chest',12,5),P('hearth',6,2,2,1,'F'),P('table-long',5,5,4,2),P('bench',5,7,4,1),P('sacks',2,8),P('barrel',12,8),P('bookshelf',5,1,3,1)
        ],notable:[N('sleep','Спальные места лесорубов',7,4),N('hearth','Очаг',7,3),N('table','Общий стол',7,8)],decor:[['rug',6,8,3,1]]};
        // Prima Winterhold: four distinct town homes and four College spaces.
        // Old training/station IDs stay available; source quest locks and
        // ritual rewards are not silently simulated by scenery.
        if(id==='winterhold-longhouse')return {surface:'wood',artVersion:'3',revision:4,f:[
          P('throne',10,1,2,2),P('table-long',4,4,4,2),P('bench',4,6,4,1),P('table-round',15,4,2,2),P('chair',17,4),P('bookshelf',2,1,5,1),P('banner',15,1,2,1),
          P('hearth',13,8,2,1,'F'),P('table-long',16,8,4,1),P('bench',16,9,4,1),P('bed-double',2,11,3,2),P('bed-single',17,12,2,2),P('chest',6,11),P('wardrobe',14,12),P('chest',19,12)
        ],partitions:[[1,9,6,1],[15,11,5,1]],notable:[N('throne','Трон ярла Корира',10,4),N('council','Совет и карта владений',8,5),N('hearth','Очаг длинного дома',12,9),N('quarters','Семейные покои',10,12)],decor:[['rug',8,8,4,3]]};
        if(id==='winterhold-birna')return {surface:'wood',artVersion:'3',revision:4,f:[
          P('counter',3,2,5,1),P('bookshelf',2,1,6,1),P('chest',10,2),P('crates',2,4,2,1),P('sacks',2,6),P('cooking-pot',10,5),P('hearth',11,5,2,1,'F'),
          P('bed-single',2,8,2,2),P('bed-single',11,8,2,2),P('wardrobe',4,8),P('table-round',7,7,2,2),P('chair',9,7)
        ],partitions:[[2,7,3,1],[10,7,3,1]],notable:[N('counter','Прилавок Бирны',5,3),N('hearth','Домашний котелок',10,6),N('stores','Товары и припасы',4,5),N('rooms','Семейные спальни',7,9)],decor:[['rug',5,5,3,2]]};
        if(id==='winterhold-kraldar')return {surface:'wood',artVersion:'3',f:[
          P('bed-double',2,1,3,2),P('bookshelf',6,1,4,1),P('hearth',9,3,2,1,'F'),P('cooking-pot',8,3),P('chest',2,4),P('wardrobe',2,6,1,2),P('table-long',7,6,3,1),P('bench',7,7,3,1),P('sacks',4,7)
        ],notable:[N('hearth','Тёплый очаг',8,4),N('study','Книги и записи Кралдара',6,2),N('rest','Спальное место',4,3)],decor:[['rug',5,5,2,2]]};
        if(id==='winterhold-frozen-hearth')return {surface:'wood',artVersion:'3',revision:4,f:[
          P('bar',6,2,5,1),P('bookshelf',6,1,5,1),P('hearth',7,5,2,2,'F'),P('cooking-pot',10,5),P('barrel',11,3),P('table-long',2,5,3,2),P('bench',2,7,3,1),P('table-round',13,5,2,2),P('chair',15,5),
          P('bed-single',17,2,2,3),P('table-long',17,6,3,1),P('bookshelf',17,1,4,1),P('chest',19,4),P('bed-single',2,11,2,3),P('bed-double',6,11,3,2),P('bed-single',13,11,2,3),P('chest',3,10),P('stairs-wood',19,10,2,3,'s'),P('crates',17,13,2,1),P('sacks',17,10)
        ],partitions:[[16,1,1,6],[1,9,4,1],[12,9,4,1],[16,8,5,1]],notable:[N('bar','Стойка Дагура',8,3),N('hearth','Большой очаг',8,4),N('rooms','Комнаты постояльцев',13,10),N('nelacar','Келья исследователя Неласара',18,5),N('cellar','Спуск к припасам',18,11)],decor:[['rug',6,8,6,2]]};
        if(id==='winterhold-elements')return {surface:'stone',artVersion:'3',revision:4,rounded:4,f:[
          P('winterhold-focus',11,6,4,4),P('alchemy',2,9,2,2),P('enchanter',16,9,2,2),P('pillar-nord',5,5,1,2),P('pillar-nord',21,5,1,2),P('pillar-nord',5,13,1,2),P('pillar-nord',21,13,1,2),
          P('bench',7,4,4,1),P('bench',16,4,4,1),P('bookshelf',8,1,4,1),P('bookshelf',15,1,4,1),P('stairs-stone',22,10,2,3,'s'),P('stairs-stone',3,14,2,3,'s'),P('lantern',7,13,1,1,'.',{decor:true,scale:.7}),P('lantern',19,13,1,1,'.',{decor:true,scale:.7})
        ],notable:[N('study','Зал практических занятий',10,5),N('craft','Столы для учебных работ',10,10),N('focus','Центральный магический фокус',12,10),N('stairs','Подъёмы в главную башню',21,11)],decor:[['rug',10,14,6,3]]};
        if(id==='winterhold-attainment')return {surface:'stone',artVersion:'3',revision:4,rounded:3,f:[
          P('winterhold-focus',10,7,3,3),P('alchemy',2,9,2,2),P('enchanter',16,9,2,2),P('bed-single',3,2,2,3),P('bed-single',7,2,2,3),P('bed-single',16,2,2,3),P('bed-single',20,2,2,3),
          P('chest',4,1),P('chest',9,4),P('chest',18,4),P('chest',20,1),P('bookshelf',11,1,3,1),P('table-round',7,12,2,2),P('chair',9,12),P('bed-single',2,14,2,3),P('bed-single',19,14,2,3),P('stairs-stone',22,13,2,3,'s'),P('wardrobe',5,14),P('wardrobe',17,15)
        ],partitions:[[5,1,1,4],[14,1,1,4],[19,1,1,4],[2,13,4,1],[18,13,4,1]],notable:[N('study','Студенческие кельи',10,5),N('craft','Учебные столы',10,10),N('focus','Фокус Зала достижений',11,10),N('rooms','Нижние комнаты',12,14),N('roof','Лестница наверх',21,13)],decor:[['rug',9,14,5,2]]};
        if(id==='winterhold-countenance')return {surface:'stone',artVersion:'3',revision:4,rounded:3,f:[
          P('winterhold-focus',10,6,3,3),P('alchemy',2,9,2,2),P('enchanter',16,9,2,2),P('bookshelf',4,1,5,1),P('bookshelf',16,1,5,1),P('bed-single',3,3,2,3),P('bed-single',19,3,2,3),P('table-long',7,3,3,1),P('chair',10,3),
          P('table-long',14,3,3,1),P('chair',13,3),P('chest',5,4),P('chest',18,4),P('bed-single',3,14,2,3),P('bed-single',17,14,2,3),P('stairs-stone',21,13,2,3,'s'),P('sacks',5,10),P('crates',19,10),P('stairs-stone',7,14,2,2,'s')
        ],partitions:[[6,4,1,2],[17,2,1,4],[2,13,4,1],[16,13,4,1]],notable:[N('study','Кельи старших магов',10,5),N('craft','Лаборатории преподавателей',10,10),N('focus','Фокус Зала поддержки',11,9),N('roof','Спиральная лестница',20,13),N('midden-stairs','Люк к подземельям (без нового перехода)',8,13)],decor:[['rug',10,13,5,3]]};
        if(id==='winterhold-archmage')return {surface:'stone',artVersion:'3',revision:4,rounded:4,f:[
          P('alchemy',2,9,2,2),P('enchanter',16,9,2,2),P('bookshelf',4,2,8,1),P('bookshelf',15,2,8,1),P('bookshelf',2,5,1,3),P('bookshelf',24,5,1,3),
          P('table-long',5,5,4,2),P('bench',5,7,4,1),P('table-long',17,5,4,2),P('bench',17,7,4,1),P('table-round',12,4,2,2),P('chair',14,4),P('chest',22,4),
          P('winterhold-garden',11,12,4,4),P('bed-double',20,13,3,2),P('wardrobe',23,12),P('chest',20,16),P('table-round',5,14,2,2),P('chair',7,14),P('bookshelf',4,18,4,1),P('mushrooms-blue',10,14,1,1,'.',{decor:true,scale:.65}),P('mushrooms-blue',15,14,1,1,'.',{decor:true,scale:.65})
        ],partitions:[[3,11,6,1],[20,11,5,1]],notable:[N('study','Арканеум · библиотека',12,7),N('craft','Лаборатория архимага',10,10),N('library','Стол библиотекаря',14,6),N('garden','Сад под магическими огнями',13,16),N('quarters','Покои архимага',19,16)],decor:[['rug',5,16,5,2],['rug',11,8,4,2]]};

        // Source: Prima Skaal Village. Open-plan timber cottages, warm hearths,
        // hunting skins and simple storage; no automatic All-Maker quests.
        if(id==='skaal-great-hall')return {surface:'wood',artVersion:'4',revision:4,f:[
          P('bookshelf',2,1,6,1),P('table-long',4,3,4,2),P('bench',4,5,4,1),P('table-long',14,4,5,2),P('bench',14,6,5,1),P('cooking-pot',10,7),P('hearth',11,7,2,2,'F'),
          P('stairs-wood',2,9,2,3,'s'),P('stairs-wood',18,9,2,3,'s'),P('bed-double',2,12,3,2),P('chest',6,12),P('bookshelf',16,12,3,1),P('table-round',16,13,2,2),P('chair',18,13),P('wardrobe',19,12)
        ],partitions:[[1,7,5,1],[16,8,5,1]],notable:[N('throne','Стол совета старейшины',10,4),N('hearth','Большой очаг',12,6),N('study','Книги Тарстана',7,2),N('balcony','Спальня на верхнем ярусе',10,13)],decor:[['skaal-fur-pelt',8,9,6,3]]};
        if(id==='skaal-baldor')return {surface:'wood',artVersion:'3',revision:4,f:[
          P('counter',3,2,3,1),P('bookshelf',2,1,4,1),P('workbench',8,2,2,1),P('grindstone',9,4),P('anvil',8,5),P('forge',9,6,2,1,'F'),P('tanning',1,5,2,2),
          P('crates',12,2),P('crates',12,4),P('cooking-pot',13,7),P('hearth',13,8,2,1,'F'),P('stairs-wood',7,9,2,2,'s'),P('bed-single',2,9,2,3),P('chest',4,9),P('wardrobe',4,11),P('table-round',10,10,2,2)
        ],partitions:[[6,1,1,3],[2,8,4,1]],notable:[N('counter','Прилавок Бальдора',4,3),N('forge','Семейная мастерская',8,6),N('kitchen','Котелок дома',12,7),N('bedroom','Спальные места и оружейные запасы',6,10)],decor:[['rug',5,5,2,2]]};
        if(id==='skaal-shaman')return {surface:'wood',artVersion:'4',f:[
          P('alchemy',2,2,2,2),P('enchanter',10,2,2,2),P('bookshelf',7,1,4,1),P('mushrooms-ash',2,6,1,1,'.',{decor:true,scale:.7}),P('urns',13,4),
          P('table-long',8,6,4,1),P('bench',8,7,4,1),P('bed-single',2,8,2,3),P('bed-single',12,8,2,3),P('chest',4,9),P('wardrobe',11,9),P('brazier',6,8),P('ritual-altar',7,4),P('mushrooms-blue',3,5,1,1,'.',{decor:true,scale:.7})
        ],partitions:[[2,7,3,1],[12,7,2,1]],notable:[N('alchemy','Алхимический стол Сторна',4,4),N('enchanter','Пентаграмма душ',9,4),N('altar','Шаманские тотемы',7,5),N('bedrooms','Две спальни',8,9)],decor:[['skaal-fur-pelt',5,5,3,3],['skaal-herb-tray',5,2,2,2]]};
        if(id==='skaal-edla')return {surface:'wood',artVersion:'4',f:[
          P('counter',3,2,4,1),P('bookshelf',3,1,4,1),P('alchemy',10,2,2,2),P('cooking-pot',10,5),P('hearth',11,5,2,1,'F'),
          P('sacks',2,4),P('crates',2,6,2,1),P('bed-single',2,8,2,2),P('bed-single',10,8,2,2),P('chest',4,8),P('table-round',7,6,2,2),P('chair',9,6)
        ],partitions:[],notable:[N('counter','Товар Эдлы',6,3),N('alchemy','Стол для зелий',9,3),N('hearth','Котелок',10,6),N('beds','Спальни Эдлы и Никуласа',7,8)],decor:[['rug',5,4,3,2],['skaal-herb-tray',8,2,2,2]]};
        if(id==='skaal-wulf')return {surface:'wood',artVersion:'4',f:[
          P('bed-single',2,1,2,3),P('bookshelf',4,1,4,1),P('bedroll',8,2,2,2),P('chest',10,2),P('cooking-pot',10,5),P('hearth',11,5,2,1,'F'),
          P('table-long',7,7,4,1),P('bench',7,8,4,1),P('sacks',2,6),P('crates',2,8,2,1),P('bedroll',4,7,2,2)
        ],notable:[N('hearth','Очаг охотника',10,6),N('trophies','Шкуры и охотничьи принадлежности',5,6),N('sleep','Ночлег',5,2)],decor:[['skaal-fur-pelt',6,4,3,2],['skaal-fur-pelt',4,4,2,2]]};
        if(id==='skaal-deor')return {surface:'wood',artVersion:'3',f:[
          P('bed-double',2,1,3,2),P('bookshelf',6,1,4,1),P('hearth',10,3,2,1,'F'),P('cooking-pot',9,3),P('table-long',7,5,4,2),P('bench',7,7,4,1),P('chest',2,4),P('sacks',2,6),P('crates',2,8,2,1),P('chopping-block',4,8)
        ],notable:[N('hearth','Котелок Йосы',9,4),N('work','Дрова и колода Деора',5,8),N('dining','Обеденный стол',6,6)],decor:[['rug',5,7,2,2]]};
        if(id==='skaal-oslaf')return {surface:'wood',artVersion:'3',f:[
          P('bed-double',2,1,3,2),P('wardrobe',2,3,1,2),P('bed-single',12,2,2,3),P('chest',12,5),P('bookshelf',10,1,4,1),P('hearth',8,3,2,1,'F'),P('cooking-pot',7,3),
          P('table-long',8,6,4,2),P('bench',8,8,4,1),P('sacks',2,6),P('crates',2,8,2,1),P('table-round',5,8,2,2),P('chair',7,9)
        ],partitions:[[11,5,1,1]],notable:[N('family','Семейный стол',7,6),N('child','Комната Аэты',11,4),N('kitchen','Котелок Финны',7,4),N('stores','Зимняя провизия',4,8)],decor:[['rug',5,6,2,2]]};
        if(id==='skaal-morwen')return {surface:'wood',artVersion:'3',f:[
          P('bed-double',2,1,3,2),P('bookshelf',6,1,4,1),P('chest',2,4),P('wardrobe',2,6,1,2),P('hearth',9,3,2,1,'F'),P('table-round',7,6,2,2),P('chair',9,6),P('crates',4,7,2,1)
        ],notable:[N('hearth','Домашний очаг',9,4),N('keepsakes','Семейные памятные вещи',5,3),N('rest','Спальное место',4,4)],decor:[['rug',5,5,2,2]]};

        // Telvanni living interiors, not an Imperial throne room or generic
        // cottage. Main chamber, four side spaces and source craft locations.
        if(id==='tel-mithryn-tower')return {surface:'wood',artVersion:'3',revision:4,rounded:4,f:[
          P('bookshelf',11,1,4,1),P('bed-single',10,2,2,3),P('web',13,2,1,1,'.',{decor:true,scale:.8}),P('chest',14,3),
          P('table-long',12,7,4,2),P('chair',16,7),P('bookshelf',17,5,3,1),P('enchanter',18,8,2,2),
          P('enchanter',6,7,2,2),P('table-round',8,10,2,2),P('dwemer-gear',5,9),P('dunmer-lantern',10,8,1,1,'.',{decor:true,scale:.8}),
          P('mushrooms-ash',3,6,2,2,'.',{decor:true,scale:.75}),P('rocks-moss',3,9,2,2),P('table-long',4,12,3,1),P('crates',21,4,3,2),P('sacks',22,7,2,2),
          P('chest',22,10,2,1),P('table-long',19,14,4,1),P('bookshelf',19,16,2,1),P('dunmer-urn',22,15),P('telvanni-staff-table',22,12,2,2),
          P('stairs-wood',11,15,2,2,'s'),P('dunmer-lantern',15,15,1,1,'.',{decor:true,scale:.8})
        ],partitions:[[8,2,1,3],[16,1,1,3],[9,5,2,1],[15,5,1,1],[20,3,1,4],[3,12,1,3],[6,14,3,1],[17,13,1,4]],notable:[
          N('throne','Исследовательский стол Нелота',13,6),N('talvas-room','Северная спальня Талваса',13,4),N('storage','Восточная кладовая',21,8),N('specimens','Западная ниша образцов',6,10),N('enchanter','Пентаграмма душ',17,9),N('staff-lab','Южная мастерская посохов (сюжетное помещение)',19,15),N('lift','Подъёмная площадка',13,16)],decor:[['rug',10,9,6,5]]};
        if(id==='tel-mithryn-apothecary')return {surface:'wood',artVersion:'3',revision:4,rounded:2,f:[
          P('counter',3,2,4,1),P('bookshelf',3,1,4,1),P('alchemy',9,4,2,2),P('table-round',11,6,2,2),P('bed-single',2,8,2,3),P('chest',4,9),P('sacks',3,5),
          P('mushrooms-ash',2,4,1,1,'.',{decor:true,scale:.84}),P('mushrooms-ash',2,6,1,1,'.',{decor:true,scale:.84}),P('mushrooms-ash',11,2,2,2,'.',{decor:true,scale:.75}),P('dunmer-urn',12,5),P('dunmer-lantern',8,2,1,1,'.',{decor:true,scale:.8})
        ],partitions:[],notable:[N('counter','Прилавок Элинеи',6,3),N('alchemy','Стол для зелий',8,4),N('mushrooms','Грядки грибов',3,6),N('bedroom','Малое спальное место',5,9)],decor:[['rug',6,7,3,3]]};
        if(id==='tel-mithryn-steward')return {surface:'wood',artVersion:'3',rounded:2,f:[
          P('bed-single',2,2,2,3),P('bookshelf',3,1,6,1),P('chest',2,5),P('table-long',7,3,3,1),P('chair',8,4),P('crates',8,6,2,2),P('sacks',4,7),P('dunmer-lantern',6,2,1,1,'.',{decor:true,scale:.8})
        ],notable:[N('work','Стол управляющего',7,5),N('stores','Запасы',7,7),N('bedroom','Спальня',4,3)],decor:[['rug',5,5,2,2]]};
        if(id==='tel-mithryn-kitchen')return {surface:'wood',artVersion:'3',rounded:2,f:[
          P('hearth',6,2,3,1,'F'),P('cooking-pot',5,2),P('table-long',8,5,4,2),P('bench',8,7,4,1),P('table-round',3,5,2,2),P('barrel',2,3),P('sacks',3,7),P('crates',3,8,2,1),P('bookshelf',4,1,3,1),P('dunmer-lantern',10,3,1,1,'.',{decor:true,scale:.85})
        ],notable:[N('kitchen','Котелок и вертел Улвеса',7,3),N('work','Стол для приготовления еды',7,5),N('stores','Провизия',4,7)],decor:[['rug',6,8,3,1]]};

        // Raven Rock: round-ended Dunmer masonry rooms, unlike the timber
        // mead halls on the mainland. Source: Prima Raven Rock city atlas.
        if(id==='raven-rock-morvayn')return {surface:'stone',artVersion:'4',rounded:2,f:[
          P('throne',10,2,2,2),P('redoran-banner',7,1),P('redoran-banner',14,1),P('bookshelf',4,1,3,1),P('bookshelf',15,1,3,1),
          P('table-long',4,5,4,2),P('bench',4,7,4,1),P('table-round',15,5,2,2),P('chair',17,5),P('enchanter',18,3,2,2),
          P('cooking-pot',2,9),P('hearth',2,10,2,1,'F'),P('stairs-stone',18,8,2,3,'s'),
          P('bed-double',2,12,3,2),P('wardrobe',5,12,2,1),P('bed-double',15,12,3,2),P('chest',18,13),P('chest',6,13),
          P('chest',19,6,2,1),P('table-long',8,10,4,1),P('dunmer-urn',2,5,1,1,'.',{decor:true,scale:.82}),P('dunmer-lantern',13,8,1,1,'.',{decor:true,scale:.82})
        ],partitions:[[2,11,5,1],[14,11,6,1]],notable:[N('throne','Зал совета Дома Редоран',11,4),N('reception','Приёмная советника',9,8),N('enchanter','Пентаграмма душ',17,3),N('kitchen','Кухня у лестницы',4,9),N('chambers','Покои советников',10,13)],decor:[['rug',9,5,4,5],['rug',8,12,5,2]]};
        if(id==='raven-rock-severin')return {surface:'stone',artVersion:'3',rounded:2,f:[
          P('hearth',11,3,3,1,'F'),P('table-long',9,5,5,2),P('bench',9,7,5,1),P('stairs-stone',20,4,2,3,'s'),
          P('bed-double',2,2,3,2),P('wardrobe',5,2,2,1),P('chest',2,5,3,1),P('chest',2,7),
          P('forge',18,2,2,2,'F'),P('smelter',20,2,2,2),P('workbench',17,5,2,1),P('anvil',17,4),
          P('enchanter',2,10,2,2),P('bookshelf',2,9,4,1),P('training-dummy',5,11),
          P('alchemy',19,10,2,2),P('bookshelf',18,9,4,1),P('bed-single',20,12,2,3),
          P('barrel',15,13),P('crates',15,14,2,1),P('chest',2,13,2,1),P('table-round',6,13,2,2)
        ],partitions:[[8,1,1,3],[16,2,1,2],[2,8,5,1],[18,8,4,1]],notable:[N('hearth','Главный очаг',12,4),N('forge','Семейная кузница',19,5),N('enchanter','Западная ниша зачарования',4,11),N('alchemy','Восточная алхимическая ниша',18,11),N('private','Личные покои',6,4),N('rear-room','Нижняя спальня и запасы',18,14)],decor:[['rug',9,9,6,4],['rug',3,4,3,2]]};
        if(id==='raven-rock-temple')return {surface:'stone',artVersion:'4',revision:4,rounded:2,f:[
          P('shrine-azura',4,2,2,2),P('shrine-boethiah',10,2,2,2),P('shrine-mephala',16,2,2,2),P('brazier',3,5),P('brazier',8,5),P('brazier',13,5),P('brazier',18,5),
          P('bench',4,6,4,1),P('bench',13,6,4,1),P('pillar-nord',7,2),P('pillar-nord',14,2),
          P('bed-single',2,10,2,3),P('bookshelf',4,10,3,1),P('chest',4,12),P('bed-single',17,10,2,3),P('bookshelf',14,10,3,1),P('chest',15,12),P('stairs-stone',10,9,2,3,'s'),P('dunmer-urn',2,8,1,1,'.',{decor:true,scale:.8}),P('dunmer-urn',18,8,1,1,'.',{decor:true,scale:.8}),P('dunmer-lantern',9,7,1,1,'.',{decor:true,scale:.85}),P('dunmer-lantern',12,7,1,1,'.',{decor:true,scale:.85})
        ],partitions:[[2,9,6,1],[14,9,5,1]],notable:[N('altar','Святилища Возвращённых',11,4),N('azura','Святилище Азуры',5,4),N('boethiah','Святилище Боэтии',11,4),N('mephala','Святилище Мефалы',17,4),N('west','Покои старейшины',5,11),N('east','Покои Галдруса',16,11),N('tomb','Спуск к родовой гробнице',12,10)],decor:[['rug',9,6,3,3]]};
        if(id==='raven-rock-retching-netch')return {surface:'stone',artVersion:'3',revision:4,rounded:2,f:[
          P('bar',3,2,5,1),P('bookshelf',3,1,5,1),P('barrel',2,4),P('hearth',10,2,3,2,'F'),P('barrel',13,3),
          P('table-round',3,5,2,2),P('chair',2,5),P('chair',5,6),P('table-long',8,6,4,2),P('bench',8,5,4,1),P('bench',8,8,4,1),P('table-round',3,9,2,2),P('chair',5,10),
          P('bed-single',16,3,1,3),P('chest',16,6),P('bedroll',16,8,1,2),P('stairs-stone',7,9,2,2,'s'),P('crates',12,10,2,1)
        ],partitions:[[14,1,1,5],[14,8,1,4]],notable:[N('bar','Стойка Гелдиса',6,3),N('hearth','Камин общего зала',11,4),N('rooms','Единственная гостевая комната',15,6),N('backroom','Задняя комната',15,8)],decor:[['rug',7,4,3,2]]};
        // Individualised homes/workrooms from the Raven Rock atlas.
        // Old station functions are retained; actual furnishings determine access.
        if(id==='raven-rock-ienth')return {surface:'stone',artVersion:'3',rounded:2,f:[
          P('cooking-pot',3,2),P('hearth',4,2,2,1,'F'),P('table-long',4,4,4,2),P('bench',4,6,4,1),
          P('sacks',2,5,1,2),P('barrel',2,8),P('crates',4,9,2,2),P('stairs-stone',7,9,2,2,'s'),
          P('alchemy',11,3,2,2),P('bookshelf',11,1,2,1),P('table-round',11,6,2,2),P('urns',13,6),
          P('bed-double',11,9,3,2),P('chest',13,8),P('wardrobe',14,4)
        ],partitions:[[10,1,1,2],[10,4,1,1],[10,9,1,2]],notable:[N('kitchen','Кухня фермы',6,3),N('stores','Запасы пепельного батата',5,8),N('alchemy','Нижняя алхимическая лаборатория Милоры',12,5),N('stairs','Спуск к запасам',8,8),N('bedroom','Спальня Иентов',12,8)],decor:[['rug',5,7,3,2]]};
        if(id==='raven-rock-alor')return {surface:'stone',artVersion:'3',rounded:2,f:[
          P('counter',3,2,5,1),P('bookshelf',3,1,5,1),P('cooking-pot',11,2),P('hearth',12,2,2,1,'F'),P('table-round',12,4,2,2),P('chair',14,4),
          P('barrel',2,5),P('crates',2,6,2,2),P('sacks',5,6),P('stairs-stone',7,6,2,3,'s'),
          P('tanning',11,7,2,2),P('grindstone',14,8),P('workbench',11,10,3,1),P('chest',15,11),
          P('bed-single',2,10,2,2),P('bed-single',5,10,2,2),P('wardrobe',2,9),P('chest',5,9),P('table-long',2,4,3,1)
        ],partitions:[[10,1,1,4],[2,8,4,1],[10,9,1,3]],notable:[N('counter','Прилавок товаров Фетиса',6,3),N('kitchen','Кухонный уголок',12,3),N('work','Подвальная мастерская',13,9),N('stairs','Лестница в нижние комнаты',8,5),N('bedrooms','Две спальни',4,12)],decor:[['rug',7,10,3,2]]};
        if(id==='raven-rock-glover')return {surface:'stone',artVersion:'3',revision:4,rounded:2,f:[
          P('counter',3,2,4,1),P('bookshelf',3,1,4,1),P('cooking-pot',8,2),P('hearth',9,2,2,1,'F'),P('table-long',5,4,4,2),P('bench',5,6,4,1),
          P('forge',14,2,2,2,'F'),P('workbench',14,5,3,1),P('grindstone',16,4),P('anvil',12,4),P('tanning',13,7,2,2),P('crates',16,7,1,2),
          P('bed-double',2,10,3,2),P('wardrobe',5,10,2,1),P('chest',2,9),P('stairs-stone',8,9,2,2,'s'),
          P('training-dummy',12,10),P('chest',14,10,2,1),P('bookshelf',14,11,3,1),P('barrel',2,6)
        ],partitions:[[11,1,1,2],[11,7,1,2],[2,8,4,1]],notable:[N('counter','Прилавок кузнеца',5,3),N('forge','Мастерская кузнеца',14,4),N('kitchen','Обеденный стол',7,3),N('bedroom','Верхняя спальня',5,9),N('armory','Нижняя оружейная',14,9),N('stairs','Лестница между помещениями',9,8)],decor:[['rug',7,11,4,2]]};
        // The Caerellius family retains a distinct Imperial house, not a
        // rounded Dunmer room. Use timber and gathered books, no Daedra shrine.
        if(id==='raven-rock-caerellius')return {surface:'wood',artVersion:'3',f:[
          P('bookshelf',1,1,5,1),P('table-long',3,3,4,2),P('bench',3,5,4,1),P('chair',2,3),
          P('cooking-pot',10,2),P('hearth',11,2,2,1,'F'),P('sacks',12,4),P('barrel',12,5),
          P('stairs-wood',10,7,2,3,'s'),P('bed-double',2,8,3,2),P('chest',5,8),P('wardrobe',1,7,2,1),P('bookshelf',7,1,2,1)
        ],partitions:[[1,6,5,1],[9,1,1,1]],notable:[N('living','Имперская гостиная',7,4),N('kitchen','Домашний котелок',11,3),N('bedroom','Небольшая верхняя спальня',5,10),N('stairs','Лестница у запасов',10,6)],decor:[['rug',6,7,3,3]]};
        if(id==='raven-rock-bulwark')return {surface:'stone',artVersion:'3',revision:4,f:[
          P('table-long',4,2,4,2),P('bench',4,4,4,1),P('bookshelf',2,1,3,1),P('chest',9,2),P('wardrobe',2,2),
          P('hearth',11,2,2,1,'F'),P('cooking-pot',10,3),P('table-round',11,5,2,2),P('chair',13,5),
          P('bed-single',2,8,2,3),P('bed-single',6,8,2,3),P('bed-single',15,8,2,3),P('bed-single',19,8,2,3),
          P('chest',2,11),P('chest',6,11),P('chest',15,11),P('chest',19,11),P('training-dummy',21,3),P('training-dummy',19,3),
          P('bed-double',17,2,2,2),P('table-long',16,5,3,1),P('wardrobe',21,5)
        ],partitions:[[1,6,7,1],[16,6,7,1],[15,1,1,3]],notable:[N('throne','Стол капитана стражи',7,4),N('barracks','Казармы Редорана',11,9),N('hearth','Очаг казарм',11,4),N('captain','Покои капитана Велета',18,4),N('equipment','Шкафы и сундуки стражи',21,7)],decor:[['rug',16,4,3,2]]};
        if(id==='raven-rock-abandoned')return {surface:'stone',artVersion:'3',rounded:1,f:[
          P('bedroll',2,2,2,1),P('barrel-empty',2,4),P('bedroll',7,2,2,1),P('crates',7,5,2,1),
          P('urn-broken',3,7),P('sacks',5,7),P('web',9,7,1,1),P('table-long',5,4,2,1)
        ],partitions:[],notable:[N('shelter','Укрытие уцелевшего дома',5,3),N('stores','Брошенные припасы',7,6)],decor:[]};
        // Riften's port economy and the very different wealthy/ordinary
        // houses. Source: Prima atlas, adapted to one playable 5-ft scene;
        // exact story gates, multi-floor rewards and locks remain GM-owned.
        if(id==='riften-meadery')return {surface:'wood',artVersion:'3',f:[
          P('counter',3,2,5,1),P('bookshelf',3,1,5,1),P('barrel',1,1),P('crates',1,5,2,2),
          P('mead-vat',12,2,2,2),P('mead-vat-open',16,2,2,2),P('barrel',12,5),P('barrel',16,5),
          P('table-long',12,8,4,2),P('bench',12,10,4,1),P('chair',11,8),P('stairs-wood',19,2,2,3,'s'),
          P('bed-single',1,9,2,3),P('wardrobe',4,9,1,2),P('chest',4,11),P('crates',19,7,2,2),P('sacks',19,11,2,1)
        ],partitions:[[9,1,1,5],[1,8,4,1]],notable:[N('counter','Прилавок Унгриэна',6,3),N('vats','Два больших чана медоварни',15,4),N('gallery','Лестница к галерее',18,3),N('workers','Стол работников',13,7),N('quarters','Покои управляющего',5,10)],decor:[]};
        if(id==='riften-fishery')return {surface:'wood',artVersion:'3',water:[[8,4,6,4]],f:[
          P('bookshelf',1,1,4,1),P('table-long',2,2,3,1),P('chair',5,2),P('chest',1,6),P('fish-table',3,7,3,2),
          P('bench',3,9,3,1),P('fish-barrel',15,1,2,2),P('fish-barrel',15,8,2,2),P('crates',15,4,2,2),
          P('sacks',1,8,1,2),P('crates',11,1,3,1),P('barrel',7,1)
        ],partitions:[[1,4,3,1]],notable:[N('office','Контора рыбного склада',5,3),N('hatchery','Садок с рыбой',10,3),N('work','Стол для обработки улова',6,8),N('stores','Бочки и запасы',14,8)],decor:[]};
        if(id==='riften-black-briar')return {surface:'wood',artVersion:'3',f:[
          P('bed-double',1,1,3,2),P('wardrobe',1,3,2,1),P('bed-single',14,1,2,3),P('stairs-wood',17,2,2,3,'s'),
          P('bookshelf',7,1,5,1),P('hearth',8,3,2,1,'F'),P('table-long',8,7,5,2),P('bench',8,9,5,1),P('chair',7,7),P('chair',13,7),
          P('bed-single',1,8,2,3),P('table-round',4,9,2,2),P('chest',1,11,2,1),P('alchemy',16,9,2,2),P('bookshelf',16,7,3,1),P('wardrobe',14,11,1,2),P('crates',18,11)
        ],partitions:[[1,5,3,1],[13,1,1,4]],notable:[N('foyer','Прихожая',10,11),N('dining','Семейная столовая',10,6),N('private','Личные покои',14,5),N('alchemy','Лаборатория Ингун',17,8),N('stairs','Лестница наверх',16,3)],decor:[['rug',7,2,4,3],['rug',8,11,4,2],['rug',1,1,3,3]]};
        if(id==='riften-snow-shod')return {surface:'wood',artVersion:'3',f:[
          P('bed-double',1,1,3,2),P('wardrobe',1,3,2,1),P('bed-single',12,7,2,3),P('bed-single',1,8,2,3),
          P('bookshelf',6,1,4,1),P('hearth',7,2,2,1,'F'),P('table-long',8,5,4,2),P('bench',8,7,4,1),P('chair',7,5),P('chair',12,5),
          P('stairs-wood',13,1,2,3,'s'),P('chest',13,10,2,1),P('wardrobe',1,6,2,1),P('table-round',4,8,2,2)
        ],partitions:[[1,5,3,1],[11,1,1,3],[11,8,1,2]],notable:[N('living','Главная комната клана',6,4),N('dining','Обеденный стол',10,4),N('private','Личные покои',11,8),N('stairs','Лестница наверх',12,3)],decor:[['rug',6,2,4,3],['rug',6,9,4,2]]};
        if(id==='riften-bolli')return {surface:'wood',artVersion:'3',f:[
          P('bed-double',1,1,3,2),P('wardrobe',1,3,1,2),P('bookshelf',7,1,5,1),P('table-round',9,2,2,2),
          P('hearth',8,3,1,1,'F'),P('table-long',6,5,4,2),P('bench',6,7,4,1),P('chair',5,5),
          P('stairs-wood',11,7,2,3,'s'),P('chest',1,7,2,1),P('barrel',12,3),P('table-long',1,6,3,1)
        ],partitions:[[1,5,3,1],[10,7,1,2]],notable:[N('living','Гостиная Болли',5,4),N('dining','Столовая',7,4),N('stairs','Лестница к покоям',11,6)],decor:[['rug',4,8,4,2],['rug',1,1,3,3]]};
        if(id==='riften-aerin')return {surface:'wood',artVersion:'3',f:[
          P('bed-single',1,1,2,3),P('wardrobe',1,4,1,1),P('bed-single',8,5,2,3),P('bookshelf',4,1,4,1),
          P('stairs-wood',9,1,2,3,'s'),P('hearth',8,3,1,1,'F'),P('table-long',3,6,3,1),P('bench',3,7,3,1),
          P('chest',1,8,2,1),P('barrel',10,8)
        ],partitions:[[7,6,1,2]],notable:[N('living','Гостиная',5,4),N('bed','Спальные места',7,5),N('stairs','Лестница к верхним комнатам',9,4)],decor:[['rug',4,8,4,1]]};
        if(id==='riften-valindor')return {surface:'wood',artVersion:'3',f:[
          P('bed-single',1,1,2,3),P('wardrobe',1,4,1,2),P('bookshelf',8,1,3,1),P('table-long',8,2,2,1),
          P('chair',9,3),P('hearth',9,5,1,1,'F'),P('chest',2,6,2,1),P('barrel',10,6),P('sacks',1,6)
        ],partitions:[[6,1,1,4]],notable:[N('bed','Спальня',4,3),N('living','Небольшая общая комната',8,4)],decor:[['rug',4,6,3,2]]};
        if(id==='riften-riften-warehouse')return {surface:'wood',artVersion:'3',f:[
          P('crates',1,1,3,2),P('barrel',1,4,2,2),P('sacks',1,7,2,2),P('crates',11,1,4,2),P('barrel',13,4,2,2),
          P('table-long',5,3,3,2),P('chair',8,4),P('stairs-wood',12,7,2,3,'s'),P('chest',4,8,2,1),P('barrel',10,8),P('crates',6,7,2,1)
        ],partitions:[],notable:[N('store','Старые склады',7,6),N('cellar','Подвальный спуск',11,7)],decor:[]};
        // Windhelm: deliberately distinct living quarters, shipping offices
        // and Gray Quarter homes. Original tactical adaptations of the atlas
        // and UESP descriptions; no new lock, loot, rent or quest behavior.
        if(id==='windhelm-argonian')return {surface:'stone',artVersion:'3',f:[
          P('bedroll',1,2,2,2),P('bedroll',1,5,2,2),P('bedroll',11,2,2,2),P('bedroll',11,5,2,2),
          P('wardrobe',1,7,2,1),P('bookshelf',4,1,3,1),P('table-long',8,1,2,2),P('bench',8,3,2,1),
          P('barrel',12,1),P('sacks',11,7,2,1),P('crates',3,6,2,1)
        ],partitions:[],notable:[N('beds','Общие спальные места',3,4),N('common','Общая комната',8,5),N('storage','Личные вещи рабочих',4,7)],decor:[]};
        if(id==='windhelm-company')return {surface:'wood',artVersion:'3',f:[
          P('table-long',2,2,4,2),P('chair',3,4),P('bookshelf',8,1,4,1),P('table-long',9,3,3,1),P('chair',10,4),
          P('crates',1,6,2,2),P('sacks',11,6,2,2),P('barrel',12,2),P('chest',1,1),P('barrel',5,1),P('bookshelf',2,1,3,1),P('sacks',12,1)
        ],partitions:[],notable:[N('office','Стол Эндарио',6,4),N('records','Записи компании',9,4),N('stores','Оставшиеся грузы',10,6)],decor:[]};
        if(id==='windhelm-shatter-office')return {surface:'wood',artVersion:'3',f:[
          P('table-long',4,6,4,1),P('chair',3,6),P('chair',8,6),P('chair',5,7),
          P('table-long',2,2,3,1),P('chair',2,3),P('bookshelf',7,1,5,1),P('chest',12,2),P('barrel',12,1),
          P('crates',3,4,2,1),P('crates',10,4,2,1),P('cart',1,7,2,1),P('cart',10,7,2,1),P('sacks',12,3,1,2)
        ],partitions:[],notable:[N('front-desk','Приёмная конторы',7,7),N('records','Стол с записями',5,3),N('cargo','Грузы клана',8,4)],decor:[]};
        if(id==='windhelm-gnisis')return {revision:4,surface:'wood',artVersion:'3',f:[
          P('bar',4,2,7,1),P('bookshelf',4,1,7,1),P('barrel',1,1),P('barrel',2,1),
          P('table-round',2,6,3,2),P('chair',1,6),P('chair',5,6),P('bench',2,8,3,1),
          P('hearth',1,4,1,1,'F'),P('stairs-wood',13,1,2,3,'s'),P('table-long',12,7,3,1),
          P('chair',12,8),P('chest',14,8),P('crates',13,5,2,1)
        ],partitions:[[11,1,1,4],[11,7,1,1]],notable:[N('bar','Стойка Амбариса',8,3),N('hearth','Общий зал клуба',6,6),N('rooms','Лестница к личным комнатам',13,4),N('backroom','Задняя комната',13,6)],decor:[['rug',6,7,4,2]]};
        if(id==='windhelm-atheron')return {surface:'wood',artVersion:'3',f:[
          P('bed-single',1,1,2,3),P('bed-single',10,1,2,3),P('bed-single',11,6,2,3),
          P('wardrobe',1,5,2,1),P('bookshelf',6,1,3,1),P('hearth',7,4,2,1,'F'),
          P('table-long',5,7,3,1),P('bench',5,8,3,1),P('chest',1,8,2,1),P('barrel',11,5),P('sacks',1,7)
        ],partitions:[[3,1,1,2],[9,1,1,3],[10,7,1,2]],notable:[N('living','Общий зал семьи',5,5),N('beds','Спальные места',10,5),N('table','Семейный стол',6,6)],decor:[['rug',4,4,3,2]]};
        if(id==='windhelm-shatter-shield')return {surface:'wood',artVersion:'3',f:[
          P('bed-double',1,1,3,2),P('bed-single',12,1,2,3),P('bed-single',12,7,2,3),P('wardrobe',1,3,2,1),
          P('bookshelf',6,1,4,1),P('hearth',8,3,2,1,'F'),P('table-long',7,6,4,2),P('bench',7,8,4,1),
          P('chair',6,6),P('chair',11,6),P('table-long',2,6,3,2),P('chair',2,8),P('chest',1,9,2,1),P('wardrobe',14,1,1,3)
        ],partitions:[[1,4,3,1],[11,1,1,4]],notable:[N('living','Семейный зал',8,4),N('dining','Обеденный стол',8,5),N('private','Личные комнаты',12,5)],decor:[['rug',6,2,4,2],['rug',6,9,4,2]]};
        if(id==='windhelm-hlaalu')return {surface:'wood',artVersion:'3',f:[
          P('bed-single',1,1,2,3),P('wardrobe',1,4,1,2),P('bookshelf',6,1,4,1),
          P('hearth',8,3,2,1,'F'),P('table-long',6,4,3,1),P('chair',6,5),P('chair',9,4),
          P('chest',2,6,2,1),P('barrel',10,6),P('sacks',1,6)
        ],partitions:[],notable:[N('living','Общий зал',5,4),N('table','Обеденный стол',7,5),N('bed','Спальное место',3,3)],decor:[['rug',4,5,3,2]]};
        if(id==='mor-khazgur-longhouse')return {surface:'wood',f:[
          P('throne',8,2,2,1),P('table-long',6,3,6,2),P('bench',6,5,6,1),P('hearth',8,7,3,2,'F'),
          P('bed-single',2,2,2,3),P('bed-single',2,6,2,3),P('bed-single',15,2,2,3),P('bed-single',15,6,2,3),
          P('chest',1,5),P('barrel',16,10),P('wardrobe',2,10,2,1),P('table-long',12,10,3,1),P('sacks',4,9)
        ],partitions:[[5,1,1,2],[13,1,1,2]],notable:[N('chief','Место вождя Ларака',10,3),N('hearth','Общий очаг',9,9),N('entry-hall','Общий зал',9,10)],decor:[['rug',7,9,4,2],['rug',1,9,4,1]]};
        if(id==='mor-khazgur-cellar')return {surface:'stone',f:[
          P('barrel',1,1),P('crates',2,1,3,2),P('sacks',7,1,1,2),P('bookshelf',1,4,2,1),P('chest',6,4)
        ],partitions:[],notable:[N('store','Запасы крепости',4,4)],decor:[]};
        if(id==='old-hroldan-inn')return {surface:'wood',f:[
          P('bar',2,2,5,1),P('bookshelf',2,1,5,1),P('wardrobe',1,1,1,2),P('barrel',1,3),P('cooking-pot',2,4,1,1),P('hearth',8,5,2,3,'F'),
          P('table-long',3,6,3,2),P('bench',3,8,3,1),P('table-round',11,8,2,2),P('chair',13,8),
          P('bed-double',12,1,3,2),P('wardrobe',15,1,1,2),P('table-long',13,3,2,1),P('chest',15,3),P('barrel',1,9),P('sacks',2,10)
        ],partitions:[[10,1,1,4],[12,4,4,1]],notable:[N('bar','Стойка Эйдис',5,4),N('hearth','Очаг',8,8),N('rooms','Историческая гостевая комната',11,2)],decor:[['rug',11,1,4,3],['rug',6,9,4,2]]};
        if(id==='whiterun-bannered-mare')return {f:[
          P('bar',16,5,4,2),P('bookshelf',19,2,1,3),P('cooking-pot',17,2,1,1),P('table-long',16,3,2,1),P('barrel',20,8),P('sacks',19,9),
          P('hearth',10,6,2,5,'F'),P('pillar-nord',8,6),P('pillar-nord',13,6),P('pillar-nord',8,10),P('pillar-nord',13,10),P('bed-single',1,1,2,3),P('wardrobe',5,1,1,2),P('chest',5,3),
          P('table-long',3,6,3,2),P('bench',2,6,1,2),P('bench',3,8,3,1),P('table-round',16,10,2,2),P('chair',18,10),P('chair',16,12),
          P('table-long',3,11,3,2),P('bench',3,13,3,1),P('table-round',7,2,2,2),P('chair',9,2),P('stairs-wood',19,12,2,3,'s')
        ],partitions:[[1,4,2,1],[4,4,2,1],[15,4,3,1],[15,1,1,4],[1,10,5,1]],notable:[N('bar','Стойка Хульды',16,7),N('kitchen','Кухня',18,3),N('hearth','Очаг',11,11),N('rooms','Лестница к комнатам',18,14)],decor:[['rug',7,12,7,3],['rug',2,2,4,2]]};
        if(id==='solitude-winking-skeever')return {f:[
          P('bar',4,2,5,2),P('bookshelf',2,1,7,1),P('hearth',11,2,3,2,'F'),P('barrel',15,2),P('sacks',16,2),
          P('bed-single',19,1,2,3),P('wardrobe',18,1,1,2),P('stairs-wood',19,7,2,4,'s'),
          P('table-round',5,6,2,2),P('chair',4,6),P('chair',7,7),P('table-round',11,6,2,2),P('chair',10,7),P('chair',13,6),
          P('table-round',5,11,2,2),P('chair',4,11),P('chair',7,12),P('table-long',14,11,3,2),P('bench',14,13,3,1)
        ],partitions:[[17,5,1,1],[19,5,2,1],[17,1,1,4]],notable:[N('bar','Стойка Корпула',6,4),N('hearth','Очаг',12,4),N('rooms','Лестница к комнатам',18,9)],decor:[['rug',8,9,3,5],['rug',18,2,3,3]]};
        if(id==='riften-bee-barb')return {f:[
          P('bar',1,2,5,1),P('counter',1,3,1,2),P('hearth',2,5,2,2,'F'),P('bookshelf',1,1,5,1),
          P('table-round',6,4,2,2),P('chair',8,4),P('table-long',5,7,3,1),P('bench',5,8,3,1),P('table-round',11,6,2,2),P('chair',13,6),
          P('stairs-wood',13,1,2,4,'s'),P('barrel',13,8),P('crates',14,8)
        ],partitions:[[12,1,1,4]],notable:[N('bar','Стойка Киравы',6,3),N('hearth','Камин',4,6),N('rooms','Лестница наверх',12,5),N('cellar','Спуск в погреб',13,5)],decor:[['rug',7,8,3,2]]};
        if(id==='windhelm-candlehearth'||id==='markarth-silver-blood'||id==='raven-rock-retching-netch')return {f:[
          P('bar',2,2,5,1),P('bookshelf',2,1,5,1),P('hearth',8,1,3,2,'F'),P('table-round',4,5,2,2),P('chair',3,5),P('chair',6,6),P('table-long',9,5,3,2),P('bench',9,7,3,1),P('bed-single',w-2,1,1,2),P('stairs-stone',w-3,7,2,2,'s'),P('barrel',1,8)
        ],partitions:[[w-4,1,1,3]],notable:[N('bar','Стойка',4,3),N('hearth','Камин',9,3),N('rooms','Комнаты / лестница',w-4,7)],decor:[['rug',7,h-3,3,2]],surface:'stone'};
        if(id==='riften-haelga')return {f:[P('bar',2,1,4,1),P('bed-single',1,3,1,2),P('bed-single',1,6,1,2),P('bed-single',w-2,3,1,2),P('bed-single',w-2,6,1,2),P('table-long',5,3,4,2),P('bench',5,5,4,1),P('hearth',w-5,1,2,2,'F'),P('chest',2,8),P('wardrobe',w-3,8)],partitions:[],notable:[N('bar','Стойка Хельги',4,2)],decor:[['rug',6,7,4,2]]};
        if(kind==='tavern'){
            const q=central(bars[id]||'Стойка трактирщика',id==='falkreath-dead-mans-drink');
            if(id==='falkreath-dead-mans-drink')q.notable.push(N('alchemy','Алхимический стол',3,h-2));
            return q;
        }
        if(id==='whiterun-dragonsreach')return {f:[
          P('throne',11,1,2,2),P('hearth',11,8,2,5,'F'),P('table-long',4,7,5,2),P('bench',4,6,5,1),P('bench',4,9,5,1),P('table-long',15,7,5,2),P('bench',15,6,5,1),P('bench',15,9,5,1),
          P('table-long',4,13,5,2),P('bench',4,15,5,1),P('table-long',15,13,5,2),P('bench',15,15,5,1),P('enchanter',19,2,2,2),P('alchemy',16,2,2,2),P('bookshelf',20,1,3,1),P('chair',3,2),P('table-round',4,2,2,2),P('pillar-nord',10,6),P('pillar-nord',13,6)
        ],partitions:[[1,5,6,1],[17,5,6,1]],notable:[N('throne','Трон ярла',12,3),N('dining','Большой зал',12,13),N('court-wizard','Келья Фаренгара',19,4)],decor:[['rug',10,3,4,4],['rug',10,15,4,3]]};
        if(id==='whiterun-jorrvaskr')return {f:[
          P('hearth',10,4,1,5,'F'),P('table-long',3,3,5,2),P('bench',3,2,5,1),P('bench',3,5,5,1),P('table-long',13,3,5,2),P('bench',13,2,5,1),P('bench',13,5,5,1),P('table-long',4,8,4,2),P('bench',4,10,4,1),P('table-long',13,8,4,2),P('bench',13,10,4,1),P('bookshelf',1,1,2,1),P('chest',19,10)
        ],partitions:[],notable:[N('hearth','Очаг Соратников',10,9),N('feast','Большой стол',9,3)],decor:[['rug',9,9,3,3]]};
        if(id==='solitude-blue-palace')return {f:[P('throne',11,1,3,2),P('chair',9,2),P('chair',15,2),P('table-long',3,8,4,2),P('bench',3,10,4,1),P('table-long',17,8,4,2),P('bench',17,10,4,1),P('alchemy',19,2,2,2),P('enchanter',21,2,2,2),P('bookshelf',18,1,5,1),P('table-round',3,3,2,2),P('chair',2,3),P('cooking-pot',19,14),P('table-long',17,15,4,2),P('stairs-stone',1,12,2,4,'s'),P('stairs-stone',21,12,2,4,'s')],partitions:[[1,6,6,1],[17,6,6,1]],notable:[N('throne','Трон Элисиф',12,3),N('reception','Приёмный зал',12,12),N('kitchen','Кухня Одара',19,13),N('court-wizard','Келья Сибиллы',19,4)],decor:[['rug',10,3,5,11]]};
        if(id==='solitude-castle-dour')return {f:[P('table-long',8,3,6,3),P('chair',7,4),P('chair',14,4),P('chair',10,2),P('chair',10,6),P('bookshelf',2,1,5,1),P('bookshelf',15,1,5,1),P('bed-single',3,9,2,3),P('bed-single',6,9,2,3),P('bed-single',15,9,2,3),P('bed-single',18,9,2,3),P('chest',2,12),P('chest',19,12)],partitions:[[1,7,6,1],[15,7,6,1]],notable:[N('war-room','Стратегическая карта',11,6),N('barracks','Казармы гарнизона',11,11)],decor:[['rug',9,9,4,3]]};
        if(id==='solitude-bards')return {f:[P('bookshelf',1,1,7,1),P('bookshelf',10,1,7,1),P('table-long',7,3,4,2),P('bench',3,6,4,1),P('bench',11,6,4,1),P('bench',3,8,4,1),P('bench',11,8,4,1),P('table-long',3,11,4,2),P('table-long',11,11,4,2)],partitions:[],notable:[N('lecture','Учебный зал',9,5),N('library','Библиотека',9,2)],decor:[['rug',7,6,4,5]]};
        if(id==='riften-orphanage')return {f:[P('bed-single',1,2,2,3),P('bed-single',4,2,2,3),P('bed-single',7,2,2,3),P('bed-single',11,2,2,3),P('bed-single',14,2,2,3),P('bed-single',17,2,2,3),P('table-long',4,8,5,2),P('bench',4,10,5,1),P('table-long',11,8,5,2),P('bench',11,10,5,1),P('hearth',9,6,2,1,'F'),P('chest',18,11)],partitions:[[1,6,5,1],[14,6,5,1]],notable:[N('dormitory','Спальня',10,3),N('dining','Столовая',10,9)],decor:[['rug',8,11,4,2]]};
        if(id.startsWith('winterhold-')&&kind==='palace'&&id!=='winterhold-longhouse'){
            let f=[P('bookshelf',1,1,6,1),P('bookshelf',w-7,1,6,1),P('table-long',4,4,4,2),P('table-long',w-8,4,4,2),P('chair',3,4),P('chair',w-4,6),P('alchemy',2,9,2,2),P('enchanter',w-4,9,2,2),P('chest',w-2,h-2)];
            if(id.includes('attainment')||id.includes('countenance'))f.push(P('bed-single',1,3,2,3),P('bed-single',w-3,3,2,3));
            return {f,partitions:[],notable:[N('study','Учебная зона',Math.floor(w/2),5),N('craft','Магические рабочие места',Math.floor(w/2),10)],decor:[['rug',Math.floor(w/2)-2,7,4,4]]};
        }
        if(kind==='palace'){
            const cx=Math.floor(w/2);return {f:[P('throne',cx-1,2,2,2),P('hearth',cx-1,6,2,3,'F'),P('table-long',3,5,4,2),P('bench',3,7,4,1),P('table-long',w-7,5,4,2),P('bench',w-7,7,4,1),P('wardrobe',1,1,1,2),P('chest',w-2,2),P('bed-single',2,10,2,2),P('bookshelf',w-4,1,3,1)],partitions:[],notable:[N('throne','Трон / место главы',cx,4)],decor:[['rug',cx-2,h-4,4,3]]};
        }
        if(kind==='chapel'){
            const cx=Math.floor(w/2),crypt=b.id==='hall-dead';
            let f=[P('shrine',cx-1,2,2,2)];
            if(crypt){for(let y of [5,8])if(y<h-1){f.push(P('sarcophagus',2,y,3,1),P('sarcophagus',w-5,y,3,1),P('urns',1,y),P('urns',w-2,y));}}
            else if(id==='whiterun-kynareth'){f.push(P('bed-single',2,5,2,2),P('bed-single',w-5,5,2,2),P('bed-single',2,8,2,2),P('bed-single',w-5,8,2,2));}
            else{for(let y of [5,7])if(y<h-1){f.push(P('bench',2,y,3,1),P('bench',w-5,y,3,1));}}
            return {f,partitions:[],notable:[N('altar',crypt?'Алтарь Аркея':'Алтарь',cx,4)],decor:[['rug',cx-1,5,2,Math.max(1,h-7)]]};
        }
        if(kind==='alchemy'){
            let f=[P('counter',2,2,Math.min(5,w-5),2,'Q',{shape:'L'}),P('bookshelf',2,1,w-4,1),P('alchemy',w-3,4,2,2),P('chest',w-2,h-3),P('wardrobe',1,6,1,1),P('table-round',3,h-3,2,1),P('sacks',1,h-2)];
            let partitions=[];
            if(id==='whiterun-arcadia'){partitions=[[1,5,3,1]];f=[P('counter',3,2,5,2,'Q',{shape:'L'}),P('bookshelf',2,1,8,1),P('alchemy',10,3,2,2),P('table-long',1,6,3,1),P('chair',1,7),P('chest',3,8),P('wardrobe',11,6,1,2),P('sacks',1,3)];}
            if(id==='riften-elgrim'){f=f.filter(p=>p.type!=='wardrobe');f.push(P('wardrobe',1,6,1,1));partitions=[[1,5,1,1]];}
            if(id==='windhelm-white-phial'){f=[P('counter',2,2,1,4),P('bookshelf',1,1,8,1),P('alchemy',w-3,3,2,2),P('stairs-wood',w-2,5,1,3,'s'),P('sacks',3,h-2),P('table-long',5,2,3,1)];}
            return {f,partitions,notable:[N('counter',id==='whiterun-arcadia'?'Прилавок Аркадии':'Прилавок алхимика',Math.floor(w/2),3),N('alchemy','Алхимическая лаборатория',w-4,4)],decor:[['rug',Math.floor(w/2)-1,h-3,3,2]]};
        }
        if(kind==='smith'){
           const f=[P('counter',2,2,4,1),P('bookshelf',2,1,5,1),P('wardrobe',w-2,1),P('workbench',w-4,2,3,1),P('grindstone',w-3,4),P('forge',w-3,6,2,1,'F'),P('anvil',w-4,5),P('tanning',1,5,2,2),P('crates',4,h-2),P('barrel',1,4)];
           return {f,partitions:[],notable:[N('counter','Прилавок кузнеца',4,3),N('forge','Кузница',w-4,6)],decor:[]};
        }
        if(kind==='shop'){
           const f=[P('counter',2,2,w-5,1),P('bookshelf',2,1,w-4,1),P('chest',w-2,3),P('crates',1,4,2,1),P('barrel',1,h-2),P('table-round',w-3,h-3,2,1),P('wardrobe',w-2,1,1,2)];
           if(id==='whiterun-drunken-huntsman'){f[0]=P('counter',2,2,6,1);f.push(P('bar',10,2,4,1),P('hearth',8,5,1,1,'F'),P('table-long',3,5,3,2),P('bench',3,7,3,1));}
           if(id==='whiterun-belethor')f.push(P('cooking-pot',2,6),P('hearth',3,6,1,1,'F'));
           return {f,partitions:[],notable:[N('counter',id==='whiterun-belethor'?'Прилавок Белетора':'Торговый прилавок',Math.floor(w/2),3)],decor:[['rug',Math.floor(w/2)-1,h-3,3,2]]};
        }
        return null;
    }
    function interiorFor(out,b){
        const custom=out.cityId==='whiterun'?{
            'bannered-mare':{w:22,h:16,surface:'wood',furniture:[[2,2,4,2],[16,2,4,1],[16,5,4,1],[3,6,3,2],[16,9,3,2],[3,11,3,2],[8,2,2,1],[19,12,2,2]],hearth:[11,8],partitions:[[1,4,5,1],[15,4,6,1],[15,7,1,2],[1,10,5,1]],notable:[['bar','Стойка Хульды',16,6],['kitchen','Кухня',18,3],['hearth','Очаг',11,9],['rooms','Лестница к комнатам',7,3]]},
            'dragonsreach':{w:24,h:19,surface:'stone',furniture:[[10,2,4,2],[4,6,3,3],[17,6,3,3],[4,12,3,3],[17,12,3,3],[2,3,3,1],[19,3,3,1]],hearth:[12,10],partitions:[[1,5,6,1],[17,5,6,1]],notable:[['throne','Трон ярла',12,4],['dining','Большой зал',12,13],['court-wizard','Келья Фаренгара',19,4]]},
            'jorrvaskr':{w:21,h:13,surface:'wood',furniture:[[2,2,6,1],[13,2,6,1],[3,5,3,2],[15,5,3,2],[3,9,3,1],[15,9,3,1]],hearth:[10,5],notable:[['hearth','Очаг Соратников',10,6],['feast','Большой стол',9,3]]},
            'arcadia':{w:13,h:10,surface:'wood',furniture:[[2,1,7,1],[1,3,2,2],[9,2,3,2],[9,6,2,2],[3,7,3,1]],notable:[['counter','Прилавок Аркадии',5,2],['alchemy','Алхимическая лаборатория',8,3]]},
            'belethor':{w:13,h:10,surface:'wood',furniture:[[2,2,8,1],[2,4,2,2],[10,4,2,2],[3,7,2,1],[9,7,2,1]],notable:[['counter','Прилавок Белетора',6,3]]},
            'warmaidens':{w:12,h:10,surface:'stone',furniture:[[2,2,5,1],[8,2,2,2],[2,6,2,1],[8,7,2,1]],hearth:[9,5],notable:[['counter','Прилавок кузнеца',5,3]]},
            'drunken-huntsman':{w:16,h:11,surface:'wood',furniture:[[2,2,6,1],[10,2,4,1],[2,5,2,2],[11,5,3,2],[2,8,3,1]],hearth:[8,5],notable:[['counter','Прилавок Элриндира',5,3],['hearth','Очаг',8,6]]},
            'kynareth':{w:15,h:13,surface:'stone',furniture:[[5,2,5,2],[2,5,2,1],[11,5,2,1],[2,8,2,2],[11,8,2,2]],notable:[['altar','Алтарь Кинарет',7,4],['beds','Места для больных',5,9]]}
        }[b.id]:out.cityId==='solitude'?{
            'winking-skeever':{w:22,h:16,surface:'wood',furniture:[[2,2,4,2],[16,2,4,2],[16,6,4,1],[3,6,3,2],[12,9,3,2],[3,11,3,2],[18,11,2,2]],hearth:[10,7],partitions:[[1,4,5,1],[15,4,6,1]],notable:[['bar','Стойка Корпула',16,7],['hearth','Очаг',10,8],['rooms','Лестница к комнатам',7,3]]},
            'blue-palace':{w:24,h:19,surface:'stone',furniture:[[11,2,3,2],[4,3,3,1],[17,3,3,1],[3,8,4,2],[17,8,4,2],[3,14,4,2],[17,14,4,2]],partitions:[[1,6,6,1],[17,6,6,1]],notable:[['throne','Трон Элисиф',12,4],['reception','Приёмный зал',12,12],['kitchen','Кухня Одара',19,13],['court-wizard','Келья Сибиллы',19,4]]},
            'castle-dour':{w:22,h:15,surface:'stone',furniture:[[8,3,6,3],[2,2,3,1],[17,2,3,1],[3,9,3,2],[16,9,3,2],[3,12,3,1],[16,12,3,1]],partitions:[[1,6,5,1],[16,6,5,1]],notable:[['war-room','Стратегическая карта',11,6],['barracks','Казармы гарнизона',11,11]]},
            'bards':{w:18,h:14,surface:'wood',furniture:[[2,2,5,1],[11,2,5,1],[3,5,3,2],[12,5,3,2],[3,10,4,1],[11,10,4,1]],notable:[['lecture','Учебный зал',9,4],['library','Библиотека',9,10]]},
            'temple':{w:19,h:13,surface:'stone',furniture:[[2,2,2,2],[6,2,2,2],[11,2,2,2],[15,2,2,2],[2,6,2,2],[6,6,2,2],[11,6,2,2],[15,6,2,2]],notable:[['shrines','Святилища восьми богов',9,5]]}
        }[b.id]:out.cityId==='falkreath'?{
            'dead-mans-drink':{w:20,h:14,surface:'wood',furniture:[[2,2,5,1],[13,2,5,1],[3,5,3,2],[14,5,3,2],[3,9,3,2],[13,9,3,2]],hearth:[10,6],partitions:[[1,4,6,1],[13,4,6,1]],notable:[['bar','Стойка Валги',10,3],['hearth','Очаг',10,7],['alchemy','Алхимический стол',12,10]]},
            'longhouse':{w:22,h:15,surface:'wood',furniture:[[9,2,4,2],[3,7,4,2],[15,7,4,2],[3,11,4,1],[15,11,4,1],[17,2,3,1]],hearth:[11,8],partitions:[[1,5,6,1],[15,5,6,1]],notable:[['throne','Трон ярла',11,4],['war-room','Комната совета',18,3],['hearth','Очаг',11,9]]},
            'hall-dead':{w:13,h:11,surface:'wood',furniture:[[5,2,3,2],[2,6,2,2],[9,6,2,2]],notable:[['altar','Алтарь Аркея',6,4]]}
        }[b.id]:null;
        const special=out.cityId==='nightgate'?({nightgate:{w:22,h:16,surface:'wood'},cellar:{w:16,h:12,surface:'stone'}}[b.id]||null):out.cityId==='loreius-farm'?{w:14,h:10,surface:'wood'}:out.cityId==='angas-mill'?({anga:{w:12,h:10,surface:'wood'},common:{w:15,h:11,surface:'wood'}}[b.id]||null):out.cityId==='winterhold'?({'longhouse':{w:22,h:16,surface:'wood'},birna:{w:14,h:11,surface:'wood'},kraldar:{w:12,h:10,surface:'wood'},'frozen-hearth':{w:22,h:16,surface:'wood'},elements:{w:26,h:20,surface:'stone'},attainment:{w:25,h:20,surface:'stone'},countenance:{w:25,h:20,surface:'stone'},archmage:{w:27,h:21,surface:'stone'}}[b.id]||null):out.cityId==='skaal'?({'great-hall':{w:22,h:16,surface:'wood'},baldor:{w:16,h:13,surface:'wood'},shaman:{w:16,h:12,surface:'wood'},edla:{w:14,h:11,surface:'wood'},wulf:{w:14,h:11,surface:'wood'},deor:{w:14,h:11,surface:'wood'},oslaf:{w:16,h:12,surface:'wood'},morwen:{w:12,h:10,surface:'wood'}}[b.id]||null):out.cityId==='tel-mithryn'?({tower:{w:26,h:20,surface:'wood'},apothecary:{w:15,h:13,surface:'wood'},steward:{w:12,h:10,surface:'wood'},kitchen:{w:14,h:11,surface:'wood'}}[b.id]||null):out.cityId==='raven-rock'?({morvayn:{w:22,h:16,surface:'stone'},severin:{w:24,h:17,surface:'stone'},temple:{w:21,h:15,surface:'stone'},'retching-netch':{w:18,h:13,surface:'stone'},ienth:{w:16,h:13,surface:'stone'},alor:{w:18,h:14,surface:'stone'},glover:{w:19,h:14,surface:'stone'},caerellius:{w:15,h:12,surface:'wood'},bulwark:{w:24,h:14,surface:'stone'},abandoned:{w:12,h:10,surface:'stone'}}[b.id]||null):out.cityId==='riften'?({meadery:{w:22,h:14,surface:'wood'},fishery:{w:18,h:13,surface:'wood'},'black-briar':{w:20,h:14,surface:'wood'},'snow-shod':{w:16,h:12,surface:'wood'},bolli:{w:14,h:11,surface:'wood'},aerin:{w:12,h:10,surface:'wood'},valindor:{w:12,h:9,surface:'wood'},'riften-warehouse':{w:16,h:11,surface:'wood'}}[b.id]||null):out.cityId==='windhelm'?({atheron:{w:14,h:11,surface:'wood'},'shatter-shield':{w:16,h:12,surface:'wood'},hlaalu:{w:12,h:9,surface:'wood'}}[b.id]||null):out.cityId==='mor-khazgur'?(b.id==='longhouse'?{w:19,h:13,surface:'wood'}:b.id==='cellar'?{w:9,h:8,surface:'stone'}:null):out.cityId==='old-hroldan'&&b.id==='inn'?{w:17,h:13,surface:'wood'}:null;
        const cfg=special||custom||interiors[b.kind||'house'],profile=restyleInterior(cfg,out,b),s=make(out.cityId,b.stableSceneId||out.cityId+'-'+b.id,b.name,custom?'Интерьер · по устройству оригинала':'Интерьер · пробная планировка',cfg.w,cfg.h,cfg.surface,'.',out.theme,true);
        s.propKind=b.kind||'house';
        if(profile){s.geometryRevision=profile.revision||3;s.surface=profile.surface||s.surface;if(profile.artVersion)s.art='img/scenes/'+s.id+'-v'+profile.artVersion+'.webp';s.featureProps=[];s.layoutSkipped=[];s.artDecor=profile.decor||[];s.subtitle='Интерьер · обстановка по назначению';}
        rect(s,0,0,s.w,1,'#');rect(s,0,s.h-1,s.w,1,'#');rect(s,0,0,1,s.h,'#');rect(s,s.w-1,0,1,s.h,'#');
        const x=Math.floor(s.w/2),y=s.h-2;
        if(profile){
            if(profile.rounded)for(let y=1;y<=profile.rounded;y++)for(let x=1;x<=profile.rounded;x++)if(x+y<=profile.rounded+1){for(const [a,b] of [[x,y],[s.w-1-x,y],[x,s.h-1-y],[s.w-1-x,s.h-1-y]])rect(s,a,b,1,1,'#');}
            // Authoring safeguards: no furniture overlaps a partition, portal
            // or another object; an occupied floor cell is genuinely blocked.
            for(const [a,c,d,e] of profile.partitions||[])rect(s,a,c,d,e,'#');
            for(const [a,c,d,e] of profile.water||[])rect(s,a,c,d,e,'W');
            for(const p of profile.f){
                const cells=[];for(let yy=p.y;yy<p.y+p.h;yy++)for(let xx=p.x;xx<p.x+p.w;xx++){
                    if(p.shape==='L'&&yy!==p.y&&xx!==p.x)continue;
                    if(s.rows[yy]?.[xx]!=='.'||xx===x&&yy===y)continue;cells.push({x:xx,y:yy});
                }
                if(cells.length!==(p.shape==='L'?p.w+p.h-1:p.w*p.h)){s.layoutSkipped.push([p.type,p.x,p.y]);continue;}
                for(const c of cells)s.rows[c.y][c.x]=p.char;
                s.featureProps.push({...p,cells,stretch:p.type==='hearth'||p.type.startsWith('stairs')});
            }
            // Keep each pre-existing named landmark available, but relocate
            // only when its old square now contains a real piece of furniture.
            const seen=new Set(),queue=[[x,y]];
            for(let i=0;i<queue.length;i++){const [a,b]=queue[i],k=a+':'+b;if(seen.has(k)||!['.','s'].includes(s.rows[b]?.[a]))continue;seen.add(k);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])queue.push([a+dx,b+dy]);}
            const reachable=(xx,yy)=>seen.has(xx+':'+yy);
            const notes=new Map((cfg.notable||[]).map(p=>[p[0],p]));for(const p of profile.notable||[])notes.set(p[0],p);
            for(const [id,name,px,py] of notes.values()){
                let best=null,dist=Infinity;
                for(let yy=1;yy<s.h-1;yy++)for(let xx=1;xx<s.w-1;xx++)if(Math.abs(xx-px)+Math.abs(yy-py)<dist&&reachable(xx,yy)){best=[xx,yy];dist=Math.abs(xx-px)+Math.abs(yy-py);}
                if(best)point(s,id,name,...best);
            }
        }else{
            for(const [a,c,d,e] of cfg.furniture)rect(s,a,c,d,e,'Q');
            for(const [a,c,d,e] of cfg.partitions||[])rect(s,a,c,d,e,'#');
            if(cfg.hearth)rect(s,cfg.hearth[0],cfg.hearth[1],1,1,'F');
            for(const [id,name,px,py] of cfg.notable||[])point(s,id,name,px,py);
        }
        point(s,'entry','Выход',x,y);
        if(s.rows[Math.floor(s.h/2)][x]==='.')point(s,'interior-centre','Внутри',x,Math.floor(s.h/2));
        if(['whiterun','solitude','falkreath'].includes(out.cityId))s.art='img/scenes/'+s.id+'-v'+({whiterun:'151',solitude:'16',falkreath:'17'}[out.cityId])+'.webp';
        connect(out,'door-'+b.id,'Войти: '+b.name,b.dx,b.dy,s,'exit','Выйти на улицу',x,y);
        return seal(s);
    }
    function building(s,id,name,x,y,w,h,roof,kind='house',door,stableSceneId){
        const [dx,dy]=door||[x+Math.floor(w/2),y+h];
        if(s.buildings.some(b=>x<b.x+b.w&&x+w>b.x&&y<b.y+b.h&&y+h>b.y))throw Error('Здания пересеклись: '+s.id+'/'+id);
        const b={id,name,x,y,w,h,roof,kind,dx,dy,...(stableSceneId?{stableSceneId}: {})};s.buildings.push(b);rect(s,x,y,w,h,'H');
        point(s,id,name,dx,dy,x+(w-1)/2,y+(h-1)/2);
        // Площадка перед дверью является частью карты.
        if(dx<0||dy<0||dx>=s.w||dy>=s.h)throw Error('Дверь вне карты: '+id);
        s.rows[dy][dx]='.';
        if(kind)interiorFor(s,b);
        return b;
    }
    function cityWall(s){
        const original=s.rows.map(row=>row.slice());
        for(let y=1;y<s.h-1;y++)for(let x=1;x<s.w-1;x++){
            if(original[y][x]==='c')continue;
            if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>original[y+dy][x+dx]==='c'))s.rows[y][x]='#';
        }
    }

    function border(s,char='o'){
        rect(s,0,0,s.w,1,char);rect(s,0,s.h-1,s.w,1,char);rect(s,0,0,1,s.h,char);rect(s,s.w-1,0,1,s.h,char);
    }
    const addBuildings=(s,list)=>list.forEach(args=>building(s,...args));

    function polygon(s,vertices,char){
        for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++){
            let inside=false;
            for(let i=0,j=vertices.length-1;i<vertices.length;j=i++){
                const [a,b]=vertices[i],[c,d]=vertices[j];
                if((b>y+.5)!==(d>y+.5)&&x+.5<(c-a)*(y+.5-b)/(d-b)+a)inside=!inside;
            }
            if(inside)s.rows[y][x]=char;
        }
    }
    function route(s,vertices,r,char,allowed){
        for(let i=1;i<vertices.length;i++){
            const [a,b]=vertices[i-1],[c,d]=vertices[i],vx=c-a,vy=d-b;
            for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++){
                const t=Math.max(0,Math.min(1,((x-a)*vx+(y-b)*vy)/(vx*vx+vy*vy||1)));
                if(Math.hypot(x-a-vx*t,y-b-vy*t)<=r&&(!allowed||allowed.includes(s.rows[y][x])))s.rows[y][x]=char;
            }
        }
    }
    // 10.5 — source Solitude: the gate district leads upward to the
    // Castle Dour courtyard and the tall south-gate passage, then east
    // along the descending residential ridge to the Blue Palace.
    const sol=make('solitude','solitude-city','Солитьюд','Столица Хаафингара · на каменной арке',68,46,'stone','c','solitude');
    sol.geometryRevision=3;
    polygon(sol,[[2,31],[6,22],[13,16],[18,10],[24,3],[32,1],[39,3],[43,8],[40,14],[45,17],[53,20],[58,25],[64,29],[67,34],[67,42],[61,45],[55,42],[48,39],[39,35],[35,33],[33,39],[26,39],[23,34],[17,34],[16,39],[9,39],[4,35]],'g');
    cityWall(sol);
    route(sol,[[4,33],[11,29],[16,27],[22,27],[26,27],[28,24],[28,18],[29,10]],1.8,'.','g');
    route(sol,[[24,27],[31,27],[37,25],[43,26],[49,29],[54,32],[61,35],[64,38]],1.7,'.','g');
    route(sol,[[36,25],[37,21],[41,19],[46,20],[50,24],[54,28]],1.0,'.','g');
    route(sol,[[29,27],[30,31],[30,35],[30,37]],1.25,'.','g');
    route(sol,[[20,18],[23,12],[29,10],[35,10],[39,10]],1.65,'.','g');
    // Fortification above the main market: a raised north-south
    // causeway connects the Emperor's Tower to the mill/south gate.
    rect(sol,29,20,3,7,'.');rect(sol,29,30,3,6,'.');
    rect(sol,28,21,1,6,'#');rect(sol,32,20,1,5,'#');
    rect(sol,28,30,1,6,'#');rect(sol,32,30,1,6,'#');
    rect(sol,29,27,3,2,'s');rect(sol,24,16,2,3,'s');
    rect(sol,3,31,3,3,'.');
    point(sol,'entry','Главные ворота',4,32);point(sol,'execution','Площадь казней',8,34);rect(sol,7,34,1,1,'Q');
    point(sol,'market','Рынок',23,28);rect(sol,24,29,1,1,'R');rect(sol,21,27,1,1,'m');rect(sol,25,26,1,1,'m');rect(sol,24,31,1,1,'m');
    point(sol,'castle-court','Двор Мрачного замка',29,10);point(sol,'avenues','Жилые улицы',42,26);
    point(sol,'homeless','Городская улица',10,30);point(sol,'port-gate','Путь к докам и конюшням',3,32);
    point(sol,'south-gate','Южные ворота / мельница',30,37);
    addBuildings(sol,[
        ['castle-dour','Мрачный замок',18,8,7,7,'fort','palace',[25,11]],
        ['emperor-tower','Императорская башня',27,15,7,5,'fort','palace',[30,20]],
        ['temple','Храм Богов',35,5,6,6,'stone','chapel',[37,11]],
        ['thalmor','Штаб Талмора',27,3,5,4,'fort','palace',[30,7]],
        ['blacksmith','Кузница',23,19,4,4,'red','smith',[25,23]],
        ['fletcher','Мастер по изготовлению луков',17,17,5,4,'red','shop',[20,21]],
        ['winking-skeever','Таверна Смеющаяся крыса',7,25,5,5,'red','tavern',[12,28]],
        ['radiant-raiment','Сияющие одежды',10,33,5,4,'red','shop',[13,32]],
        ['angeline','Ароматы Анжелины',13,22,5,4,'red','alchemy',[16,26]],
        ['bits-pieces','Всякая всячина',17,29,5,4,'red','shop',[20,28]],
        // Project's existing Jaree-Ra interior is retained; source map
        // places the actual character in the gate/market district.
        ['jaree-ra','Дом Джари-Ра',12,17,4,4,'red','house',[15,21]],
        ['hall-dead','Зал мёртвых',34,28,5,4,'stone','chapel',[36,27]],
        ['vittoria','Дом Виттории Вичи',39,17,6,4,'red','house',[42,21]],
        ['proudspire','Высокий шпиль',46,21,6,4,'red','house',[48,25]],
        ['bryling','Дом Брюлин',55,36,5,4,'red','house',[58,35]],
        ['erikur','Дом Эрикура',49,33,5,4,'red','house',[52,32]],
        ['addvar','Дом Аддвара',40,29,4,4,'red','house',[42,28]],
        ['evette','Дом Иветты Сан',44,30,4,4,'red','house',[46,29]],
        ['jeyla','Дом Джейлы',44,34,4,4,'red','house',[48,35]],
        ['bards','Коллегия бардов',53,26,5,5,'red','palace',[55,31]],
        ['blue-palace','Синий дворец',60,36,7,7,'blue','palace',[63,35]],
        ['windmill','Мельница у южных ворот',25,35,3,3,'wood',null,[28,36]]
    ]);
    // Canonical outdoor forge beside the blacksmith (not on the road).
    rect(sol,26,23,1,1,'F');point(sol,'forge','Кузница Бейранда',26,24);
    point(sol,'forge-yard','Кузнечный двор',25,24);
    sol.featureProps=[];
    const sp=(type,x,y,w=1,h=1,char='Q')=>{rect(sol,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});sol.featureProps.push({type,x,y,w,h,char,cells});};
    sp('grindstone',27,24);sp('workbench',26,25);sp('chopping-block',23,24);
    // The cemetery is beside the Hall of the Dead, not below the first shops.
    for(const [x,y] of [[34,32],[35,33],[37,32],[38,33]])if(['g','.'].includes(sol.rows[y][x]))sp('grave-marker',x,y,1,1,'v');
    point(sol,'catacombs','Катакомбы · вход в данж',39,32);
    rect(sol,41,7,1,2,'c');rect(sol,60,43,2,1,'c');rect(sol,36,32,1,1,'c');rect(sol,39,33,1,1,'g');
    point(sol,'temple-court','Двор храма',37,12);point(sol,'palace-court','Двор Синего дворца',63,34);
    for(const [x,y] of [[27,9],[32,9],[30,12],[35,12],[29,19],[28,29],[58,34]])if(['g','.'].includes(sol.rows[y][x])&&!sol.points.some(p=>p.x===x&&p.y===y))sp('brazier',x,y);
    // Доки и окрестности: ниже отдельной городской сцены, на берегу реки.
    const port=make('solitude','solitude-harbor','Доки и окрестности Солитьюда','Причалы, ферма Катлы, конюшни и маяк',58,36,'dirt','g','solitude');
    border(port);polygon(port,[[31,1],[57,1],[57,30],[50,30],[47,25],[40,24],[39,17],[33,16],[32,9]],'W');
    polygon(port,[[1,1],[29,1],[31,7],[25,9],[17,6],[6,9],[1,8]],'c');
    route(port,[[4,10],[11,10],[17,12],[22,13],[27,16],[30,20],[32,28],[44,30],[50,32]],1.5,'d','g');
    route(port,[[12,10],[10,18],[12,23],[16,27],[24,27],[30,26]],1.4,'d','g');
    rect(port,30,15,8,3,'k');rect(port,35,17,3,10,'k');rect(port,35,25,15,3,'k');rect(port,47,27,3,5,'k');rect(port,37,18,15,3,'k');
    rect(port,16,25,8,6,'f');rect(port,7,24,6,7,'f');
    point(port,'entry','Дорога к воротам',4,10);point(port,'south-stairs','Лестница к мельнице',27,15);
    point(port,'docks','Доки',34,16);point(port,'boatman','Лодочник',44,26);point(port,'pier','Пристань',36,24);
    addBuildings(port,[
        ['stables','Солитьюд — Конюшни',8,13,7,4,'wood','farm',[11,17]],
        ['katla','Ферма Катлы',8,20,5,4,'wood','farm',[13,22]],
        ['sawmill','Солитьюд — Лесопилка',21,19,6,4,'wood','warehouse',[24,23]],
        ['east-empire','Склад Восточной имперской компании',26,10,6,4,'stone','warehouse',[29,14]],
        ['red-wave','Алая волна',43,15,9,3,'ship','ship',[43,18]],
        ['lighthouse','Солитьюд — Маяк',50,30,5,4,'fort','house',[49,32]]
    ]);
    point(port,'farm-fields','Поля фермы',19,28);point(port,'carriage','Стоянка повозок',15,12);
    connect(sol,'city-road','Выйти к дороге и докам',3,32,port,'city-gate','Подняться в Солитьюд',4,10);
    connect(sol,'south-road','Спуститься по лестнице в порт',30,37,port,'south-gate','Подняться к мельнице',27,15);
    sol.art='img/scenes/solitude-city-v17.webp';port.art='img/scenes/solitude-harbor-v16.webp';
    seal(sol);seal(port);

    // 9.9: Falkreath's actual layout from the numbered atlas. Cemetery
    // and Hall of the Dead northwest, mill by the northeast water, inn and
    // farm north of the curved road, shops and Lod south of it.
    const fal=make('falkreath','falkreath-city','Фолкрит','Лесной город · дорога, ферма и кладбище',53,37,'dirt','g','falkreath');border(fal);
    fal.geometryRevision=3;
    polygon(fal,[[1,1],[17,1],[21,3],[24,3],[27,1],[51,1],[51,5],[45,7],[40,6],[36,5],[31,6],[27,4],[22,4],[19,3],[13,3],[8,2],[1,4]],'c');
    polygon(fal,[[25,1],[32,1],[37,2],[42,2],[47,4],[48,7],[44,6],[39,5],[35,4],[30,4],[28,3]],'W');
    polygon(fal,[[1,30],[7,32],[11,35],[0,35]],'c');polygon(fal,[[49,26],[51,24],[51,35],[40,35],[43,32],[47,32]],'c');
    route(fal,[[2,24],[8,25],[14,27],[21,26],[27,24],[32,22],[34,18],[42,14],[47,12],[51,12]],1.5,'.');
    route(fal,[[20,25],[16,18],[12,14],[11,10]],1.1,'d');
    route(fal,[[31,23],[29,14],[34,10],[38,7]],1.1,'d');
    route(fal,[[34,18],[36,21],[38,25],[44,25]],1.0,'d');
    // Two fortified entrances at opposing ends, not a fully walled city.
    rect(fal,4,20,1,3,'#');rect(fal,4,26,1,3,'#');rect(fal,49,7,1,3,'#');rect(fal,49,14,1,4,'#');
    point(fal,'entry','Западная дорога',2,24);point(fal,'east-road','Восточная дорога',51,12);
    addBuildings(fal,[
        ['longhouse','Длинный дом ярла',36,17,9,6,'hall','palace',[35,20]],
        ['barracks','Казармы Фолкрита',45,21,5,4,'wood','house',[44,23]],
        ['grave-concoctions','Мертвым припарки',38,27,6,3,'wood','alchemy',[40,26]],
        ['lod','Дом Лода',27,27,6,4,'wood','smith',[30,26]],
        ['gray-pine','Товарный склад «Серые сосны»',19,30,6,4,'wood','shop',[22,29]],
        ['dead-mans-drink','Мертвецкий мёд',16,20,8,5,'hall','tavern',[20,25]],
        ['corpselight','Ферма «Свеча покойника»',25,16,5,4,'wood','farm',[27,20]],
        ['dengeir','Дом Денгейра',30,10,7,4,'wood','house',[33,14]],
        ['hall-dead','Зал мёртвых',9,7,6,4,'wood','chapel',[12,11]],
        ['deadwood','Лесопилка «Сухостой»',36,6,8,4,'wood','warehouse',[39,10]]
    ]);
    // Lod's former stable forge identity, source crafting workstations
    // clustered on his own yard, rather than in the public street.
    rect(fal,34,27,1,1,'F');point(fal,'forge','Кузница Лода',34,26,35,27.5);
    fal.featureProps=[];
    const fp=(type,x,y,w=1,h=1,char='Q',opts={})=>{rect(fal,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});fal.featureProps.push({type,x,y,w,h,char,cells,...opts});};
    fp('workbench',33,28);fp('grindstone',35,28);fp('tanning',34,30,2,1);fp('tanning',36,30);fp('tanning',36,28);
    rect(fal,38,5,4,1,'W');
    // Corpselight's cultivated land is genuinely by its house and cemetery.
    rect(fal,20,13,5,4,'f');rect(fal,19,17,4,2,'f');
    point(fal,'fields','Фермерские поля',24,15);point(fal,'cemetery','Кладбище',7,13);
    point(fal,'catacombs','Катакомбы · вход в данж',8,11);
    for(const [x,y] of [[4,7],[6,7],[4,9],[6,9],[5,11],[4,14],[6,14],[8,15],[10,15],[6,17],[8,17],[10,17],[12,15],[14,15],[14,17],[3,12],[5,19],[8,19]])if(fal.rows[y][x]==='g')fp('grave-marker',x,y,1,1,'v');
    // Mill scenery has no automated gathering or extra wood rewards.
    fp('chopping-block',34,7,1,1,'Q');fp('crates',35,8,1,1,'Q');fp('barrel',45,8,1,1,'Q');
    for(let y=2;y<fal.h-2;y++)for(let x=2;x<fal.w-2;x++){
        const edge=x<3||x>47||y<5||y>32, grove=x<14&&y>20||x>44&&y<11||x<20&&y<6;
        if(fal.rows[y][x]==='g'&&(edge||grove)&&((Math.imul(x*374761393^y*668265263,1274126177)>>>0)%11<4))fal.rows[y][x]='p';
    }
    for(const [x,y] of [[18,1],[19,1],[20,1],[21,1],[22,1],[23,1],[24,1],[25,1],[20,2],[23,2],[3,3],[8,32]])rect(fal,x,y,1,1,'c');
    fal.art='img/scenes/falkreath-city-v3.webp';seal(fal);

    // Вайтран 1.5.1: трассировка взаимного положения районов и зданий.
    const wh=make('whiterun','whiterun-city','Вайтран','Равнинный, Ветреный и Облачный районы · детализированная карта',52,62,'dirt','c','whiterun');
    // Западные ворота, округлая южная стена, восточная скальная гряда,
    // узкая шейка и отдельный высокий двор Драконьего предела.
    polygon(wh,[[3,44],[4,24],[8,21],[16,21],[22,19],[27,16],[29,7],[36,2],[44,1],[49,5],[51,12],[48,19],[44,22],[46,27],[45,36],[40,42],[38,50],[34,56],[26,60],[15,57],[7,53],[3,49]],'g');
    cityWall(wh);
    // Внешние каменные стены между террасами. У каждой — свои ворота/ступени.
    route(wh,[[4,39],[10,39],[15,40],[21,40],[25,40],[32,41],[39,41],[42,38]],.5,'#','g');
    route(wh,[[19,21],[23,20],[27,18],[31,20],[36,22],[42,22],[45,23]],.5,'#','g');
    // Извилистая главная мостовая и ответвления к домам: не телепорт по меткам.
    route(wh,[[3,46],[8,47],[12,47],[16,48],[20,48],[24,46],[24,41],[24,36],[24,32],[24,25],[27,22],[31,19],[34,16],[37,13]],1.5,'.','g');
    route(wh,[[24,46],[29,47],[32,50],[29,54],[25,56],[20,55],[17,53],[12,52],[8,48]],1.25,'.','g');
    route(wh,[[24,36],[19,36],[15,34],[10,34],[8,30],[10,26],[14,26],[18,30],[24,30]],1.2,'.','g');
    route(wh,[[24,36],[30,35],[35,34],[39,32]],1.2,'.','g');
    route(wh,[[32,34],[32,29],[37,26],[41,26]],1.2,'.','g');
    route(wh,[[30,19],[36,21],[42,20],[46,16],[47,10],[44,5],[37,5],[33,8],[30,14]],1.1,'.','g');
    rect(wh,23,39,3,3,'s');rect(wh,23,23,3,5,'s');rect(wh,28,18,3,3,'s');
    // Водотоки у северных ступеней и под западным мостом.
    route(wh,[[22,27],[21,25],[20,23],[20,21]],.6,'W','g.');
    route(wh,[[27,27],[28,25],[29,24],[31,23]],.6,'W','g.');
    rect(wh,6,25,1,13,'W');rect(wh,5,39,1,6,'W');rect(wh,5,45,1,3,'k');rect(wh,5,48,1,2,'W');
    rect(wh,3,45,3,3,'.');
    point(wh,'entry','Главные ворота',4,46,3,44.8);
    point(wh,'market','Рынок',24,46,24,44.7);point(wh,'residents','Жилые улицы',14,33);
    rect(wh,24,47,1,1,'R');rect(wh,22,45,1,1,'m');rect(wh,26,44,1,1,'m');rect(wh,26,47,1,1,'m');
    point(wh,'well','Колодец рынка',23,47,23,48);
    route(wh,[[24,33],[24,34]],3,'.','g.');
    rect(wh,23,32,3,3,'Y');
    point(wh,'tree','Златолист',24,35,24,31);
    // Круглая рыночная площадь вокруг колодца.
    route(wh,[[24,46],[24,47]],2.5,'.','g.');
    point(wh,'talos','Святилище Талоса',28,31,28,30);
    point(wh,'skyforge','Небесная кузница',40,27,40,25.5);rect(wh,40,26,1,1,'F');
    point(wh,'underforge','Нижняя кузница · вход в данж',38,28,39,28.5);
    // Все названные здания исходной карты + прежние стабильные ID.
    addBuildings(wh,[
        ['dragonsreach','Драконий предел',35,6,11,8,'palace','palace',[37,14]],
        ['kynareth','Храм Кинарет',16,27,6,5,'stone','chapel',[21,32]],
        ['jorrvaskr','Йоррваскр',35,30,6,8,'hall','palace',[34,34]],
        ['hall-dead','Зал мертвых',15,22,5,4,'stone','chapel',[17,26]],
        ['arcadia','Котелок Аркадии',26,50,5,3,'wood','alchemy',[27,49]],
        ['belethor','Товары Белетора',19,50,5,3,'wood','shop',[21,49]],
        ['bannered-mare','Гарцующая кобыла',29,43,5,6,'hall','tavern',[28,46]],
        ['drunken-huntsman','Пьяный охотник',11,42,5,4,'hall','shop',[13,46]],
        ['warmaidens','Дом воительницы',7,49,5,3,'wood','smith',[9,48]],
        ['breezehome','Дом тёплых ветров',13,49,3,3,'wood','house',[14,48]],
        ['gray-mane','Дом Серой Гривы',18,35,4,4,'wood','house',[18,34]],
        ['battle-born','Дом Сынов Битвы',9,25,5,4,'wood','house',[14,28]],
        ['pelagia','Дом Северия Пелагия',18,42,4,4,'wood','house',[20,46]],
        ['ysolda','Дом Изольды',25,55,4,3,'wood','house',[27,54]],
        ['olava','Дом Олавы Немощной',14,53,4,3,'wood','house',[15,52]],
        ['heimskr','Дом Хеймскара',27,36,3,3,'wood','house',[28,35]],
        ['uthgerd','Дом Утгерд',13,35,4,3,'wood','house',[15,34]],
        ['amren','Дом Амрена',13,30,3,3,'wood','house',[14,33]],
        ['carlotta','Дом Карлотты Валентии',8,33,4,4,'wood','house',[12,35]],
        ['barracks-west','Казармы стражи (запад)',7,42,3,4,'fort','house',[10,44]],
        ['barracks-east','Казармы стражи (восток)',35,39,4,3,'fort','house',[35,38]]
    ]);
    // Warmaiden's outdoor smithy: an enclosed paved shoulder west of the
    // shop (left when facing its entrance), rather than blocking the street.
    // Ground beside the existing gate remains a public and uninterrupted road.
    wh.geometryRevision=2;
    // These six previous grass cells are isolated beyond the upper wall.
    for(const [x,y] of [[24,18],[25,18],[23,19],[20,20],[17,21],[18,21]])rect(wh,x,y,1,1,'c');
    rect(wh,3,48,1,3,'#');
    rect(wh,4,48,3,3,'d');
    rect(wh,4,51,1,1,'#');rect(wh,5,51,2,1,'d');
    wh.featureProps=[];
    const smithProp=(type,x,y,w=1,h=1)=>{rect(wh,x,y,w,h,'Q');const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});wh.featureProps.push({type,x,y,w,h,char:'Q',cells});};
    rect(wh,6,49,1,1,'F');point(wh,'forge','Кузница Адрианны',5,49,6,49.5);
    smithProp('anvil',6,48);smithProp('workbench',4,49);smithProp('smelter',4,50);smithProp('grindstone',6,50);smithProp('tanning',5,51,2,1);
    point(wh,'dungeon','Тюрьма Драконьего предела · вход в данж',36,38);
    const whOut=make('whiterun','whiterun-approach','Конюшни и дорога Вайтрана','Подступы к городу · тундра',42,30,'dirt','g','whiterun');border(whOut);
    route(whOut,[[38,5],[31,5],[29,9],[24,12],[23,17],[16,20],[9,24],[2,27]],1.5,'d','g');
    rect(whOut,34,2,7,3,'#');rect(whOut,37,4,3,3,'k');rect(whOut,33,7,7,1,'W');rect(whOut,36,7,2,1,'k');
    rect(whOut,26,18,10,7,'f');rect(whOut,5,5,8,6,'f');
    point(whOut,'entry','Подъём к главным воротам',38,5);point(whOut,'carriage','Стоянка повозок',17,20);
    building(whOut,'stables','Конюшни Вайтрана',9,16,7,4,'wood','farm',[16,18]);
    building(whOut,'farm','Ферма Пелагио',26,14,6,3,'wood','farm',[28,17]);
    for(const [x,y] of [[4,15],[7,21],[12,24],[20,6],[24,4],[32,12],[35,26],[39,19],[4,3],[18,28]])rect(whOut,x,y,1,1,'p');
    connect(wh,'outer-gate','К конюшням',4,46,whOut,'inner-gate','Войти в Вайтран',38,5);
    wh.art='img/scenes/whiterun-city-v3.webp';
    whOut.art='img/scenes/whiterun-approach-v151.webp';
    seal(wh);seal(whOut);

    // 2.6 Рифтен: отдельная планировка по ориентированной карте атласа.
    // Озеро на западе; круглый рынок на внутреннем берегу изогнутого канала;
    // северные ворота, южная крепость, причалы и нижний уровень.
    const rif=make('riften','riften-city','Рифтен','Верхние улицы · рынок на канале',52,34,'wood','g','riften');
    rif.geometryRevision=3;
    polygon(rif,[[0,0],[18,0],[23,4],[22,9],[17,12],[18,18],[22,22],[19,27],[14,29],[0,30]],'W');
    polygon(rif,[[24,3],[45,3],[48,9],[51,15],[50,24],[44,29],[38,27],[29,27],[26,29],[22,26],[22,20],[23,15],[22,9]],'.');
    function trace(s,pts,char,r=0){
        for(let i=1;i<pts.length;i++){
            const [a,b]=pts[i-1],[c,d]=pts[i],n=Math.max(Math.abs(c-a),Math.abs(d-b),1)*2;
            for(let j=0;j<=n;j++){
                const x=Math.round(a+(c-a)*j/n),y=Math.round(b+(d-b)*j/n);
                for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)if(x+dx>=0&&y+dy>=0&&x+dx<s.w&&y+dy<s.h)s.rows[y+dy][x+dx]=char;
            }
        }
    }
    // Outer fortification follows the lake and bends around the southern keep.
    trace(rif,[[24,3],[33,2],[36,2],[44,3],[45,7],[49,12],[51,17],[50,24],[44,28],[39,28]],'#');
    trace(rif,[[24,3],[22,4],[22,7]],'#');
    trace(rif,[[23,20],[22,25],[27,28],[30,28]],'#');
    rect(rif,34,0,3,5,'d');point(rif,'entry','Северные ворота',35,3);
    rect(rif,29,25,11,3,'.');
    // Canal curves east and south around the round market, with wooden crossings.
    trace(rif,[[19,8],[27,8],[32,9],[35,12],[36,16],[36,19],[33,22],[29,24],[21,23],[16,23]],'W',1);
    trace(rif,[[22,10],[28,10],[31,11],[33,13],[34,16],[34,19],[31,21],[28,22],[23,21]],'k');
    rect(rif,32,8,7,2,'k');rect(rif,33,16,6,2,'k');rect(rif,30,21,6,2,'k');
    polygon(rif,[[27,13],[31,13],[34,15],[34,19],[31,21],[27,21],[25,18],[25,15]],'.');
    point(rif,'market','Круглый рынок',29,17);
    for(const [x,y] of [[27,15],[31,15],[27,19],[31,19]])rect(rif,x,y,1,1,'m');
    rect(rif,11,12,12,5,'k');rect(rif,17,5,7,3,'k');rect(rif,17,20,7,3,'k');
    rect(rif,12,16,1,5,'k');rect(rif,12,20,7,2,'k');
    rect(rif,5,12,9,6,'k');rect(rif,3,14,4,2,'k');rect(rif,10,20,6,6,'k');
    rect(rif,36,23,11,2,'.');rect(rif,38,25,2,4,'.');
    rect(rif,48,25,2,2,'g');point(rif,'talos','Святилище Талоса',48,25);
    rect(rif,25,7,3,3,'k');point(rif,'beggars','Район нищих · спуск к каналу',32,12);
    point(rif,'dock-gate','Ворота причалов',21,16);
    addBuildings(rif,[
        ['bee-barb','Таверна (Пчела и Жало)',27,11,5,3,'hall','tavern',[29,14]],
        ['pawned-prawn','Заложенная креветка',23,10,3,3,'wood','shop',[26,12]],
        ['meadery','Медоварня «Чёрный Вереск»',14,12,7,4,'red','warehouse',[21,14]],
        ['scorched-hammer','Обожжённый молот',22,17,3,3,'wood','smith',[25,18]],
        ['orphanage','Благородный сиротский приют',23,24,5,3,'red','palace',[28,26]],
        ['mara','Храм Мары',45,15,5,4,'stone','chapel',[44,17]],
        ['mistveil','Крепость Миствейл',30,29,9,4,'fort','palace',[34,28]],
        ['jail','Рифтен — Тюрьма',40,29,5,4,'stone',null,[42,28]],
        ['black-briar','Поместье «Чёрный Вереск»',38,20,6,3,'red','house',[40,19]],
        ['snow-shod','Поместье Снегоходов',40,9,6,3,'red','house',[39,10]],
        ['haelga','Ночлежка Хельги',28,4,6,3,'hall','tavern',[31,7]],
        ['aerin','Дом Эйрина',40,7,6,2,'wood','house',[39,7]],
        ['bolli','Дом Болли',40,4,6,3,'wood','house',[39,5]],
        ['hall-dead','Зал мёртвых',46,19,4,3,'stone','chapel',[45,20]],
        ['riftweald','Усадьба Рифтвельд',40,14,4,4,'wood','house',[39,16]],
        ['honeyside','Медовик',19,5,5,3,'wood','house',[24,6]],
        ['fishery-pier','Рыбный склад Рифтена',6,13,5,4,'wood',null,[11,15]],
        ['riften-warehouse','Склад Рифтена',10,23,5,3,'wood','warehouse',[12,22]]
    ]);
    // 10.6 — rechecked against the original atlas. The fishery is
    // supported by modest piers rather than one oversized square raft.
    for(const [x,y] of [[5,17],[12,12],[13,12],[12,13],[13,13],[13,17],[10,22],[11,22],[16,21],[16,22],[18,22],[19,22]]){
      if(rif.rows[y][x]==='k'&&!rif.points.some(p=>p.x===x&&p.y===y))rect(rif,x,y,1,1,'W');
    }
    // Narrow wraparound deck at Honeyside and the connected fishery rail.
    rect(rif,17,8,8,1,'k');rect(rif,50,17,1,4,'#');
    // Balimund's four outdoor stations are under the smith's overhang,
    // on the market-facing side of the Scorched Hammer, in its own courtyard.
    rif.featureProps=[];
    const rp=(type,x,y,w=1,h=1,char='Q')=>{rect(rif,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});rif.featureProps.push({type,x,y,w,h,char,cells});};
    rp('forge',26,17);rp('grindstone',26,16);rp('workbench',25,16);rp('tanning',25,19);
    point(rif,'forge-yard','Кузница Балимунда',26,18);
    rect(rif,25,15,2,1,'#');rect(rif,25,20,1,1,'#');
    // Source south gate lies west of Mistveil Keep. The Dead Gate on
    // its eastern side is only a visible boundary, not a new secret exit.
    rect(rif,27,27,3,3,'d');point(rif,'south-gate','Южные ворота',28,29);
    point(rif,'dead-gate','Мёртвые ворота (закрыты)',45,26);
    rif.art='img/scenes/riften-city-v3.webp';
    const canal=make('riften','riften-canal','Рифтен — нижние улицы','Нижний уровень канала · настилы',34,23,'wood','.', 'riften');
    canal.geometryRevision=2;border(canal,'#');
    trace(canal,[[7,2],[16,3],[21,6],[24,12],[22,16],[15,19],[6,19]],'W',2);
    trace(canal,[[8,5],[15,6],[18,8],[21,12],[19,15],[15,16],[8,16]],'k');
    rect(canal,4,4,21,1,'k');rect(canal,20,11,8,2,'k');rect(canal,15,17,9,2,'k');
    point(canal,'entry','Лестница наверх',4,3);point(canal,'ratway','Вход в Крысиную нору · вход в данж',8,12);point(canal,'flagon','Путь к Буйной фляге · вход в данж',28,19);
    building(canal,'elgrim','Эликсиры Элгрима',2,9,5,5,'wood','alchemy',[5,8]);
    building(canal,'marise','Дом Марисы Аравел',26,5,5,3,'wood','house',[27,8]);
    building(canal,'valindor','Дом Валиндора',27,10,4,3,'wood','house',[27,9]);
    rect(canal,10,16,5,4,'k');building(canal,'romlyn','Дом Ромлина Дрета',9,20,5,2,'wood','house',[11,19]);
    const shore=make('riften','riften-shore','Рифтен — порт и окрестности','Озеро Хонрик · причалы, фермы и конюшни',48,27,'dirt','g','riften');border(shore);
    rect(shore,1,1,15,25,'W');rect(shore,10,6,11,4,'k');rect(shore,12,15,12,3,'k');rect(shore,16,3,30,3,'d');rect(shore,19,5,3,20,'d');
    rect(shore,30,12,6,6,'f');rect(shore,38,21,7,4,'f');point(shore,'entry','Дорога к воротам',22,3);point(shore,'port','Рыночный порт',17,8);point(shore,'pier','Причал',17,16);
    addBuildings(shore,[
        ['stables','Рифтен — Конюшни',26,6,7,4,'wood','farm',[29,10]],
        ['fishery','Рыбный склад Рифтена',17,11,6,4,'wood','warehouse',[20,10]],
        ['merry-farm','Весёлая ферма',28,18,6,4,'wood','farm',[27,20]],
        ['sarethi-farm','Ферма Сарети',38,12,7,4,'wood','farm',[41,16]],
        ['snow-shod-farm','Ферма Снегоходов',37,6,7,4,'wood','farm',[40,10]]
    ]);
    point(rif,'canal-stairs','Лестница к нижним улицам',26,21);connect(rif,'down-canal','Спуститься к каналу',26,21,canal,'up-city','Подняться в город',4,3);
    connect(rif,'shore-gate','В порт и к фермам',35,3,shore,'city-gate','Войти в Рифтен',22,3);
    connect(rif,'dock-shore','К причалам озера Хонрик',21,16,shore,'dock-city','К городским воротам причалов',17,8);
    point(shore,'south-road','Южная дорога к Рифтену',20,24);
    connect(rif,'south-shore','Выйти через южные ворота',28,29,shore,'south-city','Войти через южные ворота',20,24);
    const fishInterior=scenes.find(s=>s.id==='riften-fishery');
    connect(rif,'door-fishery-pier','Войти: Рыбный склад Рифтена',11,15,fishInterior,'city-pier-exit','Выйти на городские причалы',Math.floor(fishInterior.w/2)-1,fishInterior.h-2);
    seal(rif);seal(canal);seal(shore);

    // 10.3: source Windhelm, the central inn between the gate and palace,
    // market and graveyard to the west, elevated Gray Quarter to the east.
    const wind=make('windhelm','windhelm-city','Виндхельм','Каменный и Серый кварталы · Дворец королей',50,36,'snow','c','windhelm');
    wind.geometryRevision=2;
    polygon(wind,[[3,8],[16,8],[17,1],[32,1],[33,11],[37,12],[46,12],[47,20],[45,24],[48,30],[44,34],[27,35],[5,34],[2,30],[2,11]],'n');
    cityWall(wind);
    rect(wind,23,34,4,2,'s');
    // Two paths around Candlehearth Hall converge at the north palace steps.
    route(wind,[[24,34],[21,32],[20,25],[22,20],[24,17],[24,8]],1.15,'.','n');
    route(wind,[[24,34],[29,32],[29,25],[27,20],[24,17]],1.15,'.','n');
    route(wind,[[20,25],[13,25],[7,26],[4,24]],1.25,'.','n');
    route(wind,[[20,20],[12,21],[8,19],[8,14],[12,11]],1.0,'.','n');
    route(wind,[[27,20],[31,19],[34,16],[42,16],[44,19],[42,23],[44,27],[45,30]],1.0,'.','n');
    rect(wind,23,15,3,2,'s');rect(wind,30,18,3,2,'s');
    point(wind,'entry','Главные ворота',24,34);
    point(wind,'stone-quarter','Каменный квартал',20,21);
    point(wind,'gray-quarter','Серый квартал',38,16);
    point(wind,'market','Рынок',8,27);
    point(wind,'homeless','Улицы города',30,30);
    rect(wind,6,26,1,1,'m');rect(wind,6,28,1,1,'m');rect(wind,8,29,1,1,'m');
    addBuildings(wind,[
        ['palace','Администрация (Королевский дворец)',20,1,9,13,'fort','palace',[24,14]],
        ['candlehearth','Таверна Очаг и свеча',22,24,7,6,'snow','tavern',[25,30]],
        ['smith','Дом Кузнеца',15,25,5,6,'snow','smith',[14,28]],
        ['white-phial','Белый флакон',4,22,6,3,'snow','alchemy',[7,25]],
        ['talos','Храм Талоса',17,17,5,4,'stone','chapel',[22,19]],
        ['hall-dead','Зал мертвых',10,17,6,4,'stone','chapel',[13,21]],
        ['cruel-sea','Дом клана Жестокое Море',10,9,6,4,'snow','house',[13,13]],
        ['shatter-shield','Дом клана Расколотый Щит',4,13,5,4,'snow','house',[9,15]],
        ['sadri','Подержанные товары Сандри',40,19,6,4,'snow','shop',[39,21]],
        ['gnisis','Клуб (Новый Гнисис)',40,13,6,4,'snow','tavern',[39,16]],
        ['hlaalu','Дом Белина Хлаалу',32,12,6,3,'snow','house',[35,15]],
        ['aretino','Дом Аретино',30,21,5,3,'snow','house',[35,23]],
        ['brunwulf','Дом Брунвульфа Зимний Простор',31,26,5,4,'snow','house',[30,29]],
        ['niranye','Дом Нирании',32,31,5,3,'snow','house',[31,32]],
        ['atheron','Дом Атерона',33,17,5,3,'snow','house',[36,16]],
        ['viola','Дом Виолы Джордано',11,14,7,3,'snow','house',[18,16]],
        ['hjerim','Хьерим (снаружи)',4,8,5,4,'snow',null,[9,10]],
        ['calixto','Дом диковинок Каликсто (снаружи)',39,28,6,4,'snow',null,[38,30]]
    ]);
    // Oengul works outside by the market, all five source stations.
    wind.featureProps=[];
    const wp=(type,x,y,w=1,h=1,char='Q')=>{rect(wind,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});wind.featureProps.push({type,x,y,w,h,char,cells});};
    wp('forge',12,27);wp('smelter',10,28);wp('grindstone',13,26);wp('tanning',12,30,2,1);wp('workbench',13,29);
    wp('chopping-block',19,32);
    point(wind,'forge-yard','Кузница Онгула',13,28);
    point(wind,'graveyard','Кладбище',7,20);
    for(const [x,y] of [[5,18],[7,18],[5,20],[8,20],[9,21]])if(['n','.'].includes(wind.rows[y][x]))wp('grave-marker',x,y,1,1,'v');
    // Ancient paved courtyards, with irregular snow on their edges.
    for(const [x,y,w,h] of [[4,24,11,7],[18,14,13,9],[30,15,9,10],[21,30,8,4]])
      for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)
        if(wind.rows[yy][xx]==='n'&&((xx*5+yy*3)%11!==0))rect(wind,xx,yy,1,1,'.');
    wp('brazier',23,31);wp('brazier',27,31);wp('brazier',21,15);wp('brazier',28,15);
    wind.art='img/scenes/windhelm-city-v3.webp';
    const windPort=make('windhelm','windhelm-docks','Виндхельм — порт и пригород','Восточные причалы · мост, конюшни и фермы',50,28,'snow','n','windhelm');border(windPort);
    rect(windPort,27,1,22,15,'W');rect(windPort,24,5,22,3,'k');rect(windPort,24,12,23,4,'k');rect(windPort,22,3,3,23,'.');rect(windPort,2,20,44,3,'d');
    point(windPort,'entry','Дорога к городскому мосту',23,20);point(windPort,'boatman','Лодочник',44,13);point(windPort,'docks','Причалы',27,13);
    addBuildings(windPort,[
        ['argonian','Аргонианский блок',26,17,8,4,'snow','warehouse',[30,21]],
        ['company','Восточная имперская компания',24,7,6,4,'stone','warehouse',[27,11]],
        ['shatter-office','Контора клана Расколотый щит',17,7,5,4,'snow','warehouse',[21,11]],
        ['north-wind','Северный ветер',34,5,7,3,'ship','ship',[33,6]],
        ['north-maiden','Северная дева',35,12,7,3,'ship','ship',[34,13]],
        ['stables','Конюшни',6,17,7,4,'wood','farm',[10,21]],
        ['brandy-farm','Ферма Кружка Бренди',3,5,6,4,'wood','farm',[5,9]],
        ['hlaalu-farm','Ферма Хлаалу',10,5,6,4,'wood','farm',[13,9]],
        ['holly-farm','Ферма Остролист',9,24,7,3,'wood','farm',[12,23]]
    ]);
    point(wind,'dock-gate','Путь к причалам',45,30);connect(wind,'docks-exit','В порт и пригород',45,30,windPort,'city-bridge','Подняться в Виндхельм',23,20);
    seal(wind);seal(windPort);

    // 10.4: original Markarth's east gate, central high temple,
    // northern terrace houses, river at the lower smithy and smelter.
    const mar=make('markarth','markarth-city','Маркарт','Каменный город · террасы, водопад и древняя крепость',56,42,'stone','c','markarth');
    mar.geometryRevision=2;
    polygon(mar,[[2,22],[7,15],[11,8],[17,5],[24,4],[32,1],[42,1],[47,7],[49,8],[55,8],[55,27],[49,36],[44,40],[24,41],[15,39],[6,33],[2,31]],'.');
    cityWall(mar);
    rect(mar,52,10,4,3,'.');
    // Channel curls down from the north terrace past the market; widening
    // to the waterfall and Riverside basin, not a straight rectangular moat.
    route(mar,[[14,9],[18,10],[24,11],[29,10],[35,12],[39,15],[42,18],[42,25],[44,28],[46,34],[45,39]],1.15,'W','.');
    route(mar,[[4,25],[11,24],[16,25],[22,27],[27,29],[33,28],[38,27],[42,25]],1.2,'W','.');
    polygon(mar,[[19,26],[24,27],[28,29],[30,31],[26,33],[22,31]],'W');
    polygon(mar,[[40,23],[44,23],[47,28],[46,31],[41,29],[39,26]],'W');
    // Three genuine stone crossings and separate stair flights.
    rect(mar,37,14,4,2,'k');rect(mar,40,20,5,1,'k');rect(mar,29,27,2,4,'k');rect(mar,11,23,2,3,'k');
    rect(mar,16,12,2,3,'s');rect(mar,24,17,2,3,'s');rect(mar,10,20,2,3,'s');rect(mar,22,22,2,2,'s');rect(mar,34,32,2,3,'s');rect(mar,13,31,2,3,'s');
    point(mar,'entry','Двемерские ворота',53,11);point(mar,'market','Рынок',48,12);point(mar,'highside','Верхние террасы',28,8);point(mar,'waterfall','Каменный водопад',38,25);
    rect(mar,46,12,1,1,'m');rect(mar,49,10,1,1,'m');
    addBuildings(mar,[
        ['understone','Администрация · Подкаменная крепость',3,20,6,6,'dwemer','palace',[9,22]],
        ['silver-blood','Таверна «Серебряная Кровь»',43,15,7,5,'dwemer','tavern',[46,14]],
        ['arneleif','Торговая компания «Арнлейф и сыновья»',39,7,6,4,'dwemer','shop',[44,11]],
        ['witch-cure','Ведьмина настойка',17,34,6,4,'dwemer','alchemy',[20,33]],
        ['smith','Кузница Маркарта',17,29,5,4,'dwemer','smith',[16,31]],
        ['warrens','Муравейник',32,22,6,4,'stone','warehouse',[35,26]],
        ['cidna','Шахта Сидна · вход в данж',31,37,6,3,'stone',null,[33,36]],
        ['treasury','Сокровищница',14,6,6,3,'dwemer','house',[20,8]],
        ['dibella','Храм Дибеллы',18,15,6,6,'dwemer','chapel',[21,21]],
        ['hall-dead','Зал мёртвых',7,28,5,4,'stone','chapel',[12,29]],
        ['endon','Дом Эндона',22,4,6,4,'dwemer','house',[25,8]],
        ['ogmund','Дом Огмунда',31,6,5,3,'dwemer','house',[33,9]],
        ['smelter-home','Дом смотрителя плавильни',47,32,5,4,'stone','house',[47,31]],
        ['nepos','Дом Непуса',28,2,5,3,'dwemer','house',[31,5]],
        ['pavon','Дом Павона',46,21,5,4,'dwemer','house',[46,25]],
        ['vlindrel','Влиндрел-холл (снаружи)',36,2,6,4,'dwemer',null,[38,6]],
        ['abandoned','Заброшенный дом (снаружи)',24,12,5,4,'dwemer',null,[26,16]],
        ['talos-shrine','Святилище Талоса (снаружи)',27,17,6,4,'dwemer',null,[30,21]],
        ['guard-tower','Караульная башня (снаружи)',37,18,3,4,'dwemer',null,[36,20]],
        ['riverside','Прибрежные дома (снаружи)',38,33,5,4,'dwemer',null,[40,32]]
    ]);
    // Ghorza's open-air forge/woodworking balcony overlooks Riverside.
    mar.featureProps=[];
    const mrp=(type,x,y,w=1,h=1,char='Q')=>{rect(mar,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});mar.featureProps.push({type,x,y,w,h,char,cells});};
    mrp('forge',16,29);mrp('grindstone',15,30);mrp('workbench',15,32);mrp('tanning',17,33);mrp('smelter',48,29);mrp('chopping-block',23,33);
    point(mar,'forge-yard','Кузница Горзы',16,30);point(mar,'smelter','Плавильня',47,29);
    for(const [x,y] of [[11,18],[22,22],[31,22],[37,13],[45,13],[49,26]])if(mar.rows[y][x]==='.')mrp('brazier',x,y);
    // Retaining walls distinguish the genuine upper terraces from the
    // river-level lanes. Continuous gaps are deliberate stair landings.
    for(const [x,y,w,h] of [[11,12,4,1],[19,12,4,1],[30,12,3,1],[14,15,1,6],[15,21,3,1],[26,22,6,1],[33,13,3,1],[8,17,3,1],[35,35,3,1],[52,14,1,4]]){
      for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)
        if(mar.rows[yy][xx]==='.'&&!mar.points.some(p=>p.x===xx&&p.y===yy))rect(mar,xx,yy,1,1,'#');
    }
    mar.art='img/scenes/markarth-city-v3.webp';
    const marOut=make('markarth','markarth-approach','Маркарт — подступы','Дорога, конюшни и ферма Салвиев',34,20,'dirt','g','markarth');border(marOut);
    rect(marOut,2,8,30,4,'d');rect(marOut,17,3,3,16,'d');rect(marOut,23,14,8,4,'f');rect(marOut,1,1,5,6,'c');rect(marOut,28,1,5,5,'c');
    point(marOut,'entry','Дорога к воротам',17,9);point(marOut,'carriage','Стоянка повозок',10,10);
    building(marOut,'stables','Конюшни Маркарта',7,12,7,4,'wood','farm',[10,11]);
    building(marOut,'salvius','Ферма Салвиев',24,5,6,4,'wood','farm',[27,9]);
    connect(mar,'east-gate','К конюшням и ферме',54,11,marOut,'city-gate','Войти в Маркарт',17,9);
    seal(mar);seal(marOut);

    // 10.1 — source Morthal: the northern sawmill and Jorgen's house
    // are on the opposite bank, over a single principal bridge. The
    // eastern dock winds around the inner marsh to Falion and Alva.
    const mor=make('morthal','morthal-city','Морфал','Болотистые берега Хьялмарка · мост и лесопилка',40,34,'dirt','g','morthal');border(mor);
    mor.geometryRevision=2;
    polygon(mor,[[1,8],[6,7],[12,7],[17,8],[22,7],[29,7],[34,8],[38,7],[39,15],[35,17],[34,22],[30,25],[27,27],[24,26],[22,23],[21,20],[21,17],[17,15],[12,16],[7,15],[1,14]],'W');
    polygon(mor,[[1,16],[3,15],[5,18],[4,21],[2,22],[1,21]],'W');
    polygon(mor,[[36,25],[38,24],[39,27],[37,32],[35,32],[36,29]],'W');
    route(mor,[[16,32],[18,26],[18,23],[17,20],[16,16],[16,8],[18,4],[18,2]],1.15,'d','g');
    // Keep an actual continuous timber bridge across the water.
    rect(mor,15,7,3,10,'k');
    route(mor,[[18,17],[20,19],[20,22],[22,26],[29,26],[32,24],[34,21],[34,17]],.95,'k','gW');
    route(mor,[[18,4],[23,4],[27,7]],1.0,'d','g');
    point(mor,'entry','Южная дорога',16,32);
    point(mor,'marsh','Болотистый берег',35,6);
    // Source buildings in their actual relative locations.
    addBuildings(mor,[
        ['highmoon','Зал высокой Луны',10,27,9,5,'hall','palace',[19,29]],
        ['moorside','Таверна «Верески»',6,18,8,4,'wood','tavern',[14,20]],
        ['thaumaturgist','Хижина Тауматурга',21,22,5,4,'wood','alchemy',[20,24]],
        ['falion','Дом Фалиона',33,15,5,4,'wood','house',[32,18]],
        ['alva','Дом Алвы',32,25,5,4,'wood','house',[31,26]],
        ['jorgen-lami','Дом Йоргена и Лами',10,2,5,4,'wood','house',[15,4]],
        ['thonnir','Дом Тоннира',19,14,6,4,'wood','house',[20,18]],
        ['mill','Лесопилка Маршдип',24,2,8,4,'wood',null,[25,6]],
        ['guardhouse','Караульная (снаружи)',25,28,6,4,'wood',null,[28,27]]
    ]);
    rect(mor,6,24,5,3,'q');point(mor,'burned-house','Сгоревший дом',11,24);
    point(mor,'cemetery','Кладбище',4,28);point(mor,'dockside','Причальные настилы',30,26);
    mor.featureProps=[];
    const mp=(type,x,y,w=1,h=1,char='Q')=>{rect(mor,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});mor.featureProps.push({type,x,y,w,h,char,cells});};
    // Source working stations at mill and guardhouse. No automatic lumber
    // purchase, quest or jail access is inferred.
    mp('grindstone',22,4);mp('tanning',23,6);mp('chopping-block',23,2);
    mp('tanning',29,32);
    for(const [x,y] of [[3,26],[5,27],[3,29],[5,30],[3,31]])if(mor.rows[y][x]==='g')mp('grave-marker',x,y,1,1,'v');
    for(const [x,y] of [[4,3],[6,6],[9,4],[33,2],[36,4],[37,6],[4,17],[6,23],[2,25],[8,29],[37,30],[34,32],[31,24],[7,32]])if(mor.rows[y][x]==='g')rect(mor,x,y,1,1,'p');
    rect(mor,32,19,2,1,'k');
    for(const [x,y] of [[38,28],[38,29],[38,30],[37,31],[38,31],[35,32],[36,32],[37,32],[38,32]])rect(mor,x,y,1,1,'W');
    rect(mor,24,6,8,1,'k');
    mor.art='img/scenes/morthal-city-v3.webp';seal(mor);

    // 10.2 — Dawnstar's curved western inlet, the Sea Squall on the
    // short west-bank pier, two mines at opposing ends, eastern homes.
    const dawn=make('dawnstar','dawnstar-city','Данстар','Белый берег · гавань, снег и шахты',48,38,'snow','n','dawnstar');border(dawn);
    dawn.geometryRevision=2;
    polygon(dawn,[[0,0],[20,0],[21,3],[22,7],[24,11],[24,15],[22,18],[18,20],[13,19],[8,17],[5,12],[2,9],[0,9]],'W');
    polygon(dawn,[[35,0],[47,0],[47,16],[44,16],[43,14],[42,12],[39,9],[40,7],[37,6],[35,3]],'c');
    polygon(dawn,[[1,31],[4,32],[8,37],[0,37]],'c');
    polygon(dawn,[[46,24],[47,25],[47,37],[38,37],[41,34],[43,31]],'c');
    // Main through road south of the inlet, branching north along the east shore.
    route(dawn,[[2,27],[8,27],[14,28],[20,28],[25,28],[31,27],[37,25],[43,24],[46,22]],1.25,'d','n');
    route(dawn,[[27,27],[26,22],[27,18],[27,13],[25,9],[24,4]],1.0,'d','n');
    route(dawn,[[8,27],[8,20],[8,16]],.95,'d','n');
    polygon(dawn,[[1,9],[5,9],[7,11],[7,15],[9,17],[5,18],[1,17]],'n');
    // West pier reaches into the bay; ship itself is still blocked water.
    rect(dawn,6,14,8,2,'k');rect(dawn,8,16,5,1,'k');rect(dawn,12,12,2,2,'k');
    point(dawn,'entry','Западная дорога',2,27);point(dawn,'harbor','Гавань',8,16);point(dawn,'boatman','Лодочник',11,15);
    addBuildings(dawn,[
        ['white-hall','Белый зал',31,30,10,6,'snow','palace',[34,29]],
        ['windpeak','Таверна «Пик ветров»',12,30,9,5,'snow','tavern',[17,29]],
        ['mortar','Ступка и пестик',30,13,6,4,'snow','alchemy',[29,15]],
        ['fruki','Дом Фруки',2,11,5,4,'snow','house',[7,15]],
        ['rustleif','Дом Рустлейфа',12,22,8,4,'snow','smith',[16,26]],
        ['leigelf','Дом Лейгельфа',22,22,5,4,'snow','house',[24,26]],
        ['irgnir','Дом Иргнир',39,18,5,4,'snow','house',[41,22]],
        ['silus','Дом Сила Весула',24,3,6,4,'snow','house',[24,7]],
        ['beitild','Дом Бейтильд',30,8,5,4,'snow','house',[29,10]],
        ['brina','Дом Брины',29,20,6,4,'snow','house',[29,24]],
        ['quicksilver','Ртутная шахта · вход в данж',1,18,5,4,'stone',null,[6,20]],
        ['iron-breaker','Железорудная шахта · вход в данж',43,25,4,4,'stone',null,[42,26]],
        ['barracks','Казармы Данстара (снаружи)',23,31,6,4,'snow',null,[26,30]]
    ]);
    point(dawn,'smithy','Кузница Рустлейфа',21,24);
    dawn.featureProps=[];
    const dp=(type,x,y,w=1,h=1)=>{rect(dawn,x,y,w,h,'Q');const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});dawn.featureProps.push({type,x,y,w,h,char:'Q',cells});};
    dp('forge',20,22);dp('tanning',20,25);dp('grindstone',10,32);
    dp('smelter',7,20);dp('smelter',42,27);dp('chopping-block',10,33);
    // Snowy rock and pine clusters are anchored to their actual cells.
    for(const [x,y] of [[4,7],[4,10],[2,16],[4,24],[8,23],[9,21],[25,1],[28,1],[32,3],[36,11],[39,13],[44,16],[46,19],[39,28],[10,36],[21,36],[43,34]])if(dawn.rows[y][x]==='n')rect(dawn,x,y,1,1,'p');
    // Physical ship footprint and four roster actors stay separate.
    for(const [x,y] of [[46,1],[46,2],[46,3],[46,4],[5,10]])rect(dawn,x,y,1,1,'c');
    dawn.art='img/scenes/dawnstar-city-v3.webp';seal(dawn);

    // 10.0: Winterhold town and the actual circular College promontory.
    // The local atlas has Birna and Kraldar on the western side, the inn
    // east of the road, the Jarl's longhouse at the southern end.
    const win=make('winterhold','winterhold-city','Винтерхолд','Северный город · руины Великого обвала и мост',36,29,'snow','c','winterhold');
    win.geometryRevision=2;
    polygon(win,[[5,12],[9,9],[13,8],[15,9],[18,10],[23,8],[28,10],[31,14],[32,20],[30,25],[27,28],[11,28],[7,24],[6,19]],'n');
    // Three narrow flights separated by circular watch platforms,
    // instead of the former giant rectangular stair.
    rect(win,16,1,3,3,'s');rect(win,16,6,3,3,'s');rect(win,16,11,3,2,'s');
    for(const cy of [4.5,9.5])for(let y=1;y<13;y++)for(let x=14;x<21;x++)
      if(Math.hypot(x-17,y-cy)<=2.15&&win.rows[y][x]!=='s')rect(win,x,y,1,1,'.');
    rect(win,16,27,4,2,'n');
    route(win,[[17,27],[19,24],[19,21],[18,16],[18,12]],1.15,'d','n');
    point(win,'entry','Южная дорога',17,27);point(win,'bridge','Мост к Коллегии',17,2);
    // Four ruin footprints on the edge left by the Great Collapse, not
    // intact dwellings or new loot.
    rect(win,22,10,5,3,'q');rect(win,26,13,4,3,'q');rect(win,22,15,3,3,'q');rect(win,28,18,3,2,'q');
    point(win,'ruins-east','Руины после обвала',27,17);point(win,'ruins-west','Разрушенные дома',21,12);
    addBuildings(win,[
        ['longhouse','Длинный дом ярла',9,22,7,5,'snow','palace',[16,24]],
        ['birna','Товары Бирны',9,16,6,4,'snow','shop',[15,18]],
        ['kraldar','Дом Кралдара',10,11,5,4,'snow','house',[15,14]],
        ['frozen-hearth','Таверна «Замёрзший очаг»',22,21,7,4,'snow','tavern',[21,23]]
    ]);
    for(const [x,y] of [[27,10],[27,11],[28,11],[27,12],[28,12],[29,12]])rect(win,x,y,1,1,'c');
    const oceanOutside=(s,allow)=>{const copy=s.rows.map(row=>row.slice());for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++)if(copy[y][x]==='c'&&allow(x,y)){
        let near=false;for(let dy=-2;dy<=2&&!near;dy++)for(let dx=-2;dx<=2;dx++){const c=copy[y+dy]?.[x+dx];if(c&&c!=='c'){near=true;break;}}if(!near)rect(s,x,y,1,1,'W');
    }};
    oceanOutside(win,(x,y)=>y<10||x>30);
    win.art='img/scenes/winterhold-city-v3.webp';
    const college=make('winterhold','winterhold-college','Коллегия Винтерхолда','Круглый двор магов над Морем Призраков',32,27,'stone','c','winterhold');
    college.geometryRevision=2;
    // The sheer promontory is curved, with projecting student/senior towers
    // and a continuous outer ring; actual transport portal remains at bridge.
    polygon(college,[[6,7],[9,4],[14,2],[20,1],[25,3],[29,7],[30,12],[29,19],[26,23],[21,24],[16,23],[10,23],[6,19],[3,15],[3,10]],'.');
    cityWall(college);
    rect(college,14,22,4,5,'s');rect(college,14,20,4,2,'.');
    point(college,'entry','Мост в город',15,25);point(college,'court','Двор Коллегии',16,14);point(college,'midden','Вход в Мидден · вход в данж',20,21);
    addBuildings(college,[
        ['elements','Зал стихий',17,3,10,6,'blue','palace',[21,9]],
        ['attainment','Зал достижений',4,10,7,7,'fort','palace',[11,13]],
        ['countenance','Зал поддержки',22,16,7,6,'fort','palace',[21,18]],
        ['archmage','Покои архимага и Арканеум',23,9,5,4,'blue','palace',[22,11]]
    ]);
    college.featureProps=[];
    const cp=(type,x,y,w=1,h=1)=>{rect(college,x,y,w,h,'Q');const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});college.featureProps.push({type,x,y,w,h,char:'Q',cells});};
    cp('statue',15,10,2,2);cp('winterhold-focus',15,15,3,3);
    for(const [x,y] of [[17,2],[18,2],[19,2],[20,2],[27,7],[27,8]])rect(college,x,y,1,1,'#');
    oceanOutside(college,()=>true);
    college.art='img/scenes/winterhold-college-v3.webp';
    connect(win,'college-bridge','Перейти мост к Коллегии',17,2,college,'town-bridge','Вернуться в Винтерхолд',15,25);
    seal(win);seal(college);

    // Remaining settlements from the project's named settlement catalogue.
    // Hand-authored placement and terrain per settlement. Distant outposts
    // are not treated as walkable neighbours of the capital.
    function settlement(id,name,hold,theme,w,h,layout,setup){
        const surface=['snow','winterhold','ice'].includes(theme)?'snow':'dirt',base=surface==='snow'?'n':'g';
        const s=make(id,id+'-city',name,'Поселение · '+hold,w,h,surface,base,theme);
        border(s);const entry={x:2,y:h-5};
        point(s,'entry','Дорога в поселение',entry.x,entry.y);
        setup(s);
        for(const [bid,label,x,y,bw,bh,roof,kind,door,stableSceneId] of layout)building(s,bid,label,x,y,bw,bh,roof,kind,door,stableSceneId);
        cities.push({id,name,hold,root:s.id});
        s.art='img/scenes/'+s.id+'-v2.webp';seal(s);return s;
    }
    const riverRoad=(s)=>{route(s,[[2,s.h-5],[9,s.h-9],[17,s.h-11],[s.w-3,8]],1.5,'d');};
    const edgeForest=(s)=>{for(let y=2;y<s.h-2;y++)for(let x=2;x<s.w-2;x++)if(s.rows[y][x]==='g'&&(x<5||x>s.w-6||y<5||y>s.h-6)&&((Math.imul(x*374761393^y*668265263,1274126177)>>>0)%11<3))s.rows[y][x]='p';};
    // 10.8 — Riverwood's real diagonal road and a mill on its river island.
    const riverwood=settlement('riverwood','Ривервуд','Вайтран','falkreath',48,36,[
      ['sleeping-giant','Таверна «Спящий великан»',33,8,8,5,'hall','tavern',[34,13]],
      ['riverwood-trader','Ривервудский торговец',23,20,6,4,'wood','shop',[25,19]],
      ['alvor','Кузница Алвора',17,12,5,4,'wood','smith',[20,16]],
      ['sawmill','Лесопилка',7,7,8,4,'wood','warehouse',[14,11]],
      ['gerdur','Дом Гердур',32,25,7,5,'wood','house',[35,24]],
      ['faendal','Дом Фендала',21,30,6,4,'wood','house',[24,29]],
      ['sven','Дом Свена и Хильде',14,23,6,4,'wood','house',[17,22]]
    ],s=>{
      s.geometryRevision=2;
      const e=s.points.find(p=>p.id==='entry');Object.assign(e,{name:'Юго-западная дорога',x:3,y:29,labelX:3,labelY:28.6});
      // White River curves southwest, separating the mill island from
      // the village. The second branch wraps the western timber island.
      route(s,[[27,0],[25,4],[22,8],[18,10],[16,13],[15,17],[12,21],[8,23],[0,24]],1.65,'W');
      route(s,[[1,0],[4,3],[5,6],[4,10],[3,15],[5,19],[8,23]],1.05,'W');
      polygon(s,[[0,0],[12,0],[10,3],[4,4],[0,3]],'W');
      // Crossings are short separate structures, not a floating platform.
      rect(s,15,11,5,1,'k');rect(s,7,21,8,2,'k');
      route(s,[[3,29],[9,25],[14,21],[20,18],[26,15],[32,11],[39,6],[44,3]],1.45,'d','g');
      route(s,[[26,16],[29,20],[33,23],[38,25],[43,28]],1.25,'d','g');
      route(s,[[17,22],[21,27],[24,29]],.95,'d','g');
      route(s,[[14,11],[12,12],[10,13],[8,17],[9,21]],.9,'d','g');
      route(s,[[20,18],[20,16],[21,13]],.8,'d','g');
      // Wooden gates at both ends, with the road freely passable.
      rect(s,3,26,2,1,'#');rect(s,5,30,2,1,'#');rect(s,42,5,1,3,'#');
      rect(s,45,2,1,3,'#');
      point(s,'bridge','Мост через Белую реку',17,11);point(s,'north-road','Северо-восточная дорога',44,3);
      point(s,'mill-yard','Двор лесопилки',13,12);point(s,'guard-camp','Стоянка стражи',5,31);
      // Source outdoor forge and both grindstones/tanning racks/workbench
      // remain distinct. The stable outside:forge target is retained.
      rect(s,22,14,1,1,'F');point(s,'forge','Кузница Алвора',22,15);
      point(s,'forge-yard','Кузнечный двор Алвора',23,15);
      s.featureProps=[];
      const vp=(type,x,y,w=1,h=1,char='Q')=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells});};
      vp('grindstone',23,14);vp('grindstone',24,13);vp('workbench',25,12);vp('tanning',24,14);vp('tanning',23,13);
      vp('chopping-block',12,13);vp('crates',10,12,2,1);vp('campfire',4,31,1,1,'Q');
      // Natural forest edge and stone outcroppings, all outside authored routes.
      for(const [x,y] of [[13,3],[16,4],[29,3],[34,2],[42,10],[44,13],[45,19],[44,24],[41,29],[38,32],[32,33],[16,30],[11,29],[7,32],[3,33],[3,17],[6,14],[7,4]])if(s.rows[y]?.[x]==='g')rect(s,x,y,1,1,'p');
      // Source wooded valley: larger irregular conifers on the outer
      // margins and small clusters beside clearings, never on a road,
      // door footprint or one of the source river crossings.
      for(const [x,y] of [[11,2],[16,5],[29,2],[37,2],[42,8],[44,15],[42,20],[45,24],[41,30],[36,32],[29,32],[28,28],[11,29],[8,32],[5,30],[6,14],[9,16],[13,16]]){
        if([0,1].every(dy=>[0,1].every(dx=>s.rows[y+dy]?.[x+dx]==='g')))vp('pine',x,y,2,2,'p');
      }
      // Beyond the western branch is a steep bank, outside the village.
      for(let y=1;y<=22;y++){const first=s.rows[y].indexOf('W');for(let x=1;x<first;x++)if(['g','p','d'].includes(s.rows[y][x]))rect(s,x,y,1,1,'c');}
      polygon(s,[[0,30],[2,31],[3,35],[0,35]],'c');
      polygon(s,[[45,31],[47,28],[48,36],[42,36]],'c');
    });
    riverwood.art='img/scenes/riverwood-city-v3.webp';
    // 10.11 — Rorikstead: northwest manor, inn between it and
    // Cowflop, Lemkil's farm opposite the road; fields on both sides.
    const rorikstead=settlement('rorikstead','Рорикстед','Вайтран','whiterun',44,33,[
      ['frostfruit','Таверна Мороженый фрукт',20,8,8,5,'hall','tavern',[23,13]],
      ['cowflop','Ферма Коровья лепешка',32,15,6,4,'wood','farm',[34,19]],
      ['rorik','Поместье Рорика',8,3,9,4,'hall','house',[12,7]],
      ['rorik-wing','Крыло поместья Рорика',14,7,3,3,'wood',null,[17,9]],
      ['lemkil','Дом Лемкила',17,22,6,4,'wood','house',[20,21]]
    ],s=>{
      s.geometryRevision=2;
      Object.assign(s.points[0],{name:'Дорога к Вайтрану',x:40,y:28,labelX:40,labelY:27.6});
      polygon(s,[[0,0],[7,0],[8,3],[6,7],[0,9]],'c');
      polygon(s,[[0,19],[5,18],[8,21],[7,25],[10,33],[0,33]],'c');
      polygon(s,[[20,0],[31,0],[30,4],[25,3],[22,5]],'c');
      polygon(s,[[38,0],[44,0],[44,13],[41,11],[39,7]],'c');
      route(s,[[3,10],[9,10],[17,12],[23,16],[31,21],[40,28]],1.3,'d','g');
      route(s,[[12,7],[12,10]],.7,'d','g');route(s,[[23,13],[23,16]],.7,'d','g');
      route(s,[[34,19],[32,22]],.8,'d','g');route(s,[[20,21],[21,15]],.8,'d','g');
      rect(s,33,8,7,5,'f');rect(s,25,24,7,6,'f');rect(s,9,23,6,6,'f');
      point(s,'fields','Поля Рорикстеда',24,19);point(s,'cowflop-fields','Поля фермы Коровья лепёшка',34,13);point(s,'lemkil-fields','Поля Лемкила',15,24);point(s,'west-road','Дорога в Предел',3,10);
      s.featureProps=[];const rp=(type,x,y,w=1,h=1,char='Q')=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells});};
      rp('tanning',30,17);rp('hay',39,15,2,1);rp('cart',29,19,2,1);rp('hay',14,27);rp('crates',25,14);rp('barrel',26,14);rp('well',25,19,1,1,'R');
      for(const [x,y] of [[5,13],[8,17],[12,16],[15,19],[24,4],[29,5],[42,16],[40,20],[35,28],[23,30],[10,30]])if(s.rows[y]?.[x]==='g')rp('shrub',x,y,1,1,'p');
      for(const [x,y] of [[3,14],[6,17],[18,3],[32,3],[40,12],[38,30],[11,19],[21,28]])if([0,1].every(dy=>[0,1].every(dx=>s.rows[y+dy]?.[x+dx]==='g')))rp('pine',x,y,2,2,'p');
    });
    rorikstead.art='img/scenes/rorikstead-city-v3.webp';
    // 10.10 — source Ivarstead: west bank of Lake Geir, the mill and
    // farm opposite in the north, the inn opposite Klimmek in the south,
    // Narfi across the river and Shroud Hearth Barrow on the eastern hill.
    const ivarstead=settlement('ivarstead','Айварстед','Рифт','riften',48,38,[
      ['vilemyr','Таверна «Вайлмир»',17,26,8,6,'hall','tavern',[25,29]],
      ['mill','Лесопилка Тембы Широкой Руки',15,10,6,7,'wood','warehouse',[21,14]],
      ['fellstar','Ферма «Звездопад»',26,10,6,5,'wood','farm',[25,12]],
      ['narfi','Разрушенный дом Нарфи',3,17,5,4,'wood','house',[8,19]],
      ['klimmek','Дом Климмека',31,23,6,6,'wood','house',[30,26]],
      ['shroud-hearth','Курган Погребальный Огонь · вход в данж',37,11,7,7,'stone',null,[36,14]]
    ],s=>{
      s.geometryRevision=2;
      const e=s.points.find(p=>p.id==='entry');Object.assign(e,{name:'Юго-восточная дорога',x:44,y:35,labelX:44,labelY:34.6});
      // River runs along the west side, Narfi on the opposite bank.
      route(s,[[12,0],[11,4],[12,8],[12,13],[11,17],[12,22],[13,28],[15,34],[16,38]],1.65,'W');
      rect(s,14,12,1,3,'W'); // actual wheel-side millrace meets the river
      polygon(s,[[34,30],[39,29],[44,28],[48,25],[48,38],[27,38],[28,35]],'W');
      polygon(s,[[0,0],[7,0],[9,3],[6,4],[2,5],[0,7]],'c');
      polygon(s,[[0,7],[3,7],[2,12],[0,16]],'c');
      polygon(s,[[0,27],[3,26],[4,32],[9,38],[0,38]],'c');
      polygon(s,[[34,0],[48,0],[48,7],[44,8],[40,5],[36,4]],'c');
      route(s,[[44,35],[39,34],[32,31],[28,26],[25,19],[24,12],[23,4],[23,2]],1.35,'d','g');
      route(s,[[23,6],[17,5],[8,5],[5,4]],.9,'d','g');
      route(s,[[5,5],[6,11],[7,17],[8,19]],.9,'d','g');
      route(s,[[25,19],[29,17],[32,15],[36,14]],.9,'d','g');
      route(s,[[28,26],[30,26]],.9,'d','g');
      // Both are stone road crossings. Northwest leads to the Seven
      // Thousand Steps; the southeast road crosses the lake's inlet.
      rect(s,9,4,6,3,'s');rect(s,36,32,8,3,'s');
      polygon(s,[[42,35],[48,34],[48,38],[42,38]],'g');
      rect(s,42,35,6,2,'d');rect(s,32,31,5,2,'d');
      point(s,'path-high','Путь к Высокому Хротгару · 7000 ступеней',5,5);
      point(s,'high-bridge','Мост к 7000 ступеням',13,5);
      point(s,'lake-bridge','Юго-восточный мост',40,33);
      point(s,'mill-yard','Двор лесопилки',20,18);
      point(s,'farm','Поля фермы Звездопад',28,8);
      point(s,'lake','Берег озера Гейр',33,29);
      rect(s,27,4,7,5,'f');
      s.featureProps=[];
      const ip=(type,x,y,w=1,h=1,char='Q',opts={})=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells,...opts});};
      // The atlas confirms one outdoor tanning rack; its exact point
      // is represented near the logging yard. No added grain milling
      // profession: millstone and chopping block are scenic.
      ip('tanning',20,17);ip('chopping-block',18,18);ip('grain-mill',25,8,2,2);
      ip('barrel',15,18);ip('crates',19,19);
      ip('well',26,24,1,1,'R');
      for(const [x,y] of [[4,7],[7,10],[3,14],[6,23],[9,25],[16,7],[19,4],[29,3],[35,7],[45,9],[45,18],[42,22],[38,27],[17,34],[21,35],[28,33]])if(s.rows[y]?.[x]==='g')rect(s,x,y,1,1,'p');
      for(const [x,y] of [[3,9],[4,24],[16,3],[34,7],[44,15],[41,22],[17,33],[8,28],[30,20]])if([0,1].every(dy=>[0,1].every(dx=>s.rows[y+dy]?.[x+dx]==='g')))ip('birch-red',x,y,2,2,'p');
    });
    ivarstead.art='img/scenes/ivarstead-city-v3.webp';
    // 10.11 — Shor's Stone: the Redbelly mine west of Filnjar,
    // three homes along the road and the mining camp beneath rocky hills.
    const shorsStone=settlement('shors-stone','Камень Шора','Рифт','riften',40,33,[
      ['filnjar','Дом Филньяра',15,21,6,4,'wood','smith',[21,23]],
      ['odfel','Дом Одфела',19,13,5,4,'wood','house',[24,15]],
      ['sylgja','Дом Сульги',25,5,5,4,'wood','house',[30,7]],
      ['redbelly','Красная шахта · вход в данж',5,18,5,5,'stone',null,[10,20]]
    ],s=>{
      s.geometryRevision=2;
      Object.assign(s.points[0],{name:'Южная дорога к Рифтену',x:28,y:29,labelX:28,labelY:28.6});
      polygon(s,[[0,0],[17,0],[18,6],[12,8],[9,13],[8,18],[5,23],[0,23]],'c');
      polygon(s,[[0,24],[7,23],[8,27],[11,33],[0,33]],'c');rect(s,1,23,2,1,'c');
      polygon(s,[[35,0],[40,0],[40,33],[34,33],[33,27],[35,23],[33,17],[36,12],[34,7]],'c');
      route(s,[[28,29],[27,23],[28,18],[29,13],[32,7],[32,2]],1.3,'d','g');
      route(s,[[27,23],[21,23],[15,20],[10,20]],1.15,'d','g');
      route(s,[[24,15],[29,15]],.8,'d','g');route(s,[[30,7],[32,7]],.8,'d','g');
      rect(s,22,22,1,1,'F');point(s,'forge','Кузница Филньяра',22,23);
      point(s,'mine-yard','Двор Красной шахты',12,20);point(s,'north-road','Дорога в Истмарк',32,2);
      s.featureProps=[];const sp=(type,x,y,w=1,h=1,char='Q')=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells});};
      sp('smelter',10,22,2,2);sp('grindstone',23,21);sp('workbench',24,21);sp('tanning',22,25);sp('crates',12,22);sp('barrel',13,22);sp('ore-vein',7,16,2,1);sp('campfire',25,10,1,1);sp('bedroll',26,11);sp('chopping-block',16,17);
      for(const [x,y] of [[11,10],[15,8],[19,4],[30,10],[31,19],[30,26],[14,27],[10,27],[12,15],[17,18]])if([0,1].every(dy=>[0,1].every(dx=>s.rows[y+dy]?.[x+dx]==='g')))sp('birch-red',x,y,2,2,'p');
      for(const [x,y] of [[18,9],[24,3],[32,12],[32,25],[12,25],[14,13],[9,25]])if(s.rows[y]?.[x]==='g')sp('rocks-moss',x,y,1,1,'p');
    });
    shorsStone.art='img/scenes/shors-stone-city-v3.webp';
    // 10.12 — Darkwater Crossing: the Darkwater River's ancient stone
    // bridge, the broad rapids, one farmhouse beside Goldenrock and four
    // miners' tents. Relative layout from atlas, exact scale adapted.
    const darkwater=settlement('darkwater','Чёрный Брод','Истмарк (Виндхельм)','whiterun',46,36,[
      ['goldenrock','Шахта Золотая Скала · вход',34,19,6,6,'stone',null,[33,22]],
      ['verner','Дом Вернера и Аннеке',25,20,6,5,'wood','house',[31,22]]
    ],s=>{
      s.geometryRevision=2;
      Object.assign(s.points[0],{name:'Дорога к Чёрному Броду',x:3,y:12,labelX:3,labelY:11.6});
      route(s,[[15,0],[14,6],[14,12],[13,17],[16,23],[16,30],[19,36]],2.6,'W');
      polygon(s,[[0,0],[9,0],[8,5],[5,7],[0,9]],'c');
      polygon(s,[[0,25],[7,23],[10,32],[12,36],[0,36]],'c');
      polygon(s,[[35,0],[46,0],[46,17],[43,19],[38,16],[34,10]],'c');
      polygon(s,[[40,18],[46,17],[46,36],[39,36],[40,31],[42,26]],'c');
      route(s,[[3,12],[10,12],[19,12],[24,15],[29,17],[32,22],[37,28]],1.2,'d','g');
      route(s,[[23,15],[28,10],[32,4]],.9,'d','g');
      rect(s,10,11,10,3,'s');
      point(s,'bridge','Древний каменный мост',15,12);point(s,'camp','Лагерь шахтёров',33,28);point(s,'mine-yard','Двор шахты Золотая Скала',33,21);point(s,'riverbank','Берег Чёрной реки',20,21);point(s,'north-road','Дорога в Истмарк',32,4);
      s.featureProps=[];const op=(type,x,y,w=1,h=1,char='Q')=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells});};
      op('smelter',31,19,2,2);op('chopping-block',24,23);op('crates',33,19);op('sacks',33,20);op('tent',29,26,2,2);op('tent',35,26,2,2);op('tent',29,30,2,2);op('tent',35,30,2,2);op('campfire',33,29);op('fish-table',27,31,2,1);op('barrel',34,30);
      for(const [x,y] of [[4,15],[8,16],[9,22],[6,24],[20,5],[23,7],[24,27],[21,30],[36,9],[39,15],[38,32],[31,6]])if([0,1].every(dy=>[0,1].every(dx=>s.rows[y+dy]?.[x+dx]==='g')))op('pine',x,y,2,2,'p');
    });
    darkwater.art='img/scenes/darkwater-city-v3.webp';
    // 10.12 — Kynesgrove: Braidwood Inn at the road, miner camp on the
    // uphill path to Steamscorch, quarry to the east and burial mound above.
    const kynesgrove=settlement('kynesgrove','Роща Кин','Истмарк (Виндхельм)','falkreath',44,34,[
      ['braidwood','Таверна «Деревянное кружево»',11,20,8,5,'hall','tavern',[11,19]],
      ['steamscorch','Шахта Горячий Пар · вход',25,7,6,5,'stone',null,[25,12]]
    ],s=>{
      s.geometryRevision=2;
      Object.assign(s.points[0],{name:'Дорога из Виндхельма',x:5,y:4,labelX:5,labelY:3.6});
      polygon(s,[[0,0],[3,0],[4,9],[2,16],[0,17]],'c');
      polygon(s,[[22,0],[44,0],[44,5],[37,9],[32,6],[28,5],[23,7]],'c');
      polygon(s,[[37,10],[44,7],[44,34],[37,34],[35,28],[39,21],[36,16]],'c');rect(s,41,6,2,2,'c');rect(s,40,7,1,1,'c');rect(s,38,8,2,1,'c');
      polygon(s,[[0,29],[4,26],[8,28],[9,34],[0,34]],'c');
      route(s,[[5,4],[7,10],[8,17],[10,22],[12,30]],1.35,'d','g');
      route(s,[[8,17],[12,17],[16,16],[20,14],[25,12],[33,10],[35,12]],1.0,'d','g');
      route(s,[[19,16],[24,20],[27,22]],.85,'d','g');
      point(s,'camp','Лагерь шахтёров',17,14);point(s,'mine-yard','Площадка у шахты',25,13);point(s,'quarry','Каменоломня',27,22);point(s,'mound','Драконий курган · восточный холм',35,12);point(s,'south-road','Южная дорога',12,30);
      s.featureProps=[];const op=(type,x,y,w=1,h=1,char='Q')=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells});};
      op('smelter',28,13,2,2);op('grindstone',19,21);op('tanning',18,12);op('chopping-block',19,13);op('tent',13,10,2,2);op('tent',15,12,2,1);op('tent',20,10,2,2);op('campfire',17,11);op('crates',26,13);op('barrel',27,13);op('rocks',26,20,2,2,'p');op('rocks-moss',28,21,2,2,'p');
      rect(s,23,26,6,4,'f');
      for(const [x,y] of [[8,3],[11,4],[15,5],[19,4],[7,7],[10,10],[5,15],[3,20],[9,26],[15,27],[19,30],[22,23],[31,24],[33,26],[33,16],[30,18],[12,6]])if([0,1].every(dy=>[0,1].every(dx=>s.rows[y+dy]?.[x+dx]==='g')))op('pine',x,y,2,2,'p');
    });
    kynesgrove.art='img/scenes/kynesgrove-city-v3.webp';
    // 10.9 — actual Dragon Bridge: the old stone span crosses the
    // Karth south of the settlement; all buildings except the inn are
    // west of the northeast road to Solitude.
    const dragonBridge=settlement('dragon-bridge','Драконий Мост','Солитьюд (Хаафингар)','solitude',48,38,[
      ['penitus','Пост Пенитус Окулатус',12,12,7,5,'fort','house',[19,15]],
      ['four-shields','Таверна «Четыре Щита»',32,11,8,5,'hall','tavern',[31,13]],
      ['lylveve','Дом семьи Лилвив',25,4,7,4,'wood','house',[30,8]],
      ['horgeir','Дом Хоргейра',19,8,6,5,'wood','house',[25,11]],
      ['lumber-camp','Лесопилка Драконьего Моста',8,18,8,5,'wood',null,[16,20]]
    ],s=>{
      s.geometryRevision=2;
      const e=s.points.find(p=>p.id==='entry');Object.assign(e,{name:'Южная дорога к мосту',x:20,y:35,labelX:20,labelY:34.6});
      // Deep Karth gorge, with irregular banks and visible safe cliffs.
      polygon(s,[[0,24],[8,24],[14,23],[21,23],[27,24],[34,25],[40,24],[48,23],[48,31],[41,32],[32,33],[24,32],[17,31],[9,32],[0,31]],'W');
      polygon(s,[[0,19],[5,19],[7,20],[7,23],[3,24],[0,23]],'c');
      polygon(s,[[28,20],[34,21],[40,19],[48,21],[48,23],[39,24],[32,25],[27,24]],'c');
      polygon(s,[[0,32],[8,33],[12,32],[17,33],[15,38],[0,38]],'c');
      polygon(s,[[26,33],[35,34],[42,32],[48,32],[48,38],[27,38]],'c');
      // Isolated slivers between river and cliff are rock ledges, not walkable land.
      rect(s,43,23,1,1,'c');rect(s,35,24,2,1,'c');rect(s,1,31,3,1,'c');rect(s,44,31,3,1,'c');rect(s,4,32,6,1,'c');rect(s,36,32,4,1,'c');rect(s,30,33,7,1,'c');
      route(s,[[20,35],[20,32],[20,22],[22,19],[26,15],[31,9],[39,3]],1.35,'d','g');
      route(s,[[22,19],[16,20],[12,19],[10,18]],.95,'d','g');
      route(s,[[26,15],[30,18],[37,19],[42,17],[42,11],[39,8],[36,6]],1.0,'d','g');
      route(s,[[26,15],[20,15],[17,17]],.9,'d','g');
      // 's' is a stone structure: water on both sides makes it a bridge,
      // not stairs. A separate original arch is drawn over this deck;
      // the entire roadway below remains freely passable.
      rect(s,18,23,5,9,'s');
      rect(s,16,21,1,3,'W'); // small millrace joins the Karth beside the wheel
      rect(s,19,32,3,2,'d');rect(s,19,21,3,2,'d');
      point(s,'bridge','Каменный Драконий мост',20,27);
      point(s,'north-road','Дорога к Солитьюду',39,3);
      point(s,'mill-yard','Двор лесопилки',17,20);
      point(s,'back-road','Дорога за таверной',42,17);
      s.featureProps=[];
      const dp=(type,x,y,w=1,h=1,char='Q',opts={})=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells,...opts});};
      // A real lumber yard is scenery until the existing game supports
      // this profession. Chopping blocks have no new rewards/mechanics.
      dp('chopping-block',16,19);dp('chopping-block',24,6);dp('crates',14,17,1,1,'Q');
      dp('barrel',15,17);dp('cart',10,16,2,1);dp('chopping-block',7,17);
      rect(s,8,12,4,4,'f');rect(s,26,2,6,1,'f');
      for(const [x,y] of [[4,4],[7,8],[12,5],[16,4],[35,2],[42,6],[44,12],[44,17],[6,14],[4,28],[11,34],[23,35],[25,34]])if(s.rows[y]?.[x]==='g')rect(s,x,y,1,1,'p');
      for(const [x,y] of [[5,5],[9,3],[15,6],[34,5],[43,8],[44,18],[9,17],[5,10],[2,14],[23,33]])if([0,1].every(dy=>[0,1].every(dx=>s.rows[y+dy]?.[x+dx]==='g')))dp('pine',x,y,2,2,'p');
    });
    dragonBridge.art='img/scenes/dragon-bridge-city-v3.webp';
    settlement('kyneswood','Деревня Лесная','Рифт','riften',28,23,[
      ['home','Жилой дом',9,8,5,4,'wood','house',[11,12]],
      ['farm','Фермерское хозяйство',18,13,5,4,'wood','farm',[20,17]]
    ],s=>{riverRoad(s);rect(s,17,18,8,3,'f');point(s,'residents','Жители',13,14);edgeForest(s);});
    // Prima atlas 5.17: Karthwasten is a separate silver-mining
    // settlement, with three houses and two mines; Left Hand Mine is
    // southeast of Markarth. Adapt the relationships rather than copy art.
    const karthwasten=settlement('karthwasten','Картвастен','Маркарт (Предел)','reach-village',38,29,[
      ['fenn-gulch','Шахта Фенс-Галч · вход',4,4,5,4,'stone',null,[7,8]],
      ['hall','Картвастен-холл',15,9,8,5,'hall','palace',[19,14]],
      ['sanuarach','Шахта Сануарах · вход',22,3,5,4,'stone',null,[24,7]],
      ['miners-two','Бараки шахтёров',25,17,7,4,'wood','house',[27,16]],
      ['enmon','Дом Энмона',8,17,6,4,'wood','house',[11,16]]
    ],s=>{
      s.geometryRevision=3;
      route(s,[[2,24],[9,21],[14,17],[19,16],[24,14],[25,7]],1.3,'d','g');
      route(s,[[19,16],[13,13],[10,9],[7,8]],1.2,'d','g');
      polygon(s,[[1,1],[36,1],[36,4],[32,3],[27,3],[21,2],[15,5],[9,3],[1,6]],'c');
      point(s,'residents','Двор шахтёров',19,17);
      rect(s,16,15,1,1,'Q');point(s,'tanner','Дубильный станок',16,16);
      rect(s,29,16,1,1,'Q');point(s,'grindstone','Точильный камень',28,16);
      s.featureProps=[];const kp=(type,x,y,w=1,h=1,char='Q')=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells});};
      kp('tanning',16,15);kp('grindstone',29,16);kp('smelter',9,8,2,2);kp('smelter',27,7,2,2);kp('cart',25,9,2,1);kp('crates',10,10);kp('barrel',26,10);kp('chopping-block',12,22);
      for(const [x,y] of [[4,11],[4,21],[32,10],[34,23],[16,23],[13,6]])if([0,1].every(dy=>[0,1].every(dx=>s.rows[y+dy]?.[x+dx]==='g')))kp('pine',x,y,2,2,'p');
    });
    karthwasten.art='img/scenes/karthwasten-city-v3.webp';
    // Left Hand Mine is southwest of the houses, on the southern bank
    // beyond a stone bridge. Preserve the prior stable interior IDs.
    const leftHand=settlement('left-hand-mine','Шахта Левая Рука','Маркарт (Предел)','reach-village',42,32,[
      ['left-hand','Шахта Левая Рука · вход',13,22,6,5,'stone',null,[19,24]],
      ['dae','Дом Дэре',29,10,6,4,'stone','house',[28,12],'karthwasten-dae'],
      ['miners-one','Бараки шахтёров',15,10,7,5,'stone','house',[22,13],'karthwasten-miners-one'],
      ['skaggi','Дом Скагги',29,19,6,4,'stone','house',[28,21],'karthwasten-skaggi']
    ],s=>{
      s.geometryRevision=2;
      Object.assign(s.points[0],{name:'Дорога от Маркарта',x:3,y:15,labelX:3,labelY:14.6});
      route(s,[[8,0],[7,7],[8,14],[7,20],[9,26],[10,32]],2.2,'W');
      polygon(s,[[0,0],[4,0],[5,6],[3,12],[0,13]],'c');rect(s,4,1,2,2,'c');rect(s,5,3,1,3,'c');
      polygon(s,[[0,23],[4,24],[6,30],[7,32],[0,32]],'c');
      polygon(s,[[13,0],[42,0],[42,5],[36,8],[30,4],[24,5],[18,4],[13,6]],'c');
      polygon(s,[[37,7],[42,5],[42,32],[36,32],[35,28],[38,24],[36,18]],'c');
      route(s,[[3,15],[12,15],[23,15],[27,15],[28,21]],1.3,'d','g');
      route(s,[[23,15],[22,20],[19,24]],1.05,'d','g');route(s,[[28,12],[27,15]],.8,'d','g');
      rect(s,5,14,9,3,'s');point(s,'bridge','Каменный мост к шахте',9,15);point(s,'residents','Двор шахтёров',24,15);point(s,'quarry','Каменоломня за бараками',13,8);point(s,'smelter','Плавильня',21,24);
      s.featureProps=[];const lp=(type,x,y,w=1,h=1,char='Q')=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells});};
      lp('smelter',21,22,2,2);lp('crates',20,22);lp('barrel',20,23);lp('rocks',13,6,2,2,'p');lp('rocks-moss',11,8,2,2,'p');
      for(const [x,y] of [[3,18],[13,18],[25,8],[34,25],[24,26],[15,27],[33,7]])if([0,1].every(dy=>[0,1].every(dx=>s.rows[y+dy]?.[x+dx]==='g')))lp('pine',x,y,2,2,'p');
    });
    leftHand.art='img/scenes/left-hand-mine-city-v3.webp';
    // Mor Khazgur: the sole gate faces NORTH, with vegetable garden and
    // lookouts inside. Existing smith/alchemy/training positions retained.
    const morKhazgur=settlement('mor-khazgur','Мор Казгур','Маркарт (Предел)','orc-stronghold',42,31,[
      ['longhouse','Длинный дом Ларака',17,8,11,7,'hall','palace',[22,15]],
      ['cellar','Погреб Мор Казгура',28,13,2,2,'trapdoor','warehouse',[28,15]],
      ['mine','Шахта Мор Казгура · вход',32,5,6,4,'stone',null,[34,9]]
    ],s=>{
      s.geometryRevision=3;
      Object.assign(s.points[0],{name:'Северная дорога к крепости',x:21,y:1,labelX:21,labelY:.6});
      polygon(s,[[1,1],[8,1],[7,5],[5,9],[1,8]],'c');polygon(s,[[32,1],[40,1],[40,5],[37,4]],'c');rect(s,37,4,1,1,'c');
      route(s,[[6,24],[6,10],[9,4],[19,4]],.5,'#','g');route(s,[[23,4],[36,4],[39,14],[38,23],[33,26],[23,27],[12,26],[6,24]],.5,'#','g');
      rect(s,19,3,4,3,'d');rect(s,16,4,2,2,'#');rect(s,24,4,2,2,'#');
      route(s,[[21,1],[21,5],[16,7],[14,12],[16,18],[22,21],[22,15],[29,12],[34,9]],1.3,'d','g');
      rect(s,10,6,5,3,'f');rect(s,16,16,1,1,'Q');rect(s,14,16,2,2,'Q');rect(s,25,17,1,1,'Q');rect(s,32,11,2,2,'Q');rect(s,21,19,1,1,'F');rect(s,27,15,1,1,'Q');
      for(const [x,y] of [[2,12],[4,21],[10,3],[38,27]])rect(s,x,y,1,1,'p');
      s.featureProps=[
        {type:'forge',char:'Q',x:14,y:16,w:2,h:2,cells:[{x:14,y:16},{x:15,y:16},{x:14,y:17},{x:15,y:17}]},
        {type:'grindstone',char:'Q',x:16,y:16,w:1,h:1,cells:[{x:16,y:16}]},
        {type:'alchemy',char:'Q',x:25,y:17,w:1,h:1,cells:[{x:25,y:17}]},
        {type:'smelter',char:'Q',x:32,y:11,w:2,h:2,cells:[{x:32,y:11},{x:33,y:11},{x:32,y:12},{x:33,y:12}]},
        {type:'campfire',char:'F',x:21,y:19,w:1,h:1,cells:[{x:21,y:19}]},
        {type:'training-dummy',char:'Q',x:27,y:15,w:1,h:1,cells:[{x:27,y:15}]}
      ];
      point(s,'forge','Кузница Шуфтарз',16,18);point(s,'alchemy','Алхимический стол Шарамф',25,18);point(s,'smelter','Плавильня у шахты',33,13);point(s,'training','Тренировочная площадка',27,16);point(s,'gate','Северные ворота крепости',21,4);point(s,'garden','Огород у ворот',12,9);
    });
    morKhazgur.art='img/scenes/mor-khazgur-city-v3.webp';
    // Old Hroldan Inn: north of the crossroads, beside the Karth river
    // confluence, path branching just before the actual stone bridge.
    const oldHroldan=settlement('old-hroldan','Старый Хролдан','Маркарт (Предел)','reach-village',43,30,[
      ['inn','Таверна «Старый Хролдан»',15,8,10,7,'hall','tavern',[19,15]]
    ],s=>{
      s.geometryRevision=3;
      Object.assign(s.points[0],{name:'Дорога из Маркарта',x:3,y:21,labelX:3,labelY:20.6});
      route(s,[[31,0],[30,6],[31,12],[32,18],[31,24],[32,30]],2.0,'W');
      route(s,[[42,5],[37,6],[32,7]],1.5,'W');
      polygon(s,[[33,0],[43,0],[43,3],[37,4],[33,4]],'c');rect(s,40,3,2,1,'c');rect(s,33,4,7,1,'c');rect(s,33,5,2,1,'c');
      polygon(s,[[10,1],[28,1],[28,4],[25,5],[20,3],[15,3],[10,5]],'c');
      route(s,[[3,21],[9,21],[16,20],[23,20],[28,20],[36,20],[40,19]],1.1,'d','g');
      route(s,[[23,20],[19,15],[13,12],[13,7],[12,5]],.9,'d','g');
      rect(s,28,19,9,3,'s');point(s,'road','Дорога по Пределу',11,20);point(s,'yard','Двор таверны',20,18);point(s,'bridge','Мост через Карт',32,20);point(s,'confluence','Слияние рек',27,7);point(s,'sinkhole-road','Тропа к Провалу Солунда',12,5);
      for(const [x,y] of [[3,6],[6,12],[10,7],[5,16],[10,24],[25,25],[25,5],[27,17]])if(s.rows[y][x]==='g')rect(s,x,y,1,1,'p');
      s.featureProps=[{type:'chopping-block',char:'Q',x:22,y:17,w:1,h:1,cells:[{x:22,y:17}]}];rect(s,22,17,1,1,'Q');
    });
    oldHroldan.art='img/scenes/old-hroldan-city-v3.webp';
    // The three source sites are geographically separate. Old interior IDs
    // are retained, but a legacy joint scene has no valid new arrival: the GM
    // must pick one named site before players can enter again.
    const nightgate=settlement('nightgate','Таверна Ночные Ворота','Белый берег (Данстар)','snow',42,30,[
      ['nightgate','Таверна Ночные Ворота',12,9,10,7,'snow','tavern',[17,16],'dawnstar-outskirts-nightgate'],
      ['cellar','Наружный люк погреба',16,6,2,2,'trapdoor','warehouse',[16,5],'nightgate-cellar']
    ],s=>{
      s.geometryRevision=2;
      point(s,'road','Дорога Данстар — Виндхельм',7,20);
      route(s,[[2,25],[8,21],[14,20],[23,19],[32,19],[39,17]],1.3,'d','n');
      route(s,[[17,20],[17,16],[11,13],[11,7],[16,5]],.85,'d','n');
      polygon(s,[[25,5],[34,4],[38,6],[40,10],[39,15],[35,17],[29,16],[25,13],[24,9]],'W');
      rect(s,22,10,6,2,'k');point(s,'pier','Крытая пристань у пруда',26,11);
      // Old route around the lake leads to roadside tavern, not another farm.
      polygon(s,[[0,0],[41,0],[41,2],[36,3],[32,2],[27,4],[21,2],[15,3],[8,2],[3,5],[0,6]],'c');
      s.featureProps=[];const prop=(type,x,y,w=1,h=1,char='Q',opts={})=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells,...opts});};
      prop('barrel',13,17);prop('crates',15,17,2,1);prop('chopping-block',11,15);prop('cart',18,18,2,1);
      prop('lantern',19,17,1,1,'n',{decor:true,scale:.82});prop('lantern',23,10,1,1,'k',{decor:true,scale:.78});
      for(const [x,y] of [[4,7],[6,9],[7,14],[4,18],[4,27],[10,27],[14,26],[22,25],[26,24],[31,26],[37,25],[39,23],[40,6],[11,5],[20,5],[23,5]])if(s.rows[y]?.[x]==='n')prop('pine-snow',x,y,1,1,'p');
      for(const [x,y] of [[8,7],[7,18],[22,7],[23,14],[31,23],[36,23]])if(s.rows[y]?.[x]==='n')prop('rocks-snow',x,y,1,1,'R');
    });
    nightgate.art='img/scenes/nightgate-city-v3.webp';
    // Connect the actual taproom to the cellar as well as the north hatch.
    // These are normal local 5ft portals, not an automatic quest or lock.
    const nt=scenes.find(s=>s.id==='dawnstar-outskirts-nightgate'),nc=scenes.find(s=>s.id==='nightgate-cellar');
    const nearFree=(s,x,y)=>{const entry=s.points.find(p=>p.id==='entry'),g=D.makeGrid(s).grid,seen=G.reachable(g,entry,null,g.w*g.h*5),used=new Set([...s.points,...s.portals].map(p=>G.key(p.x,p.y)));const cells=[];for(let yy=1;yy<g.h-1;yy++)for(let xx=1;xx<g.w-1;xx++)if(seen.has(G.key(xx,yy))&&!used.has(G.key(xx,yy)))cells.push({x:xx,y:yy});return cells.sort((a,b)=>Math.abs(a.x-x)+Math.abs(a.y-y)-Math.abs(b.x-x)-Math.abs(b.y-y))[0];};
    const nightgateStair=nearFree(nt,19,8),cellarStair=nearFree(nc,3,8);
    point(nt,'cellar-stairs','Лестница в погреб',nightgateStair.x,nightgateStair.y);point(nc,'taproom-stairs','Лестница в таверну',cellarStair.x,cellarStair.y);
    connect(nt,'stairs-cellar','Спуститься в погреб',nightgateStair.x,nightgateStair.y,nc,'stairs-taproom','Подняться в таверну',cellarStair.x,cellarStair.y);
    nt.geometryRevision=4;nt.art='img/scenes/dawnstar-outskirts-nightgate-v4.webp';
    const loreius=settlement('loreius-farm','Ферма Лорея','Белый берег (Данстар)','whiterun',40,29,[
      ['loreius','Ферма Лорея',10,7,8,6,'wood','farm',[14,13],'dawnstar-outskirts-loreius'],
      ['mill','Зерновая мельница Лорея',5,4,4,4,'wood',null,[9,8]]
    ],s=>{
      s.geometryRevision=2;
      route(s,[[2,24],[11,21],[20,19],[29,14],[37,8]],1.25,'d','g');
      route(s,[[20,19],[17,13],[14,13],[9,8]],.85,'d','g');
      rect(s,22,5,11,7,'f');rect(s,7,16,10,3,'f');rect(s,24,21,10,4,'f');
      point(s,'fields','Капуста, порей, картофель и пшеница',27,12);
      point(s,'road','Дорога севернее Вайтрана',22,18);
      s.featureProps=[];const prop=(type,x,y,w=1,h=1,char='Q',opts={})=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells,...opts});};
      prop('cart',21,15,2,2);prop('sacks',19,14);prop('hay',8,14);prop('barrel',11,14);point(s,'cart-road','Повозка у дороги',22,17);
      prop('fence-wood',21,4,13,1,'Q',{stretch:true});prop('fence-wood',21,5,1,6,'Q',{stretch:true});prop('fence-wood',34,5,1,7,'Q',{stretch:true});
      for(const [x,y] of [[3,7],[4,10],[5,26],[10,25],[16,26],[36,4],[37,12],[37,24],[34,27],[3,16],[2,5],[19,3]])if(s.rows[y]?.[x]==='g')prop('pine',x,y,1,1,'p');
      for(const [x,y] of [[4,8],[6,14],[18,26],[36,25],[32,4]])if(s.rows[y]?.[x]==='g')prop('rocks-moss',x,y,1,1,'R');
    });
    loreius.art='img/scenes/loreius-farm-city-v3.webp';
    const anga=settlement('angas-mill','Лесопилка Анги','Белый берег (Данстар)','falkreath',46,33,[
      ['anga','Дом Аэри',12,7,7,5,'wood','house',[15,12],'dawnstar-outskirts-anga'],
      ['common','Общий дом лесорубов',23,7,7,5,'wood','house',[26,12],'angas-mill-common'],
      ['sawmill','Лесопилка на Йоргриме',20,17,8,5,'wood',null,[23,16]]
    ],s=>{
      s.geometryRevision=2;
      Object.assign(s.points[0],{name:'Дорога к Йоргриму',x:3,y:14,labelX:3,labelY:13.6});
      route(s,[[0,23],[9,22],[16,24],[24,23],[31,24],[38,21],[45,22]],2.2,'W');
      route(s,[[3,14],[12,14],[20,13],[27,14],[35,14],[42,12]],1.20,'d','g');
      route(s,[[35,14],[36,19],[36,25],[37,29],[43,30]],.9,'d','g');
      rect(s,35,18,3,10,'s');point(s,'bridge','Мост через Йоргрим',36,23);
      route(s,[[23,16],[24,13],[26,12]],.85,'d','g');
      point(s,'road','Дорога к Виндхельму',40,13);point(s,'mill-yard','Двор лесопилки',20,14);
      s.featureProps=[];const prop=(type,x,y,w=1,h=1,char='Q',opts={})=>{rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells,...opts});};
      prop('grindstone',18,15);prop('chopping-block',12,13);prop('crates',17,12,2,1);prop('barrel',19,13);prop('cart',29,15,2,1);
      prop('rocks-moss',4,19,2,1,'R');prop('ore-vein',6,20,1,1,'R');prop('ore-vein',30,29,1,1,'R');
      point(s,'logging','Колода дровосека',13,13);
      prop('tent',7,7,2,2,'Q');prop('campfire',9,9,1,1,'Q');point(s,'camp','Лагерь у водопада',9,10);
      for(const [x,y] of [[4,5],[7,12],[11,5],[21,5],[31,6],[36,7],[41,9],[4,29],[12,29],[19,30],[25,28],[40,30],[41,17]])if(s.rows[y]?.[x]==='g')prop('pine',x,y,1,1,'p');
    });
    anga.art='img/scenes/angas-mill-city-v3.webp';
    // 10.7 — source Raven Rock: the town follows the ash-covered cove
    // between the Earth Stone in the west and the Bulwark's east gate.
    const ravenRock=settlement('raven-rock','Рейвен-Рок (Бастион)','Схолстейм','ash',56,38,[
      ['morvayn','Поместье Морвейна',38,19,6,5,'stone','house',[37,21]],
      ['severin','Поместье Северин',6,8,7,5,'stone','house',[10,13]],
      ['retching-netch','Таверна Пьяный нетч',18,12,7,5,'hall','tavern',[22,17]],
      ['ienth','Ферма Иентов',15,22,6,4,'wood','farm',[19,21]],
      ['temple','Храм',35,7,7,6,'stone','chapel',[38,13]],
      ['bulwark','Бастион',46,5,5,13,'fort','palace',[45,14]],
      ['alor','Дом Алора',27,23,5,4,'stone','house',[29,22]],
      ['glover','Дом Гловера Меллори',26,10,6,4,'stone','smith',[29,14]],
      ['caerellius','Дом Кареллия',33,25,5,4,'stone','house',[35,24]],
      ['abandoned','Заброшенное здание',9,23,5,4,'stone','house',[12,22]],
      // The ancestral crypts are beside/beneath the Temple. Keep the
      // existing landmark IDs without new dungeon/quest automation.
      ['morvayn-tomb','Родовая гробница Морвейна · вход',34,14,3,2,'stone',null,[35,16]],
      ['ulen-tomb','Родовая гробница Улена · вход',41,14,3,2,'stone',null,[42,16]],
      ['prison','Тюрьма Бастиона · вход',46,22,5,7,'fort',null,[45,25]],
      ['mine','Шахта Вороньей Скалы · вход',14,4,5,4,'stone',null,[16,8]]
    ],s=>{
      s.geometryRevision=4;
      const e=s.points.find(p=>p.id==='entry');Object.assign(e,{name:'Восточные ворота Бастиона',x:52,y:20,labelX:52,labelY:19.6});
      polygon(s,[[0,0],[56,0],[56,5],[49,5],[44,4],[39,5],[33,4],[29,5],[23,4],[18,4],[13,3],[8,5],[0,7]],'c');
      polygon(s,[[0,26],[8,27],[14,30],[20,28],[25,28],[30,29],[34,31],[40,30],[45,27],[50,30],[56,31],[56,38],[0,38]],'W');
      polygon(s,[[51,0],[56,0],[56,18],[52,17],[51,12]],'c');
      polygon(s,[[53,22],[56,22],[56,31],[51,29],[51,26]],'c');
      // Curved street from the actual wall opening, around the
      // marketplace to the west edge and the mine under the northern cliff.
      route(s,[[52,20],[48,20],[45,20],[44,18],[39,17],[35,18],[31,19],[25,19],[20,20],[13,19],[7,19],[4,20]],1.35,'d','g');
      route(s,[[16,8],[16,12],[13,15],[10,15],[8,19]],.95,'d','g');
      route(s,[[31,19],[34,21],[36,23],[40,25],[43,28]],1.05,'d','g');
      route(s,[[25,19],[24,22],[24,26],[24,28]],.95,'d','g');
      rect(s,49,19,6,3,'d');rect(s,49,29,3,1,'c');rect(s,53,30,2,1,'c');
      point(s,'bulwark-gate','Восточные ворота',48,20);
      // The curved boardwalk and two unequal piers. The Northern Maiden
      // is docked at the long eastern jetty rather than the west bank.
      route(s,[[18,29],[24,28],[30,30],[36,30],[42,29],[44,28]],.75,'k','gW');
      rect(s,23,28,2,5,'k');rect(s,43,27,2,10,'k');
      rect(s,36,32,7,3,'W');
      point(s,'harbor','Гавань · Северная дева',43,29);point(s,'market','Рынок',25,20);
      point(s,'earth-stone','Камень Земли',5,20);
      rect(s,10,18,5,3,'f');point(s,'farm','Пепельные грядки',14,21);
      s.featureProps=[];
      const prop=(type,x,y,w=1,h=1,char='Q',opts={})=>{
        rect(s,x,y,w,h,char);
        const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});
        s.featureProps.push({type,x,y,w,h,char,cells,...opts});
      };
      // Move, rather than duplicate, all eight previously working
      // stations to their source yards beside the central market.
      prop('earth-stone',3,18,2,2);
      prop('alchemy',20,20);prop('stall',17,20,2,1);prop('sacks',16,21);
      prop('forge',28,16,2,1,'F');prop('smelter',32,15);prop('workbench',26,15,2,1);
      prop('grindstone',29,15);prop('anvil',28,17);
      prop('tanning',30,21,2,1);prop('chopping-block',31,22);
      prop('tanning',42,29);prop('crates',41,28);prop('barrel',42,28);
      prop('well',25,18,1,1,'R');prop('stall',24,21);prop('stall',27,20);
      const decor=(type,x,y,scale=.85)=>prop(type,x,y,1,1,s.rows[y][x],{decor:true,scale});
      decor('redoran-banner',43,28);decor('redoran-banner',45,14);
      decor('dunmer-lantern',44,30);decor('dunmer-lantern',22,21);
      decor('dunmer-lantern',33,21);decor('dunmer-lantern',39,16);
      decor('dunmer-urn',38,14);decor('dunmer-urn',40,13);
      for(const [x,y,w,h] of [[2,10,2,1],[3,13,1,2],[5,16,1,1],[21,5,2,1],[32,5,2,1],[48,30,1,1],[8,28,2,1],[31,28,1,1]])if(s.rows[y]?.[x]==='g')prop('rocks-ash',x,y,w,h,'R');
      for(const [x,y] of [[3,21],[6,14],[14,10],[25,26],[28,31],[39,29],[40,11]])if(s.rows[y]?.[x]==='g')prop('shrub-ash',x,y,1,1,'p');
      point(s,'smithy','Кузница «Эбеновая наковальня»',29,17);
      point(s,'alchemist','Лавка Милоры Иент',21,20);
      point(s,'tanner','Рама у дома Алора',29,21);
    });
    ravenRock.art='img/scenes/raven-rock-city-v5.webp';
    // Skaal: chief's hall and shaman at the eastern end; the other
    // homes ring the central common well. Source relative layout, not a 3D copy.
    const skaal=settlement('skaal','Деревня Скаалов','Схолстейм','snow',38,29,[
      ['great-hall','Большой зал',27,11,8,5,'snow','palace',[26,13]],
      ['baldor','Дом Бальдора Железный крой',12,7,5,4,'snow','smith',[14,11]],
      ['morwen','Дом Морузн',5,7,5,4,'snow','house',[7,11]],
      ['wulf','Дом Вульфа Дикая Кровь',5,14,5,4,'snow','house',[10,16]],
      ['deor','Дом Деора Дровосека',13,21,5,4,'snow','house',[15,20]],
      ['oslaf','Дом Ослафа',5,20,5,4,'snow','house',[10,21]],
      ['shaman','Хижина шамана',28,5,5,4,'snow','house',[29,9]],
      ['edla','Дом Эдлы',21,5,5,4,'snow','house',[23,9]]
    ],s=>{
      s.geometryRevision=3;
      polygon(s,[[0,0],[37,0],[37,2],[34,2],[26,1],[23,3],[18,2],[13,3],[8,2],[5,4],[2,5],[0,7]],'c');
      polygon(s,[[0,7],[3,7],[2,11],[4,14],[1,17],[0,20]],'c');
      polygon(s,[[37,8],[35,9],[36,12],[35,15],[36,19],[35,24],[37,28]],'c');
      // Paths form a village green around the common water and cooking shed.
      route(s,[[2,24],[4,19],[10,19],[12,16],[19,15],[25,14],[26,13]],1.15,'d','n');
      route(s,[[7,11],[10,12],[14,11],[19,12],[23,9],[29,9],[26,13]],.85,'d','n');
      route(s,[[10,16],[19,15],[21,19],[15,20],[10,21]],.90,'d','n');
      route(s,[[21,19],[24,18],[26,13]],.80,'d','n');
      // Stable outdoor forge ID/physical fire cell. The remaining
      // smithing props stay by Baldor, Edla and the common well.
      rect(s,12,15,1,1,'F');point(s,'forge','Кузница',13,15);
      s.featureProps=[];
      const prop=(type,x,y,w=1,h=1,char='Q',opts={})=>{
        rect(s,x,y,w,h,char);
        const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});
        s.featureProps.push({type,x,y,w,h,char,cells,...opts});
      };
      prop('smelter',10,13);prop('grindstone',11,14);prop('anvil',14,14);
      prop('workbench',12,12,2,1);prop('workbench',21,10,2,1);
      prop('tanning',17,12,2,1);prop('tanning',17,16,2,1);
      prop('crates',15,12);prop('sacks',11,13);prop('barrel',15,15);
      point(s,'workshop','Кузнечный двор Бальдора',13,16);
      prop('well',21,14,1,1,'R');point(s,'well','Колодец Скаалов',21,15);
      // A shared outdoor cooking pot is a real existing profession station.
      prop('cooking-pot',24,15);prop('barrel',24,16);prop('crates',25,16);
      point(s,'cook-shed','Общий навес с котелком',23,15);
      for(const [x,y] of [[29,17],[31,17],[32,18]])prop('rocks-snow',x,y,1,1,'R');
      point(s,'focal-stones','Камни собраний',30,18);
      prop('chopping-block',18,21);prop('crates',18,22);
      point(s,'wood','Дрова Деора',17,20);
      // The fenced yard lies beside Oslaf's homestead, with a walkable gap.
      rect(s,6,25,3,2,'f');prop('fence-wood',5,25,1,2,'Q',{stretch:true});
      prop('fence-wood',10,25,1,2,'Q',{stretch:true});
      prop('fence-wood',5,27,2,1,'Q',{stretch:true});prop('fence-wood',8,27,3,1,'Q',{stretch:true});
      prop('hay',9,26);point(s,'garden','Двор Ослафа',10,24);
      for(const [x,y] of [[4,7],[4,12],[4,16],[2,19],[3,26],[12,26],[21,26],[25,25],[34,24],[34,19],[35,6],[12,4],[8,4],[5,5],[19,7],[27,3],[23,22],[27,24],[34,4],[23,25]])if(s.rows[y]?.[x]==='n')prop('pine-snow',x,y,1,1,'p');
      for(const [x,y] of [[3,8],[4,11],[4,18],[11,24],[23,24],[34,21],[34,12],[33,8],[26,2],[7,5]])if(s.rows[y]?.[x]==='n')prop('rocks-snow',x,y,1,1,'R');
      for(const [x,y] of [[4,8],[2,9],[3,9],[4,9],[2,10],[3,10],[4,10],[2,11],[3,11],[35,11],[3,12],[35,12]])rect(s,x,y,1,1,'c');
      const decor=(type,x,y,scale=.7)=>{if(['n','d'].includes(s.rows[y]?.[x]))prop(type,x,y,1,1,s.rows[y][x],{decor:true,scale});};
      for(const [x,y] of [[7,12],[10,9],[13,5],[15,11],[21,18],[23,21],[26,16],[32,20],[11,24],[20,25],[32,27]])decor('tundra-grass',x,y,.58);
      decor('lantern',11,16,.65);decor('lantern',20,10,.72);decor('lantern',29,10,.7);decor('lantern',26,18,.7);decor('lantern',17,17,.72);
    });
    skaal.art='img/scenes/skaal-city-v4.webp';
    const telMithryn=settlement('tel-mithryn','Тель-Митрин','Схолстейм','ash',37,28,[
      ['tower','Тель-Митрин',23,5,9,8,'dwemer','palace',[27,13]],
      ['apothecary','Аптека Тель- Митрина',8,8,6,5,'wood','alchemy',[11,13]],
      ['steward','Дом Управителя',16,17,5,4,'wood','house',[18,16]],
      ['kitchen','Кухня Тель-Митрина',25,18,6,4,'wood','house',[28,17]]
    ],s=>{
      s.geometryRevision=3;
      // Coastal Telvanni outpost: the four actual building portals remain
      // identical. Natural cliffs/shoreline, not a strip of masonry.
      polygon(s,[[0,0],[36,0],[36,4],[32,5],[29,3],[24,4],[20,5],[16,3],[12,4],[8,3],[5,6],[1,8],[0,8]],'c');
      polygon(s,[[14,27],[19,25],[24,25],[27,24],[30,22],[33,20],[36,17],[36,27]],'W');
      polygon(s,[[32,4],[36,4],[36,17],[34,19],[32,16],[33,12]],'c');
      rect(s,26,3,4,1,'c');rect(s,23,4,7,1,'c');rect(s,32,8,1,3,'c');
      route(s,[[2,23],[6,21],[12,17],[18,16],[24,15],[27,13]],1.15,'d','g');
      route(s,[[11,13],[12,16],[14,17]],.80,'d','g');
      route(s,[[18,16],[22,15],[28,17]],.78,'d','g');
      // These actual blocked footprints support the overhanging mushroom
      // silhouettes on the static artistic layer. No invisible obstruction.
      s.fungalGroves=[[3,3,3,2],[6,5,3,2],[13,3,4,2],[19,3,4,2],[30,3,3,2],[3,12,3,2],[5,16,3,2],[32,11,3,2],[11,22,3,2],[31,21,2,2]];
      for(const [x,y,w,h] of s.fungalGroves)if(Array.from({length:h},(_,j)=>Array.from({length:w},(_,i)=>s.rows[y+j]?.[x+i])).flat().every(c=>['g','c'].includes(c)))rect(s,x,y,w,h,'c');
      s.fungalGroves=s.fungalGroves.filter(([x,y,w,h])=>Array.from({length:h},(_,j)=>Array.from({length:w},(_,i)=>s.rows[y+j]?.[x+i])).flat().every(c=>c==='c'));
      s.featureProps=[];
      const prop=(type,x,y,w=1,h=1,char='Q',opts={})=>{
        if(!Array.from({length:h},(_,j)=>Array.from({length:w},(_,i)=>s.rows[y+j]?.[x+i])).flat().every(c=>['g','d','.'].includes(c)))return;
        rect(s,x,y,w,h,char);const cells=[];for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.push({x:xx,y:yy});s.featureProps.push({type,x,y,w,h,char,cells,...opts});
      };
      // Informal graveyard above the water; no loot container or quest
      // is automatically attached to these scenic memorial stones.
      for(const [x,y] of [[22,23],[24,22]])prop('rocks-ash',x,y,1,1,'R');
      prop('rocks-ash',26,22,1,1,'R');
      // These three veins are scenery, not mining nodes or automatic loot.
      s.heartStones=[[26,22,1.3,1],[34,16,1.35,0],[32,20,1.25,0]];
      rect(s,34,16,1,1,'c');rect(s,32,20,1,1,'c');
      point(s,'heart-stone','Сердечный камень',27,22,28,23.4);
      point(s,'graveyard','Малое кладбище над морем',23,22);
      for(const [x,y] of [[12,14],[18,15],[27,14],[28,16],[22,21]])prop('dunmer-lantern',x,y,1,1,s.rows[y][x],{decor:true,scale:.82});
      for(const [x,y] of [[5,9],[7,20],[12,7],[20,8],[30,15],[14,24],[22,7]])prop('rocks-ash',x,y,1,1,'R');
      point(s,'tower-path','Подъём к башне',27,15);
      s.fungalRamps=[{door:'tower',x:27,y:13,length:2,dir:'south'},{door:'apothecary',x:11,y:13,length:2,dir:'south'},{door:'steward',x:18,y:16,length:2,dir:'north'},{door:'kitchen',x:28,y:17,length:2,dir:'north'}];
    });
    telMithryn.art='img/scenes/tel-mithryn-city-v5.webp';
    // Helpers for authoring separate settlement geometry.
    function diskUnused(s){rect(s,s.w-5,3,2,3,'c');}
    // Visual upgrades do not change the remaining capital coordinates.
    for(const scene of scenes){
        if(!scene.art)scene.art='img/scenes/'+scene.id+'-v2.webp';
    }

    function get(id){return scenes.find(s=>s.id===id)||null;}
    function grid(id){
        const s=get(id);if(!s)throw Error('Неизвестная сцена '+id);
        if(!cache.has(id))cache.set(id,D.makeGrid(s).grid);
        // Земля неизменяема. Токены городов живут отдельно от боевой сетки.
        return cache.get(id);
    }
    function audit(){
        const errors=[],ids=new Set();
        for(const s of scenes){
            if(ids.has(s.id))errors.push('duplicate '+s.id);ids.add(s.id);
            let g;try{g=grid(s.id);}catch(e){errors.push(s.id+': '+e.message);continue;}
            const entry=s.points.find(p=>p.id===s.entry);
            for(const p of [...s.points,...s.portals]){
                if(!G.passable(g,p.x,p.y)||G.pathFeet(g,entry,p,null,g.w*g.h*5)===null)errors.push(s.id+'/'+p.id+' недоступна '+p.x+','+p.y);
            }
            const links=new Set();
            for(const p of s.portals){
                const target=get(p.toScene),back=target?.portals.find(q=>q.id===p.toPortal);
                if(links.has(p.id)||target?.cityId!==s.cityId||!back||back.toScene!==s.id||back.toPortal!==p.id)errors.push(s.id+'/'+p.id+' некорректная связь');
                links.add(p.id);
            }
            for(const b of s.buildings)for(let y=b.y;y<b.y+b.h;y++)for(let x=b.x;x<b.x+b.w;x++)if(G.passable(g,x,y))errors.push(s.id+'/'+b.id+' проходимая кровля '+x+','+y);
        }
        for(const city of cities){
            const visited=new Set(),queue=[city.root];
            while(queue.length){const id=queue.shift(),s=get(id);if(visited.has(id)||!s||s.cityId!==city.id)continue;visited.add(id);s.portals.forEach(p=>queue.push(p.toScene));}
            for(const s of scenes)if(s.cityId===city.id&&!visited.has(s.id))errors.push('Несвязанная сцена '+s.id);
        }
        return errors;
    }
    window.MareCityMaps={version:3,sceneVersion:id=>get(id)?.geometryRevision||(['solitude','falkreath'].includes(get(id)?.cityId)?2:1),cities,scenes,get,grid,audit};
    D.scenes.push(...scenes);
})();
