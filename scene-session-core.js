// Каркас 0.2: единая модель движения поверх sessions/{code}.grid.
// UI получает только проекцию, а запись повторно проверяется в транзакции.
(function () {
    const G=()=>window.GridCore;
    const num=(v,d=0)=>Number.isFinite(Number(v)) ? Number(v) : d;
    const tick=d=>Math.max(0,parseInt(d.sessionTickCounter)||0);
    const isMember=(d,uid)=>!!(uid && d && d.status==='active' && Object.hasOwn(d.participants||{},uid) && !Object.hasOwn(d.kicked||{},uid));
    const validGrid=g=>!!(g&&Number.isInteger(g.w)&&Number.isInteger(g.h)&&g.w>=5&&g.h>=5&&g.w<=100&&g.h<=100);
    function tokenInfo(d,t) {
        if(!t)return null;
        if(t.kind==='p'){
            const p=d.participants?.[t.ref];
            return p&&!Object.hasOwn(d.kicked||{},t.ref)?{name:p.name||'Игрок',dead:!!p.fallen||Number(p.curHp)<=0}:null;
        }
        if(t.kind==='e'){
            const e=(d.enemies||[]).find(e=>e.id===t.ref);
            return e?{name:e.name||'Противник',dead:Number(e.curHp)<=0}:null;
        }
        if(t.kind==='s'){
            const p=d.participants?.[t.owner];
            if(!p||Object.hasOwn(d.kicked||{},t.owner))return null;
            const sm=(p.summons||[]).find(s=>s.id===t.ref),pt=(p.pets||[]).find(s=>s.id===t.ref);
            return sm?{name:sm.name||'Существо',dead:Number(sm.curHp)<=0}:pt?{name:pt.name||'Животное',dead:Number(pt.hp)<=0}:null;
        }
        return null;
    }
    function occupied(d,key) {
        const used=new Set();
        for(const [k,t] of Object.entries(d.grid?.tokens||{})){
            if(k===key||!t||!Number.isInteger(t.x)||!Number.isInteger(t.y))continue;
            const en=tokenInfo(d,t);if(!en||en.dead)continue;
            G().footprint(t).forEach(p=>used.add(G().key(p.x,p.y)));
        }
        return (x,y)=>used.has(G().key(x,y));
    }
    function movement(d,uid) {
        const key=G().tokenKey('p',uid),t=d.grid?.tokens?.[key],p=d.participants?.[uid];
        if(!t||t.kind!=='p'||t.ref!==uid||!p||!Number.isInteger(t.x)||!Number.isInteger(t.y))return null;
        // Тот же глобальный тик и mv, что у мастера. Ноль — действительный лимит.
        const speed=Math.max(0,Number.isFinite(t.speed)?t.speed:num(p.speed,30));
        const stamp=tick(d),used=t.mv?.tick===stamp?Math.max(0,num(t.mv.ft)):0;
        return {key,t,speed,used,left:Math.max(0,speed-used),tick:stamp};
    }
    function status(d,uid) {
        if(!isMember(d,uid)||!d.sceneControl?.enabled||d.sceneControl.mode==='city'||!validGrid(d.grid))return null;
        const m=movement(d,uid),p=d.participants[uid],control=d.sceneControl;
        const tokens=Object.entries(d.grid.tokens||{}).flatMap(([key,t])=>{
            const en=tokenInfo(d,t);
            if(!en||!Number.isInteger(t.x)||!Number.isInteger(t.y))return [];
            return [{key,kind:t.kind,x:t.x,y:t.y,size:G().size(t),name:String(en.name).slice(0,100),dead:en.dead,own:key===m?.key}];
        });
        const canMove=!!(m&&control.activeUid===uid&&!p.fallen&&Number(p.curHp)>0);
        return {
            id:String(control.id||''),rev:num(control.rev),templateId:String(control.templateId||''),turn:Number(d.sessionTurnCounter)||0,tick:tick(d),
            activeName:control.activeUid?String(d.participants?.[control.activeUid]?.name||'Игрок'):null,
            canMove,reason:!m?'Мастер ещё не поставил героя на поле.':p.fallen||Number(p.curHp)<=0?'Герой не может двигаться.':control.activeUid!==uid?'Сейчас не твой ход.':'',
            grid:{w:d.grid.w,h:d.grid.h,cells:{...d.grid.cells}},tokens,
            pos:m?{x:m.t.x,y:m.t.y,size:G().size(m.t)}:null,speed:m?.speed||0,left:m?.left||0,used:m?.used||0,
            hero:{name:String(p.name||'Игрок').slice(0,100),level:Math.max(1,num(p.level,1)),hp:num(p.curHp),maxHp:num(p.maxHp),mp:num(p.curMp),maxMp:num(p.maxMp)}
        };
    }
    function planMove(d,uid,command) {
        if(!isMember(d,uid))throw new Error('Нет доступа к активной сессии.');
        if(!d.sceneControl?.enabled||d.sceneControl.mode==='city'||!validGrid(d.grid)||d.sceneControl.activeUid!==uid)throw new Error('Мастер не разрешил движение в этот ход.');
        const m=movement(d,uid),p=d.participants[uid];
        if(!m||p.fallen||Number(p.curHp)<=0)throw new Error('Герой не размещён или не может двигаться.');
        const {id,rev,tick:expected,x,y,fromX,fromY,used,expectedCost}=command||{};
        if(id!==d.sceneControl.id||rev!==num(d.sceneControl.rev)||expected!==m.tick||fromX!==m.t.x||fromY!==m.t.y||used!==m.used)throw new Error('Поле изменилось. Повтори действие на свежей сцене.');
        if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=d.grid.w||y>=d.grid.h)throw new Error('Клетка вне карты.');
        const cost=G().pathFeet(d.grid,m.t,{x,y},occupied(d,m.key),m.left);
        if(cost===null||cost>m.left||cost<=0)throw new Error('Нет прохода или не хватает движения.');
        if(expectedCost!==cost)throw new Error('Стоимость пути изменилась. Выбери клетку снова.');
        return {key:m.key,token:{...m.t,x,y,mv:{tick:m.tick,ft:m.used+cost}},cost};
    }
    // Сравнение сетки независимо от порядка ключей. Предотвращает перезапись
    // свежего движения устаревшей операцией мастера на общей сцене.
    function fingerprint(value) {
        if(value==null||typeof value!=='object')return JSON.stringify(value);
        if(Array.isArray(value))return '['+value.map(fingerprint).join(',')+']';
        return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+fingerprint(value[k])).join(',')+'}';
    }
    window.MareSceneSession={isMember,validGrid,tokenInfo,occupied,movement,status,planMove,fingerprint};
})();
