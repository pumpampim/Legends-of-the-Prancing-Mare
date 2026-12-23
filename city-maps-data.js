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
        }[b.id]:null;
        const cfg=custom||interiors[b.kind||'house'],s=make(out.cityId,out.cityId+'-'+b.id,b.name,custom?'Интерьер · по устройству оригинала':'Интерьер · пробная планировка',cfg.w,cfg.h,cfg.surface,'.',out.theme,true);
        rect(s,0,0,s.w,1,'#');rect(s,0,s.h-1,s.w,1,'#');rect(s,0,0,1,s.h,'#');rect(s,s.w-1,0,1,s.h,'#');
        for(const [x,y,w,h] of cfg.furniture)rect(s,x,y,w,h,'Q');
        for(const [x,y,w,h] of cfg.partitions||[])rect(s,x,y,w,h,'#');
        if(cfg.hearth)rect(s,cfg.hearth[0],cfg.hearth[1],1,1,'F');
        const x=Math.floor(s.w/2),y=s.h-2;
        point(s,'entry','Выход',x,y);point(s,'interior-centre','Внутри',x,Math.floor(s.h/2));
        // Центр не должен попадать в мебель; это только ориентир, не действие.
        if(s.rows[Math.floor(s.h/2)][x]!=='.')s.points.pop();
        for(const [id,name,px,py] of cfg.notable||[])point(s,id,name,px,py);
        if(out.cityId==='whiterun')s.art='img/scenes/'+s.id+'-v151.webp';
        connect(out,'door-'+b.id,'Войти: '+b.name,b.dx,b.dy,s,'exit','Выйти на улицу',x,y);
        return seal(s);
    }
    function building(s,id,name,x,y,w,h,roof,kind='house',door){
        const [dx,dy]=door||[x+Math.floor(w/2),y+h];
        if(s.buildings.some(b=>x<b.x+b.w&&x+w>b.x&&y<b.y+b.h&&y+h>b.y))throw Error('Здания пересеклись: '+s.id+'/'+id);
        const b={id,name,x,y,w,h,roof,kind,dx,dy};s.buildings.push(b);rect(s,x,y,w,h,'H');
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

    // Солитьюд: крепость и рынок к западу, жилые улицы и Синий дворец к востоку.
    const sol=make('solitude','solitude-city','Солитьюд','Столица Хаафингара · на каменной арке',56,34,'stone','c','solitude');
    rect(sol,2,13,23,18,'.');rect(sol,5,4,22,19,'.');rect(sol,23,10,31,16,'.');rect(sol,34,7,19,9,'.');rect(sol,20,19,15,10,'.');cityWall(sol);
    rect(sol,2,23,4,3,'.');rect(sol,12,21,6,3,'.');rect(sol,21,15,3,6,'s');rect(sol,43,17,2,3,'s');
    point(sol,'entry','Главные ворота',3,24);point(sol,'market','Рынок',14,22);point(sol,'execution','Площадь казней',9,22);
    rect(sol,12,21,1,1,'m');rect(sol,17,21,1,1,'m');rect(sol,12,23,1,1,'m');
    building(sol,'castle-dour','Мрачный замок',7,5,7,5,'fort','palace',[10,10]);
    building(sol,'emperor-tower','Императорская башня',16,5,4,4,'fort','palace',[17,9]);
    building(sol,'temple','Храм Богов',21,5,5,4,'stone','chapel',[23,9]);
    building(sol,'blacksmith','Кузница',7,11,5,3,'red','smith',[9,14]);rect(sol,12,13,1,1,'F');
    building(sol,'fletcher','Мастер по изготовлению луков',14,11,4,3,'red','shop',[16,14]);
    building(sol,'winking-skeever','Таверна Смеющаяся крыса',4,17,5,4,'red','tavern',[6,21]);
    building(sol,'bits-pieces','Всякая всячина',10,17,4,3,'red','shop',[12,20]);
    building(sol,'angeline','Ароматы Анжелины',15,17,5,3,'red','alchemy',[17,20]);
    building(sol,'radiant-raiment','Сияющие одежды',6,25,5,4,'red','shop',[8,24]);
    building(sol,'hall-dead','Зал мёртвых',20,24,5,3,'stone','chapel',[22,23]);
    building(sol,'addvar','Дом Аддвара',25,11,4,4,'red','house',[27,15]);
    building(sol,'bryling','Дом Брюлин',30,11,4,4,'red','house',[32,15]);
    building(sol,'erikur','Дом Эрикура',35,8,4,4,'red','house',[37,12]);
    building(sol,'vittoria','Дом Виттории Вичи',40,8,4,4,'red','house',[42,12]);
    building(sol,'jeyla','Дом Джейлы',26,22,4,3,'red','house',[28,21]);
    building(sol,'evette','Дом Иветты Сан',31,22,3,3,'red','house',[32,21]);
    building(sol,'proudspire','Высокий шпиль',35,21,4,4,'red','house',[37,20]);
    building(sol,'bards','Коллегия бардов',36,14,6,4,'red','palace',[39,18]);
    building(sol,'blue-palace','Синий дворец',46,11,7,8,'blue','palace',[46,19]);
    point(sol,'castle-court','Двор замка',13,10);point(sol,'avenues','Жилые улицы',31,17);
    point(sol,'homeless','Городская улица',29,19);point(sol,'port-gate','Путь к докам и конюшням',3,25);

    // Доки и окрестности — тот же город, отдельная высота, а не новый переход отряда.
    const port=make('solitude','solitude-harbor','Доки и окрестности Солитьюда','Причалы, ферма Катлы, конюшни и маяк',56,29,'dirt','g','solitude');
    rect(port,0,0,56,1,'o');rect(port,0,28,56,1,'o');rect(port,0,0,1,29,'o');rect(port,55,0,1,29,'o');
    rect(port,31,1,24,20,'W');rect(port,26,8,7,18,'d');rect(port,3,3,25,3,'d');rect(port,3,3,3,23,'d');
    rect(port,5,17,23,3,'d');rect(port,28,9,21,4,'k');rect(port,31,16,21,3,'k');rect(port,35,12,3,6,'k');
    rect(port,46,19,8,8,'g');rect(port,48,17,3,4,'k');rect(port,12,20,9,5,'f');
    point(port,'entry','Дорога к воротам',4,4);point(port,'docks','Доки',34,10);point(port,'boatman','Лодочник',44,17);
    building(port,'stables','Солитьюд — Конюшни',8,7,7,4,'wood','farm',[11,11]);
    building(port,'katla','Ферма Катлы',8,20,4,4,'wood','farm',[10,19]);
    building(port,'sawmill','Солитьюд — Лесопилка',20,14,5,3,'wood','warehouse',[22,17]);
    building(port,'east-empire','Склад Восточной имперской компании',26,5,5,4,'stone','warehouse',[28,9]);
    building(port,'red-wave','Алая волна',39,9,7,3,'ship','ship',[38,10]);
    building(port,'lighthouse','Солитьюд — Маяк',47,21,6,5,'fort','house',[50,20]);
    point(port,'pier','Пристань',35,17);point(port,'farm-fields','Поля фермы',17,23);
    connect(sol,'city-road','Выйти к дороге и докам',3,25,port,'city-gate','Подняться в Солитьюд',4,4);
    seal(sol);seal(port);

    // Фолкрит — открытый лесной город вдоль дороги, кладбище без городской стены.
    const fal=make('falkreath','falkreath-city','Фолкрит','Лесной город · дорога, ферма и кладбище',38,28,'dirt','g','falkreath');
    rect(fal,0,0,38,1,'o');rect(fal,0,27,38,1,'o');rect(fal,0,0,1,28,'o');rect(fal,37,0,1,28,'o');
    for(let x=1;x<37;x++){
        const center=x<6?14:x<12?13:x<21?14:x<28?15:14;
        rect(fal,x,center-1,1,3,'d');
    }
    rect(fal,17,5,3,10,'d');rect(fal,23,14,3,11,'d');rect(fal,6,14,3,10,'d');
    rect(fal,10,15,23,2,'d');rect(fal,29,21,6,5,'f');
    point(fal,'entry','Западная дорога',2,14);point(fal,'east-road','Восточная дорога',35,14);
    building(fal,'longhouse','Длинный дом ярла',14,2,9,5,'hall','palace',[18,7]);
    building(fal,'dead-mans-drink','Мертвецкий мёд',8,7,7,4,'hall','tavern',[11,11]);
    building(fal,'gray-pine','Товарный склад «Серые сосны»',20,8,5,3,'wood','shop',[22,11]);
    building(fal,'grave-concoctions','Мертвым припарки',28,8,6,3,'wood','alchemy',[30,11]);
    building(fal,'lod','Дом Лода',5,17,5,4,'wood','smith',[8,16]);rect(fal,10,19,1,1,'F');
    building(fal,'dengeir','Дом Денгейра',12,18,6,4,'wood','house',[15,17]);
    building(fal,'hall-dead','Зал мёртвых',21,18,6,3,'wood','chapel',[23,21]);
    building(fal,'corpselight','Ферма «Свеча покойника»',29,17,6,4,'wood','farm',[31,16]);
    point(fal,'forge','Кузница Лода',10,20);point(fal,'cemetery','Кладбище',22,24);point(fal,'fields','Фермерские поля',32,24);
    for(const [x,y] of [[19,23],[21,23],[25,23],[27,23],[19,25],[21,25],[25,25],[27,25]])rect(fal,x,y,1,1,'v');
    for(const [x,y] of [[2,2],[4,3],[6,2],[9,2],[11,4],[25,2],[28,4],[33,2],[35,5],[2,21],[4,24],[7,25],[11,25],[15,26],[18,26],[35,26],[36,22],[36,8],[3,7],[3,10]])rect(fal,x,y,1,1,'p');
    // Рощи плотнее у края; не перекрываем дверные площадки или дорогу.
    for(const [x,y] of [[2,5],[5,5],[4,8],[6,9],[7,4],[12,2],[13,5],[24,4],[26,5],[27,2],[30,3],[34,3],[35,9],[36,11],[2,18],[3,23],[5,25],[8,26],[10,23],[11,24],[14,25],[16,26],[35,24],[36,25]])if(fal.rows[y][x]==='g')rect(fal,x,y,1,1,'p');
    seal(fal);

    function border(s,char='o'){
        rect(s,0,0,s.w,1,char);rect(s,0,s.h-1,s.w,1,char);rect(s,0,0,1,s.h,char);rect(s,s.w-1,0,1,s.h,char);
    }
    const addBuildings=(s,list)=>list.forEach(args=>building(s,...args));

    // Вайтран 1.5.1: трассировка взаимного положения районов и зданий
    // по карте официального руководства (Bethesda/Prima), без копирования
    // её изображения. Реальный игровой масштаб адаптирован к клетке 5 футов.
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
    point(wh,'underforge','Нижняя кузница · вход в данж позже',38,28,39,28.5);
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
    rect(wh,8,47,1,1,'F');point(wh,'forge','Кузница Адрианны',9,47);
    point(wh,'dungeon','Тюрьма Драконьего предела · данж позже',36,38);
    const whOut=make('whiterun','whiterun-approach','Конюшни и дорога Вайтрана','Подступы к городу · тундра',42,30,'dirt','g','whiterun');border(whOut);
    route(whOut,[[38,5],[31,5],[29,9],[24,12],[23,17],[16,20],[9,24],[2,27]],1.5,'d','g');
    rect(whOut,34,2,7,3,'#');rect(whOut,37,4,3,3,'k');rect(whOut,33,7,7,1,'W');rect(whOut,36,7,2,1,'k');
    rect(whOut,26,18,10,7,'f');rect(whOut,5,5,8,6,'f');
    point(whOut,'entry','Подъём к главным воротам',38,5);point(whOut,'carriage','Стоянка повозок',17,20);
    building(whOut,'stables','Конюшни Вайтрана',9,16,7,4,'wood','farm',[16,18]);
    building(whOut,'farm','Ферма Пелагио',26,14,6,3,'wood','farm',[28,17]);
    for(const [x,y] of [[4,15],[7,21],[12,24],[20,6],[24,4],[32,12],[35,26],[39,19],[4,3],[18,28]])rect(whOut,x,y,1,1,'p');
    connect(wh,'outer-gate','К конюшням',4,46,whOut,'inner-gate','Войти в Вайтран',38,5);
    wh.art='img/scenes/whiterun-city-v151.webp';
    whOut.art='img/scenes/whiterun-approach-v151.webp';
    seal(wh);seal(whOut);

    // 1.0 Рифтен — канал отделяет торговые улицы от богатых домов.
    const rif=make('riften','riften-city','Рифтен','Верхние улицы · канал и рынок',52,34,'wood','.', 'riften');border(rif,'#');
    rect(rif,24,3,4,25,'W');rect(rif,23,8,6,3,'k');rect(rif,23,17,6,3,'k');rect(rif,23,26,6,2,'k');
    rect(rif,24,0,4,3,'k');point(rif,'entry','Северные ворота',25,2);point(rif,'market','Рынок и порт',20,15);
    rect(rif,19,14,1,1,'m');rect(rif,22,14,1,1,'m');rect(rif,19,17,1,1,'m');
    rect(rif,29,19,2,3,'g');point(rif,'beggars','Район нищих',29,20);
    addBuildings(rif,[
        ['bee-barb','Таверна (Пчела и Жало)',6,8,7,5,'hall','tavern',[10,13]],
        ['pawned-prawn','Заложенная креветка',15,8,6,3,'wood','shop',[18,11]],
        ['meadery','Медоварня «Чёрный Вереск»',5,15,7,4,'red','warehouse',[8,19]],
        ['scorched-hammer','Обожжённый молот',14,16,5,4,'wood','smith',[16,20]],
        ['orphanage','Благородный сиротский приют',14,23,6,4,'red','palace',[17,22]],
        ['mara','Храм Мары',5,24,7,4,'stone','chapel',[8,23]],
        ['mistveil','Крепость Миствейл',21,28,11,5,'fort','palace',[25,27]],
        ['jail','Рифтен — Тюрьма',13,29,6,4,'stone',null,[16,28]],
        ['black-briar','Поместье «Чёрный Вереск»',32,4,7,4,'red','house',[35,8]],
        ['snow-shod','Поместье Снегоходов',42,4,7,4,'red','house',[45,8]],
        ['marise','Дом Марисы Аравел',33,11,5,3,'wood','house',[35,14]],
        ['romlyn','Дом Ромлина Дрета',42,11,5,3,'wood','house',[44,14]],
        ['haelga','Ночлежка Хельги',33,17,6,4,'hall','tavern',[36,21]],
        ['aerin','Дом Эйрина',42,17,5,3,'wood','house',[44,20]],
        ['bolli','Дом Болли',33,23,5,3,'wood','house',[35,26]],
        ['valindor','Дом Валиндора',42,23,5,3,'wood','house',[44,26]],
        ['hall-dead','Зал мёртвых',36,28,6,4,'stone','chapel',[39,27]]
    ]);
    const canal=make('riften','riften-canal','Рифтен — нижние улицы','Нижний уровень канала · настилы',34,23,'wood','.', 'riften');border(canal,'#');
    rect(canal,10,2,14,19,'W');rect(canal,9,6,16,3,'k');rect(canal,9,15,16,3,'k');rect(canal,2,2,7,19,'k');rect(canal,25,2,7,19,'k');
    point(canal,'entry','Лестница наверх',5,3);point(canal,'ratway','Вход в Крысиную нору · данж позже',27,17);point(canal,'flagon','Путь к Буйной фляге · данж позже',28,19);
    building(canal,'elgrim','Эликсиры Элгрима',2,9,6,5,'wood','alchemy',[5,8]);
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
    point(rif,'canal-stairs','Лестница к нижним улицам',29,21);connect(rif,'down-canal','Спуститься к каналу',29,21,canal,'up-city','Подняться в город',5,3);
    connect(rif,'shore-gate','В порт и к фермам',25,1,shore,'city-gate','Войти в Рифтен',22,3);
    seal(rif);seal(canal);seal(shore);

    // 1.1 Виндхельм — мост, кварталы и заснеженный северный дворец.
    const wind=make('windhelm','windhelm-city','Виндхельм','Каменный и Серый кварталы · Дворец королей',50,36,'snow','n','windhelm');border(wind,'#');
    rect(wind,23,34,4,2,'s');rect(wind,23,8,4,26,'.');rect(wind,4,23,18,5,'.');rect(wind,28,16,20,3,'.');
    point(wind,'entry','Главные ворота',24,34);point(wind,'stone-quarter','Каменный квартал',22,23);point(wind,'gray-quarter','Серый квартал',37,18);point(wind,'market','Рынок',12,25);point(wind,'homeless','Улицы города',30,30);
    rect(wind,9,25,1,1,'m');rect(wind,15,25,1,1,'m');
    addBuildings(wind,[
        ['palace','Администрация (Королевский дворец)',16,2,18,6,'fort','palace',[24,8]],
        ['candlehearth','Таверна Очаг и свеча',17,27,6,5,'snow','tavern',[23,29]],
        ['smith','Дом Кузнеца',5,20,6,3,'snow','smith',[8,23]],
        ['white-phial','Белый флакон',13,20,6,3,'snow','alchemy',[16,23]],
        ['talos','Храм Талоса',6,8,7,5,'stone','chapel',[9,13]],
        ['hall-dead','Зал мертвых',5,15,6,4,'stone','chapel',[8,19]],
        ['cruel-sea','Дом клана Жестокое Море',14,10,7,4,'snow','house',[17,14]],
        ['shatter-shield','Дом клана Расколотый Щит',14,15,7,4,'snow','house',[17,19]],
        ['sadri','Подержанные товары Сандри',30,19,6,4,'snow','shop',[33,23]],
        ['gnisis','Клуб (Новый Гнисис)',38,19,8,4,'snow','tavern',[42,23]],
        ['hlaalu','Дом Белина Хлаалу',30,10,5,4,'snow','house',[32,14]],
        ['aretino','Дом Аретино',38,10,5,4,'snow','house',[40,14]],
        ['brunwulf','Дом Брунвульфа Зимний Простор',30,25,6,4,'snow','house',[33,29]],
        ['niranye','Дом Нирании',38,25,5,4,'snow','house',[40,29]],
        ['atheron','Дом Атерона',44,9,4,4,'snow','house',[46,13]],
        ['viola','Дом Виолы Джордано',40,4,7,4,'snow','house',[43,8]]
    ]);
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

    // 1.2 Маркарт — каменные террасы, ручей, мосты и двемерские ворота.
    const mar=make('markarth','markarth-city','Маркарт','Каменный город · террасы, водопад и древняя крепость',50,34,'stone','c','markarth');
    rect(mar,2,8,45,24,'.');rect(mar,10,3,29,12,'.');rect(mar,45,21,5,3,'.');cityWall(mar);
    rect(mar,46,21,4,3,'.');rect(mar,25,11,3,18,'W');rect(mar,24,14,5,2,'s');rect(mar,24,21,5,2,'s');rect(mar,24,28,5,2,'s');
    rect(mar,14,10,2,7,'W');rect(mar,15,16,2,2,'s');rect(mar,21,9,3,3,'s');
    point(mar,'entry','Двемерские ворота',47,22);point(mar,'market','Рынок',42,22);point(mar,'highside','Верхние террасы',20,10);point(mar,'waterfall','Каменный водопад',16,13);
    rect(mar,40,21,1,1,'m');rect(mar,43,21,1,1,'m');
    addBuildings(mar,[
        ['understone','Администрация · Подкаменная крепость',3,12,11,7,'dwemer','palace',[14,16]],
        ['silver-blood','Таверна «Серебряная Кровь»',37,15,7,4,'dwemer','tavern',[40,19]],
        ['arneleif','Торговая компания «Арнлейф и сыновья»',31,16,5,3,'dwemer','shop',[33,19]],
        ['witch-cure','Ведьмина настойка',31,22,5,3,'dwemer','alchemy',[33,21]],
        ['smith','Кузница Маркарта',30,26,6,4,'dwemer','smith',[33,25]],
        ['warrens','Муравейник',18,24,5,4,'stone','warehouse',[20,23]],
        ['cidna','Шахта Сидна · данж позже',7,26,6,4,'stone',null,[10,25]],
        ['treasury','Сокровищница',12,5,7,4,'dwemer','house',[15,9]],
        ['dibella','Храм Дибеллы',23,4,9,5,'dwemer','chapel',[27,9]],
        ['hall-dead','Зал мёртвых',4,21,5,3,'stone','chapel',[7,20]],
        ['endon','Дом Эндона',18,13,5,4,'dwemer','house',[20,17]],
        ['ogmund','Дом Огмунда',18,19,5,3,'dwemer','house',[20,22]],
        ['smelter-home','Дом смотрителя плавильни',12,21,5,3,'stone','house',[14,24]],
        ['nepos','Дом Непуса',34,5,4,4,'dwemer','house',[36,9]],
        ['pavon','Дом Павона',31,10,5,3,'dwemer','house',[33,13]]
    ]);
    rect(mar,36,26,1,1,'F');point(mar,'smelter','Плавильня',37,27);
    const marOut=make('markarth','markarth-approach','Маркарт — подступы','Дорога, конюшни и ферма Салвиев',34,20,'dirt','g','markarth');border(marOut);
    rect(marOut,2,8,30,4,'d');rect(marOut,17,3,3,16,'d');rect(marOut,23,14,8,4,'f');rect(marOut,1,1,5,6,'c');rect(marOut,28,1,5,5,'c');
    point(marOut,'entry','Дорога к воротам',17,9);point(marOut,'carriage','Стоянка повозок',10,10);
    building(marOut,'stables','Конюшни Маркарта',7,12,7,4,'wood','farm',[10,11]);
    building(marOut,'salvius','Ферма Салвиев',24,5,6,4,'wood','farm',[27,9]);
    connect(mar,'east-gate','К конюшням и ферме',48,22,marOut,'city-gate','Войти в Маркарт',17,9);
    seal(mar);seal(marOut);

    // 1.3 Морфал — дорога на сухом гребне, деревянные настилы над болотом.
    const mor=make('morthal','morthal-city','Морфал','Болотистые берега Хьялмарка · дорога и лесопилка',34,28,'dirt','g','morthal');border(mor);
    rect(mor,1,1,5,25,'W');rect(mor,28,3,5,20,'W');rect(mor,8,1,5,3,'W');rect(mor,23,1,5,4,'W');rect(mor,14,2,5,25,'d');rect(mor,13,3,12,3,'k');rect(mor,6,11,22,2,'d');
    point(mor,'entry','Южная дорога',16,26);point(mor,'mill','Лесопилка',21,4);point(mor,'marsh','Болотистый берег',26,5);
    addBuildings(mor,[
        ['highmoon','Зал высокой Луны',11,21,10,5,'hall','palace',[16,20]],
        ['moorside','Таверна «Верески»',8,13,6,4,'wood','tavern',[14,15]],
        ['thaumaturgist','Хижина Тауматурга',19,13,6,4,'wood','alchemy',[18,15]],
        ['falion','Дом Фалиона',20,7,6,4,'wood','house',[19,9]],
        ['alva','Дом Алвы',8,6,5,4,'wood','house',[13,9]],
        ['jorgen-lami','Дом Йоргена и Лами',6,18,5,3,'wood','house',[11,19]],
        ['thonnir','Дом Тоннира',21,19,6,4,'wood','house',[20,20]]
    ]);
    rect(mor,7,3,5,2,'q');point(mor,'burned-house','Сгоревший дом',12,5);
    for(const [x,y] of [[6,6],[6,9],[26,12],[27,8],[6,17],[7,24],[26,25],[27,26]])if(mor.rows[y][x]==='g')rect(mor,x,y,1,1,'p');
    seal(mor);

    // 1.4 Данстар — северная гавань, две шахты по разные стороны города.
    const dawn=make('dawnstar','dawnstar-city','Данстар','Белый берег · гавань, снег и шахты',44,31,'snow','n','dawnstar');border(dawn);
    rect(dawn,4,1,35,9,'W');rect(dawn,10,10,24,3,'k');rect(dawn,14,6,3,7,'k');rect(dawn,27,6,3,7,'k');rect(dawn,3,13,38,3,'d');rect(dawn,20,15,3,15,'d');
    point(dawn,'entry','Южная дорога',21,29);point(dawn,'harbor','Гавань',22,11);point(dawn,'boatman','Лодочник',28,8);
    addBuildings(dawn,[
        ['white-hall','Белый зал',17,23,10,6,'snow','palace',[21,22]],
        ['windpeak','Таверна «Пик ветров»',13,17,7,4,'snow','tavern',[16,16]],
        ['mortar','Ступка и пестик',24,16,6,3,'snow','alchemy',[27,15]],
        ['fruki','Дом Фруки',5,9,5,4,'snow','house',[10,12]],
        ['rustleif','Дом Рустлейфа',12,9,5,4,'snow','smith',[18,12]],
        ['leigelf','Дом Лейгельфа',5,17,5,4,'snow','house',[7,16]],
        ['irgnir','Дом Иргнир',31,18,5,4,'snow','house',[33,17]],
        ['silus','Дом Сила Весула',30,10,6,3,'snow','house',[33,13]],
        ['beitild','Дом Бейтильд',36,17,5,4,'snow','house',[38,16]],
        ['brina','Дом Брины',9,23,5,4,'snow','house',[14,24]],
        ['quicksilver','Ртутная шахта · данж позже',2,14,4,3,'stone',null,[6,15]],
        ['iron-breaker','Железорудная шахта · данж позже',37,24,5,4,'stone',null,[37,23]]
    ]);
    rect(dawn,18,11,1,1,'F');point(dawn,'smithy','Кузница у гавани',19,11);
    seal(dawn);

    // 1.5 Винтерхолд — разрушенный берег и мост на отдельную скалу Коллегии.
    const win=make('winterhold','winterhold-city','Винтерхолд','Северный город · руины Великого обвала и мост',36,29,'snow','c','winterhold');
    rect(win,6,10,24,18,'n');rect(win,15,1,5,12,'s');rect(win,16,27,4,2,'n');rect(win,16,10,3,18,'d');
    point(win,'entry','Южная дорога',17,27);point(win,'bridge','Мост к Коллегии',17,2);
    rect(win,7,10,5,4,'q');rect(win,22,10,6,4,'q');rect(win,7,23,4,3,'q');
    point(win,'ruins-east','Руины после обвала',22,14);point(win,'ruins-west','Разрушенные дома',12,12);
    addBuildings(win,[
        ['longhouse','Длинный дом ярла',7,16,7,4,'snow','palace',[14,18]],
        ['birna','Товары Бирны',21,16,6,4,'snow','shop',[20,18]],
        ['kraldar','Дом Кралдара',10,21,5,3,'snow','house',[15,23]],
        ['frozen-hearth','Таверна «Замёрзший очаг»',21,22,7,4,'snow','tavern',[20,23]]
    ]);
    const college=make('winterhold','winterhold-college','Коллегия Винтерхолда','Двор магов над Морем Призраков',32,27,'stone','c','winterhold');
    rect(college,4,3,24,21,'.');rect(college,14,23,4,4,'s');cityWall(college);rect(college,14,23,4,4,'s');
    point(college,'entry','Мост в город',15,25);point(college,'court','Двор Коллегии',15,15);point(college,'midden','Вход в Мидден · данж позже',19,21);
    addBuildings(college,[
        ['elements','Зал стихий',11,5,10,6,'blue','palace',[15,11]],
        ['attainment','Зал достижений',5,12,7,7,'fort','palace',[12,15]],
        ['countenance','Зал поддержки',20,12,7,7,'fort','palace',[19,15]],
        ['archmage','Покои архимага и Арканеум',12,18,7,3,'blue','palace',[15,21]]
    ]);
    connect(win,'college-bridge','Перейти мост к Коллегии',17,2,college,'town-bridge','Вернуться в Винтерхолд',15,25);
    seal(win);seal(college);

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
    window.MareCityMaps={version:1,cities,scenes,get,grid,audit};
    D.scenes.push(...scenes);
})();
