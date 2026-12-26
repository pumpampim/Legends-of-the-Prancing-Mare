// Каркас 0.1: данные тестовых локаций, не география настоящих городов Скайрима.
// Координаты и постоянные ID не зависят от подписи/порядка локаций.
(function () {
    const scenes = [
        {
            id: 'demo-courtyard', name: 'Каменная площадь', subtitle: 'Учебная локация · двор и переулки',
            surface: 'stone', entry: 'gate-south', speedFt: 30,
            rows: [
                '################',
                '#ggg...#.......#',
                '#gTg...#..ggg..#',
                '#......#..gTg..#',
                '#..R...#.......#',
                '#......#.......#',
                '#......#.......#',
                '#..............#',
                '#......#.......#',
                '#..g...#..ggg..#',
                '#..g...#.......#',
                '###..###########'
            ],
            points: [
                { id: 'gate-south', name: 'Южные ворота', x: 3, y: 10 },
                { id: 'courtyard', name: 'Каменная площадь', x: 3, y: 6 },
                { id: 'archway', name: 'Проход', x: 7, y: 7 },
                { id: 'alley', name: 'Переулок', x: 11, y: 7 },
                { id: 'well', name: 'Колодец', x: 3, y: 4 }
            ]
        },
        {
            id: 'demo-tavern', name: 'Таверна путника', subtitle: 'Вторая учебная локация · интерьер',
            surface: 'wood', entry: 'door-south', speedFt: 30,
            rows: [
                '############',
                '#RRR..#....#',
                '#.....#....#',
                '#..........#',
                '#..R..#..R.#',
                '#.....#....#',
                '#.....#....#',
                '#..........#',
                '###..#######'
            ],
            points: [
                { id: 'door-south', name: 'Вход', x: 3, y: 7 },
                { id: 'common-room', name: 'Общий зал', x: 3, y: 5 },
                { id: 'hallway', name: 'Коридор', x: 6, y: 3 },
                { id: 'side-room', name: 'Боковая комната', x: 9, y: 3 }
            ]
        }
    ];
    // Схематичный Вайтран, проба маршрутов, не точная копия масштаба игры.
    // Данные домов и точки входа независимы от отрисовки. Все улицы проходимы.
    const whiterunBuildings = [
        { id:'dragonsreach', x:11, y:1, w:8, h:4, roof:'palace' },
        { id:'temple-kynareth', x:4, y:9, w:6, h:3, roof:'stone' },
        { id:'jorrvaskr', x:21, y:10, w:6, h:3, roof:'hall' },
        { id:'hall-of-dead', x:2, y:13, w:4, h:3, roof:'stone' },
        { id:'residence-west', x:7, y:13, w:3, h:2, roof:'wood' },
        { id:'residence-east', x:21, y:14, w:4, h:2, roof:'wood' },
        { id:'arcadia', x:8, y:16, w:4, h:2, roof:'wood' },
        { id:'belethor', x:8, y:19, w:4, h:2, roof:'wood' },
        { id:'bannered-mare', x:20, y:16, w:6, h:4, roof:'hall' },
        { id:'drunken-huntsman', x:4, y:20, w:4, h:3, roof:'hall' },
        { id:'warmaidens', x:18, y:21, w:4, h:2, roof:'wood' },
        { id:'breezehome', x:23, y:21, w:3, h:2, roof:'wood' }
    ];
    function whiterunRows() {
        const w=30,h=24;
        const limits=[[9,20],[8,21],[7,22],[6,23],[5,24],[4,25],[3,26],[3,27],[2,28],[1,28]];
        const rows=Array.from({length:h},(_,y)=>{
            const [lo,hi]=limits[Math.min(y,limits.length-1)];
            return Array.from({length:w},(_,x)=>{
                if(x<lo||x>hi)return 'o';
                if(x===lo||x===hi||y===0||y===h-1)return '#';
                if(y<=7||y>=13&&y<=15)return 'g';
                return '.';
            });
        });
        // Дворцовая площадь, лестницы, центральная торговая улица.
        function rect(x,y,w,h,char){for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)rows[j][i]=char;}
        rect(12,5,6,3,'.'); rect(14,8,3,2,'s'); rect(12,9,7,5,'.');
        rect(13,14,4,3,'s'); rect(13,17,5,6,'.'); rect(14,23,3,1,'.');
        rect(10,6,2,2,'W'); rect(18,6,2,2,'W');
        rect(11,10,1,1,'g'); rect(18,11,1,1,'g');
        rows[12][14]='Y'; rows[8][24]='F';
        // Дорожки через ряды жилых домов, а не только по меткам лавок.
        rect(6,15,20,1,'.'); rect(12,15,1,8,'.'); rect(17,15,2,5,'.');
        rows[17][14]='m'; rows[17][17]='m'; rows[19][17]='m';
        for(const b of whiterunBuildings) rect(b.x,b.y,b.w,b.h,'H');
        return rows.map(row=>row.join(''));
    }
    scenes.push({
        id:'demo-whiterun', name:'Вайтран', subtitle:'Пробная схема · Равнинный, Ветреный и Облачный районы',
        surface:'stone', entry:'city-gate', speedFt:30, rows:whiterunRows(),
        buildings:whiterunBuildings,
        points:[
            {id:'city-gate',name:'Главные ворота',x:15,y:22,labelX:15,labelY:23},
            {id:'warmaidens',name:'Дом воительницы',x:17,y:22,labelX:19.5,labelY:21.7},
            {id:'breezehome',name:'Дом тёплых ветров',x:22,y:22,labelX:24,labelY:22.3},
            {id:'drunken-huntsman',name:'Пьяный охотник',x:8,y:22,labelX:5.5,labelY:21},
            {id:'marketplace',name:'Рынок и площадь',x:15,y:18},
            {id:'arcadia',name:'Котелок Аркадии',x:12,y:17,labelX:9.5,labelY:16.5},
            {id:'belethor',name:'Товары Белетора',x:12,y:19,labelX:9.5,labelY:19.5},
            {id:'bannered-mare',name:'Гарцующая кобыла',x:19,y:18,labelX:22.5,labelY:17.5},
            {id:'gildergreen',name:'Златолист',x:14,y:13,labelX:14,labelY:11},
            {id:'temple-kynareth',name:'Храм Кинарет',x:10,y:11,labelX:6.5,labelY:10},
            {id:'jorrvaskr',name:'Йоррваскр',x:20,y:12,labelX:23.5,labelY:11},
            {id:'skyforge',name:'Небесная кузница',x:23,y:8,labelX:24,labelY:7.5},
            {id:'hall-of-dead',name:'Зал мертвых',x:6,y:14,labelX:3.5,labelY:14},
            {id:'dragonsreach',name:'Драконий предел',x:15,y:5,labelX:14.5,labelY:2.5}
        ]
    });
    const hero = {
        id: 'demo-hero', name: 'Путник', race: 'Норд', level: 1,
        equipment: [
            { id:'helmet', slot: 'Голова', name: 'Железный шлем', icon: 'helm', material:'iron', variant:'iron-helm' },
            { id:'chest', armorType:'Лёгкая', slot: 'Тело', name: 'Кожаная броня', icon: 'tunic', material:'leather', variant:'leather-chest' },
            { id:'meleeWeapon', visualKind:'sword', slot: 'Правая рука', name: 'Железный меч', icon: 'sword', material:'iron', variant:'iron-sword' },
            { id:'shield', visualKind:'shield', slot: 'Левая рука', name: 'Деревянный щит', icon: 'shield' }
        ]
    };
    const types = { '#': 'wall', R: 'rock', T: 'tree', W: 'water', g: 'grass', '.': 'floor', H: 'building', s: 'steps', o: 'outside', m: 'stall', Y: 'goldTree', F: 'forge', c:'cliff', d:'dirt', k:'deck', f:'farm', v:'grave', Q:'furniture', p:'pine', n:'snow', q:'ruin',D:'door',O:'openDoor' };
    function makeGrid(scene) {
        const w = scene.rows[0].length, h = scene.rows.length, cells = {};
        if (scene.rows.some(row => row.length !== w || [...row].some(c => !types[c]))) throw new Error('Некорректная схема сцены: ' + scene.id);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const type = types[scene.rows[y][x]];
            if (['wall', 'rock', 'tree', 'water','door','openDoor'].includes(type)) cells[GridCore.key(x, y)] = type;
            else if (type === 'goldTree' || type === 'pine') cells[GridCore.key(x,y)] = 'tree';
            else if (type === 'building') cells[GridCore.key(x,y)] = 'wall';
            else if (type === 'furniture' && scene.cityId) cells[GridCore.key(x,y)] = 'furniture';
            else if (type === 'outside' || type === 'stall' || type === 'forge' || type === 'cliff' || type === 'grave' || type === 'furniture' || type === 'ruin') cells[GridCore.key(x,y)] = 'rock';
        }
        const grid = { w, h, cells, tokens: {} };
        const ids = new Set(scene.points.map(p => p.id));
        const entry = scene.points.find(p => p.id === scene.entry);
        if (!entry || ids.size !== scene.points.length || !GridCore.passable(grid, entry.x, entry.y)) throw new Error('Некорректный вход сцены: ' + scene.id);
        return { grid, entry: { x: entry.x, y: entry.y } };
    }
    window.MareSceneData = { scenes, hero, types, makeGrid };
})();
