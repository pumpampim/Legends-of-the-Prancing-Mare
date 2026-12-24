// Изолированный iframe. Родитель передаёт ограниченную проекцию и
// выполняет только проверенную операцию своего героя через CloudSync.
(function () {
    const entry=document.getElementById('scene-entry'),shell=document.getElementById('scene-shell'),
        frame=document.getElementById('scene-frame'),close=document.getElementById('scene-close');
    if(!entry||!shell||!frame||!close)return;
    if(typeof shell.showModal!=='function'){entry.hidden=true;return;}
    entry.hidden=false;
    const creationPreview=document.getElementById('creation-actor-preview');
    if(creationPreview){
        const race=document.getElementById('char-race'),name=document.getElementById('char-name'),gender=document.getElementById('char-gender');
        const updatePreview=()=>{
            const creating=typeof creationActive==='function'&&creationActive();
            creationPreview.hidden=!creating;if(!creating)return;
            const raceName=(race.selectedOptions[0]?.textContent||'').split(' (')[0];
            (window.MareFullActorVisual||window.MareActorVisual).build(document.getElementById('creation-actor-art'),{raceId:race.value,gender:gender?.value||'male',equipment:[]});
            document.getElementById('creation-actor-name').textContent=name.value||'Путник';
            document.getElementById('creation-actor-race').textContent=raceName;
        };
        race.addEventListener('change',updatePreview);gender?.addEventListener('change',updatePreview);name.addEventListener('input',updatePreview);
        new MutationObserver(updatePreview).observe(document.body,{attributes:true,attributeFilter:['class','data-wiz']});
        requestAnimationFrame(updatePreview);
    }

    let timer=null, signature='', moving=false,npcWatch=null,npcWatchCode='',npcOverrides={},npcStatus='unavailable',tripWatch=null,tripInvites=[],roomWatch=null,roomBookings=[];
    const txt=(v,n=2500)=>String(v??'').slice(0,n);
    const number=v=>v==null||v===''?null:Number.isFinite(Number(v))?Number(v):null;
    const artSafe=url=>/^img\/(?:items(?:\/gear)?|spells)\/[a-z0-9-]+\.webp$/.test(url||'')?url:'';
    const sceneItemArts=new Set('amulet arrow axe backpack battleaxe bolt bone book boots bow bread candle cheese chest circlet cloth clothes crossbow cuirass dagger drink dwemer fish gauntlets gem goblet gold greatsword helm herb hood ingot key leather light-armor lockpick lute mace meat misc mushroom note ore pelt pickaxe poison potion potion-health potion-magicka potion-stamina pouch produce quiver ring robe sack scroll sheath shield soulgem soup staff sword tome tool torch warhammer wine'.split(' '));
    function itemArt(it){const actual=artSafe(window.itemArtUrl?.(it,typeof classifyItemBroad==='function'?classifyItemBroad(it):undefined));if(actual)return actual;const kind=window.itemArtKind?.(it);return sceneItemArts.has(kind)?'img/items/'+kind+'.webp':'';}
    function lookSnapshot(view){
        // Local sheet and bounded conversation channels. No other
        // players' inventory or unaddressed whispers are projected.
        const projectItem=(it,i,pouch=false)=>({
          key:txt(it.itemId||i,150)+'-'+i,itemId:txt(it.itemId,180),pouch,itemAction:window.MareSceneSheetActions.itemAction(it,pouch),equipment:window.MareSceneSheetActions.equipmentProject(it,view,pouch),name:txt(it.name,180),category:txt(it.category,90),desc:txt(it.effect||it.description),
          count:Math.max(0,number(pouch?it.qty??1:it.count??1)||0),weight:number(it.weight),price:number(it.price),
          equipped:!pouch&&Object.values(equippedSlots||{}).includes(it.itemId),
          art:itemArt(it)
        });
        const inventory=(typeof playerInventory==='undefined'?[]:playerInventory).filter(i=>i&&Number(i.count??1)>0).map((it,i)=>projectItem(it,i));
        const pouch=(typeof pouchContents==='undefined'?[]:pouchContents).filter(Boolean).map((it,i)=>projectItem(it,i,true));
        const spells=(typeof customSpells==='undefined'?[]:customSpells).filter(s=>s&&s.name).map(s=>{
            const card=document.getElementById('card-'+s.id),cost=card?.querySelector('.spell-final-cost');
            return {key:txt(s.id,100),name:txt(s.name,180),school:txt(s.school,30),favorite:!!s.favorite,
              base:number(card?.querySelector('.spell-base')?.value??s.baseCost),cost:cost?number(cost.value):null,why:txt(cost?.title,1200),
              desc:txt(card?.querySelector('.spell-desc')?.value??s.desc),art:artSafe(window.spellArtUrl?.(s.name)),...window.MareSceneSheetActions.spellProject(s,view)};
        });
        const quests=(typeof playerQuests==='undefined'?[]:playerQuests).filter(Boolean).map((q,i)=>({key:txt(q.id||i,100),name:txt(q.title,180),desc:txt([q.desc,q.resolution].filter(Boolean).join(" · ")),requirement:txt(q.requirement),reward:txt(q.reward),status:txt(q.status||'active',20),guild:txt(q.guild,100),worldOrder:!!q.worldOrder,apprenticeship:q.kind==='apprenticeship',paidWork:q.kind==='paidWork',story:q.kind==='story',workMinutes:number(q.workMinutes),workWage:number(q.workWage),workRepeat:txt(q.workRepeat,16)}));
        const fate=Array.from(document.querySelectorAll('#supernatural-status-player .fate-box')).map((box,i)=>{
            const clone=box.cloneNode(true);clone.querySelectorAll('button,input,select,textarea,summary').forEach(e=>e.remove());
            return {key:'fate-'+i,name:txt(box.querySelector('summary')?.textContent,180),desc:txt(clone.textContent?.replace(/\s+/g,' ').trim(),800)};
        });
        const orders=(typeof craftOrders==='undefined'?[]:craftOrders).filter(Boolean).map((q,i)=>({key:txt(q.id||i,100),name:txt(q.itemName,180)+' ×'+(Number(q.qty)||1),desc:txt(q.npc,200)+' · '+txt(q.hold,120),reward:txt(q.reward,300),status:txt(q.status,20)}));
        return {inventory,pouch,spells,quests,orders,fate,hands:window.MareSceneSheetActions.handsProject(view),social:window.MareSceneSheetActions.socialProject(),trade:window.MareSceneSheetActions.tradeProject(view),context:window.MareSceneSheetActions.context(view),combat:window.MareSceneSheetActions.combatProject(view),gold:number(document.getElementById('char-gold')?.value),weight:typeof getInventoryTotalWeight==='function'?getInventoryTotalWeight():null,
            calendar:txt(document.getElementById('calendar-today-widget')?.textContent?.trim(),1000)};
    }
    function profile(view) {
        const slots=[['helmet','Голова','helm'],['circlet','Обруч','helm'],['chest','Тело','tunic'],['robe','Одеяние','hood'],
            ['gloves','Перчатки','glove'],['boots','Обувь','boot'],['meleeWeapon','Правая рука','sword'],['meleeWeaponOffhand','Вторая рука','sword'],
            ['shield','Щит','shield'],['rangedWeapon','Дальнее оружие','bow'],['ring','Кольцо','ring'],['neck','Амулет','necklace']];
        const equipment=[],hands=typeof currentHandItems==='function'?currentHandItems():null;
        if(typeof equippedSlots!=='undefined'&&typeof playerInventory!=='undefined')for(const [id,slot,icon] of slots){
            const item=playerInventory.find(item=>item.itemId===equippedSlots[id]);
            if(item){
                const prototype=(window.allItems||[]).find(x=>x.name===item.name),visual=window.MareItemVisual?.slotVisual(item,id)||{};
                const art=itemArt(item);
                equipment.push({id,slot,icon,art:artSafe(art),name:String(item.name||'').slice(0,100),armorType:String(item.armorType||prototype?.armorType||'').slice(0,35),...visual,
                  held:!['meleeWeapon','meleeWeaponOffhand','rangedWeapon','shield'].includes(id)||!!(hands?hands.mainKey===id&&hands.main||hands.leftKey===id&&hands.left:!['rangedWeapon'].includes(id))});
            }
        }
        const bound=window.MareSharedActor?.boundHands({activeWep:document.getElementById('active-combat-weapon')?.value,wepMName:document.getElementById('wep-melee-name')?.value,wepRName:document.getElementById('wep-ranged-name')?.value,activeSummons:typeof activeSummons==='undefined'?[]:activeSummons})||[];
        for(const b of bound){const i=equipment.findIndex(g=>g.id===b.id);if(i>=0)equipment.splice(i,1);equipment.push({...b,slot:b.id==='rangedWeapon'?'Дальнее оружие':'Правая рука',icon:'sword'});}
        const effects=typeof activeTimedEffects==='undefined'?[]:activeTimedEffects.map(e=>({name:String(e.name||e.effectName||'Эффект').slice(0,100),turns:Number.isFinite(e.turnsRemaining)?e.turnsRemaining:null,ward:e.turnsRemaining!==0&&!!(e.ward&&(Number(e.ward.left??e.ward.absorb)>0)||e.barrier||e.unholy)}));
        const race=(document.getElementById('char-race')?.selectedOptions?.[0]?.textContent||'').split(' (')[0];
        return {...view,hasHoldMap:typeof countInInventory==='function'&&countInInventory('Карта владения')>0,hero:{...view.hero,race,raceId:document.getElementById('char-race')?.value||'',gender:document.getElementById('char-gender')?.value||'male',equipment,effects,look:{...lookSnapshot(view),clockLabel:view.clockLabel}}};
    }
    function send(data){if(shell.open&&frame.contentWindow)frame.contentWindow.postMessage(data,'*');}
    function stopNpcWatch(){npcWatch?.();npcWatch=null;npcWatchCode='';npcOverrides={};npcStatus='unavailable';tripWatch?.();tripWatch=null;tripInvites=[];roomWatch?.();roomWatch=null;roomBookings=[];}
    function sync(force=false){
        if(!shell.open)return;
        const view=window.CloudSync?.sceneSnapshot?.(),code=view?.sessionKey||'';
        if(code!==npcWatchCode){stopNpcWatch();npcWatchCode=code;
          if(code){npcStatus='loading';npcWatch=window.CloudSync.watchNpcState?.((doc,status)=>{
            if(npcWatchCode!==code||!shell.open)return;npcOverrides=window.MareNpcSchedule.read(doc);npcStatus=status;sync(true);
          });if(window.CloudSync.getSessionData()?.worldMode==='individual'){tripWatch=window.CloudSync.watchNpcTrips?.(rows=>{if(npcWatchCode===code&&shell.open){tripInvites=rows;sync(true);}});roomWatch=window.CloudSync.watchRoomBookings?.(rows=>{if(npcWatchCode===code&&shell.open){roomBookings=rows;sync(true);}});}}}
        const payload=view?profile({...view,npcOverrides,npcStatus,tripInvites,roomBookings,npcShops:window.MareNpcServices.bindings(window.MareNpcServices.stockIndex(window.CloudSync.getSessionData()))}):null;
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
    shell.addEventListener('close',()=>{frame.contentWindow?.postMessage({type:'mare-scene-fx-reset'},'*');clearInterval(timer);timer=null;stopNpcWatch();signature='';entry.focus({preventScroll:true});});
    shell.addEventListener('cancel',e=>{e.preventDefault();exit();});
    window.addEventListener('message',async e=>{
        if(!shell.open||e.source!==frame.contentWindow||e.origin!=='null')return;
        if(e.data==='mare-scene-close'){exit();return;}
        if(e.data?.type==='mare-scene-ready'){sync(true);return;}
        if(!['mare-scene-move','mare-city-action','mare-scene-light','mare-scene-loot','mare-npc-trade','mare-station-visit','mare-npc-dialogue','mare-npc-choice','mare-npc-offers','mare-npc-book','mare-room-rest','mare-scene-sheet' ].includes(e.data?.type))return;
        const request=e.data.request||{}, requestId=String(e.data.requestId||'').slice(0,80);
        if(moving){send({type:'mare-scene-result',requestId,ok:false,error:'Предыдущее перемещение ещё сохраняется.'});return;}
        moving=true;
        try{
            const live=window.CloudSync?.sceneSnapshot?.();
            if(e.data.type==='mare-scene-sheet'){
                if(!live)throw Error('Нет активной сцены.');
                const result=await window.MareSceneSheetActions.execute(request,live,()=>{send({type:'mare-scene-sheet-result',requestId,ok:true,closed:true});exit();});
                if(!result.closed){send({type:'mare-scene-sheet-result',requestId,ok:true,...result});sync(true);}return;
            }
            if(!live||request.sessionKey!==live.sessionKey)throw new Error('Сцена закрыта или изменилась.');
            if(e.data.type==='mare-npc-offers'||e.data.type==='mare-npc-book'){
                if(npcStatus!=='ready'||request.id!==live.id||request.rev!==live.rev||request.positionRev!==live.positionRev||request.sceneId!==live.sceneId)throw Error('Сцена или синхронизация жителей изменилась.');
                const result=e.data.type==='mare-npc-offers'?await window.CloudSync.npcServiceOffers(request):{booked:await window.CloudSync.bookNpcService(request)};
                if(e.data.type==='mare-npc-book'&&window.CloudSync.getSessionData()?.worldMode==='individual'){roomBookings=await window.CloudSync.roomBookings();}
                send({type:'mare-npc-service-result',requestId,npcId:request.npcId,ok:true,...result});sync(true);return;
            }
            if(e.data.type==='mare-room-rest'){
                if(request.id!==live.id||request.rev!==live.rev||request.positionRev!==live.positionRev||request.sceneId!==live.sceneId)throw Error('Позиция изменилась.');
                await window.CloudSync.requestRoomRest(request);roomBookings=await window.CloudSync.roomBookings();send({type:'mare-room-rest-result',requestId,ok:true});sync(true);return;
            }
            if(e.data.type==='mare-npc-dialogue'||e.data.type==='mare-npc-choice'){
                if(npcStatus!=='ready'||request.id!==live.id||request.rev!==live.rev||request.positionRev!==live.positionRev||request.sceneId!==live.sceneId)throw Error('Сцена или синхронизация жителей изменилась.');
                const result=await window.CloudSync.npcDialogue(request,e.data.type==='mare-npc-choice');
                send({type:'mare-npc-dialogue-result',requestId,npcId:request.npcId,ok:true,...result});sync(true);return;
            }
            if(e.data.type==='mare-station-visit'){
                if(request.id!==live.id||request.rev!==live.rev||request.positionRev!==live.positionRev||request.sceneId!==live.sceneId)throw Error('Сцена изменилась.');
                const station=await window.CloudSync.checkStation(request);
                window.MareStationVisit.open(request,station);
                send({type:'mare-scene-result',requestId,ok:true});exit();return;
            }
            if(e.data.type==='mare-npc-trade'){
                if(npcStatus!=='ready'||request.id!==live.id||request.rev!==live.rev||request.positionRev!==live.positionRev||request.sceneId!==live.sceneId)throw Error('Сцена или синхронизация жителей изменилась.');
                await window.CloudSync.openNpcTrade(request);
                send({type:'mare-scene-result',requestId,ok:true});exit();window.renderBuyList();renderSellList();
                const link=document.querySelector('.tab-link[onclick*="tab12"]');
                if(link)openTab({currentTarget:link},'tab12');
                document.getElementById('npc-trade-visit').scrollIntoView({block:'start'});
                return;
            }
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
