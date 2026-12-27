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
    // A player's sheet is authoritative in both city and combat. GM-only
    // overrides remain on NPC/summon tokens, never stale copies of player speed.
    function playerSpeed(p){return Math.max(0,Math.min(200,Math.floor(num(p?.speed,30))));}
    function movement(d,uid) {
        const key=G().tokenKey('p',uid),t=d.grid?.tokens?.[key],p=d.participants?.[uid];
        if(!t||t.kind!=='p'||t.ref!==uid||!p||!Number.isInteger(t.x)||!Number.isInteger(t.y))return null;
        // Тот же глобальный тик и mv, что у мастера. Ноль — действительный лимит.
        const speed=playerSpeed(p);
        const stamp=tick(d),used=t.mv?.tick===stamp?Math.max(0,num(t.mv.ft)):0;
        return {key,t,speed,used,left:Math.max(0,speed-used),tick:stamp};
    }
    // In individual sessions a battle belongs to its roster/placed actors,
    // not to everyone sharing the session document. Legacy unscoped scenes
    // retain the original party-wide behavior.
    function combatScope(d){
        const c=d?.sceneControl;
        if(d?.worldMode!=='individual'||!c?.enabled||c.mode!=='battle')return null;
        return {roster:Array.isArray(c.entryRoster)?c.entryRoster:null,tokens:Object.keys(d.grid?.tokens||{}).sort(),city:Object.keys(d.cityAssignments||{}).sort(),road:Object.keys(d.roadByUid||{}).sort()};
    }
    function outsideScope(scope,uid){
        if(!scope||!uid||scope.tokens?.includes(G().tokenKey('p',uid)))return false;
        if(Array.isArray(scope.roster))return !scope.roster.includes(uid);
        return !!(scope.city?.includes(uid)||scope.road?.includes(uid));
    }
    function outsideBattle(d,uid){
        const c=d?.sceneControl;
        if(!uid||d?.worldMode!=='individual'||!c?.enabled||c.mode!=='battle')return false;
        if(Object.hasOwn(d.grid?.tokens||{},G().tokenKey('p',uid)))return false;
        return Array.isArray(c.entryRoster)?!c.entryRoster.includes(uid):!!(d.cityAssignments?.[uid]||d.roadByUid?.[uid]);
    }
    function unrelatedDungeon(d,uid){
        return outsideBattle(d,uid)||!!(d?.worldMode==='individual'&&d.sceneControl?.enabled&&d.sceneControl.mode==='city'&&d.currentDungeon);
    }
    function inCombatFor(d,uid){
        return !!(d&&!unrelatedDungeon(d,uid)&&(d.enemies||[]).some(e=>e&&Number(e.curHp)>0));
    }
    // A summon has its own token and budget. The master's selected actor is
    // the only eligible token; the owner is never inferred from the request.
    function hasSceneSummonTurns(d){return !!(d&&d.gmUid!=='solo-master'&&d.sceneControl?.enabled&&d.sceneControl.mode!=='city');}
    function summonActor(d,key) {
        if(!hasSceneSummonTurns(d)||!validGrid(d.grid)||typeof key!=='string')return null;
        const t=d.grid.tokens?.[key];if(t?.kind!=='s'||key!==G().tokenKey('s',t.ref,t.owner)||!isMember(d,t.owner)||!Number.isInteger(t.x)||!Number.isInteger(t.y))return null;
        const p=d.participants[t.owner],sm=(p.summons||[]).find(s=>s.id===t.ref);
        if(!sm||['weapon','armor'].includes(sm.category)||Number(sm.curHp)<=0||sm.turnsRemaining===0)return null;
        // Match the existing GM token-speed override and summon default.
        const base=Number.isFinite(t.speed)?t.speed:parseInt(sm.speed)||30,speed=Math.max(0,Math.min(200,base)),stamp=tick(d),used=t.mv?.tick===stamp?Math.max(0,num(t.mv.ft)):0;
        return {key,t,sm,speed,used,left:Math.max(0,speed-used),tick:stamp};
    }
    // Turn-order references are stable IDs, not display names. Name-only
    // legacy rows resolve only when exactly one match exists.
    function orderActors(d) {
        const out=[];
        for(const [uid,p] of Object.entries(d?.participants||{})){
            if(!isMember(d,uid))continue;
            const name=String(p.name||'Игрок');
            out.push({kind:'player',ref:uid,owner:'',name,choice:uid,available:!outsideBattle(d,uid)&&!p.fallen&&Number(p.curHp)>0});
            for(const sm of p.summons||[]){
                if(!sm.id||['weapon','armor'].includes(sm.category)||Number(sm.curHp)<=0||sm.turnsRemaining===0)continue;
                const key=G().tokenKey('s',sm.id,uid);
                out.push({kind:'summon',ref:sm.id,owner:uid,name:String(sm.name||'Существо'),choice:'summon@'+key,available:!!summonActor(d,key),ownerName:name});
            }
        }
        for(const e of d?.enemies||[])if(e.id&&Number(e.curHp)>0)out.push({kind:'enemy',ref:e.id,owner:'',name:String(e.name||'Противник'),choice:'',available:true});
        return out;
    }
    function orderActor(d,row){
        if(!row)return null;
        if(row.actorKind==='custom')return {kind:'custom',name:String(row.name||'Ход мастера'),choice:'',available:true};
        const candidates=orderActors(d);
        if(row.actorKind){return candidates.find(a=>a.kind===row.actorKind&&a.ref===row.actorRef&&a.owner===(row.actorOwner||''))||null;}
        const matches=candidates.filter(a=>a.name===row.name);
        return matches.length===1?matches[0]:matches.length===0?{kind:'custom',name:String(row.name||'Ход мастера'),choice:'',available:true}:null;
    }
    function orderForChoice(d,choice){
        if(!choice)return null;
        const rows=(d.turnOrder||[]).filter(row=>{const a=orderActor(d,row);return a?.available&&a.choice===choice;});
        return rows.length===1?rows[0]:null;
    }
    function activeOrderName(d,visible){
        const c=d.sceneControl||{};
        if(c.activeSummonKey)return summonActor(d,c.activeSummonKey)?.sm.name||'Существо';
        if(c.activeUid)return d.participants?.[c.activeUid]?.name||'Игрок';
        if(c.activeOrderKind==='enemy'){
            const e=(d.enemies||[]).find(e=>e.id===c.activeOrderRef),t=G().tokenOf(d.grid,'e',c.activeOrderRef);
            return e&&(!visible||(t&&G().footprint(t).some(p=>visible.has(G().key(p.x,p.y)))))?e.name||'Противник':'Противник';
        }
        return c.activeOrderKind==='custom'?'Мастер':null;
    }
    function turnLabel(d,uid){
        const c=d?.sceneControl;if(!isMember(d,uid)||!c?.enabled||c.mode==='city'||outsideBattle(d,uid)||!validGrid(d.grid)||window.MareCitySession?.control(d,uid))return '';
        const m=selectedSummon(d,uid);if(m)return 'Ход твоего существа: '+m.sm.name;
        const p=d.participants[uid],hero=movement(d,uid);if(c.activeUid===uid&&!c.activeSummonKey&&hero&&!p.fallen&&Number(p.curHp)>0)return 'Твой ход';
        const visible=c.activeOrderKind==='enemy'&&c.fog?visibility(d,uid,hero?.t)?.visible:null;
        const name=activeOrderName(d,visible);return name?'Ход: '+name:'Мастер не выбрал ход';
    }
    function selectedSummon(d,uid) {
        const c=d?.sceneControl;if(!c?.activeSummonKey||c.activeUid!==uid)return null;
        const m=summonActor(d,c.activeSummonKey);return m?.t.owner===uid?m:null;
    }
    function planSummonMove(d,uid,command) {
        if(!isMember(d,uid))throw Error('Нет доступа к активной сессии.');
        const m=selectedSummon(d,uid);if(!m)throw Error('Мастер не выбрал твоё существо.');
        const {id,rev,tick:expected,x,y,fromX,fromY,used,expectedCost,summonKey}=command||{};
        if(summonKey!==m.key||id!==d.sceneControl.id||rev!==num(d.sceneControl.rev)||expected!==m.tick||fromX!==m.t.x||fromY!==m.t.y||used!==m.used)throw Error('Ход или положение существа изменились.');
        if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=d.grid.w||y>=d.grid.h)throw Error('Клетка вне карты.');
        // Do not invent remote scouting: use the owner's existing visibility.
        const hero=movement(d,uid),fog=visibility(d,uid,hero?.t),busy=occupied(d,m.key);
        if(fog&&!hero?.t)throw Error('Герой не размещён.');
        const cost=G().pathFeet(d.grid,m.t,{x,y},(x,y)=>busy(x,y)||!!fog&&!fog.visible.has(G().key(x,y)),m.left);
        if(cost===null||cost<=0||cost>m.left||cost!==expectedCost)throw Error('Нет прохода или не хватает движения существа.');
        return {key:m.key,token:{...m.t,x,y,mv:{tick:m.tick,ft:m.used+cost}},cost};
    }
    function assertSummonTarget(d,uid,m,targetId){
        const target=G().tokenOf(d.grid,'e',targetId),info=tokenInfo(d,target),hero=movement(d,uid),fog=visibility(d,uid,hero?.t);
        if(!target||!info||info.dead||fog&&!G().footprint(target).some(q=>fog.visible.has(G().key(q.x,q.y))))throw Error('Цель недоступна на карте.');
        const ranged=/лучник|снайпер|маг|атронах/i.test(m.sm.name||'')||m.sm.dmgType&&m.sm.dmgType!=='physical'&&!/физ/i.test(m.sm.dmgType);
        const check=G().attackCheck(d.grid,m.t,target,ranged?'ranged':'melee',5);if(!check?.ok)throw Error(check?.reason||'Цель вне дальности существа.');
    }
    function planSummonAttack(d,uid,c) {
        const m=selectedSummon(d,uid);if(!m||m.key!==c?.summonKey||c.id!==d.sceneControl.id||c.rev!==num(d.sceneControl.rev)||c.tick!==m.tick||c.x!==m.t.x||c.y!==m.t.y)throw Error('Ход или позиция существа изменились.');
        if(typeof c.attemptId!=='string'||!/^summon-attack-[a-zA-Z0-9-]{12,100}$/.test(c.attemptId))throw Error('Некорректная попытка атаки.');
        if(m.t.attackReceipt?.tick===m.tick)throw Error('Существо уже атаковало в этом ходу.');
        assertSummonTarget(d,uid,m,c.targetId);
        return {key:m.key,receipt:{tick:m.tick,id:c.attemptId,targetId:c.targetId,applied:false}};
    }
    function verifySummonAttack(d,uid,receipt,targetId){const m=selectedSummon(d,uid),r=m?.t.attackReceipt;if(!m||m.key!==receipt?.key||m.tick!==receipt.tick||d.sceneControl.rev!==receipt.rev||d.sceneControl.id!==receipt.sceneId||m.t.x!==receipt.x||m.t.y!==receipt.y||!r||r.id!==receipt.id||r.targetId!==targetId||r.tick!==m.tick||r.applied)throw Error('Атака существа уже применена или ход изменился.');assertSummonTarget(d,uid,m,targetId);return {key:m.key,receipt:{...r,applied:true}};}
    const VISION={normal:15,light:30,night:60};
    function lightProfile(sheet){
        const active=(sheet?.activeTimedEffects||[]).filter(e=>e&&e.turnsRemaining!==0&&(e.turnsRemaining==null||Number(e.turnsRemaining)>0));
        const match=n=>active.find(e=>String(e.effectName||e.name||'').trim()===n);
        const magic=match('Магический свет');
        return {night:sheet?.race==='khajiit'||!!match('Ночное зрение'),torchPresent:(sheet?.inventory||[]).some(i=>i&&i.count>0&&/^Факел$/i.test(i.name||String(i.itemId||'').replace(/#stolen$/,''))),
            candle:!!match('Свет свечи'),magelightId:magic?String(magic.mapLightId||magic.id||''):''};
    }
    function lights(d){
        const g=d.grid;if(!validGrid(g))return [];
        const out=[];
        for(const [uid,p] of Object.entries(d.participants||{})){
            if(!isMember(d,uid)||p.fallen||Number(p.curHp)<=0)continue;
            const t=g.tokens?.[G().tokenKey('p',uid)],l=p.sceneLightProfile;
            if(t&&l&&(l.candle||l.torchPresent&&p.sceneTorch))out.push({x:t.x,y:t.y,radius:VISION.light,follow:G().tokenKey('p',uid)});
        }
        for(const lamp of Object.values(g.lights||{})){
            if(!lamp||lamp.untilTick!=null&&tick(d)>=lamp.untilTick)continue;
            if(lamp.spellEffectId&&(!isMember(d,lamp.ownerUid)||d.participants?.[lamp.ownerUid]?.sceneLightProfile?.magelightId!==lamp.spellEffectId))continue;
            const t=lamp.follow?g.tokens?.[lamp.follow]:lamp;
            if(!t||!Number.isInteger(t.x)||!Number.isInteger(t.y)||t.x<0||t.y<0||t.x>=g.w||t.y>=g.h)continue;
            out.push({x:t.x,y:t.y,radius:Math.max(0,Math.min(200,num(lamp.radius))),follow:lamp.follow||''});
        }
        return out;
    }
    function visibility(d,uid,pos){
        const ctl=d.sceneControl||{},g=d.grid;
        if(!ctl.fog||!validGrid(g))return null;
        const p=d.participants?.[uid],profile=p?.sceneLightProfile||{};
        const personal=ctl.visionByUid?.[uid];
        const radius=Math.max(0,Math.min(200,personal!=null?num(personal):Math.max(num(ctl.visionFt,VISION.normal),profile.night?VISION.night:0,profile.candle||p?.sceneTorch&&profile.torchPresent?VISION.light:0)));
        const visible=G().visibleCells(g,pos,radius);
        if(pos)for(const lamp of lights(d)){
            if(personal!=null&&lamp.follow===G().tokenKey('p',uid))continue;
            const lit=G().visibleCells(g,lamp,lamp.radius);
            for(const k of lit){const [x,y]=k.split('_').map(Number);if(G().losFigures(g,pos,{x,y}))visible.add(k);}
        }
        return {radius,visible};
    }
    function fogDecode(g,uid){
        const record=g.explored;
        const v=record?.w===g.w&&record?.h===g.h&&typeof record.byUid?.[uid]==='string'?record.byUid[uid]:'';
        const out=new Set();
        for(let i=0;i<g.w*g.h;i++)if((parseInt(v[i>>2]||'0',16)||0)&(1<<(i&3)))out.add(G().key(i%g.w,Math.floor(i/g.w)));
        return out;
    }
    function fogEncode(g,cells){
        const buf=new Uint8Array(Math.ceil(g.w*g.h/4));
        for(const k of cells){const [x,y]=k.split('_').map(Number);if(x>=0&&y>=0&&x<g.w&&y<g.h){const i=y*g.w+x;buf[i>>2]|=1<<(i&3);}}
        return Array.from(buf,n=>n.toString(16)).join('');
    }
    function recordFog(d,g){
        if(!d.sceneControl?.fog||!validGrid(g))return g.explored;
        const fresh={w:g.w,h:g.h,byUid:{...(g.explored?.w===g.w&&g.explored?.h===g.h?g.explored.byUid:{})}};
        for(const [uid,p] of Object.entries(d.participants||{})){
            if(!isMember(d,uid))continue;
            const t=g.tokens?.[G().tokenKey('p',uid)];
            if(!t||p.fallen||Number(p.curHp)<=0)continue;
            const vis=visibility({...d,grid:g},uid,t);
            if(!vis)continue;
            const all=fogDecode(g,uid);vis.visible.forEach(k=>all.add(k));fresh.byUid[uid]=fogEncode(g,all);
        }
        // Excluded players do not accumulate data indefinitely.
        for(const uid of Object.keys(fresh.byUid))if(!isMember(d,uid))delete fresh.byUid[uid];
        return fresh;
    }
    function corpseReach(d,uid,enemyId){
        if(!isMember(d,uid)||!d.sceneControl?.enabled||d.sceneControl.mode==='city'||d.sceneControl.activeSummonKey||!validGrid(d.grid))return false;
        const p=G().tokenOf(d.grid,'p',uid),t=G().tokenOf(d.grid,'e',enemyId),member=d.participants[uid];
        if(!p||!t||member.fallen||Number(member.curHp)<=0||G().feet(p,t)>5||!G().losFigures(d.grid,p,t))return false;
        const fog=visibility(d,uid,p);return !fog||G().footprint(t).some(c=>fog.visible.has(G().key(c.x,c.y)));
    }
    function enemyTheftReach(d,uid,enemyId){
        if(!isMember(d,uid)||!d.sceneControl?.enabled||d.sceneControl.mode==='city'||d.sceneControl.activeSummonKey||d.sceneControl.activeUid!==uid||!validGrid(d.grid))return false;
        const p=G().tokenOf(d.grid,'p',uid),t=G().tokenOf(d.grid,'e',enemyId),member=d.participants[uid],e=(d.enemies||[]).find(x=>x.id===enemyId);
        if(!p||!t||!e||Number(e.curHp)<=0||member.fallen||Number(member.curHp)<=0||G().feet(p,t)>5||!G().losFigures(d.grid,p,t))return false;
        const fog=visibility(d,uid,p);return !fog||G().footprint(t).some(c=>fog.visible.has(G().key(c.x,c.y)));
    }
    function mapTrapPlacement(d,tr){const loc=tr?.sceneMap,c=d?.sceneControl,g=d?.grid;return c?.enabled&&c.mode!=='city'&&validGrid(g)&&loc?.sceneId===c.id&&Number.isInteger(loc.x)&&Number.isInteger(loc.y)&&loc.x>=0&&loc.y>=0&&loc.x<g.w&&loc.y<g.h?loc:null;}
    function mapTrapReach(d,uid,trapId,requestId){
        if(!isMember(d,uid)||d.sceneControl?.activeSummonKey)return false;
        const tr=(d.placedTraps||[]).find(t=>t.id===trapId),loc=mapTrapPlacement(d,tr),p=G().tokenOf(d.grid,'p',uid),member=d.participants[uid];
        if(!loc?.revealed||['off','disarmed'].includes(tr.state)||loc.pending&&loc.pending.id!==requestId||!p||member.fallen||Number(member.curHp)<=0||G().feet(p,loc)>5||!G().losFigures(d.grid,p,loc))return false;
        if((d.enemies||[]).some(e=>Number(e.curHp)>0)&&d.sceneControl.activeUid!==uid)return false;
        const fog=visibility(d,uid,p);return !fog||fog.visible.has(G().key(loc.x,loc.y));
    }
    function mapTrapView(d,uid,visible){return (d.placedTraps||[]).flatMap(tr=>{const loc=mapTrapPlacement(d,tr);if(!loc?.revealed||visible&&!visible.has(G().key(loc.x,loc.y)))return [];const t=(window.TRAP_TYPES||[]).find(t=>t.id===tr.type);return [{id:tr.id,x:loc.x,y:loc.y,name:String(t?.name||'Ловушка').slice(0,100),icon:t?.icon||'🪤',state:tr.state,inRange:mapTrapReach(d,uid,tr.id),pending:!!loc.pending}];});}
    function status(d,uid) {
        if(!isMember(d,uid)||!d.sceneControl?.enabled||d.sceneControl.mode==='city'||outsideBattle(d,uid)||!validGrid(d.grid))return null;
        const m=movement(d,uid),p=d.participants[uid],control=d.sceneControl;
        const fog=visibility(d,uid,m?.t),seen=fog?fogDecode(d.grid,uid):null;if(fog)fog.visible.forEach(k=>seen.add(k));
        const tokens=Object.entries(d.grid.tokens||{}).flatMap(([key,t])=>{
            const en=tokenInfo(d,t);
            if(!en||!Number.isInteger(t.x)||!Number.isInteger(t.y)||fog&&key!==m?.key&&!G().footprint(t).some(p=>fog.visible.has(G().key(p.x,p.y))))return [];
            const actor=t.kind==='p'?window.MareSharedActor?.sanitize(d.participants?.[t.ref]?.sceneActorProfile):null;
            return [{key,kind:t.kind,x:t.x,y:t.y,size:G().size(t),name:String(en.name).slice(0,100),dead:en.dead,own:key===m?.key,...(actor?{actor}:{})}];
        });
        const sm=selectedSummon(d,uid),summonVisible=sm&&(!fog||G().footprint(sm.t).some(q=>fog.visible.has(G().key(q.x,q.y))));
        const canMove=!!(m&&control.activeUid===uid&&!control.activeSummonKey&&!p.fallen&&Number(p.curHp)>0);
        const cells={...d.grid.cells};
        // Unknown cells are impassable in the player projection; never expose
        // hostile token coordinates before vision. GM retains the full grid.
        if(fog)for(let y=0;y<d.grid.h;y++)for(let x=0;x<d.grid.w;x++){const k=G().key(x,y);if(!seen.has(k))cells[k]='wall';}
        return {
            id:String(control.id||''),rev:num(control.rev),templateId:String(control.templateId||''),turn:Number(d.sessionTurnCounter)||0,tick:tick(d),
            activeName:activeOrderName(d,fog?.visible),
            summonTurn:summonVisible?{key:sm.key,id:sm.t.ref,name:sm.sm.name,attacked:sm.t.attackReceipt?.tick===sm.tick,pos:{x:sm.t.x,y:sm.t.y,size:G().size(sm.t)},speed:sm.speed,left:sm.left,used:sm.used}:null,
            canMove,reason:!m?'Мастер ещё не поставил героя на поле.':p.fallen||Number(p.curHp)<=0?'Герой не может двигаться.':control.activeSummonKey?'Ход призванного существа.':control.activeUid!==uid?(activeOrderName(d,fog?.visible)?'Сейчас не твой ход.':'Мастер ещё не выбрал ход.'):'',
            grid:{w:d.grid.w,h:d.grid.h,cells},tokens,mapTraps:mapTrapView(d,uid,fog?.visible),trapRequest:d.trapRequests?.[uid]?.sceneId===control.id?d.trapRequests[uid]:null,corpseActions:(d.enemies||[]).filter(e=>Number(e.curHp)<=0&&!e.looted&&(e.corpseLoot||e.loot)&&corpseReach(d,uid,e.id)).map(e=>({id:e.id,name:String(e.name||'Противник').slice(0,100)})),combatFx:window.MareCombatFX?.project(d,tokens,fog?.visible||null),spellZones:window.MareCombatFX?.projectZones(d,uid,fog?.visible||null),containers:window.MareMapContainers?.visible(d,uid,seen,fog?.visible||seen)||[],doors:window.MareMapContainers?.doorView(d,uid,seen,fog?.visible||seen)||[],fog:fog?{radius:fog.radius,visible:[...fog.visible],explored:[...seen],
              lights:lights(d).filter(l=>fog.visible.has(G().key(l.x,l.y)))}:null,
            lightActions:fog?{torchAvailable:!!p.sceneLightProfile?.torchPresent,torchLit:!!p.sceneTorch&&!!p.sceneLightProfile?.torchPresent,magelightReady:!!p.sceneLightProfile?.magelightId&&d.grid.lights?.['magic-'+uid]?.spellEffectId!==p.sceneLightProfile.magelightId}:null,
            pos:m?{x:m.t.x,y:m.t.y,size:G().size(m.t)}:null,speed:m?.speed||0,left:m?.left||0,used:m?.used||0,
            hero:{name:String(p.name||'Игрок').slice(0,100),level:Math.max(1,num(p.level,1)),hp:num(p.curHp),maxHp:num(p.maxHp),mp:num(p.curMp),maxMp:num(p.maxMp)}
        };
    }
    function planMove(d,uid,command) {
        if(!isMember(d,uid))throw new Error('Нет доступа к активной сессии.');
        if(!d.sceneControl?.enabled||d.sceneControl.mode==='city'||!validGrid(d.grid)||d.sceneControl.activeUid!==uid||d.sceneControl.activeSummonKey)throw new Error('Мастер не разрешил движение в этот ход.');
        const m=movement(d,uid),p=d.participants[uid];
        if(!m||p.fallen||Number(p.curHp)<=0)throw new Error('Герой не размещён или не может двигаться.');
        const {id,rev,tick:expected,x,y,fromX,fromY,used,expectedCost}=command||{};
        if(id!==d.sceneControl.id||rev!==num(d.sceneControl.rev)||expected!==m.tick||fromX!==m.t.x||fromY!==m.t.y||used!==m.used)throw new Error('Поле изменилось. Повтори действие на свежей сцене.');
        if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=d.grid.w||y>=d.grid.h)throw new Error('Клетка вне карты.');
        const fog=visibility(d,uid,m.t),busy=occupied(d,m.key);
        const cost=G().pathFeet(d.grid,m.t,{x,y},(x,y)=>busy(x,y)||!!fog&&!fog.visible.has(G().key(x,y)),m.left);
        if(cost===null||cost>m.left||cost<=0)throw new Error('Нет прохода или не хватает движения.');
        if(expectedCost!==cost)throw new Error('Стоимость пути изменилась. Выбери клетку снова.');
        const token={...m.t,x,y,mv:{tick:m.tick,ft:m.used+cost}},g={...d.grid,tokens:{...d.grid.tokens,[m.key]:token}};return {key:m.key,token,cost,explored:recordFog(d,g)};
    }
    function planLight(d,uid,sheet,c){
        if(!isMember(d,uid)||!d.sceneControl?.enabled||d.sceneControl.mode==='city'||d.sceneControl.activeSummonKey||!d.sceneControl.fog||!validGrid(d.grid))throw Error('Нет активного поля с туманом войны.');
        if(c.id!==d.sceneControl.id||c.rev!==num(d.sceneControl.rev))throw Error('Сцена изменилась.');
        const g={...d.grid,lights:{...(d.grid.lights||{})}},p={...d.participants[uid]},profile=lightProfile(sheet);
        if(p.fallen||Number(p.curHp)<=0)throw Error('Герой не может пользоваться светом.');
        p.sceneLightProfile=profile;
        const updated={...d,participants:{...d.participants,[uid]:p},grid:g},patch={['participants.'+uid+'.sceneLightProfile']:profile};
        if(c.action==='torch'){
            if(c.lit===true&&!profile.torchPresent)throw Error('В инвентаре нет факела.');
            p.sceneTorch=c.lit===true;patch['participants.'+uid+'.sceneTorch']=p.sceneTorch;
        }else if(c.action==='magelight'){
            const t=g.tokens?.[G().tokenKey('p',uid)],to={x:c.x,y:c.y};
            if(!profile.magelightId||g.lights['magic-'+uid]?.spellEffectId===profile.magelightId)throw Error('Нет нового действующего «Магического света».');
            if(!t||!Number.isInteger(c.x)||!Number.isInteger(c.y)||!G().passable(g,c.x,c.y)||G().feet(t,to)>60||!G().losFigures(g,t,to))throw Error('Выбери проходимую клетку в прямой видимости до 60 футов.');
            g.lights['magic-'+uid]={...to,radius:VISION.light,ownerUid:uid,spellEffectId:profile.magelightId};
            patch['grid.lights']=g.lights;
        }else throw Error('Неизвестный источник света.');
        patch['grid.explored']=recordFog(updated,g);
        return patch;
    }
    // Сравнение сетки независимо от порядка ключей. Предотвращает перезапись
    // свежего движения устаревшей операцией мастера на общей сцене.
    function fingerprint(value) {
        if(value==null||typeof value!=='object')return JSON.stringify(value);
        if(Array.isArray(value))return '['+value.map(fingerprint).join(',')+']';
        return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+fingerprint(value[k])).join(',')+'}';
    }
    window.MareSceneSession={VISION,lightProfile,lights,planLight,visibility,fogDecode,fogEncode,recordFog,playerSpeed,isMember,validGrid,tokenInfo,occupied,movement,combatScope,outsideScope,outsideBattle,unrelatedDungeon,inCombatFor,hasSceneSummonTurns,summonActor,orderActors,orderActor,orderForChoice,activeOrderName,turnLabel,selectedSummon,planSummonMove,planSummonAttack,verifySummonAttack,corpseReach,enemyTheftReach,mapTrapPlacement,mapTrapReach,mapTrapView,status,planMove,fingerprint};
})();
