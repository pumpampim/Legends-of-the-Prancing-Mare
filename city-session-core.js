// Каркас 0.3: независимое свободное городское перемещение. Боевой grid,
// общий тик, календарь и глобальная метка остаются отдельно.
(function () {
    const G=()=>window.GridCore, M=()=>window.MareCityMaps;
    const validCity=id=>M()?.cities.find(c=>c.id===id)||null;
    const scene=id=>M()?.scenes.find(s=>s.id===id)||null;
    function arrival(d,cityId){
        const c=validCity(cityId),p=d?.partyPos;
        if(!c||!p||p.hold!==c.hold)return null;
        const dest=p.name===c.name?{sceneId:c.root,pointId:'entry'}:c.arrivals?.[p.name];
        const s=dest&&scene(dest.sceneId),pt=s?.points.find(x=>x.id===dest.pointId);
        return s&&s.cityId===cityId&&pt&&G().passable(M().grid(s.id),pt.x,pt.y)?{sceneId:s.id,pointId:pt.id,x:pt.x,y:pt.y}:null;
    }
    function arrived(d,cityId){return !!arrival(d,cityId);}
    const individual=d=>d?.worldMode==='individual';
    const assigned=(d,uid)=>individual(d)?d.cityAssignments?.[uid]||null:null;
    function control(d,uid){
        const ctl=d?.sceneControl,a=assigned(d,uid);
        if(!ctl?.enabled)return null;
        if(!individual(d))return ctl.mode==='city'&&arrived(d,ctl.cityId)?ctl:null;
        // A selected hero placed on an actual battle grid participates in
        // that battle. The other assigned heroes keep their own city.
        if(ctl.mode==='battle'&&d.grid?.tokens?.[G().tokenKey('p',uid)])return null;
        if(d.roadByUid?.[uid])return null;
        const cityId=a?.cityId,city=validCity(cityId);
        if(!city||a&&(!Number.isInteger(a.rev)||a.rev<1))return null;

        return {enabled:true,mode:'city',cityId,cityVersion:M().version,id:'world-'+ctl.id+'-'+uid+'-'+a.rev,rev:a.rev};
    }
    function entryFor(d,cityId,uid){
        if(individual(d)){const c=validCity(cityId),s=c&&scene(c.root),p=s?.points.find(q=>q.id===s.entry);return p?{sceneId:s.id,pointId:p.id,x:p.x,y:p.y}:null;}
        return arrival(d,cityId);
    }
    function currentCity(d,uid){return control(d,uid)?.cityId||null;}
    function location(d,uid){
        if(!individual(d))return d?.partyPos||null;
        const city=validCity(assigned(d,uid)?.cityId||currentCity(d,uid));
        if(!city)return null;
        const node=window.HoldsMap?.NODES?.[city.name],ov=window.HoldsMap?.settleOvOf(d.mapSettle,city.hold,city.name);
        return {...(node&&node.hold===city.hold?node:{}),...(ov?{x:ov.x,y:ov.y}:{}),name:city.name,hold:city.hold};
    }
    function active(d,uid){
        const ctl=control(d,uid);return !!(window.MareSceneSession.isMember(d,uid)&&ctl?.cityVersion===M().version&&entryFor(d,ctl.cityId,uid));
    }
    const position=(d,cityId,uid)=>d.cityScenes?.[cityId]?.positions?.[uid]||null;
    function validPos(cityId,p){
        const s=p&&scene(p.sceneId);
        return !!(s&&s.cityId===cityId&&p.mapVersion===M().sceneVersion(s.id)&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&G().passable(M().grid(s.id),p.x,p.y)&&Number.isInteger(p.rev)&&p.rev>=0);
    }
    function peeps(d,cityId,sceneId,except){
        const out=[];
        for(const [uid,p] of Object.entries(d.cityScenes?.[cityId]?.positions||{})){
            if(uid===except||!window.MareSceneSession.isMember(d,uid)||individual(d)&&currentCity(d,uid)!==cityId||!validPos(cityId,p)||p.sceneId!==sceneId)continue;
            const pl=d.participants[uid];
            const actor=window.MareSharedActor?.sanitize(pl.sceneActorProfile);
            out.push({key:G().tokenKey('p',uid),uid,kind:'p',x:p.x,y:p.y,size:1,name:String(pl.name||'Игрок').slice(0,100),dead:!!pl.fallen||Number(pl.curHp)<=0,own:false,...(except&&window.GameClock&&!GameClock.together(d,uid,except)?{timeMismatch:true,timeLabel:GameClock.label(GameClock.heroData(d,uid))}:{}),...(actor?{actor}:{})});
        }
        return out;
    }
    const blocked=(d,cityId,sceneId,uid)=>{
        const set=new Set(peeps(d,cityId,sceneId,uid).filter(p=>!p.dead).map(p=>G().key(p.x,p.y)));
        return (x,y)=>set.has(G().key(x,y));
    };
    // Вход/выход не переносит на чужую клетку; ближайшая свободная точка
    // должна иметь путь от входа по этой же геометрии, а не через стену.
    function spawn(d,cityId,uid,sceneId,x,y){
        const g=M().grid(sceneId),busy=blocked(d,cityId,sceneId,uid);
        if(!G().passable(g,x,y))throw Error('Точка входа непроходима.');
        for(let r=0;r<=4;r++){
            const possible=[];
            for(let yy=y-r;yy<=y+r;yy++)for(let xx=x-r;xx<=x+r;xx++){
                if(Math.max(Math.abs(xx-x),Math.abs(yy-y))!==r||busy(xx,yy)||!G().passable(g,xx,yy))continue;
                const f=G().pathFeet(g,{x,y},{x:xx,y:yy},busy,r*5);
                if(f!=null&&f<=r*5)possible.push({x:xx,y:yy});
            }
            if(possible.length)return possible.sort((a,b)=>a.y-b.y||a.x-b.x)[0];
        }
        throw Error('У входа нет свободных мест. Попроси мастера расставить группу.');
    }
    const entranceReceipt=(uid,ctl,pos,pointId)=>'dungeon-entry:'+uid+':'+ctl.id+':'+pos.rev+':'+pointId;
    function entranceRequest(d,uid,command){
        const v=view(d,uid);if(!v?.pos||!v.canMove||v.id!==command.id||v.rev!==command.rev||v.positionRev!==command.positionRev||v.sceneId!==command.sceneId)throw Error('Позиция у входа изменилась.');
        const linked=window.MareDungeonMaps.linked(v.sceneId,command.pointId);if(!linked||!v.entrances.some(e=>e.id===command.pointId))throw Error('Подойди к входу на 5 футов в прямой видимости.');
        return {id:entranceReceipt(uid,{id:v.id},{rev:v.positionRev},command.pointId),dungeonId:linked.id,label:linked.name,sceneId:v.sceneId,pointId:command.pointId,controlId:v.id,rev:v.rev,positionRev:v.positionRev};
    }
    function view(d,uid){
        if(!active(d,uid))return null;
        const ctl=control(d,uid),city=validCity(ctl.cityId),p=position(d,city.id,uid),placed=validPos(city.id,p),s=scene(placed?p.sceneId:entryFor(d,city.id,uid).sceneId);
        const pl=d.participants[uid],speed=window.MareSceneSession.playerSpeed(pl),canAct=!pl.fallen&&Number(pl.curHp)>0;
        const tokens=peeps(d,city.id,s.id,uid);
        if(placed)tokens.push({key:G().tokenKey('p',uid),uid,kind:'p',x:p.x,y:p.y,size:1,name:String(pl.name||'Игрок').slice(0,100),dead:!canAct,own:true});
        return {mode:'city',mapVersion:M().sceneVersion(s.id),id:ctl.id,rev:Number(ctl.rev)||0,cityId:city.id,sceneId:s.id,positionRev:placed?p.rev:null,templateId:s.id,
            grid:M().grid(s.id),pos:placed?{x:p.x,y:p.y,size:1}:null,tokens,canMove:placed&&canAct&&speed>=5,canEnter:!placed&&canAct,
            reason:!canAct||placed&&speed<5?'Герой не может двигаться.':!placed?(p&&p.mapVersion!==M().sceneVersion(p.sceneId)?'Карта обновлена. Войди у ворот или попроси мастера поставить героя.':'Войди в город в месте прибытия.'):'',
            speed,hero:{name:String(pl.name||'Игрок').slice(0,100),level:Math.max(1,Number(pl.level)||1),hp:Number(pl.curHp)||0,maxHp:Number(pl.maxHp)||0,mp:Number(pl.curMp)||0,maxMp:Number(pl.maxMp)||0},
            portals:placed?s.portals.filter(t=>G().feet(p,t)<=5&&G().losFigures(M().grid(s.id),p,t)).map(t=>({id:t.id,label:t.label,x:t.x,y:t.y})):[],
            entrances:placed?s.points.filter(t=>window.MareDungeonMaps?.linked(s.id,t.id)&&G().feet(p,t)<=5&&G().losFigures(M().grid(s.id),p,t)).map(t=>({id:t.id,label:window.MareDungeonMaps.linked(s.id,t.id).name,requested:(d.whispers||[]).some(w=>w.id===entranceReceipt(uid,ctl,p,t.id))})):[]};
    }
    function plan(d,uid,c){
        if(!active(d,uid))throw Error('Город не открыт или отряд ещё не прибыл.');
        const ctl=control(d,uid),city=validCity(ctl.cityId),p=position(d,city.id,uid),placed=validPos(city.id,p),pl=d.participants[uid];
        if(pl.fallen||!(Number(pl.curHp)>0))throw Error('Герой не может двигаться.');
        if(c.id!==ctl.id||c.rev!==(Number(ctl.rev)||0)||c.cityId!==city.id)throw Error('Сцена изменилась.');
        let dest,cost=0;
        if(c.action==='enter'){
            if(placed||c.positionRev!==null)throw Error('Герой уже в городе.');
            const entry=entryFor(d,city.id,uid),s=scene(entry.sceneId);
            dest={sceneId:s.id,mapVersion:M().sceneVersion(s.id),...spawn(d,city.id,uid,s.id,entry.x,entry.y),rev:(Number(p?.rev)||0)+1};
        }else{
            if(!placed||c.positionRev!==p.rev||c.sceneId!==p.sceneId||c.fromX!==p.x||c.fromY!==p.y)throw Error('Позиция изменилась. Выбери действие снова.');
            const s=scene(p.sceneId),g=M().grid(s.id);
            if(c.action==='move'){
                if(!Number.isInteger(c.x)||!Number.isInteger(c.y)||!G().passable(g,c.x,c.y))throw Error('Клетка недоступна.');
                const speed=window.MareSceneSession.playerSpeed(pl);
                cost=G().pathFeet(g,p,{x:c.x,y:c.y},blocked(d,city.id,s.id,uid),speed);
                if(cost==null||cost<=0||cost>speed||c.expectedCost!==cost)throw Error('Нет прохода или путь изменился.');
                dest={sceneId:s.id,mapVersion:M().sceneVersion(s.id),x:c.x,y:c.y,rev:p.rev+1};
            }else if(c.action==='portal'){
                const link=s.portals.find(t=>t.id===c.portalId);
                if(window.MareSceneSession.playerSpeed(pl)<5||!link||G().feet(p,link)>5||!G().losFigures(g,p,link))throw Error('Подойди к входу на 5 футов.');
                const target=scene(link.toScene),back=target?.portals.find(t=>t.id===link.toPortal);
                if(!target||target.cityId!==city.id||!back||back.toScene!==s.id||back.toPortal!==link.id)throw Error('Переход не настроен.');
                dest={sceneId:target.id,mapVersion:M().sceneVersion(target.id),...spawn(d,city.id,uid,target.id,back.x,back.y),rev:p.rev+1};
            }else throw Error('Неизвестное действие.');
        }
        return {cityId:city.id,uid,position:dest,cost};
    }
    function masterPlace(d,cityId,uid,sceneId,pointId){
        const s=scene(sceneId),cell=/^cell:(\d+):(\d+)$/.exec(String(pointId||''));
        const p=cell?{x:Number(cell[1]),y:Number(cell[2])}:s?.points.find(p=>p.id===pointId);
        if(!window.MareSceneSession.isMember(d,uid)||!s||s.cityId!==cityId||!p||!G().passable(M().grid(s.id),p.x,p.y))throw Error('Герой или точка недоступны.');
        const current=position(d,cityId,uid);
        return {sceneId:s.id,mapVersion:M().sceneVersion(s.id),...spawn(d,cityId,uid,s.id,p.x,p.y),rev:(Number(current?.rev)||0)+1};
    }
    function transfer(d,cityId,uid,sceneId,pointId){
        if(!individual(d)||!window.MareSceneSession.isMember(d,uid)||!validCity(cityId))throw Error('Герой или город недоступны.');
        if(d.roadByUid?.[uid])throw Error('Герой находится в пути. Сначала заверши путешествие.');
        const old=assigned(d,uid),assignment={cityId,rev:(Number(old?.rev)||0)+1};
        d.cityAssignments={...(d.cityAssignments||{}),[uid]:assignment};
        const pos=masterPlace(d,cityId,uid,sceneId,pointId);
        d.cityScenes=d.cityScenes||{};d.cityScenes[cityId]=d.cityScenes[cityId]||{positions:{}};d.cityScenes[cityId].positions=d.cityScenes[cityId].positions||{};
        d.cityScenes[cityId].positions[uid]=pos;
        return {assignment,position:pos};
    }
    window.MareCitySession={individual,assigned,control,currentCity,location,entryFor,transfer,validCity,scene,arrival,arrived,active,position,validPos,peeps,blocked,spawn,view,plan,masterPlace,entranceRequest};
})();
