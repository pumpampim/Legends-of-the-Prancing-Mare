// Изолированный iframe. Родитель передаёт ограниченную проекцию и
// выполняет только проверенную операцию своего героя через CloudSync.
(function () {
    const entry=document.getElementById('scene-entry'),shell=document.getElementById('scene-shell'),
        frame=document.getElementById('scene-frame'),close=document.getElementById('scene-close');
    if(!entry||!shell||!frame||!close)return;
    if(typeof shell.showModal!=='function'){entry.hidden=true;return;}
    entry.hidden=false;
    const preview=document.getElementById('scene-preview'),autoLabel=document.getElementById('scene-auto-label'),autoBox=document.getElementById('scene-auto-open'),entryLabel=document.getElementById('scene-entry-label');
    const PREF='mare_scene_start',snoozeKey=code=>'mare_scene_sheet_'+code;
    let training=false,openedSession='',focusReturn=entry,manualPending='';
    const activeParty=()=>{const d=window.CloudSync?.getSessionData?.(),uid=window.CloudSync?.getCurrentUid?.();return window.CloudSync?.isInSession?.()&&d?.status==='active'&&uid&&d.participants?.[uid]&&!d.kicked?.[uid]?d:null;};
    const partyKey=()=>window.CloudSync?.getCurrentSessionCode?.()||window.stGetSessionCode?.()||'';
    const savedPartyKey=()=>{try{return partyKey()||localStorage.getItem('ttrpg_session_code')||'';}catch{return partyKey();}};
    const solo=()=>document.documentElement.dataset.soloEmbedded==='true'||activeParty()?.gmUid==='solo-master';
    function autoPreferred(){try{return localStorage.getItem(PREF)!=='sheet';}catch{return true;}}
    function readSnooze(code){try{return sessionStorage.getItem(snoozeKey(code))==='1';}catch{return false;}}
    function setSnooze(code,on){if(!code)return;try{if(on)sessionStorage.setItem(snoozeKey(code),'1');else sessionStorage.removeItem(snoozeKey(code));}catch{}}
    function updateEntry(){
        const live=!!activeParty(),pending=!live&&!!savedPartyKey();if(entryLabel)entryLabel.textContent=live?'Под другим углом · Игровой экран':pending?'Игровой экран · подключение…':'Учебная карта';
        if(preview)preview.hidden=(!live&&!pending)||solo();
        if(autoLabel)autoLabel.hidden=solo();
        if(autoBox)autoBox.checked=autoPreferred();
    }
    function maybeOpen(){
        updateEntry();const p=activeParty(),code=partyKey();
        if(manualPending&&savedPartyKey()!==manualPending)manualPending='';
        if(shell.open){
            if(!training&&openedSession&&(!p||code!==openedSession))exit(false);
            return;
        }
        if(!p||!code||solo()||!window.CloudSync?.isDataReady?.()||window.CloudSync?.clockPending?.()||navigator.onLine===false)return;
        const requested=manualPending===code;if(!requested&&(!autoPreferred()||readSnooze(code)))return;
        if(typeof creationActive==='function'&&creationActive())return;
        const auth=document.getElementById('auth-overlay');if(auth&&getComputedStyle(auth).display!=='none')return;
        manualPending='';open(false,requested);
    }
    if(autoBox)autoBox.onchange=()=>{try{localStorage.setItem(PREF,autoBox.checked?'map':'sheet');}catch{}if(autoBox.checked){setSnooze(partyKey(),false);maybeOpen();}};

    const creationPreview=document.getElementById('creation-actor-preview');
    if(creationPreview){
        const race=document.getElementById('char-race'),name=document.getElementById('char-name'),gender=document.getElementById('char-gender'),appearance=document.getElementById('char-appearance');
        const updatePreview=()=>{
            const creating=typeof creationActive==='function'&&creationActive();
            creationPreview.hidden=!creating;if(!creating)return;
            const raceName=(race.selectedOptions[0]?.textContent||'').split(' (')[0];
            const g=gender?.value||'male',appearanceId=window.MareActorAppearance?.populate(race.value,g)||'default',hero={raceId:race.value,gender:g,appearanceId,equipment:[]};
            (window.MareFullActorVisual||window.MareActorVisual).build(document.getElementById('creation-actor-art'),hero);
            const face=document.getElementById('creation-face-preview');if(face){(window.MareFullActorVisual||window.MareActorVisual).build(face,hero);const svg=face.querySelector('svg'),key=race.value+'-'+g,rig=window.MareWornActorVisual?.frames?.[key]?.[0],a=window.MareFullActorAnchors?.[key];if(svg&&svg.dataset.wornRig&&rig){const width=(rig.headW||52)*1.6,height=(rig.headY||98)+8;svg.setAttribute('viewBox',`${rig.head-width/2} -2 ${width} ${height}`);}else if(svg&&a){const [x,top,bottom]=a.head;svg.setAttribute('viewBox',`${x-43} ${top-8} 86 ${bottom-top+20}`);}};
            const gallery=document.getElementById('creation-appearance-options'),key=race.value+'-'+g,opts=window.MareActorAppearance?.options(race.value,g)||[];
            if(gallery){
                const sig=key+':'+opts.map(x=>x.id).join('|');
                if(gallery.dataset.presets!==sig){
                    gallery.dataset.presets=sig;gallery.replaceChildren();
                    for(const opt of opts){
                        const button=document.createElement('button');button.type='button';button.className='creation-appearance-button';button.dataset.appearanceChoice=opt.id;button.title=opt.title;button.setAttribute('aria-label',opt.title);
                        if(opt.src){const img=document.createElement('img');img.src=opt.src;img.alt='';button.append(img);}
                        else {
                            const pack=window.MareWornActorVisual?.packs?.[race.value],rig=window.MareWornActorVisual?.frames?.[key]?.[0];
                            if(pack&&rig){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),im=document.createElementNS(ns,'image'),w=(rig.headW||52)*1.6,h=(rig.headY||98)+8;svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox',`${rig.head-(rig.dx||0)-w/2} ${-(rig.dy||0)-2} ${w} ${h}`);im.setAttribute('href',pack.source.base.href.replace('-cloth-poses.webp','-cloth-idle-'+g+'.webp'));im.setAttribute('width',Math.floor(pack.source.base.width/4));im.setAttribute('height',pack.source.base.height/2);svg.append(im);button.append(svg);}
                            else button.textContent='I';
                        }
                        gallery.append(button);
                    }
                }
                for(const button of gallery.querySelectorAll('[data-appearance-choice]'))button.setAttribute('aria-pressed',String(button.dataset.appearanceChoice===appearanceId));
            }
            const title=opts.find(o=>o.id===appearanceId)?.title||'';
            const label=document.getElementById('creation-appearance-label');if(label)label.textContent=title;
            if(appearance)appearance.title=title;
            document.getElementById('creation-actor-name').textContent=name.value||'Путник';
            document.getElementById('creation-actor-race').textContent=raceName;
        };
        document.getElementById('creation-appearance-options')?.addEventListener('click',e=>{const b=e.target.closest('[data-appearance-choice]');if(!b||!appearance)return;appearance.value=b.dataset.appearanceChoice;appearance.dispatchEvent(new Event('change',{bubbles:true}));});
        race.addEventListener('change',updatePreview);gender?.addEventListener('change',updatePreview);name.addEventListener('input',updatePreview);appearance?.addEventListener('change',()=>{updatePreview();if(typeof creationActive==='function'&&creationActive())saveLocalStorage(true);});
        window.addEventListener('mare-appearance-restored',updatePreview);window.addEventListener('mare-creation-completed',updatePreview);
        new MutationObserver(updatePreview).observe(document.body,{attributes:true,attributeFilter:['class','data-wiz']});
        requestAnimationFrame(updatePreview);
    }

    // A native dialog is a top layer: formerly the original sheet's fixed
    // overlays were behind it and could not receive a click. Reparent the
    // original nodes (not copies), then return them to their original place.
    const sceneOverlays=new Map(),overlaySelector='#poll-modal,#death-overlay,#death-mini,#qty-modal,#comp-reward-modal,#trade-toast,#alch-toast,#whisper-toast,#player-whisper-toast,.st-dock-modal,[data-scene-overlay]';
    function mountOverlay(node){
        if(!shell.open||!node||shell.contains(node)||!node.parentNode)return;
        const mark=document.createComment('sheet-overlay');node.before(mark);sceneOverlays.set(node,mark);shell.append(node);
    }
    function restoreOverlays(){for(const [node,mark] of sceneOverlays){if(node.isConnected&&mark.parentNode)mark.before(node);mark.remove();}sceneOverlays.clear();}
    const overlayObserver=new MutationObserver(records=>{if(shell.open)for(const r of records)for(const node of r.addedNodes)if(node.nodeType===1&&node.matches(overlaySelector))mountOverlay(node);});
    const checkToggle=document.createElement('button'),checkBox=document.createElement('section'),checkText=document.createElement('p'),checkRoll=document.createElement('button'),checkLater=document.createElement('button');
    checkToggle.id='scene-check-toggle';checkToggle.type='button';checkToggle.hidden=true;checkToggle.textContent='🎲 Проверка мастера';
    checkBox.id='scene-check-box';checkBox.hidden=true;checkBox.setAttribute('aria-label','Проверка мастера');checkBox.setAttribute('role','region');
    checkRoll.id='scene-check-roll';checkRoll.type='button';checkRoll.textContent='Бросить к20';checkLater.type='button';checkLater.textContent='Позже';
    checkText.id='scene-check-text';checkText.setAttribute('aria-live','polite');checkBox.append(checkText,checkRoll,checkLater);shell.querySelector('.scene-shell-bar').insertBefore(checkToggle,close);shell.append(checkBox);
    const roadInfo=document.createElement('div');let roadSig='';roadInfo.id='scene-road-info';roadInfo.hidden=true;roadInfo.setAttribute('aria-live','polite');shell.querySelector('.scene-shell-bar').after(roadInfo);
    let checkKey='',checkResultKey='',checkBusy=false;
    function renderSceneCheck(){
        const data=window.CloudSync?.getSessionData?.(),uid=window.CloudSync?.getCurrentUid?.(),gc=data?.groupCheck,selected=data?.status==='active'&&uid&&gc&&(!Array.isArray(gc.targets)||gc.targets.includes(uid));
        if(!selected){checkToggle.hidden=true;checkBox.hidden=true;checkKey='';checkResultKey='';return;}
        const key=JSON.stringify([window.stGetSessionCode?.(),uid,gc.requestedAt,gc.skill,gc.dc]),result=gc.results?.[uid];
        if(checkKey!==key){checkKey=key;checkResultKey='';checkBox.hidden=!!result;}
        checkToggle.hidden=false;checkRoll.hidden=!!result;checkLater.textContent=result?'Закрыть':'Позже';
        if(result){if(checkResultKey!==key){checkResultKey=key;checkBox.hidden=true;}checkToggle.textContent='🎲 Проверка: '+result.total;checkText.textContent='«'+gc.skill+'» · к20 '+result.roll+(result.mod>=0?' + ':' − ')+Math.abs(result.mod)+' = '+result.total+(gc.dc?' · порог '+gc.dc+' · '+(result.total>=gc.dc?'Успех':'Неудача'):'')+'. Результат отправлен мастеру.';checkRoll.disabled=true;return;}
        checkToggle.textContent='🎲 Проверка мастера';checkText.textContent='Мастер просит бросок: «'+gc.skill+'»'+(gc.dc?' (порог '+gc.dc+')':'')+'.';checkRoll.disabled=checkBusy;
    }
    checkToggle.onclick=()=>{checkBox.hidden=false;};checkLater.onclick=()=>{checkBox.hidden=true;};
    checkRoll.onclick=async()=>{if(checkBusy)return;checkBusy=true;checkRoll.disabled=true;try{await window.rollGroupCheckResponse();}finally{checkBusy=false;renderSceneCheck();}};

    // Mount the actual legacy panel inside the same scene instead of
    // duplicating commerce/crafting formulas or the character inventory.
    const dock=document.createElement('section'),dockHead=document.createElement('header'),dockTitle=document.createElement('h2'),dockBack=document.createElement('button'),dockSheet=document.createElement('button'),dockBody=document.createElement('div');
    dock.id='scene-sheet-dock';dock.hidden=true;dock.setAttribute('role','region');dock.setAttribute('aria-labelledby','scene-sheet-dock-title');dockTitle.id='scene-sheet-dock-title';dockBack.type='button';dockBack.id='scene-sheet-dock-back';dockBack.textContent='← На карту';dockSheet.type='button';dockSheet.id='scene-sheet-dock-legacy';dockSheet.textContent='Резервный лист';dockBody.id='scene-sheet-dock-body';dockHead.append(dockBack,dockTitle,dockSheet);dock.append(dockHead,dockBody);shell.append(dock);
    const dockIntro=document.createElement('aside');dockIntro.id='scene-dock-intro';dockIntro.hidden=true;dockHead.after(dockIntro);
    const dockTabs=document.createElement('nav');dockTabs.id='scene-dock-trade-tabs';dockTabs.hidden=true;dockTabs.setAttribute('aria-label','Раздел торговли');
    const buy=document.createElement('button'),sell=document.createElement('button');for(const [b,k,label] of [[buy,'buy','Купить'],[sell,'sell','Продать']]){b.type='button';b.dataset.marketTab=k;b.textContent=label;b.onclick=()=>marketTab(k);dockTabs.append(b);}dockIntro.after(dockTabs);
    function marketTab(k){dock.dataset.market=k;buy.setAttribute('aria-pressed',String(k==='buy'));sell.setAttribute('aria-pressed',String(k==='sell'));}
    let dockState=null;
    function restoreDock(kind){if(!dockState||kind&&dockState.kind!==kind)return false;const {tab,mark}=dockState;window.MareWorkshopMenu?.unmount();dockState=null;tab.querySelectorAll('[data-scene-dock-hide]').forEach(n=>n.removeAttribute('data-scene-dock-hide'));tab.querySelectorAll('[data-dock-market]').forEach(n=>n.removeAttribute('data-dock-market'));if(mark.parentNode)mark.replaceWith(tab);else document.body.append(tab);shell.querySelector('.scene-shell-bar').insertBefore(checkToggle,close);dockTabs.hidden=true;dockIntro.hidden=true;dockIntro.replaceChildren();for(const k of ['dockKind','stationType','profession','market','focused'])delete dock.dataset[k];dock.hidden=true;frame.inert=false;return true;}
    function hideDock(node){if(node)node.dataset.sceneDockHide='true';}
    function stationFocus(tab,station){
      for(const h of tab.querySelectorAll('.profession-header'))hideDock(h);
      for(const b of tab.querySelectorAll('.profession-body'))if(b.id!=='prof-body-'+station.profession)hideDock(b);
      hideDock(tab.querySelector('#prof-train-wrap'));hideDock(tab.querySelector('#prof-bard-wrap'));
      if(station.profession==='smithing'){
        const body=tab.querySelector('#prof-body-smithing'),specific=['smelter','tanning'].includes(station.type)?'smelting-box':['grindstone','workbench'].includes(station.type)?'temper-box':null;
        if(specific){for(const child of body.children)if(child.id!==specific)hideDock(child);}
        else{for(const id of ['temper-box','hunt-box','smelting-box'])hideDock(body.querySelector('#'+id));}
      }else if(station.profession==='alchemy'){
        const body=tab.querySelector('#prof-body-alchemy'),filter=body.querySelector('#alch-prop-filter');for(const child of body.children){if(child===filter?.previousElementSibling)break;hideDock(child);}
      }
    }
    // The map already has native actions. Detailed legacy docks show
    // the relevant original controls rather than repeating entire tabs.
    function focusReference(tab,kind){
      const hidePanelsExcept=keep=>{for(const panel of tab.querySelectorAll('.panel'))if(!keep.some(n=>n&&(n===panel||panel.contains(n)||n.contains(panel))))hideDock(panel);};
      if(kind==='trade'){for(const b of tab.querySelectorAll('#npc-trade-visit button'))hideDock(b);return;}
      if(kind==='peertrade'||kind==='orders'){
        dock.dataset.focused='true';const target=kind==='peertrade'?tab.querySelector('#trade-panel'):tab.querySelector('#craft-orders-list')?.parentElement;
        if(!target)return;hidePanelsExcept([target]);hideDock(tab.querySelector('#preview-kit'));
        if(kind==='orders')for(const el of target.parentElement.children)if(el!==target)hideDock(el);
        return;
      }
      if(kind==='inventory'){hideDock(tab.querySelector('#trade-panel'));hideDock(tab.querySelector('#craft-orders-list')?.parentElement);return;}
      if(kind==='combat'||kind==='group'||kind==='whisper'){
        const active=tab.querySelector('#session-active-block'),attack=tab.querySelector('#attack-target-select')?.parentElement,log=tab.querySelector('#combat-log');
        if(!active)return;
        if(kind==='combat'&&attack){for(const node of active.children)if(node!==attack)hideDock(node);hideDock(tab.querySelector('#player-dungeon-status'));}
        else if(log){hideDock(tab.querySelector('#player-dungeon-status'));let keep=false;for(const node of active.children){if(node===log.previousElementSibling||node===log)keep=true;if(!keep&&node!==active.firstElementChild)hideDock(node);}}
      }
    }
    function openDock(kind,tabId,title,station=null,npc=null){if(!shell.open)return false;const tab=document.getElementById(tabId);if(!tab)return false;restoreDock();const mark=document.createComment('sheet dock original tab');tab.before(mark);dockBody.append(tab);tab.classList.add('active');dockState={kind,tab,mark};dockTitle.textContent=title;dock.dataset.dockKind=kind;focusReference(tab,kind);
      if(station){dock.dataset.stationType=station.type;dock.dataset.profession=station.profession;stationFocus(tab,station);}
      if(kind==='trade'){document.getElementById('buy-items-list').closest('.panel').dataset.dockMarket='buy';document.getElementById('sell-items-list').closest('.panel').dataset.dockMarket='sell';dockTabs.hidden=false;marketTab('buy');}
      dockIntro.replaceChildren();dockIntro.hidden=false;const art=document.createElement('img'),description=document.createElement('div'),label=document.createElement('strong'),sub=document.createElement('p');art.alt='';
      const stationTypes=new Set(['forge','anvil','tanning','smelter','workbench','grindstone','hearth','cooking-pot','alchemy','enchanter']);const stationText={tanning:'Выделка шкур и кожи',smelter:'Переплавка руды в слитки',forge:'Изготовление экипировки',anvil:'Изготовление экипировки',workbench:'Улучшение брони',grindstone:'Заточка оружия',hearth:'Готовка у очага','cooking-pot':'Приготовление блюд',alchemy:'Варка зелий и ядов',enchanter:'Зачарование и посохи'};
      if(station&&stationTypes.has(station.type)){art.src='img/scenes/objects/'+station.type+'.webp';label.textContent=stationText[station.type]||station.label;sub.textContent='Материалы в рюкзаке · работа на этом станке';}
      else if(npc){art.src=MareNpcCatalog.portraitUrl(npc)||'img/items/gold.webp';label.textContent=npc.role||'Торговец';sub.id='scene-dock-balance';sub.textContent='Золото героя: '+(document.getElementById('char-gold')?.value||'0');}
      else{dockIntro.hidden=true;}if(!dockIntro.hidden){description.append(label,sub);dockIntro.append(art,description);}
      dockHead.append(checkToggle);frame.inert=true;dock.hidden=false;if(kind==='trade'){window.renderBuyList();window.renderSellList();}if(station&&['grindstone','workbench'].includes(station.type))window.renderTemperSelect?.();window.MareWorkshopMenu?.mount(dock,kind,station);dockBack.focus({preventScroll:true});dock.scrollTop=0;return true;}
    function returnFromDock(){const kind=dockState?.kind;if(kind==='station'){window.MareStationVisit.leave(true);return;}if(kind==='trade'){restoreDock(kind);window.CloudSync.endNpcTrade();window.renderBuyList();window.renderSellList();}else restoreDock(kind);frame.focus({preventScroll:true});}
    function openLegacy(){restoreDock();exit();}
    dockBack.onclick=returnFromDock;dockSheet.onclick=openLegacy;
    window.MareSceneDock={isOpen:kind=>!!dockState&&(!kind||dockState.kind===kind),restore:restoreDock,returnToScene:returnFromDock,openLegacy,closeScene:()=>exit(),openReference(destination){
      if(!window.CloudSync?.sceneSnapshot?.())return false;
      const entries={hero:['tab1','Характеристики и навыки'],perks:['tab2','Ветки перков'],diary:['tab14','Дневник путника'],calendar:['tab11','Календарь Тамриэля'],quests:['tab15','Журнал приключений'],powers:['tab4','Особые способности'],fate:['tab16','Ветви судьбы'],spellbook:['tab4','Книга заклинаний'],equipment:['tab3','Экипировка и подсумок'],inventory:['tab5','Инвентарь'],orders:['tab5','Заказы жителей'],theft:['tab10','Карманная кража'],checks:['tab10','Проверки и взлом'],estate:['tab17','Поместье отряда'],spells:['tab4','Книга заклинаний'],trade:['tab5','Обмен с игроками'],group:['tab6','Журнал и общение'],whisper:['tab6','Сообщение мастеру'],combat:['tab6','Подробности атаки']},entry=entries[destination];if(!entry)return false;
      const link=document.querySelector('.tab-link[onclick*="'+entry[0]+'"]');if(!link)return false;
      openTab({currentTarget:link},entry[0]);
      if(!openDock(destination==='trade'?'peertrade':destination,entry[0],entry[1]))return false;
      if(destination==='powers'){const tab=document.getElementById(entry[0]),body=tab.querySelector('#magic-body-powers');if(!body.classList.contains('open'))window.toggleAccordion('magic','powers');for(const h of tab.querySelectorAll('.profession-header'))hideDock(h);for(const b of tab.querySelectorAll('.profession-body'))if(b!==body)hideDock(b);for(const el of tab.querySelectorAll('#purpose,#purpose-count,label[for=purpose]'))hideDock(el);hideDock(tab.querySelector('#scroll-spell-select')?.closest('.grid-2'));window.renderPowersPanel();}
      return true;
    }};

    let timer=null, signature='', moving=false,npcWatch=null,npcWatchCode='',npcOverrides={},npcStatus='unavailable',tripWatch=null,tripInvites=[],roomWatch=null,roomBookings=[],footWatch=null,footRequest=null;
    const txt=(v,n=2500)=>String(v??'').slice(0,n);
    const number=v=>v==null||v===''?null:Number.isFinite(Number(v))?Number(v):null;
    const artSafe=url=>/^img\/(?:items(?:\/gear)?|spells)\/[a-z0-9-]+\.webp(?:\?v=icons-1030)?$/.test(url||'')?url:'';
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
        return {inventory,pouch,spells,quests,orders,fate,hands:window.MareSceneSheetActions.handsProject(view),social:window.MareSceneSheetActions.socialProject(view),trade:window.MareSceneSheetActions.tradeProject(view),context:window.MareSceneSheetActions.context(view),combat:window.MareSceneSheetActions.combatProject(view),rest:window.MareSceneSheetActions.restProject(view),theftTargets:window.MareSceneSheetActions.theftTargets(view),gold:number(document.getElementById('char-gold')?.value),weight:typeof getInventoryTotalWeight==='function'?getInventoryTotalWeight():null,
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
        const party=window.CloudSync?.getSessionData?.(),uid=window.CloudSync?.getCurrentUid?.(),corpseMeals=(party?.enemies||[]).filter(e=>window.playerCanEatCorpse?.(e)&&window.MareSceneSession?.corpseReach(party,uid,e.id)).map(e=>({id:e.id,name:String(e.name||'Существо').slice(0,100)}));
        const npcPerformances=Object.values(party?.npcPerformances||{}).filter(r=>r.sceneId===view.sceneId&&MareNpcDialogue.bardCurrent(party,r.npcId,GameClock.heroNow(party,uid))).map(r=>({npcId:r.npcId,title:MareNpcDialogue.bardSongs[r.songId]||'Мелодия'}));
        return {...view,npcPerformances,corpseMeals,hasHoldMap:typeof countInInventory==='function'&&countInInventory('Карта владения')>0,hero:{...view.hero,race,raceId:document.getElementById('char-race')?.value||'',gender:document.getElementById('char-gender')?.value||'male',appearanceId:window.MareActorAppearance?.current()||'default',equipment,effects,look:{...lookSnapshot(view),clockLabel:view.clockLabel,personalTime:view.personalTime===true,clockDate:view.clockDate}}};
    }
    function send(data){if(shell.open&&frame.contentWindow)frame.contentWindow.postMessage(data,'*');}
    function stopNpcWatch(){npcWatch?.();npcWatch=null;npcWatchCode='';npcOverrides={};npcStatus='unavailable';tripWatch?.();tripWatch=null;tripInvites=[];roomWatch?.();roomWatch=null;roomBookings=[];footWatch?.();footWatch=null;footRequest=null;}
    function sync(force=false){
        if(!shell.open)return;
        if(training){checkToggle.hidden=true;checkBox.hidden=true;roadInfo.hidden=true;stopNpcWatch();const next='training';if(force||signature!==next){signature=next;send({type:'mare-scene-state',view:null,individual:false,liveSession:false});}return;}
        renderSceneCheck();
        const balance=document.getElementById('scene-dock-balance');if(balance){const value='Золото героя: '+(document.getElementById('char-gold')?.value||'0');if(balance.textContent!==value)balance.textContent=value;}
        const roadData=window.CloudSync?.getSessionData?.(),road=roadData?.roadByUid?.[window.CloudSync?.getCurrentUid?.()],camp=roadData?.campState;roadInfo.hidden=!road;
        const sigRoad=JSON.stringify([road,camp?.active,camp?.roadJourneyId]);if(sigRoad!==roadSig){roadSig=sigRoad;roadInfo.replaceChildren();if(road){const name=id=>window.MareCitySession.validCity(id)?.name||id;const text=document.createElement('span');text.textContent='🛣 В пути: '+name(road.originCity)+' → '+name(road.destinationCity)+' · '+road.elapsed+'/'+road.duration+' мин. '+(road.waiting?'Мастер разыгрывает встречу.':'Ожидается продолжение мастером.');roadInfo.append(text);
          const btn=(label,id,fn)=>{const b=document.createElement('button');b.type='button';b.id=id;b.textContent=label;b.onclick=fn;roadInfo.append(b);};
          if(camp?.active&&camp.roadJourneyId===road.id){roadInfo.append(document.createTextNode(' · Лагерь разбит. Ночь разыгрывает мастер.'));btn('Свернуть лагерь','scene-road-camp-teardown',()=>window.teardownCampSite());}
          else if(!road.waiting&&!camp?.active){btn('⛺ Разбить лагерь','scene-road-camp',()=>window.deployCampSite(false));btn('Разбить магией','scene-road-camp-magic',()=>window.deployCampSite(true));}
        }}
        const view=window.CloudSync?.sceneSnapshot?.(),code=view?.sessionKey||'';
        if(code!==npcWatchCode){stopNpcWatch();npcWatchCode=code;
          if(code){npcStatus='loading';npcWatch=window.CloudSync.watchNpcState?.((doc,status)=>{
            if(npcWatchCode!==code||!shell.open)return;npcOverrides=window.MareNpcSchedule.read(doc);npcStatus=status;sync(true);
          });if(window.CloudSync.getSessionData()?.worldMode==='individual'){tripWatch=window.CloudSync.watchNpcTrips?.(rows=>{if(npcWatchCode===code&&shell.open){tripInvites=rows;sync(true);}});roomWatch=window.CloudSync.watchRoomBookings?.(rows=>{if(npcWatchCode===code&&shell.open){roomBookings=rows;sync(true);}});footWatch=window.CloudSync.watchFootRequest?.(req=>{if(npcWatchCode===code&&shell.open){footRequest=req;sync(true);}});}}}
        const party=window.CloudSync?.getSessionData?.(),uid=window.CloudSync?.getCurrentUid?.(),W=window.MareWildernessRules,gate=party&&uid&&W?.gate(party,uid),wilderness=gate?{...gate,footDestinations:window.MareFootTravel.destinations(party,gate.cityId),footRequest,...W.budget({gameYear,gameMonth,gameDayNum,restState},party),state:undefined,requests:(party.wildernessRequests||[]).filter(r=>r.uid===uid).map(r=>({id:r.id,kind:r.kind,status:r.status,count:r.count,minutes:r.minutes||0,loot:r.loot||[],empty:r.empty||0}))}:null;
        const payload=view?profile({...view,wilderness,npcOverrides,npcStatus,tripInvites,roomBookings,knockQuote:window.MareMapLockUi?.knockQuote?.()||null,npcTheftAvailable:party?.worldMode==='individual'&&party.gmUid!=='solo-master',npcTheftOwn:(window.CloudSync.getSessionData()?.npcTheftRequests||[]).filter(r=>r.uid===window.CloudSync.getCurrentUid()).map(r=>({npcId:r.npcId,status:r.status,gold:r.gold||0,item:r.item||null})),npcShops:window.CloudSync.npcShopBindings?.()||window.MareNpcServices.bindings(window.MareNpcServices.stockIndex(window.CloudSync.getSessionData()))}):null;
        const individual=party?.status==='active'&&party.worldMode==='individual',liveSession=!!activeParty();
        const next=JSON.stringify([payload,individual,liveSession]);
        if(force||signature!==next){signature=next;send({type:'mare-scene-state',view:payload,individual,liveSession});}
    }
    function open(previewMode=false,manual=true){
        if(shell.open)return;
        const p=activeParty();
        training=previewMode||!p;openedSession=training?'':partyKey();focusReturn=previewMode&&preview?preview:entry;
        if(manual&&!training)setSnooze(openedSession,false);
        close.textContent=training?'← Вернуться к листу':'← Резервный лист';
        shell.showModal();
        document.querySelectorAll(overlaySelector).forEach(mountOverlay);overlayObserver.observe(document.body,{childList:true});
        if(!frame.hasAttribute('src'))frame.src=frame.dataset.src;
        close.focus({preventScroll:true});sync(true);
        clearInterval(timer);timer=setInterval(sync,1000);
    }
    function exit(remember=true){if(shell.open){if(remember&&!training)setSnooze(openedSession,true);
        // Returning the original sheet nodes must precede hiding the dialog;
        // the native close event may run later on a busy device.
        restoreDock();overlayObserver.disconnect();restoreOverlays();shell.close();}}
    entry.addEventListener('click',()=>{
        const code=savedPartyKey();
        // A saved party can still be resolving after the character sheet is ready.
        // Never interpret that click as a request to enter the test map.
        if(!activeParty()&&code&&!solo()){manualPending=code;updateEntry();return;}
        manualPending='';open(false,true);
    });
    preview?.addEventListener('click',()=>{manualPending='';open(true,true);});
    close.addEventListener('click',()=>exit(true));
    frame.addEventListener('load',()=>sync(true));
    function renderCurrentActor(){const label=window.CloudSync?.isInSession?.()?window.MareSceneSession?.turnLabel(window.CloudSync.getSessionData(),window.CloudSync.getCurrentUid())||'':'';for(const node of document.querySelectorAll('[data-current-actor]')){node.hidden=!label;if(node.textContent!==label)node.textContent=label;}}
    for(const event of ['mare-scene-state-changed','party-clock-ready','mare-creation-completed','online','offline'])window.addEventListener(event,()=>{renderCurrentActor();maybeOpen();sync();});
    renderCurrentActor();requestAnimationFrame(maybeOpen);
    shell.addEventListener('close',()=>{restoreDock();overlayObserver.disconnect();restoreOverlays();checkKey='';checkResultKey='';checkBox.hidden=true;checkToggle.hidden=true;frame.contentWindow?.postMessage({type:'mare-scene-fx-reset'},'*');clearInterval(timer);timer=null;stopNpcWatch();signature='';openedSession='';training=false;(focusReturn?.hidden?entry:focusReturn||entry).focus({preventScroll:true});updateEntry();});
    shell.addEventListener('cancel',e=>{e.preventDefault();if(dockState)returnFromDock();else exit();});
    window.addEventListener('message',async e=>{
        if(!shell.open||e.source!==frame.contentWindow||e.origin!=='null')return;
        if(e.data==='mare-scene-close'){exit();return;}
        if(training&&e.data?.type!=='mare-scene-ready')return;
        if(e.data?.type==='mare-scene-ready'){sync(true);return;}
        if(!['mare-scene-move','mare-summon-move','mare-city-action','mare-scene-light','mare-scene-loot','mare-scene-corpse','mare-scene-eat','mare-trap-request','mare-npc-trade','mare-station-visit','mare-wilderness','mare-foot-travel','mare-dungeon-entrance','mare-npc-theft','mare-npc-dialogue','mare-npc-choice','mare-npc-offers','mare-npc-book','mare-room-rest','mare-scene-sheet' ].includes(e.data?.type))return;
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
            if(e.data.type==='mare-dungeon-entrance'){
                await window.CloudSync.requestDungeonEntrance(request);send({type:'mare-scene-result',requestId,ok:true,loot:'Запрос входа отправлен мастеру.'});sync(true);return;
            }
            if(e.data.type==='mare-foot-travel'){
                await window.CloudSync.requestFootTravel(request);send({type:'mare-scene-result',requestId,ok:true,loot:'Запрос пешего пути передан мастеру.'});sync(true);return;
            }
            if(e.data.type==='mare-wilderness'){
                if(request.id!==live.id||request.rev!==live.rev||request.positionRev!==live.positionRev||request.sceneId!==live.sceneId)throw Error('Позиция изменилась.');
                const result=request.kind==='roll'?await window.CloudSync.rollWildernessDie(request):await window.CloudSync.requestWilderness(request);
                send({type:'mare-scene-result',requestId,ok:true,loot:request.kind==='roll'?'к12: '+result.roll+' · запас '+result.pool:'Вылазка отправлена мастеру. Добыча и время изменятся после подтверждения.'});sync(true);return;
            }
            if(e.data.type==='mare-npc-theft'){
                if(npcStatus!=='ready'||request.id!==live.id||request.rev!==live.rev||request.positionRev!==live.positionRev||request.sceneId!==live.sceneId)throw Error('Сцена или синхронизация жителей изменилась.');
                const result=await window.MareNpcTheftUi.open(request,live,{overrides:npcOverrides});
                send({type:'mare-scene-result',requestId,ok:true,loot:result.cancelled?'Кража отменена.':result.text});sync(true);return;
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
                send({type:'mare-scene-result',requestId,ok:true});
                if(openDock('station','tab7',station.label,station)){sync(true);return;}exit();return;
            }
            if(e.data.type==='mare-npc-trade'){
                if(npcStatus!=='ready'||request.id!==live.id||request.rev!==live.rev||request.positionRev!==live.positionRev||request.sceneId!==live.sceneId)throw Error('Сцена или синхронизация жителей изменилась.');
                await window.CloudSync.openNpcTrade(request);
                send({type:'mare-scene-result',requestId,ok:true});window.renderBuyList();renderSellList();
                const link=document.querySelector('.tab-link[onclick*="tab12"]');
                if(link)openTab({currentTarget:link},'tab12');
                if(openDock('trade','tab12',MareNpcCatalog.get(request.npcId)?.name||'Лавка',null,MareNpcCatalog.get(request.npcId))){sync(true);return;}
                exit();document.getElementById('npc-trade-visit').scrollIntoView({block:'start'});return;
            }
            if(e.data.type==='mare-trap-request'){await window.CloudSync.requestMapTrapDisarm(request);send({type:'mare-scene-result',requestId,ok:true,loot:'Запрос обезвреживания отправлен мастеру.'});sync(true);return;}
            if(e.data.type==='mare-scene-eat'){if(!live||request.id!==live.id||request.rev!==live.rev||request.sessionKey!==live.sessionKey)throw Error('Сцена изменилась.');const result=await window.CloudSync.eatCorpseForSelf(request.enemyId,request);send({type:'mare-scene-result',requestId,ok:true,loot:result.messages.join('; ')});sync(true);return;}
            if(e.data.type==='mare-scene-corpse'){
                if(!live||request.id!==live.id||request.rev!==live.rev||request.sessionKey!==live.sessionKey||!live.corpseActions?.some(c=>c.id===request.enemyId))throw Error('Подойди к трупу на 5 фт.');
                const result=await window.CloudSync.lootCorpseForSelf(request.enemyId,request),parts=[];if(result.gold)parts.push(result.gold+' зол.');for(const it of result.items||[])parts.push(String(it.name)+((Number(it.qty)||1)>1?' ×'+it.qty:''));
                const name=document.getElementById('char-name')?.value||'Игрок';window.CloudSync.postCombatLog?.('💀 '+name+' обыскал(а) труп: '+(parts.join(', ')||'пусто'),name);
                send({type:'mare-scene-result',requestId,ok:true,loot:'Найдено: '+(parts.join(', ')||'ничего')});sync(true);return;
            }
            if(e.data.type==='mare-scene-loot'){
                if(request.id!==live.id||request.rev!==live.rev)throw Error('Сцена изменилась.');
                const id=String(request.containerId||''),target=[...(live.containers||[]),...(live.doors||[])].find(c=>c.id===id&&!c.searched&&c.inRange);if(!target)throw Error('Подойди к контейнеру на расстояние до 5 фт.');
                if(request.method==='knock'&&!target.locked)throw Error('Замок уже открыт.');
                if(target.locked){const result=await (request.method==='knock'?window.MareMapLockUi.knock(request,live):window.MareMapLockUi.open(request,live));send({type:'mare-scene-result',requestId,ok:true,loot:result.cancelled?'Взлом отменён.':result.text});sync(true);return;}
                if(target.door){const r=await window.CloudSync.actMapDoor({...request,open:request.open});send({type:'mare-scene-result',requestId,ok:true,loot:r.opened?'Дверь открыта.':'Дверь закрыта.'});sync(true);return;}
                const result=await window.CloudSync.takeFromDungeon(id),parts=[];if(result.gold)parts.push(result.gold+' зол.');for(const it of result.items||[])parts.push(String(it.name)+((Number(it.qty)||1)>1?' ×'+it.qty:''));
                const name=document.getElementById('char-name')?.value||'Игрок';
                window.CloudSync.postCombatLog?.('🔍 '+name+' обыскал(а) «'+(result.container?.label||'контейнер')+'»: '+(parts.join(', ')||'пусто'),name);
                send({type:'mare-scene-result',requestId,ok:true,loot:'Найдено: '+(parts.join(', ')||'ничего')});sync(true);return;
            }
            // Не передаём ни UID, ни чужую фигуру. Firestore-транзакция
            // заново сверяет владельца, тик, положение, стоимость и коллизии.
            const v=e.data.type==='mare-scene-light'?await window.CloudSync.actSceneLight({sessionKey:request.sessionKey,id:request.id,rev:request.rev,action:request.action,lit:request.lit,x:request.x,y:request.y}):e.data.type==='mare-city-action' ? await window.CloudSync.actCityScene({sessionKey:request.sessionKey,id:request.id,rev:request.rev,cityId:request.cityId,sceneId:request.sceneId,positionRev:request.positionRev,fromX:request.fromX,fromY:request.fromY,action:request.action,x:request.x,y:request.y,portalId:request.portalId,expectedCost:request.expectedCost}) : e.data.type==='mare-summon-move'?await window.CloudSync.moveSceneSummon({sessionKey:request.sessionKey,id:request.id,rev:request.rev,tick:request.tick,x:request.x,y:request.y,fromX:request.fromX,fromY:request.fromY,used:request.used,expectedCost:request.expectedCost,summonKey:request.summonKey}) : await window.CloudSync.moveSceneHero({
                sessionKey:request.sessionKey,id:request.id,rev:request.rev,tick:request.tick,x:request.x,y:request.y,
                fromX:request.fromX,fromY:request.fromY,used:request.used,expectedCost:request.expectedCost
            });
            send({type:'mare-scene-result',requestId,ok:true,cost:v.cost});sync(true);
        }catch(error){send({type:'mare-scene-result',requestId,ok:false,error:String(error.message||error).slice(0,200)});sync(true);}
        finally{moving=false;}
    });
    // Старые глобальные горячие клавиши не должны переключать лист под диалогом.
    window.addEventListener('keydown',e=>{
        if(!shell.open)return;
        if(e.target.closest?.('#skill-challenge'))return;
        if(e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();if(dockState)returnFromDock();else exit();return;}
        if(dockState&&dock.contains(e.target))return;
        e.stopImmediatePropagation();
    },true);
})();
