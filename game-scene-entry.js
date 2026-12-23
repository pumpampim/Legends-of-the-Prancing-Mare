// Изолированный iframe. Родитель передаёт ограниченную проекцию и
// выполняет только проверенную операцию своего героя через CloudSync.
(function () {
    const entry=document.getElementById('scene-entry'),shell=document.getElementById('scene-shell'),
        frame=document.getElementById('scene-frame'),close=document.getElementById('scene-close');
    if(!entry||!shell||!frame||!close)return;
    if(typeof shell.showModal!=='function'){entry.hidden=true;return;}
    entry.hidden=false;
    let timer=null, signature='', moving=false;
    function profile(view) {
        const slots=[['helmet','Голова','helm'],['circlet','Обруч','helm'],['chest','Тело','tunic'],['robe','Одеяние','hood'],
            ['gloves','Перчатки','glove'],['boots','Обувь','boot'],['meleeWeapon','Правая рука','sword'],['meleeWeaponOffhand','Вторая рука','sword'],
            ['shield','Щит','shield'],['rangedWeapon','Дальнее оружие','bow'],['ring','Кольцо','ring'],['neck','Амулет','necklace']];
        const equipment=[];
        if(typeof equippedSlots!=='undefined'&&typeof playerInventory!=='undefined')for(const [id,slot,icon] of slots){
            const item=playerInventory.find(item=>item.itemId===equippedSlots[id]);
            if(item)equipment.push({id,slot,icon,name:String(item.name||'').slice(0,100)});
        }
        const effects=typeof activeTimedEffects==='undefined'?[]:activeTimedEffects.map(e=>({name:String(e.name||e.effectName||'Эффект').slice(0,100),turns:Number.isFinite(e.turnsRemaining)?e.turnsRemaining:null}));
        const race=(document.getElementById('char-race')?.selectedOptions?.[0]?.textContent||'').split(' (')[0];
        return {...view,hero:{...view.hero,race,equipment,effects}};
    }
    function send(data){if(shell.open&&frame.contentWindow)frame.contentWindow.postMessage(data,'*');}
    function sync(force=false){
        if(!shell.open)return;
        const view=window.CloudSync?.sceneSnapshot?.(), payload=view?profile(view):null;
        const next=JSON.stringify(payload);
        if(force||signature!==next){signature=next;send({type:'mare-scene-state',view:payload});}
    }
    function open(){
        if(shell.open)return;
        shell.showModal();
        if(!frame.hasAttribute('src'))frame.src=frame.dataset.src;
        close.focus({preventScroll:true});sync(true);
        clearInterval(timer);timer=setInterval(sync,1000);
    }
    function exit(){if(shell.open)shell.close();}
    entry.addEventListener('click',open);
    close.addEventListener('click',exit);
    frame.addEventListener('load',()=>sync(true));
    for(const event of ['mare-scene-state-changed','online','offline'])window.addEventListener(event,()=>sync());
    shell.addEventListener('close',()=>{clearInterval(timer);timer=null;signature='';entry.focus({preventScroll:true});});
    shell.addEventListener('cancel',e=>{e.preventDefault();exit();});
    window.addEventListener('message',async e=>{
        if(!shell.open||e.source!==frame.contentWindow||e.origin!=='null')return;
        if(e.data==='mare-scene-close'){exit();return;}
        if(e.data?.type==='mare-scene-ready'){sync(true);return;}
        if(!['mare-scene-move','mare-city-action','mare-scene-light','mare-scene-loot'].includes(e.data?.type))return;
        const request=e.data.request||{}, requestId=String(e.data.requestId||'').slice(0,80);
        if(moving){send({type:'mare-scene-result',requestId,ok:false,error:'Предыдущее перемещение ещё сохраняется.'});return;}
        moving=true;
        try{
            const live=window.CloudSync?.sceneSnapshot?.();
            if(!live||request.sessionKey!==live.sessionKey)throw new Error('Сцена закрыта или изменилась.');
            if(e.data.type==='mare-scene-loot'){
                if(request.id!==live.id||request.rev!==live.rev)throw Error('Сцена изменилась.');
                const id=String(request.containerId||'');if(!live.containers?.some(c=>c.id===id&&!c.searched&&c.inRange))throw Error('Подойди к контейнеру на расстояние до 5 фт.');
                const result=await window.CloudSync.takeFromDungeon(id),parts=[];if(result.gold)parts.push(result.gold+' зол.');for(const it of result.items||[])parts.push(String(it.name)+((Number(it.qty)||1)>1?' ×'+it.qty:''));
                const name=document.getElementById('char-name')?.value||'Игрок';
                window.CloudSync.postCombatLog?.('🔍 '+name+' обыскал(а) «'+(result.container?.label||'контейнер')+'»: '+(parts.join(', ')||'пусто'),name);
                send({type:'mare-scene-result',requestId,ok:true,loot:'Найдено: '+(parts.join(', ')||'ничего')});sync(true);return;
            }
            // Не передаём ни UID, ни чужую фигуру. Firestore-транзакция
            // заново сверяет владельца, тик, положение, стоимость и коллизии.
            const v=e.data.type==='mare-scene-light'?await window.CloudSync.actSceneLight({sessionKey:request.sessionKey,id:request.id,rev:request.rev,action:request.action,lit:request.lit,x:request.x,y:request.y}):e.data.type==='mare-city-action' ? await window.CloudSync.actCityScene({sessionKey:request.sessionKey,id:request.id,rev:request.rev,cityId:request.cityId,sceneId:request.sceneId,positionRev:request.positionRev,fromX:request.fromX,fromY:request.fromY,action:request.action,x:request.x,y:request.y,portalId:request.portalId,expectedCost:request.expectedCost}) : await window.CloudSync.moveSceneHero({
                sessionKey:request.sessionKey,id:request.id,rev:request.rev,tick:request.tick,x:request.x,y:request.y,
                fromX:request.fromX,fromY:request.fromY,used:request.used,expectedCost:request.expectedCost
            });
            send({type:'mare-scene-result',requestId,ok:true,cost:v.cost});sync(true);
        }catch(error){send({type:'mare-scene-result',requestId,ok:false,error:String(error.message||error).slice(0,200)});sync(true);}
        finally{moving=false;}
    });
    // Старые глобальные горячие клавиши не должны переключать лист под диалогом.
    window.addEventListener('keydown',e=>{
        if(!shell.open)return;e.stopImmediatePropagation();
        if(e.key==='Escape'){e.preventDefault();exit();}
    },true);
})();
