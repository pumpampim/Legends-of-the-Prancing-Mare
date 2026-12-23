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
        const cfg=custom||interiors[b.kind||'house'],s=make(out.cityId,out.cityId+'-'+b.id,b.name,custom?'Интерьер · по устройству оригинала':'Интерьер · пробная планировка',cfg.w,cfg.h,cfg.surface,'.',out.theme,true);
        s.propKind=b.kind||'house';
        rect(s,0,0,s.w,1,'#');rect(s,0,s.h-1,s.w,1,'#');rect(s,0,0,1,s.h,'#');rect(s,s.w-1,0,1,s.h,'#');
        for(const [x,y,w,h] of cfg.furniture)rect(s,x,y,w,h,'Q');
        for(const [x,y,w,h] of cfg.partitions||[])rect(s,x,y,w,h,'#');
        if(cfg.hearth)rect(s,cfg.hearth[0],cfg.hearth[1],1,1,'F');
        const x=Math.floor(s.w/2),y=s.h-2;
        point(s,'entry','Выход',x,y);point(s,'interior-centre','Внутри',x,Math.floor(s.h/2));
        // Центр не должен попадать в мебель; это только ориентир, не действие.
        if(s.rows[Math.floor(s.h/2)][x]!=='.')s.points.pop();
        for(const [id,name,px,py] of cfg.notable||[])point(s,id,name,px,py);
        if(['whiterun','solitude','falkreath'].includes(out.cityId))s.art='img/scenes/'+s.id+'-v'+({whiterun:'151',solitude:'16',falkreath:'17'}[out.cityId])+'.webp';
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
    // 1.6 — Солитьюд: рынок внизу, Мрачный замок выше на северо-западе,
    // узкая длинная гряда жилых улиц к Синему дворцу и отдельный спуск в порт.
    const sol=make('solitude','solitude-city','Солитьюд','Столица Хаафингара · на каменной арке',64,44,'stone','c','solitude');
    polygon(sol,[[3,35],[3,15],[8,6],[17,3],[27,5],[31,12],[32,19],[38,16],[47,18],[52,20],[59,20],[63,26],[63,35],[58,40],[50,39],[43,37],[34,33],[27,34],[24,40],[13,40],[5,38]],'g');
    cityWall(sol);
    // Внешние стены и внутренний двор крепости. Дороги не являются единственными проходимыми клетками.
    route(sol,[[3,34],[8,31],[13,29],[17,27],[21,26],[24,21],[24,16],[22,10]],2,'.','g');
    route(sol,[[17,27],[23,28],[29,27],[35,26],[41,27],[48,29],[54,29],[59,29]],2,'.','g');
    route(sol,[[14,22],[13,17],[12,11],[19,9],[24,12],[27,18]],1.5,'.','g');
    route(sol,[[20,29],[22,34],[22,37]],1.4,'.','g');
    route(sol,[[37,26],[37,22],[46,22]],1.25,'.','g');
    route(sol,[[5,17],[9,17],[15,17],[19,18],[23,18],[29,18]],.5,'#','g');
    rect(sol,22,17,4,3,'s');rect(sol,3,33,3,3,'.');
    point(sol,'entry','Главные ворота',4,34);point(sol,'execution','Площадь казней',8,30);rect(sol,7,30,1,1,'Q');
    point(sol,'market','Рынок',15,27);rect(sol,16,28,1,1,'R');rect(sol,13,26,1,1,'m');rect(sol,18,26,1,1,'m');rect(sol,15,29,1,1,'m');
    point(sol,'castle-court','Двор Мрачного замка',18,12);point(sol,'avenues','Жилые улицы',38,27);
    point(sol,'homeless','Городская улица',32,27);point(sol,'port-gate','Путь к докам и конюшням',4,35);
    point(sol,'south-gate','Южные ворота / мельница',22,37);
    addBuildings(sol,[
        ['castle-dour','Мрачный замок',7,7,9,7,'fort','palace',[16,11]],
        ['emperor-tower','Императорская башня',17,5,5,5,'fort','palace',[19,10]],
        ['temple','Храм Богов',24,8,5,7,'stone','chapel',[26,15]],
        ['thalmor','Штаб Талмора',16,13,5,4,'fort','palace',[19,12]],
        ['blacksmith','Кузница',9,20,5,4,'red','smith',[11,24]],
        ['fletcher','Мастер по изготовлению луков',15,20,4,4,'red','shop',[17,24]],
        ['winking-skeever','Таверна Смеющаяся крыса',5,24,5,5,'red','tavern',[10,27]],
        ['radiant-raiment','Сияющие одежды',8,33,5,4,'red','shop',[10,32]],
        ['angeline','Ароматы Анжелины',14,32,5,4,'red','alchemy',[16,31]],
        ['bits-pieces','Всякая всячина',20,23,4,4,'red','shop',[20,27]],
        ['jaree-ra','Дом Джари-Ра',13,17,4,3,'red','house',[15,16]],
        ['hall-dead','Зал мёртвых',26,28,6,4,'stone','chapel',[29,27]],
        ['vittoria','Дом Виттории Вичи',29,21,5,4,'red','house',[31,25]],
        ['proudspire','Высокий шпиль',35,19,5,5,'red','house',[37,24]],
        ['bryling','Дом Брюлин',36,29,5,4,'red','house',[38,28]],
        ['erikur','Дом Эрикура',42,20,5,4,'red','house',[44,24]],
        ['addvar','Дом Аддвара',42,31,4,4,'red','house',[44,30]],
        ['evette','Дом Иветты Сан',48,22,4,4,'red','house',[49,26]],
        ['jeyla','Дом Джейлы',47,32,4,4,'red','house',[49,31]],
        ['bards','Коллегия бардов',53,21,5,6,'red','palace',[55,27]],
        ['blue-palace','Синий дворец',55,31,7,7,'blue','palace',[58,30]],
        ['windmill','Мельница у южных ворот',18,36,3,3,'wood',null,[21,37]]
    ]);
    // Forge, temple courtyard, graveyard and upper arch. No NPC mechanics yet.
    rect(sol,8,22,1,1,'F');point(sol,'forge','Кузница Бейранда',8,23);
    for(const [x,y] of [[25,31],[27,32],[29,33],[31,33],[33,31]])if(sol.rows[y][x]==='g')rect(sol,x,y,1,1,'v');
    point(sol,'catacombs','Катакомбы · вход в данж',32,29);
    point(sol,'temple-court','Двор храма',27,16);point(sol,'palace-court','Двор Синего дворца',59,29);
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
    connect(sol,'city-road','Выйти к дороге и докам',4,35,port,'city-gate','Подняться в Солитьюд',4,10);
    connect(sol,'south-road','Спуститься по лестнице в порт',22,37,port,'south-gate','Подняться к мельнице',27,15);
    sol.art='img/scenes/solitude-city-v16.webp';port.art='img/scenes/solitude-harbor-v16.webp';
    seal(sol);seal(port);

    // 1.7 Фолкрит — открытая лесная деревня с воротами с двух сторон,
    // изгибом главной дороги, двором ярла, фермерскими полями и кладбищем.
    const fal=make('falkreath','falkreath-city','Фолкрит','Лесной город · дорога, ферма и кладбище',53,37,'dirt','g','falkreath');border(fal);
    route(fal,[[2,24],[8,23],[15,21],[21,19],[27,18],[33,19],[40,16],[45,13],[51,12]],1.5,'.');
    route(fal,[[18,20],[19,14],[22,11],[25,8]],1.2,'d');
    route(fal,[[30,19],[31,25],[28,29],[24,32]],1.2,'d');
    route(fal,[[40,16],[42,22],[45,26],[48,29]],1.2,'d');
    route(fal,[[8,23],[8,16],[12,12]],1.2,'d');
    // Открытые палисады охраняют вход, но не превращают деревню в крепость.
    rect(fal,4,19,1,3,'#');rect(fal,4,25,1,4,'#');rect(fal,49,7,1,3,'#');rect(fal,49,14,1,4,'#');
    point(fal,'entry','Западная дорога',2,24);point(fal,'east-road','Восточная дорога',51,12);
    addBuildings(fal,[
        ['longhouse','Длинный дом ярла',23,3,11,6,'hall','palace',[28,9]],
        ['barracks','Казармы Фолкрита',35,6,6,5,'wood','house',[37,11]],
        ['grave-concoctions','Мертвым припарки',36,13,5,3,'wood','alchemy',[38,16]],
        ['lod','Дом Лода',30,13,5,4,'wood','smith',[32,17]],
        ['gray-pine','Товарный склад «Серые сосны»',21,14,6,4,'wood','shop',[24,18]],
        ['dead-mans-drink','Мертвецкий мёд',16,23,8,5,'hall','tavern',[20,22]],
        ['corpselight','Ферма «Свеча покойника»',35,24,6,4,'wood','farm',[40,23]],
        ['dengeir','Дом Денгейра',12,13,6,4,'wood','house',[16,17]],
        ['hall-dead','Зал мёртвых',23,29,6,4,'wood','chapel',[26,28]],
        ['deadwood','Лесопилка «Сухостой»',7,9,7,4,'wood','warehouse',[10,13]]
    ]);
    rect(fal,33,18,1,1,'F');point(fal,'forge','Кузница Лода',32,18);
    rect(fal,36,29,7,5,'f');rect(fal,43,27,6,6,'f');
    point(fal,'fields','Фермерские поля',39,30);point(fal,'cemetery','Кладбище',30,30);
    // Несколько рядов могил и проходы между ними.
    for(const y of [26,28,31,33])for(const x of [19,21,30,32])if(fal.rows[y][x]==='g')rect(fal,x,y,1,1,'v');
    point(fal,'catacombs','Катакомбы · вход в данж',24,28);
    // Ручные поля рельефа; сосны перекрывают только отмеченные клетки.
    for(let y=2;y<fal.h-2;y++)for(let x=2;x<fal.w-2;x++){
        const edge=x<6||x>46||y<7||y>32, grove=x<16&&y>25||x>43&&y<9||x<21&&y<9;
        if(fal.rows[y][x]==='g'&&(edge||grove)&&((Math.imul(x*374761393^y*668265263,1274126177)>>>0)%11<4))fal.rows[y][x]='p';
    }
    fal.art='img/scenes/falkreath-city-v17.webp';seal(fal);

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
    rect(wh,8,47,1,1,'F');point(wh,'forge','Кузница Адрианны',9,47);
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
    point(canal,'entry','Лестница наверх',5,3);point(canal,'ratway','Вход в Крысиную нору · вход в данж',27,17);point(canal,'flagon','Путь к Буйной фляге · вход в данж',28,19);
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
        ['cidna','Шахта Сидна · вход в данж',7,26,6,4,'stone',null,[10,25]],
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
        ['quicksilver','Ртутная шахта · вход в данж',2,14,4,3,'stone',null,[6,15]],
        ['iron-breaker','Железорудная шахта · вход в данж',37,24,5,4,'stone',null,[37,23]]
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
    point(college,'entry','Мост в город',15,25);point(college,'court','Двор Коллегии',15,15);point(college,'midden','Вход в Мидден · вход в данж',19,21);
    addBuildings(college,[
        ['elements','Зал стихий',11,5,10,6,'blue','palace',[15,11]],
        ['attainment','Зал достижений',5,12,7,7,'fort','palace',[12,15]],
        ['countenance','Зал поддержки',20,12,7,7,'fort','palace',[19,15]],
        ['archmage','Покои архимага и Арканеум',12,18,7,3,'blue','palace',[15,21]]
    ]);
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
        for(const [bid,label,x,y,bw,bh,roof,kind,door] of layout)building(s,bid,label,x,y,bw,bh,roof,kind,door);
        cities.push({id,name,hold,root:s.id});
        s.art='img/scenes/'+s.id+'-v2.webp';seal(s);return s;
    }
    const riverRoad=(s)=>{route(s,[[2,s.h-5],[9,s.h-9],[17,s.h-11],[s.w-3,8]],1.5,'d');};
    const edgeForest=(s)=>{for(let y=2;y<s.h-2;y++)for(let x=2;x<s.w-2;x++)if(s.rows[y][x]==='g'&&(x<5||x>s.w-6||y<5||y>s.h-6)&&((Math.imul(x*374761393^y*668265263,1274126177)>>>0)%11<3))s.rows[y][x]='p';};
    settlement('riverwood','Ривервуд','Вайтран','falkreath',42,30,[
      ['sleeping-giant','Таверна «Спящий великан»',20,8,7,5,'hall','tavern',[23,13]],
      ['riverwood-trader','Ривервудский торговец',12,12,5,4,'wood','shop',[15,16]],
      ['alvor','Кузница Алвора',26,15,5,4,'wood','smith',[28,14]],
      ['sawmill','Лесопилка',7,7,7,4,'wood','warehouse',[10,11]],
      ['gerdur','Дом Гердур',17,17,5,3,'wood','house',[20,21]],
      ['faendal','Дом Фендала',32,9,5,3,'wood','house',[34,12]],
      ['sven','Дом Свена и Хильде',10,21,5,4,'wood','house',[12,20]]
    ],s=>{route(s,[[3,3],[7,10],[6,16],[10,27]],2,'W');rect(s,5,13,5,3,'k');riverRoad(s);rect(s,31,16,1,1,'F');point(s,'forge','Кузница',31,17);point(s,'bridge','Мост через Белую реку',8,14);edgeForest(s);});
    settlement('rorikstead','Рорикстед','Вайтран','whiterun',36,27,[
      ['frostfruit','Таверна Мороженый фрукт',9,9,7,5,'hall','tavern',[12,14]],
      ['cowflop','Ферма Коровья лепешка',24,15,5,3,'wood','farm',[26,14]],
      ['rorik','Поместье Рорика',22,4,8,5,'hall','house',[25,9]],
      ['lemkil','Дом Лемкила',10,19,5,4,'wood','house',[13,18]]
    ],s=>{riverRoad(s);rect(s,20,19,12,5,'f');rect(s,4,5,5,7,'f');point(s,'fields','Фермерские поля',23,20);});
    settlement('ivarstead','Айварстед','Рифт','riften',40,30,[
      ['vilemyr','Таверна «Вайлмир»',12,10,7,5,'hall','tavern',[15,15]],
      ['mill','Лесопилка Тембы Широкой Руки',25,9,7,4,'wood','warehouse',[28,13]],
      ['fellstar','Ферма «Звездопад»',8,19,6,4,'wood','farm',[11,18]],
      ['narfi','Разрушенный дом Нарфи',31,19,4,3,'wood','house',[32,18]],
      ['klimmek','Дом Климмека',20,20,5,4,'wood','house',[22,19]]
    ],s=>{route(s,[[2,6],[9,6],[21,6],[34,6],[36,22]],2,'W');rect(s,19,3,3,8,'k');riverRoad(s);point(s,'path-high','Путь к Высокому Хротгару',20,3);edgeForest(s);});
    settlement('shors-stone','Камень Шора','Рифт','riften',32,25,[
      ['filnjar','Дом Филньяра',8,8,5,4,'wood','smith',[10,12]],
      ['odfel','Дом Одфела',19,7,5,4,'wood','house',[21,11]],
      ['sylgja','Дом Сульги',15,17,5,4,'wood','house',[17,16]],
      ['redbelly','Красная шахта · вход в данж',25,14,4,4,'stone',null,[24,16]]
    ],s=>{riverRoad(s);rect(s,13,10,1,1,'F');point(s,'forge','Кузница Филньяра',13,12);edgeForest(s);});
    settlement('darkwater','Чёрный Брод','Истмарк (Виндхельм)','whiterun',30,24,[
      ['goldenrock','Шахта Золотая Скала · вход',21,7,5,4,'stone',null,[23,11]],
      ['verner','Дом Вернера и Аннеке',10,13,6,4,'wood','house',[13,17]]
    ],s=>{route(s,[[3,4],[8,7],[14,7],[27,4]],2,'W');riverRoad(s);rect(s,15,20,9,2,'f');edgeForest(s);});
    settlement('kynesgrove','Роща Кин','Истмарк (Виндхельм)','falkreath',32,26,[
      ['braidwood','Таверна «Деревянное кружево»',10,10,7,5,'hall','tavern',[13,15]],
      ['steamscorch','Шахта Горячий Пар · вход',23,7,5,4,'stone',null,[25,11]]
    ],s=>{riverRoad(s);diskUnused(s);edgeForest(s);});
    settlement('dragon-bridge','Драконий Мост','Солитьюд (Хаафингар)','solitude',38,29,[
      ['penitus','Пост Пенитус Окулатус',20,7,7,5,'fort','house',[23,12]],
      ['four-shields','Таверна «Четыре Щита»',10,11,7,5,'hall','tavern',[13,16]],
      ['lylveve','Дом семьи Лилвив',22,19,5,4,'wood','house',[24,18]],
      ['horgeir','Дом Хоргейра',30,11,5,4,'wood','house',[32,15]]
    ],s=>{route(s,[[3,4],[9,7],[12,8],[18,10],[29,2]],2,'W');rect(s,17,6,4,6,'k');riverRoad(s);point(s,'bridge','Драконий мост',18,8);edgeForest(s);});
    settlement('kyneswood','Деревня Лесная','Рифт','riften',28,23,[
      ['home','Жилой дом',9,8,5,4,'wood','house',[11,12]],
      ['farm','Фермерское хозяйство',18,13,5,4,'wood','farm',[20,17]]
    ],s=>{riverRoad(s);rect(s,17,18,8,3,'f');point(s,'residents','Жители',13,14);edgeForest(s);});
    settlement('karthwasten','Картвастен','Маркарт (Предел)','markarth',38,29,[
      ['left-hand','Шахта Левая Рука · вход',4,5,5,3,'stone',null,[7,8]],
      ['dae','Дом Дэре',11,10,5,4,'wood','house',[13,14]],
      ['miners-one','Бараки шахтёров',19,9,6,4,'wood','house',[22,13]],
      ['skaggi','Дом Скагги',27,10,5,4,'wood','house',[29,14]],
      ['hall','Картвастен-холл',15,18,8,5,'hall','palace',[19,17]],
      ['sanuarach','Шахта Сануарах · вход',30,4,5,3,'stone',null,[32,7]],
      ['miners-two','Бараки шахтёров',27,20,6,4,'wood','house',[30,19]],
      ['enmon','Дом Энмона',5,19,5,4,'wood','house',[7,18]]
    ],s=>{riverRoad(s);rect(s,2,2,34,2,'c');rect(s,17,4,1,1,'F');point(s,'smithy','Кузница',17,5);});
    settlement('dawnstar-outskirts','Окрестности Данстара','Белый берег (Данстар)','snow',44,30,[
      ['nightgate','Таверна Ночные Ворота',8,8,8,5,'snow','tavern',[12,13]],
      ['loreius','Ферма Лорея',24,13,7,4,'snow','farm',[27,17]],
      ['anga','Деревня Анга',34,7,6,4,'snow','house',[37,11]]
    ],s=>{riverRoad(s);rect(s,23,18,10,5,'f');point(s,'road','Дорога по владению',20,19);});
    settlement('raven-rock','Рейвен-Рок (Бастион)','Схолстейм','ash',51,34,[
      ['morvayn','Поместье Морвейна',8,6,7,5,'stone','house',[11,11]],
      ['severin','Поместье Северин',20,6,6,4,'stone','house',[23,10]],
      ['retching-netch','Таверна Пьяный нетч',16,15,7,4,'hall','tavern',[19,19]],
      ['ienth','Ферма Иентов',8,20,6,4,'wood','farm',[11,19]],
      ['temple','Храм',33,8,6,6,'stone','chapel',[35,14]],
      ['bulwark','Бастион',43,6,5,18,'fort','palace',[42,15]],
      ['alor','Дом Алора',27,14,4,4,'stone','house',[29,18]],
      ['glover','Дом Гловера Меллори',33,20,5,4,'stone','smith',[35,19]],
      ['caerellius','Дом Кареллия',23,24,5,4,'stone','house',[25,23]],
      ['abandoned','Заброшенное здание',17,25,4,4,'stone','house',[19,24]],
      ['morvayn-tomb','Родовая гробница Морвейна · вход',5,14,4,3,'stone',null,[9,15]],
      ['ulen-tomb','Родовая гробница Улена · вход',27,6,4,3,'stone',null,[29,9]],
      ['prison','Тюрьма Бастиона · вход',38,25,5,4,'fort',null,[40,24]],
      ['mine','Шахта Вороньей Скалы · вход',39,3,4,3,'stone',null,[38,5]]
    ],s=>{rect(s,2,2,44,2,'c');route(s,[[3,29],[12,29],[16,23],[31,22],[41,19]],2,'d');rect(s,2,25,12,7,'W');rect(s,2,28,13,2,'k');point(s,'harbor','Гавань',13,28);point(s,'market','Рынок',24,20);});
    settlement('skaal','Деревня Скаалов','Схолстейм','snow',38,29,[
      ['great-hall','Большой зал',15,4,9,5,'snow','palace',[19,9]],
      ['baldor','Дом Бальдора Железный крой',7,10,5,4,'snow','smith',[9,14]],
      ['morwen','Дом Морузн',25,9,5,4,'snow','house',[27,13]],
      ['wulf','Дом Вульфа Дикая Кровь',6,18,5,4,'snow','house',[8,17]],
      ['deor','Дом Деора Дровосека',15,20,5,4,'snow','house',[17,19]],
      ['oslaf','Дом Ослафа',28,18,5,4,'snow','house',[30,17]],
      ['shaman','Хижина шамана',28,3,5,4,'snow','house',[29,7]],
      ['edla','Дом Эдлы',16,12,5,4,'snow','house',[19,16]]
    ],s=>{riverRoad(s);rect(s,12,15,1,1,'F');point(s,'forge','Кузница',13,15);});
    settlement('tel-mithryn','Тель-Митрин','Схолстейм','ash',37,28,[
      ['tower','Тель-Митрин',23,5,9,8,'dwemer','palace',[27,13]],
      ['apothecary','Аптека Тель- Митрина',8,8,6,5,'wood','alchemy',[11,13]],
      ['steward','Дом Управителя',16,17,5,4,'wood','house',[18,16]],
      ['kitchen','Кухня Тель-Митрина',25,18,6,4,'wood','house',[28,17]]
    ],s=>{riverRoad(s);rect(s,2,2,30,2,'c');point(s,'tower-path','Подъём к башне',27,15);});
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
    window.MareCityMaps={version:3,sceneVersion:id=>['solitude','falkreath'].includes(get(id)?.cityId)?2:get(id)?.geometryRevision||1,cities,scenes,get,grid,audit};
    D.scenes.push(...scenes);
})();
