/* Сцена 0.1. Работает только с изолированной моделью в памяти.
 * Не импортировать cloud.js, лист игрока или операции реальной сессии. */
(function () {
    'use strict';
    const G = window.GridCore, D = window.MareSceneData;
    const $ = id => document.getElementById(id);
    const ui = {
        map: $('scene-map'), art: $('scene-art'), cells: $('scene-cells'), token: $('scene-token'),
        viewport: $('scene-viewport'), minimap: $('scene-minimap'), message: $('scene-message')
    };
    const S = 48;
    let state, cellSize = innerWidth<761?44:48, focusKey = '', facing = 0, liveView=null, pending=null, liveChosen=false, individualSession=false, liveShape='';
    let buttons = new Map(), cellRender=null, routeGoal=null, magicPlacement=false, followCamera=true, routeKey='', cameraReady=false;
    const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
    let renderedPos=null,animationScene='';
    let lastHeroVitals=null,profileRenderSignature='',worldRenderSignature='';
    const combatFx=window.MareCombatFX.tracker($('scene-combat-fx'),combatMotion);
    function combatMotion(event){
        const find=point=>{if(!point||!state?.live)return null;const t=state.tokens.find(t=>G.footprint(t).some(p=>p.x===point.x&&p.y===point.y));return t?.own?ui.token:t?otherVisuals.get(t.key)?.node:null;};
        const source=find(event.source),target=find(event.target);
        if(source&&source!==target)window.MareMotion.gesture(source,event.delivery==='melee'?'melee':event.delivery==='ranged'?'ranged':event.delivery==='spell'&&event.kind==='miss'?'spell-miss':event.kind,'source',event.source,event.target);
        if(target&&event.kind!=='miss')window.MareMotion.gesture(target,event.kind,'target',event.source,event.target,window.MareCombatFX.travelDelay(event));
    }
    const spellZones=window.MareCombatFX.zonesRenderer($('scene-spell-zones'));
    function visualVitals(hero,live){
        const layer=$('scene-feedback');
        if(!live||!state?.pos){lastHeroVitals=null;layer.replaceChildren();return;}
        const key=state.sessionKey+'|'+state.controlId+'|'+hero.name,
              next={key,hp:Number(hero.hp),mp:Number(hero.mp),maxHp:Number(hero.maxHp),maxMp:Number(hero.maxMp)};
        const old=lastHeroVitals;lastHeroVitals=next;
        if(!old||old.key!==key){layer.replaceChildren();return;}
        const values=[['hp',next.hp-old.hp],['mp',next.mp-old.mp]].filter(([,n])=>Number.isFinite(n)&&n!==0);
        if(!values.length)return;
        for(const [kind,amount] of values){
            const badge=document.createElement('span');badge.className='vital-float '+(kind==='mp'?'mana':amount<0?'loss':'gain');
            badge.style.setProperty('--x',state.pos.x+.5);badge.style.setProperty('--y',state.pos.y+.1+(kind==='mp'?.28:0));
            badge.textContent=(amount>0?'+':'−')+Math.abs(amount)+' '+(kind==='mp'?'МП':'ХП');
            badge.dataset.vitalDelta=kind;layer.append(badge);
            setTimeout(()=>badge.remove(),reducedMotion.matches?1400:1100);
        }
        // Only confirmed changes in the owned character's vitals are depicted.
        // No guessed target, weapon or spell effect is produced.
        const effect=values.some(([k,v])=>k==='hp'&&v<0)?'hit':values.some(([k,v])=>k==='hp'&&v>0)?'heal':'mana';
        if(!reducedMotion.matches){ui.token.classList.remove('vital-hit','vital-heal','vital-mana');void ui.token.offsetWidth;
            ui.token.classList.add('vital-'+effect);setTimeout(()=>ui.token.classList.remove('vital-'+effect),520);}
    }
    function renderProfile(hero,live) {
        const {look,...body}=hero;
        window.MareSceneLook?.update(look,live);
        const signature=JSON.stringify([live,state?.sessionKey,state?.controlId,state?.scene?.id,body]);
        if(profileRenderSignature===signature)return;
        profileRenderSignature=signature;
        const gear=hero.equipment||[];
        visualVitals(hero,live);
        $('scene-open-hands').hidden=!live;$('scene-hero-actions').hidden=!live;
        window.MareActorVisual.build(ui.token,hero,{map:true});
        (window.MareFullActorVisual||window.MareActorVisual).build($('scene-portrait'),hero);
        const portrait=$('scene-portrait');portrait.querySelector('.paperdoll-slots')?.remove();
        if(window.MareFullActorVisual){
            const slots=document.createElement('div');slots.className='paperdoll-slots';
            for(const [side,ids] of [['left',['helmet','chest','robe','gloves','boots']],['right',['meleeWeapon','meleeWeaponOffhand','shield','rangedWeapon','circlet','ring','neck']]]){
                const col=document.createElement('div');col.className='paperdoll-col '+side;
                for(const id of ids){const item=gear.find(g=>g.id===id);if(!item)continue;const frame=document.createElement('span');frame.className='paperdoll-slot';frame.title=item.slot+': '+item.name;const pic=document.createElement('img');pic.alt='';pic.src=/^img\/items(?:\/gear)?\/[a-z0-9-]+\.webp$/.test(item.art||'')?item.art:'img/ui/'+item.icon+'.webp?v=icons-1030';frame.append(pic);col.append(frame);}
                slots.append(col);
            }
            portrait.append(slots);
        }
        const emblem=document.querySelector('.profile-emblem');
        if(emblem)window.MareActorVisual.build(emblem,hero);
        $('scene-hero-name').textContent=hero.name;
        if($('hud-name')){
          $('hud-name').textContent=hero.name||'Путник';$('hud-level').textContent='Уровень '+(hero.level||1);
          for(const [id,val,max] of [['hp',hero.hp,hero.maxHp],['mp',hero.mp,hero.maxMp]]){
            const meter=$('hud-'+id),t=$('hud-'+id+'-text');meter.max=Math.max(1,Number(max)||1);meter.value=Math.max(0,Math.min(meter.max,Number(val)||0));t.textContent=live?(Number(val)||0)+' / '+(Number(max)||0):'—';
          }
        }
        $('scene-hero-meta').textContent=[hero.race,'уровень '+hero.level].filter(Boolean).join(' · ');
        $('scene-hero-note').textContent=live?'Снаряжение с листа':'Демонстрационное снаряжение';
        $('scene-gear').replaceChildren();
        gear.forEach(item=>{
            const row=document.createElement('div'),img=document.createElement('img'),label=document.createElement('div'),slot=document.createElement('span'),name=document.createElement('strong');
            row.className='gear';img.src=/^img\/items(?:\/gear)?\/[a-z0-9-]+\.webp$/.test(item.art||'')?item.art:'img/ui/'+item.icon+'.webp?v=icons-1030';img.alt='';
            slot.textContent=item.slot;name.textContent=item.name;label.append(slot,name);row.append(img,label);$('scene-gear').append(row);
        });
        if(!gear.length)$('scene-gear').textContent='Нет экипированных предметов.';
        $('scene-hero-vitals').textContent=live?'ХП '+hero.hp+'/'+hero.maxHp+' · МП '+hero.mp+'/'+hero.maxMp:'Эффекты: нет.';
        const box=$('scene-effects-list');box.replaceChildren();
        const effects=hero.effects||[];
        ui.token.classList.toggle('actor-ward-active',live&&effects.some(e=>e.ward));
        $('mobile-hp').textContent=live?hero.hp+'/'+hero.maxHp:'—';
        $('mobile-mp').textContent=live?hero.mp+'/'+hero.maxMp:'—';
        for(const [id,value,max] of [['hp',hero.hp,hero.maxHp],['mp',hero.mp,hero.maxMp]]){const m=$('mobile-'+id+'-meter');m.max=Math.max(1,Number(max)||1);m.value=Math.max(0,Math.min(m.max,Number(value)||0));}
        $('mobile-effects').textContent='Эффекты: '+effects.length;
        if(!effects.length)box.textContent=live?'Нет активных эффектов.':'Нет эффектов в тестовой сцене.';
        for(const e of effects){
            const row=document.createElement('div'),img=document.createElement('img'),name=document.createElement('span'),duration=document.createElement('b');
            row.className='scene-effect';img.src='img/ui/hourglass.webp?v=icons-1030';img.alt='';name.textContent=e.name;duration.textContent=e.turns==null?'∞':e.turns+' х.';row.append(img,name,duration);box.append(row);
        }
        $('scene-effects-note').hidden=live;
    }
    function svg(tag, attrs, parent) {
        const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [k,v] of Object.entries(attrs)) e.setAttribute(k, v);
        if (parent) parent.append(e); return e;
    }
    // City art is independent of the 5-ft grid. On small screens only load
    // the source pixels intersecting the camera; overview is a lightweight
    // plate rendered under the tiles. Dungeon fog and desktop art are untouched.
    let mobileArt=null,mobileArtFrame=0;
    const failedMobileArt=new Set(),mobileLayout=matchMedia('(max-width:760px), (max-height:440px) and (pointer:coarse)'),tileLayout=matchMedia('(max-width:760px), (pointer:coarse) and (max-width:900px), (pointer:coarse) and (max-height:900px)');
    const tileCacheLimit=16;
    function mobileArtMeta(){const scene=state?.scene;return tileLayout.matches&&scene?.art&&!scene.interior&&!scene.dungeon&&!state.fog&&!failedMobileArt.has(scene.art)&&window.MareMobileMapTiles?.[scene.art];}
    const mobileTileUrl=(meta,file)=>meta.root+'/'+file+'?v='+meta.revision;
    function queueMobileArt(){
        if(!mobileArt||mobileArtFrame)return;
        mobileArtFrame=requestAnimationFrame(()=>{mobileArtFrame=0;updateMobileArt();});
    }
    function updateMobileArt(){
        const a=mobileArt;if(!a||!a.layer.isConnected)return;
        const {meta,layer,tiles,w,h}=a,v=ui.viewport.getBoundingClientRect(),m=ui.map.getBoundingClientRect();
        // getBoundingClientRect also accounts for the centred map at fit zoom.
        const left=Math.max(0,(v.left-m.left)/m.width*meta.width),top=Math.max(0,(v.top-m.top)/m.height*meta.height);
        const right=Math.min(meta.width,(v.right-m.left)/m.width*meta.width),bottom=Math.min(meta.height,(v.bottom-m.top)/m.height*meta.height);
        const overview=cellSize<18;
        const mode=overview?'overview':'tiles';if(layer.dataset.artMode!==mode)layer.dataset.artMode=mode;
        const visible=[];
        if(!overview&&right>left&&bottom>top){
            for(let y=Math.floor(top/meta.size);y<Math.ceil(bottom/meta.size);y++)
            for(let x=Math.floor(left/meta.size);x<Math.ceil(right/meta.size);x++){
                const k=x+'-'+y;visible.push(k);
                const old=tiles.get(k);if(old){tiles.delete(k);tiles.set(k,old);continue;}
                const x0=Math.max(0,x*meta.size-meta.gutter),y0=Math.max(0,y*meta.size-meta.gutter);
                const x1=Math.min(meta.width,(x+1)*meta.size+meta.gutter),y1=Math.min(meta.height,(y+1)*meta.size+meta.gutter);
                const el=svg('image',{href:mobileTileUrl(meta,k+'.webp'),x:x0*w/meta.width,y:y0*h/meta.height,width:(x1-x0)*w/meta.width,height:(y1-y0)*h/meta.height,preserveAspectRatio:'none','data-map-tile':k});
                el.addEventListener('load',()=>{if(mobileArt===a&&tiles.get(k)===el&&el.isConnected){el.dataset.tileLoaded='true';queueMobileArt();}},{once:true});
                el.addEventListener('error',()=>{if(tiles.get(k)===el&&el.isConnected)mobileArtFallback(a);},{once:true});
                tiles.set(k,el);layer.append(el);
            }
        }
        const active=new Set(visible),limit=Math.max(tileCacheLimit,active.size+6);
        for(const [k,el] of tiles){
            if(!active.has(k)&&tiles.size>limit){tiles.delete(k);el.remove();continue;}
            const display=active.has(k)?'':'none';if(el.style.display!==display)el.style.display=display;
        }
        const signature=visible.join(',');if(layer.dataset.visibleTiles!==signature)layer.dataset.visibleTiles=signature;
        const ready=String(overview?a.preview.dataset.artLoaded==='true':visible.length>0&&visible.every(k=>tiles.get(k)?.dataset.tileLoaded==='true'));
        if(layer.dataset.artReady!==ready)layer.dataset.artReady=ready;
    }
    function mobileArtFallback(a){
        if(mobileArt!==a||!a.layer.isConnected)return;
        failedMobileArt.add(a.path);drawArt();render();
    }
    function drawMobileArt(path,meta,w,h,before){
        const layer=svg('g',{'data-mobile-art':'true','data-source-art':path},ui.art);if(before)ui.art.insertBefore(layer,before);
        const preview=svg('image',{href:mobileTileUrl(meta,meta.preview),width:w,height:h,preserveAspectRatio:'none','data-scene-art':'true'},layer);
        const a={path,meta,layer,w,h,preview,tiles:new Map()};mobileArt=a;
        preview.addEventListener('load',()=>{preview.dataset.artLoaded='true';queueMobileArt();},{once:true});
        preview.addEventListener('error',()=>mobileArtFallback(a),{once:true});
        // Wait for grid sizing and the follow camera's initial centring.
        queueMobileArt();
    }
    function drawFullArt(scene,w,h,before){
        const background=svg('image',{href:window.MareMapMaterials.artUrl(scene.art),width:w,height:h,'data-scene-art':'true'},ui.art);if(before)ui.art.insertBefore(background,before);
        background.addEventListener('load',()=>background.setAttribute('data-art-loaded','true'),{once:true});
        background.addEventListener('error',()=>{if(state.scene.id===scene.id&&background.isConnected)drawArt(true);},{once:true});return background;
    }
    function syncMobileArtMode(){
        if(!state?.scene.art||!ui.map.classList.contains('painted-scene'))return;
        const scene=state.scene,meta=mobileArtMeta(),w=state.grid.w*S,h=state.grid.h*S;
        if(meta&&!mobileArt){const old=ui.art.querySelector(':scope > image[data-scene-art]');if(!old)return;drawMobileArt(scene.art,meta,w,h,old);old.remove();}
        else if(!meta&&mobileArt){const old=mobileArt.layer;mobileArt=null;cancelAnimationFrame(mobileArtFrame);mobileArtFrame=0;drawFullArt(scene,w,h,old);old.remove();}
    }
    function drawArt(fallback=false) {
        mobileArt=null;cancelAnimationFrame(mobileArtFrame);mobileArtFrame=0;
        const {grid, scene} = state, w = grid.w*S, h = grid.h*S,detail=!fallback&&scene.detailArt;
        ui.art.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        ui.map.classList.toggle('painted-scene',!!scene.art&&!fallback);
        ui.map.classList.toggle('detailed-dungeon',!!detail);
        ui.map.classList.toggle('dungeon-map',!!scene.dungeon);
        if(scene.art&&!fallback){
            ui.art.replaceChildren();
            const mobileMeta=mobileArtMeta();
            if(mobileMeta)drawMobileArt(scene.art,mobileMeta,w,h);
            else drawFullArt(scene,w,h);
        }else{
        ui.art.innerHTML = '<defs>' +
            '<pattern id="cobble" width="48" height="48" patternUnits="userSpaceOnUse"><rect width="48" height="48" fill="#575951"/><path d="M0 0H24L25 20 0 23ZM25 0H48V21L25 20ZM0 25L16 23 20 48H0ZM18 23L48 24V48H22Z" fill="#6a6c61" stroke="#3b403b" stroke-width="2"/><path d="M4 4H20M28 4H44M3 29L13 27M24 27H43" stroke="#929083" stroke-opacity=".42" stroke-width="1.8"/></pattern>' +
            '<pattern id="wood" width="48" height="24" patternUnits="userSpaceOnUse"><rect width="48" height="24" fill="#674b35"/><path d="M0 1H48M0 12H48M16 0V12M36 12V24" stroke="#2b271f" stroke-width="2"/><path d="M3 5L13 6M22 4H45M3 17H30" stroke="#9e7951" stroke-opacity=".55"/></pattern>' +
            '<pattern id="grass" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#414b36"/><path d="M2 19L5 12 7 19M13 7L15 1 17 7M17 23L20 16 22 23" stroke="#737b50" stroke-width="1.3"/><circle cx="10" cy="12" r="2" fill="#293d2d"/></pattern>' +
            '<pattern id="dirt" width="32" height="32" patternUnits="userSpaceOnUse"><rect width="32" height="32" fill="#74664d"/><path d="M3 9L10 6M16 20L24 25M27 5L30 8M2 28L8 25" stroke="#9c8b67" stroke-width="1.5"/><circle cx="18" cy="8" r="2" fill="#514b3c"/><circle cx="9" cy="19" r="1.6" fill="#4a493b"/></pattern>' +
            '<pattern id="cliff" width="48" height="48" patternUnits="userSpaceOnUse"><rect width="48" height="48" fill="#454b4d"/><path d="M0 10L20 2 34 8 48 0M0 32L9 20 25 25 48 17M10 48L20 35 40 40 48 33" fill="none" stroke="#838582" stroke-opacity=".55" stroke-width="3"/><path d="M13 0L9 20M34 8L25 25M40 40L30 48" stroke="#2b3031" stroke-width="2"/></pattern>' +
            '<pattern id="snow" width="32" height="32" patternUnits="userSpaceOnUse"><rect width="32" height="32" fill="#b5bdbe"/><path d="M0 10Q8 5 16 11T32 8M0 24Q7 19 15 24T32 23" fill="none" stroke="#85989c" stroke-opacity=".55" stroke-width="1.8"/><circle cx="7" cy="5" r="1.2" fill="#e1e4dc"/><circle cx="25" cy="16" r="1.5" fill="#d6e0de"/></pattern>' +
            '<pattern id="field" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#5f5035"/><path d="M0 4H16M0 12H16" stroke="#2d3929" stroke-width="4"/><path d="M2 4l3 -4 3 4m3 8l3 -4 3 4" stroke="#7f8d43" fill="none" stroke-width="2"/></pattern>' +
            '<pattern id="roof-tiles" width="18" height="12" patternUnits="userSpaceOnUse"><path d="M0 0H18M0 6H18M9 0V6M4 6V12" stroke="#181811" stroke-opacity=".48" stroke-width="1"/><path d="M1 1H8M10 1H17M5 7H17" stroke="#dcc28a" stroke-opacity=".17"/></pattern>' +
            '<pattern id="wall" width="24" height="16" patternUnits="userSpaceOnUse"><rect width="24" height="16" fill="#77736a"/><path d="M0 0H24M0 8H24M12 0V8M5 8V16" stroke="#44453e" stroke-width="2"/><path d="M1 2H10M14 2H23M6 10H23" stroke="#a6a296" stroke-opacity=".6"/></pattern>' +
            '<radialGradient id="canopy"><stop offset="0" stop-color="#64764a"/><stop offset="1" stop-color="#263b2b"/></radialGradient>' +
            '<radialGradient id="gold-canopy"><stop offset="0" stop-color="#c9b36b"/><stop offset="1" stop-color="#7c6435"/></radialGradient>' +
            '<radialGradient id="vignette"><stop offset=".45" stop-color="#0b1010" stop-opacity="0"/><stop offset="1" stop-color="#0b1010" stop-opacity=".45"/></radialGradient></defs>';
        if(scene.dungeon||scene.theme){
            const M=window.MareMapMaterials,material=scene.dungeon?M.floorMaterial(scene.theme,scene.surface):M.material(scene.theme,scene.surface);
            const base='ground-base', defs=ui.art.querySelector('defs');
            svg('pattern',{id:base,patternUnits:'userSpaceOnUse'},defs);svg('pattern',{id:'water',patternUnits:'userSpaceOnUse'},defs);
            const ground=ch=>scene.dungeon?M.floorForChar(scene.theme,scene.surface,ch):({g:'grass',d:'dirt',n:'snow'})[ch];
            const layers=new Map([['wall','wall'],['cliff',scene.dungeon?'mixed-rock':'rock'],['water','water'],['grass',ground('g')],['wood','wood'],['snow',ground('n')],['dirt',ground('d')],[base,material]]);
            for(const [id,key] of layers){
                const p=ui.art.querySelector('#'+id);if(!p)continue;
                const [cols,rows]=M.period(key),W=cols*S,H=rows*S;
                p.setAttribute('width',W);p.setAttribute('height',H);
                // Keep a flat fallback if a material image is unavailable.
                svg('rect',{width:W,height:H,fill:'#625e56'},p);
                svg('image',{href:M.url(key),width:W,height:H,preserveAspectRatio:'none'},p);
            }
        }
        svg('rect',{width:w,height:h,fill:'url(#'+(scene.dungeon||scene.theme?'ground-base':scene.surface==='wood'?'wood':scene.surface==='dirt'?'dirt':scene.surface==='snow'?'snow':'cobble')+')'},ui.art);
        if(detail){
            // Clip the terrain plate to explored cells. Fog never draws the
            // unseen room silhouette, even during image loading or redraw.
            const attrs={href:window.MareMapMaterials.artUrl(detail),width:w,height:h,'data-dungeon-detail':'true'};
            if(state.fog){const mask=svg('clipPath',{id:'detail-known'},ui.art.querySelector('defs'));for(const rr of window.MareMapLighting.runs([...state.explored]))svg('rect',{x:rr.x*S,y:rr.y*S,width:rr.w*S,height:S},mask);attrs['clip-path']='url(#detail-known)';}
            const plate=svg('image',attrs,ui.art);plate.addEventListener('error',()=>{if(plate.isConnected)drawArt(true);},{once:true});
        }
        const cave=detail?null:window.MareMapMaterials.caveMask(scene,grid,state.fog?state.explored:null);
        const water=detail?null:window.MareMapMaterials.waterMask(scene,grid,state.fog?state.explored:null);
        if(!detail)for (let y=0;y<grid.h;y++) for(let x=0;x<grid.w;x++) {
            const type = D.types[scene.rows[y][x]], a=x*S,b=y*S;
            const object=window.MareMapProps.byCell(scene,x,y);
            if(object&&!object.decor&&!object.overlay&&!['g','d','s','k','.'].includes(object.char))continue;
            if(type==='grass') svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#grass)'},ui.art);
            if(type==='snow')svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#snow)'},ui.art);
            if(type==='ruin'){svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#snow)'},ui.art);svg('path',{d:'M'+(a+5)+' '+(b+38)+'v-30h12v17h12v-8h14v21Z',fill:'url(#wall)',stroke:'#4d5656','stroke-width':3},ui.art);}
            if(type==='dirt')svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#dirt)'},ui.art);
            if(type==='deck')svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#wood)',stroke:'#43382b','stroke-width':1},ui.art);
            if(type==='farm')svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#field)'},ui.art);
            if(type==='cliff'&&!cave){svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#cliff)'},ui.art);svg('rect',{x:a,y:b,width:S,height:S,fill:'#12191c',opacity:.38},ui.art);}
            if(type==='grave'){
                svg('ellipse',{cx:a+25,cy:b+29,rx:14,ry:19,fill:'#454337',stroke:'#918a6c','stroke-width':2},ui.art);
                svg('rect',{x:a+18,y:b+4,width:13,height:20,rx:4,fill:'#96948a',stroke:'#4a4b41','stroke-width':2},ui.art);
                svg('path',{d:'M'+(a+24)+' '+(b+7)+'v10m-4 -6h8',stroke:'#4e4e45','stroke-width':1.5},ui.art);
            }
            if(type==='furniture'){
                svg('rect',{x:a+5,y:b+7,width:38,height:35,rx:3,fill:'url(#wood)',stroke:'#2d241d','stroke-width':3},ui.art);
                svg('path',{d:'M'+(a+9)+' '+(b+12)+'h30',stroke:'#c2a57a','stroke-width':2,opacity:.6},ui.art);
                svg('circle',{cx:a+16,cy:b+20,r:5,fill:'#b7aa8a',stroke:'#514b3c','stroke-width':2},ui.art);
            }
            if(type==='outside') { svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#grass)'},ui.art); svg('rect',{x:a,y:b,width:S,height:S,fill:'#152117',opacity:.28},ui.art); }
            if(type==='steps') {
                svg('rect',{x:a,y:b,width:S,height:S,fill:'#706d61'},ui.art);
                for(let d=0;d<S;d+=8) svg('path',{d:'M'+a+' '+(b+d)+'h'+S,stroke:'#373c36','stroke-width':3},ui.art);
            }
            if(type==='stall') {
                svg('rect',{x:a+4,y:b+10,width:40,height:34,fill:'#362c20',rx:3},ui.art);
                for(let k=0;k<5;k++) svg('rect',{x:a+4+k*8,y:b+5,width:8,height:26,fill:k%2?'#ba9b69':'#795643',stroke:'#493925','stroke-width':.5},ui.art);
                svg('rect',{x:a+8,y:b+32,width:32,height:7,fill:'#9d7443'},ui.art);
            }
            if(type==='wall') {
                svg('rect',{x:a,y:b,width:S,height:S,fill:'#2b2c26'},ui.art);
                svg('rect',{x:a+2,y:b+2,width:S-4,height:S-7,rx:2,fill:'url(#wall)',stroke:'#272c29','stroke-width':2},ui.art);
                svg('path',{d:'M'+(a+3)+' '+(b+43)+'h42',stroke:'#151a17','stroke-width':5,opacity:.8},ui.art);
            }
            if(type==='rock') {
                svg('ellipse',{cx:a+26,cy:b+32,rx:20,ry:12,fill:'#171c18',opacity:.8},ui.art);
                if(scene.surface==='wood') {
                    svg('rect',{x:a+5,y:b+5,width:38,height:36,rx:4,fill:'url(#wood)',stroke:'#30251a','stroke-width':4},ui.art);
                    svg('circle',{cx:a+18,cy:b+17,r:6,fill:'#b1a58b',stroke:'#524838','stroke-width':2},ui.art);
                    svg('circle',{cx:a+33,cy:b+31,r:4,fill:'#69543d',stroke:'#ac9366','stroke-width':2},ui.art);
                } else {
                    svg('circle',{cx:a+24,cy:b+23,r:18,fill:'#8b8b79',stroke:'#373c36','stroke-width':4},ui.art);
                    svg('circle',{cx:a+24,cy:b+23,r:10,fill:'#2d5257',stroke:'#c3bca2','stroke-width':3},ui.art);
                }
            }
            if(type==='pine'){
                svg('ellipse',{cx:a+25,cy:b+31,rx:21,ry:14,fill:'#151d15',opacity:.8},ui.art);
                for(const [dy,w] of [[4,15],[11,19],[19,22]])svg('path',{d:'M'+(a+24)+' '+(b+dy)+'l-'+w+' '+(19)+'h'+(w*2)+'Z',fill:'#38513a',stroke:'#23352a','stroke-width':1.5},ui.art);
            }
            if(type==='tree'||type==='goldTree') {
                const leaf=type==='goldTree'?'url(#gold-canopy)':'url(#canopy)';
                svg('ellipse',{cx:a+27,cy:b+30,rx:22,ry:15,fill:'#1b2017',opacity:.75},ui.art);
                svg('circle',{cx:a+24,cy:b+24,r:20,fill:leaf,stroke:'#253527','stroke-width':2},ui.art);
                for(const [dx,dy,r] of [[-8,-5,9],[7,-7,8],[6,9,10],[-5,8,7]]) svg('circle',{cx:a+24+dx,cy:b+24+dy,r,fill:leaf},ui.art);
            }
            if(type==='forge') {
                svg('circle',{cx:a+24,cy:b+24,r:19,fill:'#625e56',stroke:'#302d25','stroke-width':4},ui.art);
                svg('circle',{cx:a+24,cy:b+24,r:11,fill:'#a74d26',stroke:'#121613','stroke-width':3},ui.art);
                svg('circle',{cx:a+24,cy:b+24,r:5,fill:'#f5c16c'},ui.art);
            }
            if(type==='door'||type==='openDoor'){
                svg('rect',{x:a+2,y:b+2,width:S-4,height:S-4,fill:'url(#wood)',stroke:'#272421','stroke-width':3},ui.art);
                if(type==='openDoor')svg('rect',{x:a+12,y:b+4,width:30,height:40,fill:'#47473a'},ui.art);
                svg('circle',{cx:a+34,cy:b+24,r:3,fill:'#ad8a57'},ui.art);
            }
            if(type==='water'&&!water){svg('rect',{x:a,y:b,width:S,height:S,fill:'#2b4d5a'},ui.art);svg('path',{d:'M'+(a+4)+' '+(b+15)+'q10 -4 20 0t20 0M'+(a+8)+' '+(b+32)+'q8 -3 16 0t16 0',fill:'none',stroke:'#5b838c','stroke-width':1.5,opacity:.55},ui.art);}
        }
        // Кровли — отдельный визуальный слой для зданий, их клетки уже
        // непроходимы. В дальнейшем интерьеры подключаются сценами, не по названию.
        function natural(mask,name,pattern,dark){
            if(!mask)return;
            svg('image',{href:mask.shadowUrl,width:w,height:h,'data-terrain-shadow':name},ui.art);
            const m=svg('mask',{id:'natural-'+name,maskUnits:'userSpaceOnUse',x:0,y:0,width:w,height:h},ui.art.querySelector('defs'));
            svg('image',{href:mask.rockUrl,x:0,y:0,width:w,height:h},m);
            const layer=svg('g',{mask:'url(#natural-'+name+')',['data-'+name+'-contour']:'true'},ui.art);
            svg('rect',{width:w,height:h,fill:'url(#'+pattern+')'},layer);
            if(dark)svg('rect',{width:w,height:h,fill:'#0a1114',opacity:.54},layer);
            svg('image',{href:mask.rimUrl,width:w,height:h},ui.art);
        }
        natural(cave,'cave','cliff',true);natural(water,'water','water',false);
        for(const b of scene.buildings||[]) {
            const x=b.x*S,y=b.y*S,w=b.w*S,h=b.h*S,cx=x+w/2,cy=y+h/2;
            const palette={palace:['#615245','#a58a56','#4a4134'],stone:['#6d6d66','#99998a','#4a504e'],hall:['#75613c','#a48b56','#554729'],wood:['#634331','#967251','#473220'],red:['#7c3d31','#b46d51','#57312b'],blue:['#395771','#6f95a8','#30414f'],fort:['#5f6669','#999f9b','#3e494d'],ship:['#614934','#a48550','#403222'],snow:['#687174','#c8cfcb','#43545b'],dwemer:['#77756b','#af9d68','#55594f']}[b.roof]||['#635648','#927e56','#443b31'];
            svg('rect',{x:x+4,y:y+7,width:w-2,height:h-2,rx:5,fill:'#151a17',opacity:.85},ui.art);
            svg('rect',{x:x+3,y:y+3,width:w-6,height:h-6,rx:3,fill:palette[0],stroke:'#262923','stroke-width':4},ui.art);
            svg('path',{d:'M'+(x+6)+' '+(y+6)+'H'+(x+w-6)+'L'+cx+' '+cy+'Z',fill:palette[1]},ui.art);
            svg('path',{d:'M'+(x+6)+' '+(y+h-6)+'H'+(x+w-6)+'L'+cx+' '+cy+'Z',fill:palette[2]},ui.art);
            svg('rect',{x:x+6,y:y+6,width:w-12,height:h-12,fill:'url(#roof-tiles)'},ui.art);
            svg('path',{d:'M'+(x+6)+' '+(y+6)+'L'+cx+' '+cy+'L'+(x+w-6)+' '+(y+6)+'M'+(x+6)+' '+(y+h-6)+'L'+cx+' '+cy+'L'+(x+w-6)+' '+(y+h-6),fill:'none',stroke:'#342e23','stroke-width':3},ui.art);
            if(['palace','hall','fort','blue','dwemer'].includes(b.roof)) {
                svg('path',{d:'M'+(cx-w*.25)+' '+cy+'H'+(cx+w*.25),stroke:'#d1ba7e','stroke-width':5,'stroke-linecap':'round'},ui.art);
                svg('rect',{x:cx-10,y:y+h-7,width:20,height:7,fill:'#453321',stroke:'#9a8151','stroke-width':2},ui.art);
            }
            if(b.roof==='wood') svg('rect',{x:x+w-24,y:y+14,width:13,height:16,fill:'#777369',stroke:'#332c25','stroke-width':2},ui.art);
            if(b.roof==='fort'||b.roof==='blue'||b.roof==='dwemer'){
                for(const [tx,ty] of [[x+16,y+16],[x+w-16,y+16],[x+16,y+h-16],[x+w-16,y+h-16]]){
                    svg('circle',{cx:tx,cy:ty,r:14,fill:b.roof==='blue'?'#557d93':b.roof==='dwemer'?'#9b8753':'#888c85',stroke:'#343a39','stroke-width':3},ui.art);
                    svg('circle',{cx:tx,cy:ty,r:8,fill:b.roof==='blue'?'#83a6b0':'#b0b0a1',stroke:'#4b5350','stroke-width':1},ui.art);
                }
                if(b.roof==='fort')for(let tx=x+6;tx<x+w-8;tx+=16)svg('rect',{x:tx,y:y+3,width:9,height:8,fill:'#a6a69a',stroke:'#383c39','stroke-width':1},ui.art);
            }
            if(b.roof==='ship'){
                svg('path',{d:'M'+(x+10)+' '+cy+'Q'+(x+w/2)+' '+(y+3)+' '+(x+w-10)+' '+cy+'Q'+(x+w/2)+' '+(y+h-3)+' '+(x+10)+' '+cy+'Z',fill:'#8e7552',stroke:'#322a20','stroke-width':4},ui.art);
                svg('path',{d:'M'+cx+' '+(y+12)+'v'+(h-24),stroke:'#d6c6a0','stroke-width':4},ui.art);
            }
        }
        for(const p of window.MareMapProps.create(scene)){
            const x=p.x*S,y=p.y*S,pw=p.w*S,ph=p.h*S,scale=p.scale||1,sw=pw*scale,sh=ph*scale;
            const clip='prop-'+p.x+'-'+p.y+'-'+p.type,mask=svg('clipPath',{id:clip},ui.art.querySelector('defs'));
            for(const q of p.cells)svg('rect',{x:q.x*S,y:q.y*S,width:S,height:S},mask);
            svg('image',{href:p.structure?window.MareMapProps.structureUrl(p):window.MareMapProps.url(p.type),x:x+(pw-sw)/2+(p.structure?0:1),y:y+(ph-sh)/2+(p.structure?0:1),width:sw-(p.structure?0:2),height:sh-(p.structure?0:2),'data-map-prop':p.type,'data-prop-id':p.id,...(p.structure?{'data-structure':p.structure.kind,'data-treads':p.structure.treads}:{}),'clip-path':'url(#'+clip+')',preserveAspectRatio:p.stretch?'none':'xMidYMid meet'},ui.art);
        }
        svg('rect',{width:w,height:h,fill:'url(#vignette)'},ui.art);
        }
        for(const p of scene.portals||[]){
            const x=(p.x+.5)*S,y=(p.y+.5)*S;
            svg('path',{d:'M'+x+' '+(y-10)+'l10 10 -10 10 -10 -10Z',fill:'#a99056',stroke:'#f1d38f','stroke-width':2,opacity:.95},ui.art);
            svg('path',{d:'M'+(x-3)+' '+(y-4)+'h6v8h-6Z',fill:'#252820'},ui.art);
        }
        // Точки интереса обозначены в данных, но они не ограничивают перемещение.
        for(const p of scene.points) {
            if((p.id===scene.entry || p.id==='well') && p.labelX==null) continue;
            // Keep the generic center point for navigation/old references,
            // but don't print 'Inside' on top of authored room labels.
            if(p.id==='interior-centre'&&scene.interior&&scene.points.some(q=>!['entry','interior-centre'].includes(q.id)))continue;
            const label=svg('text',{x:((p.labelX??p.x)+.5)*S,y:((p.labelY??(p.y-.3))+.5)*S,fill:'#f0dfb6','data-scene-label':'true','data-point-x':p.x,'data-point-y':p.y,'font-size':12,'font-weight':600,'text-anchor':'middle',stroke:'#171b18','stroke-width':2.5,'paint-order':'stroke'},ui.art);
            label.textContent=p.name;
            if(scene.art&&['residents','underforge','dungeon','well','forge','talos','heimskr','uthgerd','amren','carlotta','pelagia','ysolda','olava','barracks-west','barracks-east'].includes(p.id))label.setAttribute('data-detail-label','true');
        }
    }
    let miniTerrainSignature='',miniMarker=null;
    function drawMini() {
        const {grid,pos}=state;
        // The catalogue map controls presentation only.
        const locked=state.live&&state.city&&!state.hasHoldMap;
        ui.minimap.toggleAttribute('hidden',!!locked);ui.minimap.closest('.overview')?.classList.toggle('map-locked',!!locked);
        const hint=locked?'Нужна «Карта владения» в инвентаре.':state.city?'Обзор сцены.':state.fog?'В данже видны только исследованные клетки.':'Обзор сцены.';
        if($('scene-minimap-hint').textContent!==hint)$('scene-minimap-hint').textContent=hint;
        const mobileNote=$('mobile-map-note');mobileNote.hidden=!locked;if(mobileNote.textContent!==(locked?hint:''))mobileNote.textContent=locked?hint:'';
        $('scene-side').classList.toggle('mobile-map-locked',!!locked);
        if(locked){if(ui.minimap.childNodes.length)ui.minimap.replaceChildren();miniTerrainSignature='';miniMarker=null;return;}
        const sig=JSON.stringify([grid.w,grid.h,grid.cells,state.fog?[...state.explored]:null,state.fog?[...state.visible]:null]);
        if(sig!==miniTerrainSignature){
            miniTerrainSignature=sig;miniMarker=null;
            ui.minimap.setAttribute('viewBox','0 0 '+grid.w+' '+grid.h);ui.minimap.replaceChildren();
            svg('rect',{width:grid.w,height:grid.h,fill:state.fog?'#0c100e':'#454c42'},ui.minimap);
            if(state.fog)for(const k of state.explored){const [x,y]=k.split('_').map(Number);svg('rect',{x,y,width:1,height:1,fill:state.visible.has(k)?'#454c42':'#292c26'},ui.minimap);}
            for(let y=0;y<grid.h;y++)for(let x=0;x<grid.w;x++)if((!state.fog||state.explored.has(G.key(x,y)))&&!G.passable(grid,x,y))svg('rect',{x,y,width:1,height:1,fill:'#1c2523'},ui.minimap);
        }
        if(pos){
            if(!miniMarker)miniMarker=svg('circle',{r:.43,fill:'#f2d18a',stroke:'#0b1413','stroke-width':.12},ui.minimap);
            const cx=String(pos.x+.5),cy=String(pos.y+.5);
            if(miniMarker.getAttribute('cx')!==cx)miniMarker.setAttribute('cx',cx);
            if(miniMarker.getAttribute('cy')!==cy)miniMarker.setAttribute('cy',cy);
        }else if(miniMarker){miniMarker.remove();miniMarker=null;}
    }
    function describe(x,y) {
        const p=state.scene.points.find(p=>p.x===x && p.y===y);
        return (p?p.name+' · ':'')+'клетка '+(x+1)+', '+(y+1);
    }
    // Keep the 5-ft grid and its accessible buttons. Three handlers on the
    // grid replace three closures per tile; insertion is atomic even on large cities.
    function buildCells() {
        clearRoute();buttons = new Map();cellRender=null;
        const fragment=document.createDocumentFragment();
        for(let y=0;y<state.grid.h;y++) for(let x=0;x<state.grid.w;x++) {
            const k=G.key(x,y), b=document.createElement('button');
            b.type='button'; b.className='cell'; b.dataset.cell=k; b.tabIndex=-1;
            buttons.set(k,b); fragment.append(b);
        }
        ui.cells.replaceChildren(fragment);
    }
    function activeCell(e){const b=e.target.closest?.('[data-cell]');return b&&buttons.get(b.dataset.cell)===b?b:null;}
    ui.cells.addEventListener('click', e=>{const b=activeCell(e);if(b){const [x,y]=b.dataset.cell.split('_').map(Number);move(x,y);}});
    ui.cells.addEventListener('focus', e=>{const b=activeCell(e);if(!b)return;if(focusKey&&buttons.has(focusKey))buttons.get(focusKey).tabIndex=-1;focusKey=b.dataset.cell;b.tabIndex=0;},true);
    ui.cells.addEventListener('keydown', e=>{
        const b=activeCell(e),dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];if(!b||!dir)return;
        const [x,y]=b.dataset.cell.split('_').map(Number);e.preventDefault();const next=buttons.get(G.key(x+dir[0],y+dir[1]));if(next)next.focus();
    });
    function clearRoute(){
        routeKey='';const layer=$('scene-route'),read=$('scene-route-readout');
        layer?.replaceChildren();if(read)read.hidden=true;
    }
    const movementPos=()=>state?.summonTurn?.pos||state?.pos, movementLeft=()=>state?.summonTurn?.left??state?.remaining, boardCanMove=()=>!!state?.summonTurn||state?.canMove;
    function previewRoute(x,y){
        if(!movementPos()||pending||magicPlacement||state.live&&!boardCanMove()){clearRoute();return;}
        const goal=G.key(x,y);if(goal===routeKey)return;clearRoute();routeKey=goal;
        const grid=state.grid,pos=movementPos(),remaining=movementLeft();if(goal===G.key(pos.x,pos.y)||!G.passable(grid,x,y)||liveBlock(x,y))return;
        const path=G.pathRoute(grid,pos,{x,y},liveBlock,state.city?grid.w*grid.h*5:remaining);
        if(!path||path.length<2)return;
        const layer=$('scene-route'),read=$('scene-route-readout'),step=Math.min(path.length-1,Math.floor(remaining/5));
        if(step<1)return;
        layer.setAttribute('viewBox','0 0 '+grid.w*S+' '+grid.h*S);
        const point=p=>[(p.x+.5)*S,(p.y+.5)*S].join(',');
        const segment=path.slice(0,step+1).map(point).join(' ');
        svg('polyline',{points:segment,class:'route-underlay'},layer);
        svg('polyline',{points:segment,class:'route-path','data-route-cost':step*5},layer);
        if(state.city&&path.length-1>step){
            svg('polyline',{points:path.slice(step).map(point).join(' '),class:'route-next'},layer);
        }
        const target=path[step];svg('circle',{cx:(target.x+.5)*S,cy:(target.y+.5)*S,r:8,class:'route-end'},layer);
        const cost=step*5;
        read.textContent=state.city?('Шаг '+cost+' фт'+(path.length-1>step?' · всего '+((path.length-1)*5)+' фт':'')):(cost+' фт · останется '+(remaining-cost)+' фт');
        read.hidden=false;
    }
    ui.cells.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const cell=e.target.closest?.('[data-cell]');if(cell){const [x,y]=cell.dataset.cell.split('_').map(Number);previewRoute(x,y);}});
    ui.cells.addEventListener('pointerleave',clearRoute);
    ui.cells.addEventListener('focusin',e=>{const cell=e.target.closest?.('[data-cell]');if(cell&&cell.matches(':focus-visible')){const [x,y]=cell.dataset.cell.split('_').map(Number);previewRoute(x,y);}});
    ui.cells.addEventListener('focusout',clearRoute);
    function liveBlock(x,y) {
        return !!state.live && (state.occupied.has(G.key(x,y))||!!state.fog&&!state.visible.has(G.key(x,y)));
    }
    let npcRenderSignature='',openedNpc=null,npcMotionScene='',npcPositions=new Map();
    function closeNpc(){openedNpc=null;$('scene-npc-card').hidden=true;closeDialogue();}
    let npcTradeRequest=null,npcTradePending=false,npcTradeOwner=null;
    function updateNpcTrade(n){
        const button=$('scene-npc-trade'),note=$('scene-npc-trade-note'),options=state.npcShops?.[n.id],known=window.MareNpcServices.profile(window.MareNpcCatalog.activeGet(n.id)),possible=!!options?.length||!!(known&&(state.npcInteraction?known.dungeonSceneId===state.scene.id:!known.dungeonSceneId));
        const picker=$('scene-npc-stock'),group=$('scene-npc-stock-choice'),previous=npcTradeOwner===n.id?picker.value:null;
        const result=window.MareNpcServices.visit({mode:state.city?'city':state.npcInteraction?'dungeon':'',npcInteraction:state.npcInteraction,pos:state.pos,grid:state.grid,sceneId:state.scene.id,hero:state.hero,fog:state.fog},n,options,state.npcStatus);
        const choices=result.ok?result.options:[],signature=JSON.stringify(choices.map(o=>[o.key,o.label]));
        if(picker.dataset.signature!==signature){picker.replaceChildren(...choices.map(o=>{const el=document.createElement('option');el.value=o.key;el.textContent=o.label||o.key;return el;}));picker.dataset.signature=signature;}
        if(choices.some(o=>o.key===previous))picker.value=previous;else if(result.ok)picker.value=result.key;
        npcTradeOwner=n.id;group.hidden=choices.length<2;picker.disabled=npcTradePending;
        button.hidden=!possible;button.disabled=!result.ok||npcTradePending;note.hidden=!possible;note.textContent=result.ok?(choices.length>1?'Выбери нужную витрину торговца.':'Ассортимент этого торговца'):result.reason;
        npcTradeRequest=result.ok?{npcId:n.id,key:picker.value,sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,sceneId:state.scene.id,positionRev:state.positionRev}:null;
    }
    $('scene-npc-stock').onchange=()=>{if(npcTradeRequest&&!npcTradePending)npcTradeRequest.key=$('scene-npc-stock').value;};
    $('scene-npc-trade').onclick=()=>{if(!npcTradeRequest||npcTradePending)return;window.MareNpcVoice?.clear();npcTradePending=true;$('scene-npc-trade').disabled=true;parent.postMessage({type:'mare-npc-trade',requestId:'npc-trade',request:npcTradeRequest},'*');};

    let talkCommand=null,talkPending=false,talkRev=null,talkRequestId=null,talkPath=[];
    function closeDialogue(){window.MareNpcVoice?.clear();closeServices();talkCommand=null;talkPending=false;talkRev=null;talkRequestId=null;talkPath=[];$('scene-npc-card').classList.remove('dialogue-active');$('scene-npc-dialogue').hidden=true;$('scene-npc-choices').replaceChildren();$('scene-npc-reply').textContent='';}
    let serviceRequestId=null,servicePending=null;
    function closeServices(){serviceRequestId=null;servicePending=null;$('scene-npc-card').classList.remove('service-active');$('scene-npc-offers').hidden=true;$('scene-npc-offers').replaceChildren();}
    function renderOffers(d){
        window.MareNpcVoice?.clear();
        const box=$('scene-npc-offers');box.hidden=false;box.replaceChildren();$('scene-npc-card').classList.remove('dialogue-active');$('scene-npc-card').classList.add('service-active');$('scene-npc-dialogue').hidden=true;
        const title=document.createElement('h3');title.textContent='Услуги жителя';box.append(title);
        const note=document.createElement('p');note.className='npc-offer-note';note.textContent=d.enabled?'Выбери услугу. Оплата создаёт бронь; мастер подтверждает исполнение.':d.reason||'Сначала мастер должен подтвердить доступность услуги и цену.';box.append(note);
        for(const t of d.invites||[]){
            const row=document.createElement('button');row.type='button';row.className='npc-offer-confirm';row.dataset.tripInvite=t.id;
            row.textContent='Приглашение: '+t.label+' · '+t.price+' зол. за тебя';row.disabled=!d.enabled||d.offers?.rev!==t.offerRev;row.onclick=()=>{
                box.replaceChildren();const h=document.createElement('h3');h.textContent=t.label;const msg=document.createElement('p');msg.textContent='Тебя пригласили в поездку. Ты оплатишь только своё место. Без подтверждения не переселяемся.';
                const yes=document.createElement('button');yes.type='button';yes.id='npc-trip-accept';yes.textContent='Согласиться и оплатить '+t.price+' зол.';const back=document.createElement('button');back.type='button';back.textContent='Назад, пока не еду';back.onclick=()=>renderOffers(d);box.append(h,msg,yes,back);
                yes.onclick=()=>{if(servicePending)return;servicePending={...talkCommand,offerId:t.offerId,offerRev:t.offerRev,price:t.price,tripId:t.id,bookingId:'book-'+t.id};yes.disabled=true;back.disabled=true;sendService('mare-npc-book',servicePending);};
            };box.append(row);
        }
        for(const [offerId,o] of Object.entries(d.offers?.offers||{})){
            const row=document.createElement('button');row.type='button';row.className='npc-offer-row';const noRoom=o.kind==='room'&&d.roomAvailable===false;row.disabled=!d.enabled||noRoom;row.dataset.offer=offerId;
            const icon=document.createElement('img');icon.src='img/ui/'+({room:'moon',carriage:'horse',ferry:'compass'}[o.kind]||'compass')+'.webp?v=icons-1030';icon.alt='';
            const desc=document.createElement('span'),name=document.createElement('strong'),kind=document.createElement('small'),price=document.createElement('b');
            name.textContent=o.label;kind.textContent=(window.MareNpcBooking.kinds[o.kind]||'Услуга')+(o.kind==='carriage'||o.kind==='ferry'?' · за пассажира':'')+(noRoom?' · здесь нет комнаты':'');desc.append(name,kind);price.textContent=o.price+' зол.';row.append(icon,desc,price);
            row.onclick=()=>{box.replaceChildren();const title=document.createElement('h3');title.textContent=o.label;box.append(title);const desc=document.createElement('p');desc.textContent=o.details+' · '+o.price+' зол. Оплата создаёт бронь, а не мгновенный отдых/переезд.';box.append(desc);
               const yes=document.createElement('button');yes.type='button';yes.textContent='Подтвердить оплату';yes.id='npc-book-confirm';yes.className='npc-offer-confirm';
               const no=document.createElement('button');no.type='button';no.textContent='Назад';no.onclick=()=>renderOffers(d);
               const request={...talkCommand,offerId,offerRev:d.offers.rev,price:o.price,roomRequest:d.individual&&o.kind==='room',bookingId:'book-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))};
               const group=d.individual&&d.destinations?.includes(offerId)&&MareNpcBooking.transport(o);
               const checks=[];
               if(group){
                 request.tripId='trip-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));request.bookingId='book-'+request.tripId;
                 desc.textContent='Прибытие: '+d.destinationNames?.[offerId]+'. '+o.details+' · '+o.price+' зол. с каждого. Выбери спутников рядом с перевозчиком. Каждый сам подтверждает и оплачивает своё место.';
                 const fs=document.createElement('fieldset');fs.className='npc-trip-passengers';const title=document.createElement('legend');title.textContent='Пассажиры';fs.append(title);
                 for(const p of d.passengers||[]){const l=document.createElement('label'),i=document.createElement('input');i.type='checkbox';i.value=p.uid;i.checked=p.uid===d.ownUid;i.disabled=p.uid===d.ownUid;i.dataset.passenger=p.uid;l.append(i,document.createTextNode(p.name+(i.disabled?' (ты)':'')));fs.append(l);checks.push(i);}
                 box.append(fs);yes.textContent='Оплатить своё место и пригласить';
               }else if(d.individual&&o.kind==='room')desc.textContent=o.details+' · '+o.price+' зол. После оплаты подойди к кровати или лестнице к комнатам, чтобы запросить отдых у мастера.';else if(d.individual&&MareNpcBooking.transport(o))desc.textContent+=' Точка назначения не привязана к городской карте: эта бронь исполняется мастером вручную.';
               yes.onclick=()=>{if(servicePending)return;if(group){request.passengers=checks.filter(i=>i.checked).map(i=>i.value);if(request.passengers.length>MareNpcBooking.MAX_PASSENGERS){desc.textContent='Не больше '+MareNpcBooking.MAX_PASSENGERS+' пассажиров.';return;}}servicePending=request;yes.disabled=true;no.disabled=true;sendService('mare-npc-book',request);};box.append(yes,no);};
            box.append(row);
        }
        if(!d.offers||!Object.keys(d.offers.offers).length){const msg=document.createElement('p');msg.textContent='Подготовленных услуг пока нет.';box.append(msg);}
        if(d.bookings?.length){const h=document.createElement('p');h.textContent='Твои брони у жителя:';box.append(h);for(const b of d.bookings){const p=document.createElement('p');p.textContent=b.label+' · '+b.price+' зол. · '+({reserved:'оплачено',completed:'исполнено',refunded:'возвращено'}[b.status]||b.status);box.append(p);}}

    }
    function sendService(type,request){if(!request)return;serviceRequestId='npc-service-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);parent.postMessage({type,requestId:serviceRequestId,request},'*');}
    $('scene-npc-service').onclick=()=>{if(talkCommand&&!servicePending&&!serviceRequestId){window.MareNpcVoice?.clear();sendService('mare-npc-offers',talkCommand);}};
    function receiveService(d){
        if(!talkCommand||d.requestId!==serviceRequestId)return;serviceRequestId=null;
        if(!d.ok){
            const box=$('scene-npc-offers');box.hidden=false;box.replaceChildren();const note=document.createElement('p');note.textContent=d.error||'Услуга недоступна.';box.append(note);
            if(servicePending){const retry=document.createElement('button');retry.type='button';retry.textContent='Проверить бронь / повторить';retry.onclick=()=>{retry.disabled=true;sendService('mare-npc-book',servicePending);};box.append(retry);
               if(/условия|изменил|не хватает|непринимает|не принимает|недоступ|подойди|сессия/i.test(note.textContent)){servicePending=null;retry.remove();}}
            return;
        }
        if(d.booked!==undefined){const group=!!servicePending?.tripId,room=!!servicePending?.roomRequest;servicePending=null;const box=$('scene-npc-offers');box.replaceChildren();const p=document.createElement('p');p.textContent=d.booked?(group?'Твоё место оплачено. Мастер отправит только согласившихся и оплативших пассажиров.':room?'Комната оплачена. Подойди к кровати или лестнице и запроси длительный отдых.':'Бронь подтверждена. Мастер видит её в очереди услуг. Общее время и положение не изменены.'):'Бронь не подтверждена.';box.append(p);return;}
        renderOffers(d);
    }
    function updateDialogue(n){
        const b=$('scene-npc-talk'),ok=state.live&&state.npcStatus==='ready'&&MareNpcDialogue.adjacent({mode:state.city?'city':state.npcInteraction?'dungeon':'',npcInteraction:state.npcInteraction,pos:state.pos,grid:state.grid,sceneId:state.scene.id,hero:state.hero,fog:state.fog},n);
        b.hidden=!state.live;b.disabled=!ok||talkPending;const service=$('scene-npc-service');service.hidden=!state.live||!state.city;service.disabled=!state.city||!ok||!!servicePending;b.title=ok?'Открыть разговор':'Подойди к жителю на 5 футов; синхронизация должна быть подключена.';
        const theft=$('scene-npc-theft');theft.hidden=!state.live||(!state.city&&!state.npcInteraction)||!state.npcTheftAvailable||!window.MareNpcTheft.eligible(n);theft.disabled=!ok;$('scene-npc-theft-controls').hidden=theft.hidden;const access=$('scene-npc-distance');access.hidden=!state.live;access.textContent=ok?'Житель в пределах досягаемости.':state.npcStatus!=='ready'?'Ждём синхронизации жителей.':'Подойди к жителю на 5 футов в прямой видимости.';access.classList.toggle('npc-access-ok',ok);const kind=$('scene-npc-theft-kind');kind.hidden=theft.hidden;kind.disabled=!ok;theft.title='Попытаться ограбить жителя; результат проверяет мастер.';
        const note=$('scene-npc-theft-note'),last=(state.npcTheftOwn||[]).filter(r=>r.npcId===n.id).at(-1);note.hidden=!last;
        if(last){note.textContent=({pending:'Кража ждёт мастера.',success:last.item?'Получен краденый предмет: '+last.item:'Из кошелька получено '+last.gold+' зол.',caught:'Кражу заметили. Решает мастер.',failed:'Кража не удалась.',empty:'В карманах ничего подходящего.',cancelled:'Мастер отменил попытку.'})[last.status]||'';if(last.status==='pending'){theft.disabled=true;kind.disabled=true;}}

        if(!ok){closeDialogue();return;}
        talkCommand={npcId:n.id,sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,positionRev:state.positionRev,sceneId:state.scene.id};
    }
    function sendTalk(choiceId=null){
        if(!talkCommand||talkPending)return;
        window.MareNpcVoice?.clear();
        talkPending=true;talkRequestId='npc-dialogue-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);$('scene-npc-talk').disabled=true;
        for(const b of $('scene-npc-choices').querySelectorAll('button'))b.disabled=true;
        parent.postMessage({type:choiceId?'mare-npc-choice':'mare-npc-dialogue',requestId:talkRequestId,request:{...talkCommand,...(choiceId?{choiceId,dialogueRev:talkRev,choicePath:talkPath.slice()}:{})}},'*');
    }
    $('scene-npc-talk').onclick=()=>{closeServices();sendTalk();};
    $('scene-npc-theft').onclick=()=>{if(!talkCommand)return;window.MareNpcVoice?.clear();parent.postMessage({type:'mare-npc-theft',requestId:'npc-theft-'+Date.now(),request:{...talkCommand,kind:$('scene-npc-theft-kind').value}},'*');};

    function renderTalkChoices(choices){
        const list=$('scene-npc-choices');list.replaceChildren();
        for(const c of choices||[]){const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',c.label);const text=document.createElement('span');text.textContent=c.label+(c.hasNext?' ›':'');b.append(text);
            const tag=c.sharedOffer?'Общее дело':c.worldOrder?'Поставка':c.jobOffer?'Работа':c.questOffer?'Задание':c.meaningful?'Важный выбор':'';
            if(tag){const badge=document.createElement('small');badge.className='npc-choice-tag';badge.setAttribute('aria-hidden','true');badge.textContent=tag;b.append(badge);}
            b.onclick=()=>sendTalk(c.id);b.dataset.choice=c.id;list.append(b);}
        if(talkPath.length){const back=document.createElement('button');back.type='button';back.id='scene-npc-talk-root';back.className='npc-dialogue-back';back.textContent='К началу разговора';back.onclick=()=>sendTalk();list.append(back);}
    }
    function receiveTalk(d){
        if(!talkCommand||d.requestId!==talkRequestId||d.npcId!==openedNpc&&d.ok)return;
        talkPending=false;talkRequestId=null;$('scene-npc-talk').disabled=false;
        $('scene-npc-dialogue').hidden=false;$('scene-npc-card').classList.add('dialogue-active');
        for(const b of $('scene-npc-choices').querySelectorAll('button'))b.disabled=false;
        if(!d.ok){$('scene-npc-reply').textContent=d.error||'Разговор недоступен.';return;}
        if(Object.prototype.hasOwnProperty.call(d,'dialogue')){
            const q=d.dialogue;talkRev=q?.rev??null;talkPath=[];$('scene-npc-greeting').textContent=q?.greeting||'У жителя пока нет подготовленного диалога. Мастер может отыграть разговор.';
            $('scene-npc-reply').textContent=q?.worldNotice||'';renderTalkChoices(q?.choices);window.MareNpcVoice?.show(openedNpc,q?.greeting);
        }else{
            const r=d.reputationChange,rep=r?'Репутация — '+r.region+': '+r.before+' → '+r.after+' ('+(r.delta>0?'+':'')+r.delta+')':'';
            const knowledge=d.recipeKnowledge,recipe=knowledge?(knowledge.added?'Получено знание рецепта: ':'Рецепт уже известен: ')+knowledge.name:'';
            window.MareNpcVoice?.show(openedNpc,d.followUp?.greeting||d.reply);
            const note=[d.questTitle?'Новое задание: '+d.questTitle:'',d.repeat?'Решение уже учтено.':'',rep,recipe].filter(Boolean).join(' · ');
            if(d.followUp){
                talkPath=Array.isArray(d.followUp.path)?d.followUp.path.slice():[];
                $('scene-npc-greeting').textContent=d.followUp.greeting||d.reply;
                $('scene-npc-reply').textContent=note;renderTalkChoices(d.followUp.choices);
            }else {
                $('scene-npc-reply').textContent=d.reply+(note?' · '+note:'');
                if(d.worldRefresh){talkRev=d.worldRefresh.rev;talkPath=[];renderTalkChoices(d.worldRefresh.choices);}
            }
        }
    }
    function showNpc(n){
        toggleMobileDetails(false);closeDialogue();openedNpc=n.id;window.MareSceneLook?.close(false);
        const char=$('scene-character');char.hidden=true;$('scene-character-btn').setAttribute('aria-expanded','false');
        const panel=$('scene-npc-card'),portrait=$('scene-npc-portrait');portrait.replaceChildren();delete portrait.dataset.actorSignature;portrait.classList.toggle('npc-ghost',n.ghost===true);
        const url=window.MareNpcCatalog.portraitUrl(n);
        const fallback=()=>{portrait.replaceChildren();delete portrait.dataset.actorSignature;const animal=window.MareNpcCatalog.animalArt(n);if(animal){const img=document.createElement('img');img.src=animal;img.alt='Временный образ '+n.name;portrait.append(img);}else window.MareActorVisual.build(portrait,window.MareNpcCatalog.visual(n));const note=document.createElement('small');note.textContent=animal?'Временный образ животного':'Временный образ';portrait.append(note);};
        if(url){const img=document.createElement('img');img.alt='Портрет '+n.name;img.decoding='async';img.addEventListener('error',()=>{if(openedNpc===n.id&&portrait.contains(img))fallback();},{once:true});img.src=url;portrait.append(img);}
        else fallback();
        $('scene-npc-name').textContent=n.name;$('scene-npc-role').textContent=n.role||'Житель';$('scene-npc-hours').textContent=(n.schedule?window.MareNpcSchedule.format(n.schedule)+' · '+n.activity:'Расписание не задано');
        updateNpcTrade(n);updateDialogue(n);panel.hidden=false;$('scene-npc-close').focus({preventScroll:true});
    }
    function renderNpcs(){
        const layer=$('scene-npcs'),C=window.MareNpcCatalog;
        const list=window.MareNpcSchedule.forScene(state.scene.id,state.live?state.clockMinute:720,state.npcOverrides).filter(n=>G.passable(state.grid,n.x,n.y)&&(!state.fog||state.visible.has(G.key(n.x,n.y))));
        const chatter=window.MareNpcSchedule.conversations(list,state.live?state.clockMinute:720,state.grid);
        const motionKey=(state.sessionKey||'demo')+'|'+(state.controlId||'')+'|'+state.scene.id;
        if(npcMotionScene!==motionKey){npcMotionScene=motionKey;npcPositions.clear();}
        const sig=JSON.stringify([motionKey,list.map(n=>[n.id,n.x,n.y,n.available,n.custom,n.activity]),chatter,state.npcPerformances]);
        if(openedNpc){const current=list.find(n=>n.id===openedNpc);if(current){updateNpcTrade(current);updateDialogue(current);}}
        if(sig===npcRenderSignature)return;npcRenderSignature=sig;
        if(openedNpc&&!list.some(n=>n.id===openedNpc))closeNpc();else if(openedNpc){const current=list.find(n=>n.id===openedNpc);$('scene-npc-hours').textContent=current.schedule?window.MareNpcSchedule.format(current.schedule)+' · '+current.activity:'Расписание не задано';}
        layer.replaceChildren();
        for(const n of list){
            const node=document.createElement('button');node.type='button';node.className='npc-token'+(n.child?' npc-child':'')+(n.ghost?' npc-ghost':'');
            node.dataset.npcId=n.id;node.style.setProperty('--x',n.x);node.style.setProperty('--y',n.y);
            node.title=n.name+(n.role?' · '+n.role:'')+(n.schedule?' · '+n.activity:'');node.setAttribute('aria-label','Житель: '+n.name);
            const art=document.createElement('span');art.className='npc-body';const animal=C.animalArt(n,true);if(animal){art.classList.add('npc-animal');const img=document.createElement('img');img.src=animal;img.alt='';art.append(img);}else window.MareActorVisual.build(art,C.visual(n));
            const label=document.createElement('span');label.className='npc-label';label.textContent=n.name;
            node.append(art,label);
            const performance=state.npcPerformances?.find(q=>q.npcId===n.id);
            const talk=performance?{text:'♪ '+performance.title,listener:''}:chatter.find(q=>q.speaker===n.id);if(talk){const bubble=document.createElement('span');bubble.className='npc-chatter'+(performance?' npc-performance':'');bubble.dataset.listener=talk.listener;bubble.textContent=talk.text;bubble.setAttribute('aria-hidden','true');node.append(bubble);node.title+=' · «'+talk.text+'»';}
            if(n.routineKind)node.dataset.routine=n.routineKind;
            node.onclick=e=>{e.stopPropagation();clearRoute();showNpc(n);};layer.append(node);
            const previous=npcPositions.get(n.id);if(previous)window.MareMotion.walk(node,state.grid,previous,n,{cell:cellSize,limit:45,blocked:(x,y)=>!!state.fog&&!state.visible.has(G.key(x,y))});
        }
        npcPositions=new Map(list.map(n=>[n.id,{x:n.x,y:n.y}]));
    }
    $('scene-npc-close').addEventListener('click',closeNpc);
    ui.cells.addEventListener('contextmenu',e=>{
        const cell=e.target.closest?.('[data-cell]');if(!cell)return;
        const [x,y]=cell.dataset.cell.split('_').map(Number);
        const ally=(state.tokens||[]).find(t=>t.kind==='p'&&!t.own&&!t.dead&&G.footprint(t).some(p=>p.x===x&&p.y===y));
        const peer=ally&&state.hero?.look?.trade?.peers?.find(p=>p.tokenKey===ally.key);
        if(peer){e.preventDefault();clearRoute();closeNpc();window.MareSceneLook?.openTrade(peer.value);return;}
        const n=window.MareNpcSchedule.forScene(state.scene.id,state.live?state.clockMinute:720,state.npcOverrides).find(n=>n.x===x&&n.y===y&&G.passable(state.grid,x,y)&&(!state.fog||state.visible.has(G.key(x,y))));
        if(n){e.preventDefault();clearRoute();showNpc(n);}
    });
    for(const b of document.querySelectorAll('.actionbar button[data-action]'))b.addEventListener('click',closeNpc);
    const otherVisuals=new Map();let otherScene='';
    function renderOthers(){
        const layer=$('scene-others'),sceneKey=state.live?state.sessionKey+'|'+state.controlId+'|'+state.scene.id:'';
        if(otherScene!==sceneKey||!state.live){for(const v of otherVisuals.values())clearTimeout(v.timer);otherVisuals.clear();layer.replaceChildren();otherScene=sceneKey;}
        if(!state.live)return;
        const seen=new Set();
        for(const t of state.tokens||[]){
            if(t.own)continue;seen.add(t.key);
            let v=otherVisuals.get(t.key);
            if(!v){const node=document.createElement('div'),mark=document.createElement('i'),name=document.createElement('span');node.dataset.tokenKey=t.key;node.append(mark,name);layer.append(node);v={node,mark,name,pos:null,signature:''};otherVisuals.set(t.key,v);}
            const {node,mark,name}=v,previous=v.pos,moved=previous&&(previous.x!==t.x||previous.y!==t.y);
            node.className='other-token '+(t.kind==='e'?'enemy':t.kind==='s'?'summon':'ally')+(t.dead?' dead':'')+(state.summonTurn?.key===t.key?' active-summon':'');
            node.classList.toggle('time-mismatch',t.timeMismatch===true);node.title=t.name+(t.timeMismatch?' · другое время: '+t.timeLabel:'');const pickable=t.kind==='e'&&!t.dead;node.classList.toggle('pickable-enemy',pickable);node.classList.toggle('picked-target',window.MareSceneLook?.targetKey()===t.key);
            if(pickable){node.setAttribute('role','button');node.setAttribute('aria-label','Выбрать противника: '+t.name);node.tabIndex=0;
                node.onclick=()=>window.MareSceneLook?.pickTarget(t.key);node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();window.MareSceneLook?.pickTarget(t.key);}};
            }else{node.removeAttribute('role');node.removeAttribute('aria-label');node.removeAttribute('tabindex');node.onclick=null;node.onkeydown=null;}
            if(moved){const bearing=Math.atan2(t.x-previous.x,-(t.y-previous.y))*180/Math.PI;node.style.setProperty('--other-facing',(bearing+180)+'deg');}
            for(const [k,val] of [['--x',t.x],['--y',t.y],['--size',t.size]])node.style.setProperty(k,val);
            const actor=window.MareSharedActor?.sanitize(t.actor),sig=JSON.stringify([t.kind,t.dead,t.name,actor,t.timeMismatch,t.timeLabel]);
            if(sig!==v.signature){v.signature=sig;mark.replaceChildren();delete mark.dataset.actorSignature;mark.className='';
                if(t.kind==='p'&&!t.dead){mark.classList.add('actor-ally');window.MareActorVisual.build(mark,actor||{raceId:'nord',equipment:[]},{map:!!actor});}
                else if(!t.dead&&window.MareEnemyActor?.sprite(t.name)){const img=document.createElement('img');img.src=window.MareEnemyActor.sprite(t.name);img.alt='';img.dataset.enemyActor=window.enemyArtSlug(t.name);mark.classList.add('actor-creature');mark.append(img);}
                else if(!t.dead&&window.enemyArtUrl?.(t.name)){const img=document.createElement('img');img.src=window.enemyArtUrl(t.name);img.alt='';mark.append(img);}
                else mark.textContent=t.dead?'☠':t.kind==='e'?'✦':t.kind==='s'?'✧':'◆';
                name.textContent=t.name+(t.timeMismatch?' · другое время':'');
            }
            if(moved)window.MareMotion.walk(node,state.grid,{...previous,size:t.size},t,{cell:cellSize,blocked:(x,y)=>!!state.fog&&!state.visible.has(G.key(x,y))});
            v.pos={x:t.x,y:t.y};
        }
        for(const [k,v] of otherVisuals)if(!seen.has(k)){clearTimeout(v.timer);v.node.remove();otherVisuals.delete(k);}
    }
    // Dense encounters and market crowds keep every label inside its
    // own horizontal gap. The real name stays in the accessible button,
    // title and character/enemy detail; no token or hit area changes.
    function refreshLabelCrowding(){
        const nodes=[...document.querySelectorAll('#scene-npcs .npc-token,#scene-others .other-token')];
        const positions=nodes.map(node=>{const size=Number(node.style.getPropertyValue('--size'))||1;return {node,size,x:Number(node.style.getPropertyValue('--x'))+size/2,y:Number(node.style.getPropertyValue('--y'))+size};});
        for(const p of positions){
            const near=positions.filter(q=>q!==p&&Math.abs(q.y-p.y)<.38).map(q=>Math.abs(q.x-p.x)).filter(d=>d>.01);
            const gap=Math.min(2.1,...near),width=Math.max(.56,Math.min(2.1,gap*.92));
            p.node.style.setProperty('--label-width',width);
            p.node.classList.toggle('crowded-label',gap<2.1);
        }
    }
    // Place-name labels never fight the actor labels or one another. Prefer
    // nearby locations; the full name is still available at the grid cell.
    function refreshMapLabels(){
        const labels=[...ui.art.querySelectorAll('[data-scene-label]')];
        if(!labels.length||cellSize<18)return;
        const pos=state.pos||{x:state.grid.w/2,y:state.grid.h/2},small=innerWidth<=760;
        const blocked=[];
        const actors=[...document.querySelectorAll('#scene-npcs .npc-token,#scene-others .other-token')];
        for(const node of actors){const x=Number(node.style.getPropertyValue('--x')),y=Number(node.style.getPropertyValue('--y')),size=Number(node.style.getPropertyValue('--size'))||1;if(!Number.isFinite(x)||!Number.isFinite(y))continue;blocked.push({x:(x-.15)*S,y:(y+.68*size)*S,w:(size+.3)*S,h:S*.65});}
        if(state.pos)blocked.push({x:(pos.x-.1)*S,y:(pos.y-.12)*S,w:S*1.2,h:S*1.24});
        const intersects=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
        labels.sort((a,b)=>{const dist=n=>Math.hypot(+n.dataset.pointX-pos.x,+n.dataset.pointY-pos.y);return dist(a)-dist(b);});
        for(const label of labels){
            // SVG bounding boxes use map units, so zooming/scrolling cannot
            // change which labels overlap due to screen offsets.
            const fs=label.getAttribute('font-size');if(label.mareLabelSize!==fs){label.mareLabelSize=fs;let b;try{b=label.getBBox();}catch{}label.mareLabelRect=b?{x:b.x-3,y:b.y-2,w:b.width+6,h:b.height+4}:null;}
            const rect=label.mareLabelRect,far=small&&followCamera&&Math.hypot(+label.dataset.pointX-pos.x,+label.dataset.pointY-pos.y)>Math.max(7,ui.viewport.clientWidth/cellSize+2);
            const hide=far||!rect||!rect.w||blocked.some(b=>intersects(rect,b));
            label.toggleAttribute('data-label-suppressed',hide);if(!hide)blocked.push(rect);
        }
    }
    function renderContainers(){
      ui.art.querySelector('[data-scene-containers]')?.remove();const entries=state.containers||[];if(!entries.length)return;const layer=svg('g',{'data-scene-containers':'true'},ui.art);
      for(const c of entries){if(c.ground){const href=/^img\/items(?:\/gear)?\/[a-z0-9-]+\.webp$/.test(c.art||'')?c.art:'img/items/misc.webp';svg('image',{href,x:c.x*S+S*.14,y:c.y*S+S*.14,width:S*.72,height:S*.72,preserveAspectRatio:'xMidYMid meet','data-map-ground':c.id},layer);continue;}const kind=window.MareMapContainers.sprite(c);svg('image',{href:window.MareMapProps.url(kind),x:c.x*S+1,y:c.y*S+1,width:S-2,height:S-2,preserveAspectRatio:'xMidYMid meet','data-map-container':c.id,'data-container-searched':String(c.searched),opacity:c.searched&&kind===c.kind?0.68:1},layer);}
    }
    function lootCommand(id,method=null){
      if(!state.live||pending)return;const c=[...(state.containers||[]),...(state.doors||[])].find(c=>c.id===id&&c.inRange&&!c.searched);if(!c){ui.message.textContent='Подойди к необследованному контейнеру на 5 фт.';return;}
      const requestId='loot-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);pending={id:requestId,loot:true,lock:!!c.locked,controlId:state.controlId,sessionKey:state.sessionKey,rev:state.rev};parent.postMessage({type:'mare-scene-loot',requestId,request:{sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,containerId:id,...(c.door?{open:!c.opened}:{}),...(method==='knock'?{method,spellId:state.knockQuote?.spellId,expectedCost:state.knockQuote?.cost}:{})}},'*');render();setTimeout(()=>{if(pending?.id===requestId){pending=null;render();}},c.locked?120000:12000);
    }
    function renderLootActions(){
      const corpses=state.corpseActions||[],meals=state.corpseMeals||[],traps=(state.mapTraps||[]).filter(t=>t.inRange),trapRequest=state.trapRequest;
      const box=$('scene-loot-actions'),list=[...(state.containers||[]),...(state.doors||[])].filter(c=>c.inRange&&!c.searched);box.hidden=!state.live||state.city||!(list.length||corpses.length||meals.length||traps.length||trapRequest);const sig=JSON.stringify([state.sessionKey,state.controlId,box.hidden,list,corpses,meals,traps,trapRequest,state.knockQuote,!!pending]);if(box.dataset.actionSig===sig)return;box.dataset.actionSig=sig;box.replaceChildren();if(box.hidden)return;
      for(const c of list){const b=document.createElement('button');b.type='button';b.textContent=(c.locked?'Взломать: ':c.door?(c.opened?'Закрыть: ':'Открыть: '):c.ground?'Подобрать: ':'Обыскать: ')+c.label;b.dataset.locked=String(!!c.locked);if(c.door)b.dataset.mapDoor=c.id;else b.dataset.lootContainer=c.id;b.disabled=!!pending;b.onclick=()=>lootCommand(c.id);box.append(b);if(c.locked&&state.knockQuote){const q=state.knockQuote,k=document.createElement('button');k.type='button';k.textContent=q.name+' ('+q.cost+' MP): '+c.label;k.dataset.knockContainer=c.id;k.disabled=!!pending;k.onclick=()=>lootCommand(c.id,'knock');box.append(k);}}
      for(const c of corpses){const b=document.createElement('button');b.type='button';b.textContent='Обыскать труп: '+c.name;b.dataset.lootCorpse=c.id;b.disabled=!!pending;b.onclick=()=>{if(pending)return;const requestId='corpse-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);pending={id:requestId,loot:true,controlId:state.controlId,sessionKey:state.sessionKey,rev:state.rev};parent.postMessage({type:'mare-scene-corpse',requestId,request:{enemyId:c.id,sessionKey:state.sessionKey,id:state.controlId,rev:state.rev}},'*');render();setTimeout(()=>{if(pending?.id===requestId){pending=null;render();}},12000);};box.append(b);}
      for(const c of meals){const b=document.createElement('button');b.type='button';b.textContent='Съесть труп: '+c.name;b.dataset.eatCorpse=c.id;b.disabled=!!pending;b.onclick=()=>{if(pending)return;const requestId='corpse-meal-'+Date.now();pending={id:requestId,loot:true,controlId:state.controlId,sessionKey:state.sessionKey,rev:state.rev};parent.postMessage({type:'mare-scene-eat',requestId,request:{enemyId:c.id,sessionKey:state.sessionKey,id:state.controlId,rev:state.rev}},'*');render();setTimeout(()=>{if(pending?.id===requestId){pending=null;render();}},12000);};box.append(b);}
      for(const t of traps){const b=document.createElement('button');b.type='button';b.textContent='Обезвредить: '+t.name;b.dataset.trapDisarm=t.id;b.disabled=!!pending||t.pending||['pending','approved'].includes(trapRequest?.status);b.onclick=()=>{if(pending)return;const requestId='trapreq-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));pending={id:requestId,loot:true,controlId:state.controlId,sessionKey:state.sessionKey,rev:state.rev};parent.postMessage({type:'mare-trap-request',requestId,request:{requestId,trapId:t.id,sessionKey:state.sessionKey,id:state.controlId,rev:state.rev}},'*');render();setTimeout(()=>{if(pending?.id===requestId){pending=null;render();}},12000);};box.append(b);}
      if(trapRequest){const note=document.createElement('p');note.dataset.trapRequestStatus=trapRequest.status;note.textContent=({pending:'Обезвреживание ждёт мастера.',approved:'Мастер разрешил попытку.',rejected:trapRequest.reason||'Мастер отклонил попытку.',resolved:trapRequest.result==='success'?'Ловушка обезврежена.':'Ловушка сработала.'})[trapRequest.status]||'';box.append(note);}
    }
    function renderMapTraps(){const old=ui.art.querySelector('[data-map-traps-layer]');old?.remove();const traps=state.mapTraps||[];if(!traps.length)return;const layer=svg('g',{'data-map-traps-layer':'true'},ui.art);for(const t of traps){const g=svg('g',{'data-map-trap':t.id,transform:'translate('+((t.x+.5)*S)+' '+((t.y+.5)*S)+')'},layer);svg('circle',{r:12,fill:t.state==='disarmed'||t.state==='off'?'#557052':'#a35b36',stroke:'#e9d4a0','stroke-width':2},g);const n=svg('text',{'font-size':15,'text-anchor':'middle',y:5,fill:'#fff3df'},g);n.textContent=t.state==='disarmed'?'✓':t.icon;}}
    function renderLighting(){
        const old=ui.art.querySelector('[data-visual-light-layer]'),L=window.MareMapLighting,{scene,grid}=state;
        const ambient=L.ambient(scene,state.lightPeriod||'День'),lamps=[...(state.fog?.lights||[])];
        if(scene.dungeon||ambient&&!scene.interior)lamps.push(...L.decorative(scene));
        if(!ambient&&!lamps.length){old?.remove();return;}
        const sig=JSON.stringify([ambient,lamps,state.fog?.visible,grid.cells]);if(old?.dataset.lightSignature===sig){ui.art.append(old);return;}old?.remove();
        const g=svg('g',{'data-visual-light-layer':'true'},ui.art);g.dataset.lightSignature=sig;const defs=svg('defs',{},g);
        if(ambient)svg('rect',{x:0,y:0,width:grid.w*S,height:grid.h*S,fill:'rgb('+ambient.rgb.join(',')+')',opacity:ambient.opacity,'data-ambient-light':'true'},g);
        for(let i=0;i<lamps.length;i++){const l=lamps[i],visible=state.fog?state.visible:null;if(visible&&!visible.has(G.key(l.x,l.y)))continue;
          const cells=L.sourceCells(grid,l,visible);if(!cells.length)continue;
          const id='visual-light-'+i,clip=id+'-clip',color=L.palette(l.kind),mask=svg('clipPath',{id:clip},defs);
          for(const r of L.runs(cells))svg('rect',{x:r.x*S,y:r.y*S,width:r.w*S,height:S},mask);
          const cx=(l.x+.5)*S,cy=(l.y+.5)*S,r=Math.max(S*.45,(l.radius/5+.35)*S),grad=svg('radialGradient',{id,gradientUnits:'userSpaceOnUse',cx,cy,r},defs);
          for(const [offset,op] of [[0,color.strength],[.37,color.strength*.64],[.72,color.strength*.22],[1,0]])svg('stop',{offset,'stop-color':'rgb('+color.rgb.join(',')+')','stop-opacity':op},grad);
          const attrs={cx,cy,r,fill:'url(#'+id+')','data-visual-light':l.kind||'manual'};
          // City lantern art is presentation only, so avoid square light pools
          // from a tactical-cell mask. Actual fog/visibility lights remain
          // restricted to the authoritative visible cells.
          const visualOnly=!!l.decorative&&!state.fog&&!!scene.cityId;
          if(!visualOnly)attrs['clip-path']='url(#'+clip+')';
          if(!visualOnly&&(scene.detailArt||state.fog)){const soft=L.feather(cells,S);if(soft){const mid=id+'-feather',m=svg('mask',{id:mid,maskUnits:'userSpaceOnUse',x:soft.x,y:soft.y,width:soft.w,height:soft.h,'mask-type':'alpha'},defs);svg('image',{href:soft.url,x:soft.x,y:soft.y,width:soft.w,height:soft.h},m);attrs.mask='url(#'+mid+')';}}
          svg('circle',attrs,g);
        }
    }
    function renderFogEdge(){
      const old=ui.art.querySelector('[data-fog-edge]');if(!state.fog||!state.explored?.size){old?.remove();return;}
      const url=window.MareMapMaterials.fogEdge(state.grid,state.explored);if(!url){old?.remove();return;}
      if(old?.getAttribute('href')===url){ui.art.append(old);return;}
      old?.remove();svg('image',{href:url,width:state.grid.w*S,height:state.grid.h*S,'data-fog-edge':'true'},ui.art);
    }
    let tripSig='';
    function renderTripInvites(){
        const area=$('scene-trip-invites'),rows=state.tripInvites||[],sig=JSON.stringify([state.scene.id,rows]);
        if(!area||sig===tripSig)return;tripSig=sig;area.replaceChildren();area.hidden=!rows.length;
        if(!rows.length)return;
        const h=document.createElement('strong');h.textContent='Поездки';area.append(h);
        for(const t of rows){const b=document.createElement('button');b.type='button';b.textContent=t.label+' · '+t.price+' зол.';b.onclick=()=>{
          const n=MareNpcSchedule.forScene(state.scene.id,state.clockMinute,state.npcOverrides).find(n=>n.id===t.npcId);
          if(!n){ui.message.textContent='Перевозчик в другом месте.';return;}showNpc(n);$('scene-npc-service').click();
        };area.append(b);}
    }
    let restPending=null,restSig='';
    function renderRoomRest(){
        const area=$('scene-room-rest');if(!area)return;
        const view={mode:state.city?'city':'',pos:state.pos,hero:state.hero,grid:state.grid,cityId:state.cityId,sceneId:state.scene.id};
        const bookings=(state.roomBookings||[]).filter(b=>MareNpcBooking.restSpot(view,b));
        const sig=JSON.stringify([bookings,state.positionRev,restPending]);if(sig===restSig)return;restSig=sig;
        area.replaceChildren();area.hidden=!bookings.length;
        for(const b of bookings){
          const row=document.createElement('div');row.className='npc-room-rest-row';const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=b.restRequest?.usePoultice===true;check.dataset.restPoultice=b.id;label.append(check,document.createTextNode('Использовать припарку, если нужно'));
          const btn=document.createElement('button');btn.type='button';btn.dataset.roomRest=b.id;btn.textContent=b.restRequest?'Обновить запрос отдыха':'Запросить длительный отдых';btn.disabled=!!restPending;
          const note=document.createElement('small');note.textContent=b.restRequest?'Запрос у мастера. Не уходи из комнаты.':'Комната оплачена. Только мастер подтверждает время и отдых.';
          btn.onclick=()=>{if(restPending)return;const requestId='room-rest-'+Date.now();restPending=requestId;btn.disabled=true;parent.postMessage({type:'mare-room-rest',requestId,request:{sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,positionRev:state.positionRev,sceneId:state.scene.id,bookingId:b.id,usePoultice:check.checked}},'*');};
          row.append(note,label,btn);area.append(row);
        }
    }
    const noCells=new Set();
    function renderCellStates(grid,here,reachable){
        // Static walls/doors belong to the geometry signature in applyLive.
        // buildCells resets this cache when that signature changes. A move
        // only changes the active square, reach, blockers and vision sets;
        // do not inspect thousands of unrelated cells twice per move.
        const fog=!!state.fog,occupied=state.live?state.occupied:noCells,visible=fog?state.visible:noCells,explored=fog?state.explored:noCells;
        let dirty;
        if(!cellRender||cellRender.fog!==fog)dirty=buttons.keys();
        else{
            dirty=new Set([here,cellRender.here]);
            const changed=(a,b)=>{if(a===b)return;for(const k of a)if(!b.has(k))dirty.add(k);for(const k of b)if(!a.has(k))dirty.add(k);};
            changed(reachable,cellRender.reachable);changed(occupied,cellRender.occupied);changed(visible,cellRender.visible);changed(explored,cellRender.explored);
        }
        cellRender={here,reachable,occupied,visible,explored,fog};
        for(const k of dirty){
            const b=buttons.get(k);if(!b)continue;const [x,y]=k.split('_').map(Number);
            const unknown=fog&&!explored.has(k),dim=fog&&!visible.has(k)&&!unknown;
            const solid=(b.mareSolid??=!G.passable(grid,x,y)),pass=!solid&&!liveBlock(x,y),active=k===here,reach=pass&&reachable.has(k)&&!active;
            const mask=(unknown?1:0)|(dim?2:0)|(!pass?4:0)|(solid?8:0)|(reach?16:0)|(active?32:0);
            if(b.mareRenderMask===mask)continue;
            b.mareRenderMask=mask;
            b.className='cell'+(unknown?' fog-unknown':'')+(dim?' fog-dim':'')+(!pass?' blocked':'')+(solid?' terrain-solid':'')+(reach?' reachable':'')+(active?' current':'');
            b.setAttribute('aria-label',unknown?'Не исследовано':describe(x,y)+(active?' · персонаж':!pass?' · препятствие/фигура':reach?' · доступно':' · вне запаса движения'));
            if(active)b.setAttribute('aria-current','location');else if(b.hasAttribute('aria-current'))b.removeAttribute('aria-current');
        }
    }
    function render() {
        clearRoute();
        const {grid,pos,remaining,turn,scene}=state;
        const actorPos=movementPos(),limit=movementLeft();
        const reachable=actorPos&&(!state.live||boardCanMove()&&!pending)?G.reachable(grid,actorPos,liveBlock,limit):new Set(), here=actorPos?G.key(actorPos.x,actorPos.y):'';
        renderCellStates(grid,here,reachable);
        const weather=$('scene-weather'),clock=$('scene-clock');
        if(weather)weather.textContent=window.MareMapAtmosphere.outdoors(scene)?window.MareMapAtmosphere.labels[state.weather||'clear']||'Ясно':'В помещении';
        if(clock)clock.textContent=(state.personalTime?'Личное: ':'')+(state.clockLabel||state.lightPeriod||'День');
        const date=$('scene-clock-date');if(date)date.textContent=state.clockDate&&state.clockDate!=='Дата не задана'?state.clockDate:(state.personalTime?'Личное время героя':'Общее время и погода сессии');
        $('mobile-world').textContent=clock.textContent+' · '+weather.textContent;
        ui.token.hidden=!pos;
        if(pos){
            const key=scene.id+'|'+(state.live?state.controlId:'demo'),same=key===animationScene&&renderedPos,
                  moved=same&&(renderedPos.x!==pos.x||renderedPos.y!==pos.y);
            if(!same)window.MareMotion.cancelWalk(ui.token);
            ui.token.style.setProperty('--x',pos.x);ui.token.style.setProperty('--y',pos.y);ui.token.style.setProperty('--facing',(facing+180)+'deg');
            if(moved)window.MareMotion.walk(ui.token,grid,renderedPos,pos,{cell:cellSize,blocked:liveBlock});
            renderedPos={x:pos.x,y:pos.y};animationScene=key;
        }else{renderedPos=null;animationScene='';}

        $('scene-turn-label').textContent=state.city?'Вне боя ·':state.summonTurn?'Существо · ход':'Движение · ход';
        $('scene-turn').textContent=state.city?'свободно':String(turn);
        $('scene-remaining').textContent=state.city?scene.speedFt+' фт/шаг':limit+' / '+(state.summonTurn?.speed??scene.speedFt)+' фт';
        $('scene-progress').hidden=!!state.city;$('scene-progress').max=Math.max(1,state.summonTurn?.speed??scene.speedFt);$('scene-progress').value=limit;
        renderCityActions();renderStationActions();renderLightActions();renderLootActions();renderTripInvites();renderRoomRest();
        renderNpcs();renderOthers();refreshLabelCrowding();refreshMapLabels();drawMini();renderContainers();renderMapTraps();renderLighting();window.MareMapAtmosphere.render(ui.art,state,svg,S);renderFogEdge();
        for(const old of ui.art.querySelectorAll('[data-light-mark]'))old.remove();
        if(state.fog?.lights)for(const l of state.fog.lights){
            const node=svg('circle',{cx:(l.x+.5)*S,cy:(l.y+.5)*S,r:10,fill:'#ffe0a0',stroke:'#c89b3b','stroke-width':3,'data-light-mark':'true'},ui.art);
        }
    }
    function lightCommand(action,extra={}){
        if(!state.live||!state.fog||pending)return;
        const requestId='light-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);
        pending={id:requestId,light:true,controlId:state.controlId,sessionKey:state.sessionKey,rev:state.rev,fromX:state.pos?.x,fromY:state.pos?.y,used:state.used,tick:state.tick};
        parent.postMessage({type:'mare-scene-light',requestId,request:{action,sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,...extra}},'*');
        render();setTimeout(()=>{if(pending?.id===requestId){pending=null;render();}},12000);
    }
    function renderLightActions(){
        const box=$('scene-light-actions');box.hidden=!state.live||!state.fog;box.replaceChildren();if(box.hidden)return;
        const actions=state.lightActions||{};
        function make(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.disabled=!!pending;b.addEventListener('click',fn);box.append(b);return b;}
        if(actions.torchAvailable||actions.torchLit)make(actions.torchLit?'Погасить факел':'Зажечь факел',()=>lightCommand('torch',{lit:!actions.torchLit})).id='scene-torch-toggle';
        if(actions.magelightReady){make(magicPlacement?'Отменить размещение':'Разместить магический свет',()=>{magicPlacement=!magicPlacement;render();if(magicPlacement)ui.message.textContent='Выбери клетку в прямой видимости до 60 фт.';}).id='scene-magic-light';}
        else magicPlacement=false;
    }
    function cityCommand(action,extra={}) {
        if(pending)return;
        if(!state.live){
            if(action==='portal'){
                const link=state.scene.portals.find(t=>t.id===extra.portalId);
                const dest=link&&D.scenes.find(s=>s.id===link.toScene),back=dest?.portals.find(p=>p.id===link.toPortal);
                if(back)loadScene(dest.id,{x:back.x,y:back.y});
            }
            return;
        }
        const pos=state.pos,requestId='city-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);
        pending={id:requestId,controlId:state.controlId,sessionKey:state.sessionKey,rev:state.rev,positionRev:state.positionRev};
        parent.postMessage({type:'mare-city-action',requestId,request:{action,sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,cityId:state.cityId,sceneId:state.scene.id,positionRev:state.positionRev,fromX:pos?.x,fromY:pos?.y,...extra}},'*');
        ui.message.textContent='Городское действие сохраняется…';render();
        setTimeout(()=>{if(pending?.id===requestId){pending=null;ui.message.textContent='Нет подтверждения. Обнови соединение.';render();}},12000);
    }
    let stationPending=false;
    function renderStationActions(){
        const box=$('scene-stations');box.replaceChildren();box.hidden=true;
        if(!state.city||!state.pos||!window.MareStations)return;
        const stations=MareStations.list(state.scene.id).filter(s=>MareStations.nearby(state.grid,state.pos,s));
        if(!stations.length)return;
        box.hidden=false;
        for(const s of stations){
            const b=document.createElement('button');b.type='button';b.textContent=s.label;b.dataset.station=s.id;
            b.disabled=stationPending||!!pending||!state.live||state.hero?.hp<=0;
            b.title=state.live?'Использовать существующую профессию':'Доступно в игровой сессии';
            b.onclick=()=>{stationPending=true;b.disabled=true;parent.postMessage({type:'mare-station-visit',requestId:'station-visit',request:{sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,positionRev:state.positionRev,sceneId:state.scene.id,stationId:s.id}},'*');};
            box.append(b);
        }
    }
    function renderCityActions(){
        const box=$('scene-city-actions');box.hidden=!state.city;const sig=JSON.stringify([state.sessionKey,state.controlId,state.scene.id,state.city,state.live,state.pos,state.canEnter,state.canMove,state.reason,state.portals,state.entrances,state.wilderness,routeGoal,!!pending]);if(box.dataset.actionSig===sig)return;box.dataset.actionSig=sig;box.replaceChildren();if(!state.city)return;
        const make=(label,fn,host=box)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=!!pending;b.addEventListener('click',fn);host.append(b);return b;};
        if(state.live&&!state.pos&&state.canEnter){make('Войти в город',()=>cityCommand('enter')).id='scene-city-enter';return;}
        if(routeGoal&&state.pos&&(routeGoal.x!==state.pos.x||routeGoal.y!==state.pos.y)&&(!state.live||state.canMove))make('Продолжить путь',()=>move(routeGoal.x,routeGoal.y)).id='scene-continue-route';
        const links=state.live?state.portals||[]:state.pos?(state.scene.portals||[]).filter(p=>G.feet(state.pos,p)<=5&&G.losFigures(state.grid,state.pos,p)):[];
        for(const p of links){const b=make(p.label,()=>cityCommand('portal',{portalId:p.id}));b.dataset.portal=p.id;b.disabled=!!pending||state.live&&!state.canMove;}
        const entrances=state.live?state.entrances||[]:state.pos?(state.scene.points||[]).filter(t=>window.MareDungeonMaps.linked(state.scene.id,t.id)&&G.feet(state.pos,t)<=5).map(t=>({label:window.MareDungeonMaps.linked(state.scene.id,t.id).name})):[];
        for(const e of entrances){
            if(!state.live){const note=document.createElement('span');note.textContent=e.label+' — мастер открывает данж';note.className='scene-entrance';box.append(note);continue;}
            const b=make(e.requested?'Запрос отправлен: '+e.label:'Запросить вход: '+e.label,()=>{if(pending)return;const requestId='entrance-'+Date.now();pending={id:requestId,loot:true,controlId:state.controlId,sessionKey:state.sessionKey,rev:state.rev};parent.postMessage({type:'mare-dungeon-entrance',requestId,request:{sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,positionRev:state.positionRev,sceneId:state.scene.id,pointId:e.id}},'*');render();setTimeout(()=>{if(pending?.id===requestId){pending=null;render();}},12000);});b.dataset.dungeonEntrance=e.id;b.disabled=!!pending||e.requested||!state.canMove;
        }
        const w=state.wilderness;
        if(w){const card=document.createElement('section');card.className='wilderness-card';card.setAttribute('aria-label','Вылазки за город');const h=document.createElement('div');h.className='wilderness-header';const heading=document.createElement('strong');heading.textContent='За городом · '+w.hold;const region=document.createElement('small');region.textContent=w.region+' · время подтверждает мастер';h.append(heading,region);card.append(h);
            const controls=document.createElement('div');controls.className='wilderness-controls';const info=document.createElement('span');info.className='wilderness-pool';info.textContent=w.unlimited?'Попытки без ограничения':'Попыток '+w.pool+' · к12 '+w.rolls+(w.max?'/'+w.max:'');controls.append(info);card.append(controls);box.append(card);
            const request=(kind,count=0)=>{if(pending)return;const requestId='wild-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);pending={id:requestId,loot:true,controlId:state.controlId,sessionKey:state.sessionKey,rev:state.rev};parent.postMessage({type:'mare-wilderness',requestId,request:{sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,positionRev:state.positionRev,cityId:state.cityId,sceneId:state.scene.id,kind,count,attemptId:(kind==='roll'?'forage-':'outing-')+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))}},'*');render();setTimeout(()=>{if(pending?.id===requestId){pending=null;render();}},12000);};
            const roll=make('Бросить к12',()=>request('roll'),controls);roll.id='scene-wilderness-roll';roll.disabled=!!pending||w.max>0&&w.rolls>=w.max;
            const waiting=w.requests?.some(r=>r.status==='pending'),count=document.createElement('input');count.type='number';count.min=1;count.max=Math.max(1,Math.min(36,w.unlimited?36:w.pool));count.value=String(Math.min(Number(state.wildernessCount)||1,Number(count.max)));count.setAttribute('aria-label','Попыток за вылазку');count.id='scene-wilderness-count';count.oninput=()=>state.wildernessCount=Number(count.value);const label=document.createElement('label');label.textContent='За вылазку';label.append(count);controls.append(label);
            const actions=document.createElement('div');actions.className='wilderness-activities';card.append(actions);
            for(const [kind,label] of [['hunt','Охота'],['fish','Рыбалка'],['gather','Сбор трав']]){const b=make(label,()=>request(kind,Number(count.value)),actions);b.dataset.wilderness=kind;b.disabled=!!pending||waiting||!w.unlimited&&w.pool<1;}
            if(w.footDestinations?.length){const line=document.createElement('div'),select=document.createElement('select');select.id='scene-foot-destination';select.setAttribute('aria-label','Пеший путь');for(const d of w.footDestinations)select.append(new Option(d.name+' · '+Math.floor(d.minutes/60)+' ч '+d.minutes%60+' мин',d.id));if(w.footRequest?.destinationCity&&w.footDestinations.some(d=>d.id===w.footRequest.destinationCity))select.value=w.footRequest.destinationCity;line.append(select);
                const go=make('Выйти из города пешком',()=>{if(pending)return;const requestId='foot-'+Date.now();pending={id:requestId,loot:true,controlId:state.controlId,sessionKey:state.sessionKey,rev:state.rev};parent.postMessage({type:'mare-foot-travel',requestId,request:{sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,positionRev:state.positionRev,cityId:state.cityId,sceneId:state.scene.id,destinationCity:select.value,attemptId:'walk-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))}},'*');render();setTimeout(()=>{if(pending?.id===requestId){pending=null;render();}},12000);},line);go.id='scene-foot-request';go.disabled=!!pending||w.footRequest?.status==='pending'||waiting;select.disabled=go.disabled;card.append(line);if(w.footRequest?.status==='pending')card.append(document.createTextNode('Путь ожидает решения мастера.'));}
            const last=w.requests?.at(-1);if(last){const note=document.createElement('p');note.className='wilderness-result';note.id='scene-wilderness-result';note.textContent=last.status==='pending'?'Вылазка ждёт подтверждения мастера.':last.status==='cancelled'?'Мастер отменил вылазку.':last.status==='done'?'Вылазка: '+last.minutes+' мин. · '+(last.loot?.map(i=>i.name+' ×'+i.qty).join(', ')||'ничего не добыто')+(last.empty?' · без добычи: '+last.empty:''):'Вылазка завершена.';card.append(note);}
        }
        if(!links.length&&!box.children.length)box.textContent=state.pos?'Подойди к входу на 5 футов, чтобы перейти.':state.reason||'Ожидаем размещение.';
    }
    function move(x,y) {
        if(document.body.classList.contains('session-waiting'))return;
        clearRoute();
        const {grid,pos,remaining}=state;let to={x,y};
        if(state.live&&state.summonTurn){const actor=state.summonTurn,from=actor.pos;if(pending)return;const cost=G.pathFeet(grid,from,to,liveBlock,actor.left);if(cost==null||cost<=0||cost>actor.left){ui.message.textContent='Нет прохода или не хватает движения существа.';return;}const requestId='summon-move-'+Date.now();pending={id:requestId,summonKey:actor.key,fromX:from.x,fromY:from.y,used:actor.used,tick:state.tick,rev:state.rev,controlId:state.controlId,sessionKey:state.sessionKey};parent.postMessage({type:'mare-summon-move',requestId,request:{sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,tick:state.tick,x,y,fromX:from.x,fromY:from.y,used:actor.used,expectedCost:cost,summonKey:actor.key}},'*');ui.message.textContent='Движение существа сохраняется…';render();setTimeout(()=>{if(pending?.id===requestId){pending=null;ui.message.textContent='Нет подтверждения движения.';render();}},12000);return;}

        const door=state.doors?.find(c=>c.x===x&&c.y===y);
        if(door){ui.message.textContent=door.label+(door.inRange?(door.locked?' — заперта: взломай или используй «Стук».':door.opened?' — открыта, можно пройти или закрыть.':' — используй кнопку «Открыть».'):' — подойди на 5 фт.');if(!door.opened||door.inRange&&door.locked)return;}
        const chest=state.containers?.find(c=>!c.ground&&c.x===x&&c.y===y);
        if(chest){ui.message.textContent=chest.label+(chest.searched?' уже обыскан.':chest.inRange?(chest.locked?' — замок заперт, используй «Взломать».':' — используй кнопку «Обыскать».'):' — подойди на 5 фт.');return;}
        if(magicPlacement&&state.live&&state.fog){magicPlacement=false;lightCommand('magelight',{x,y});return;}
        if(state.city){
            if(!pos||state.live&&(!state.canMove||pending)){ui.message.textContent=state.reason||'Сейчас движение закрыто.';return;}
            if(x===pos.x&&y===pos.y)return;
            const path=G.pathRoute(grid,pos,to,liveBlock),steps=Math.floor(remaining/5);
            if(!path||path.length<2||steps<1){ui.message.textContent='Нет прохода или не хватает скорости.';return;}
            const i=Math.min(steps,path.length-1);routeGoal=i<path.length-1?to:null;to=path[i];
            const cost=i*5;
            if(state.live){cityCommand('move',{x:to.x,y:to.y,expectedCost:cost});return;}
            state.pos=to;facing=Math.atan2(to.x-pos.x,-(to.y-pos.y))*180/Math.PI;ui.message.textContent='Пройдено '+cost+' фт. Общие часы не изменились.';render();revealHero();return;
        }
        if(state.live){
            if(!pos||!state.canMove||pending){ui.message.textContent=pending?'Перемещение сохраняется…':state.reason||'Сейчас движение закрыто.';return;}
            if(x===pos.x&&y===pos.y){ui.message.textContent='Герой уже здесь.';return;}
            const cost=G.pathFeet(grid,pos,to,liveBlock,remaining);
            if(cost==null||cost<=0||cost>remaining){ui.message.textContent='Нет прохода или не хватает движения.';return;}
            const requestId='move-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);
            pending={id:requestId,fromX:pos.x,fromY:pos.y,used:state.used,tick:state.tick,rev:state.rev,controlId:state.controlId,sessionKey:state.sessionKey,x,y};
            parent.postMessage({type:'mare-scene-move',requestId,request:{sessionKey:state.sessionKey,id:state.controlId,rev:state.rev,tick:state.tick,x,y,fromX:pos.x,fromY:pos.y,used:state.used,expectedCost:cost}},'*');
            ui.message.textContent='Перемещение сохраняется…';render();
            setTimeout(()=>{if(pending?.id===requestId){pending=null;ui.message.textContent='Нет подтверждения. Проверь подключение и повтори при необходимости.';render();}},12000);
            return;
        }
        if(x===pos.x && y===pos.y) { ui.message.textContent='Персонаж уже здесь.'; return; }
        if(!G.passable(grid,x,y)) { ui.message.textContent='Путь перекрыт препятствием.'; return; }
        const cost=G.pathFeet(grid,pos,to,null,remaining);
        // pathFeet может вернуть путь на один шаг длиннее лимита: строго проверяем стоимость.
        if(cost===null||cost>remaining||cost<=0) { ui.message.textContent='Недостаточно движения или нет прохода.'; return; }
        facing=Math.atan2(x-pos.x,-(y-pos.y))*180/Math.PI;
        state.pos=to; state.remaining-=cost;
        ui.message.textContent='Пройдено '+cost+' фт. Осталось '+state.remaining+' фт.';
        render();revealHero();
    }
    function applySize(size) {
        // A movement transition is in world pixels. Stop it before resizing
        // so the old pixel offset cannot enlarge the fit/overview scroll area.
        window.MareMotion.reset();
        for(const v of otherVisuals.values()){clearTimeout(v.timer);v.node.classList.remove('other-sliding');}
        void ui.token.offsetWidth;
        cellSize=Math.round(Math.max(1,Math.min(96,size)));
        ui.map.style.setProperty('--cell',cellSize+'px');
        const textSize=Math.max(11,Math.min(24,Math.round(12*S/cellSize)));
        ui.art.querySelectorAll('[data-scene-label]').forEach(label=>label.setAttribute('font-size',textSize));
        ui.map.classList.toggle('scene-overview',cellSize<18);refreshMapLabels();queueMobileArt();
    }
    let freeCameraAnchor=null,resizeFrame=0,resizeSettling=false,anchorView=null;
    function rememberFreeCamera(force=false){
        if(followCamera||!state||!force&&(resizeFrame||resizeSettling))return;
        const v=ui.viewport;
        if(!force&&anchorView&&(anchorView.width!==v.clientWidth||anchorView.height!==v.clientHeight))return;
        anchorView={width:v.clientWidth,height:v.clientHeight};
        freeCameraAnchor={x:(v.scrollLeft+v.clientWidth/2-ui.map.offsetLeft)/cellSize,y:(v.scrollTop+v.clientHeight/2-ui.map.offsetTop)/cellSize};
    }
    function setFollow(value){
        const wasFollowing=followCamera;followCamera=!!value;if(followCamera){freeCameraAnchor=null;anchorView=null;}else if(wasFollowing)rememberFreeCamera(true);
        const b=$('scene-follow');
        b.setAttribute('aria-pressed',String(followCamera));b.title=followCamera?'Камера следует за героем':'Свободная камера';
    }
    function center(smooth=false) {
        const {x,y}=state.pos||{x:Math.floor(state.grid.w/2),y:Math.floor(state.grid.h/2)};
        const left=ui.map.offsetLeft+(x+.5)*cellSize-ui.viewport.clientWidth/2,top=ui.map.offsetTop+(y+.5)*cellSize-ui.viewport.clientHeight/2;
        ui.viewport.scrollTo({left,top,behavior:smooth&&!reducedMotion.matches?'smooth':'instant'});
    }
    function revealHero() {
        if(!state.pos||!followCamera)return;
        if(cameraReady){center(true);return;}
        const x=ui.map.offsetLeft+state.pos.x*cellSize,y=ui.map.offsetTop+state.pos.y*cellSize;
        const v=ui.viewport;
        if(x<v.scrollLeft||y<v.scrollTop||x+cellSize>v.scrollLeft+v.clientWidth||y+cellSize>v.scrollTop+v.clientHeight)center();
    }
    function zoom(delta) {
        const v=ui.viewport,old=cellSize,cx=(v.scrollLeft+v.clientWidth/2-ui.map.offsetLeft)/old,cy=(v.scrollTop+v.clientHeight/2-ui.map.offsetTop)/old;
        applySize(cellSize+delta);
        if(followCamera)center();else {v.scrollTo({left:ui.map.offsetLeft+cx*cellSize-v.clientWidth/2,top:ui.map.offsetTop+cy*cellSize-v.clientHeight/2,behavior:'instant'});rememberFreeCamera(true);}
    }
    function fit() {
        const {grid}=state;setFollow(false);
        applySize(Math.floor(Math.min(ui.viewport.clientWidth/grid.w,ui.viewport.clientHeight/grid.h)));
        ui.viewport.scrollLeft=0; ui.viewport.scrollTop=0;rememberFreeCamera(true);
    }
    function loadScene(id,entryOverride) {
        const scene=window.MareDungeonMaps.get(id); if(!scene)return;combatFx.reset();spellZones.reset();window.MareMotion.reset();routeGoal=null;setFollow(true);cameraReady=false;
        const {grid,entry}=D.makeGrid(scene);
        state={scene,grid,pos:entryOverride||entry,remaining:scene.speedFt,turn:1,live:false,city:!!scene.cityId};
        pending=null;liveShape='';document.body.classList.remove('live-scene');document.body.classList.toggle('city-scene',state.city);renderProfile(D.hero,false);
        $('scene-mode').textContent='ТЕСТОВЫЙ РЕЖИМ';$('scene-next').disabled=state.city;$('scene-next').textContent=state.city?'Свободная прогулка':'Следующий тестовый ход';$('scene-footer').textContent='Движение и экипировка здесь демонстрационные. Лист персонажа, общие часы и игровая сессия не изменяются.';
        facing=0; focusKey=G.key(state.pos.x,state.pos.y);
        $('scene-title').textContent=scene.name; $('scene-subtitle').textContent=scene.subtitle;
        ui.map.style.setProperty('--cols',grid.w); ui.map.style.setProperty('--rows',grid.h);
        drawArt(); buildCells(); buttons.get(focusKey).tabIndex=0; render();
        applySize(innerWidth<761?44:48); center();cameraReady=true;
        ui.message.textContent='Выбери подсвеченную клетку.';
    }
    function liveScene(view) {
        const g=view.grid,template=window.MareDungeonMaps.forGrid(view.templateId,g);
        if(template&&!view.fog){
            const original=D.makeGrid(template).grid;
            const keys=new Set([...Object.keys(g.cells||{}),...Object.keys(original.cells||{})]);
            if(original.w===g.w&&original.h===g.h&&[...keys].every(k=>g.cells[k]===original.cells[k]))return {...template,speedFt:view.speed};
        }
        const chars={wall:'#',rock:'R',tree:'T',water:'W',bush:'g',door:'D',openDoor:'O',container:'.',furniture:'Q'},original=template?D.makeGrid(template).grid:null;
        return {id:template?.id||'session-grid',name:template?.name||'Боевая сетка',subtitle:'Общая сцена мастера',surface:template?.surface||'stone',theme:template?.theme||'fort',interior:template?.interior,cityId:template?.cityId,outdoor:template?.outdoor,dungeon:!!template?.dungeon,speedFt:view.speed,
          ...(template?{visualProps:window.MareMapProps.project(template,g,view.fog?new Set(view.fog.explored):null)}:{}),
          ...(window.MareMapMaterials.detailCompatible(template,g,view.fog?new Set(view.fog.explored):null)?{detailArt:template.detailArt}:{}),
          rows:Array.from({length:g.h},(_,y)=>Array.from({length:g.w},(_,x)=>{
              const k=G.key(x,y),t=g.cells[k],old=template?.rows?.[y]?.[x];
              if(t&&original?.cells[k]===t&&['F','Q','R','p','T','Y','m','v','c','o'].includes(old))return old;
              return chars[t]||old&&['g','d','k','s','f','n'].includes(old)&&old||'.';
          }).join('')),points:[]};
    }
    function applyLive(view) {
        // Communications, shop panels and combat-log FX can change without
        // changing the map. Preserve the route, camera and already-mounted
        // cells/tokens; still update the character book and effects layers.
        const {hero,combatFx:fx,spellZones:zones,...world}=view;
        const {look,...body}=hero;
        const nextWorldSignature=JSON.stringify([world,body]);
        if(state?.live&&worldRenderSignature===nextWorldSignature){
            state.hero=hero;
            renderProfile(hero,true);
            combatFx.update(String(view.sessionKey)+'|'+String(view.id)+'|'+String(view.templateId),view.grid,fx);
            spellZones.update(view.grid,zones);
            return;
        }
        worldRenderSignature=nextWorldSignature;
        const shape=JSON.stringify([view.id,view.templateId,view.sceneId,view.grid,window.MareDungeonMaps.get(view.templateId)?.detailArt?view.fog?.explored:null]), rebuild=!state?.live||shape!==liveShape;
        const prev=state?.pos,wasBlocked=state?.live&&!boardCanMove();
        if(prev&&view.pos&&(prev.x!==view.pos.x||prev.y!==view.pos.y))facing=Math.atan2(view.pos.x-prev.x,-(view.pos.y-prev.y))*180/Math.PI;
        if(pending&&(view.id!==pending.controlId||view.sessionKey!==pending.sessionKey||view.rev!==pending.rev||(!pending.loot&&(pending.summonKey?view.summonTurn?.key!==pending.summonKey||view.tick!==pending.tick||view.summonTurn?.pos?.x!==pending.fromX||view.summonTurn?.pos?.y!==pending.fromY||view.summonTurn?.used!==pending.used:view.mode==='city'?view.positionRev!==pending.positionRev:view.tick!==pending.tick||!view.canMove||view.pos?.x!==pending.fromX||view.pos?.y!==pending.fromY||view.used!==pending.used)))){
            pending=null;ui.message.textContent='Положение подтверждено.';
        }
        // Unchanged visible geometry may arrive with new vitals, time or
        // movement. Reuse its resolved static scene instead of rebuilding
        // and comparing the entire source template for every such update.
        const scene=!rebuild&&!view.fog?(state.scene.speedFt===view.speed?state.scene:{...state.scene,speedFt:view.speed}):liveScene(view);
        state={scene,grid:view.grid,pos:view.pos,remaining:view.mode==='city'?view.speed:view.left,turn:view.turn,live:true,city:view.mode==='city',npcInteraction:view.npcInteraction===true,hasHoldMap:view.hasHoldMap===true,cityId:view.cityId,positionRev:view.positionRev,portals:view.portals,entrances:view.entrances,canEnter:view.canEnter,tokens:view.tokens,summonTurn:view.summonTurn||null,canMove:view.canMove,reason:view.reason,sessionKey:view.sessionKey,controlId:view.id,rev:view.rev,tick:view.tick,used:view.used,fog:view.fog,lightActions:view.lightActions,lightPeriod:view.lightPeriod||'День',weather:view.weather||'clear',clockLabel:view.clockLabel||'',clockDate:view.clockDate||'',personalTime:view.personalTime===true,clockMinute:view.clockMinute,npcOverrides:view.npcOverrides||{},npcPerformances:view.npcPerformances||[],npcStatus:view.npcStatus,knockQuote:view.knockQuote||null,npcTheftAvailable:view.npcTheftAvailable===true,npcTheftOwn:view.npcTheftOwn||[],npcShops:view.npcShops||{},tripInvites:view.tripInvites||[],roomBookings:view.roomBookings||[],hero:view.hero,containers:view.containers||[],doors:view.doors||[],corpseActions:view.corpseActions||[],corpseMeals:view.corpseMeals||[],mapTraps:view.mapTraps||[],trapRequest:view.trapRequest||null,wilderness:view.wilderness||null,wildernessCount:state?.wildernessCount||1,visible:new Set(view.fog?.visible||[]),explored:new Set(view.fog?.explored||[]),occupied:new Set(view.tokens.filter(t=>!t.dead&&(view.summonTurn?t.key!==view.summonTurn.key:!t.own)).flatMap(t=>G.footprint(t).map(p=>G.key(p.x,p.y))))};
        liveShape=shape;document.body.classList.add('live-scene');document.body.classList.toggle('city-scene',state.city);
        $('scene-mode').textContent='ИГРОВАЯ СЕССИЯ';$('scene-next').disabled=true;$('scene-next').textContent=state.city?(state.personalTime?'Личное время':'Время у мастера'):view.summonTurn?'Твой призыв':view.canMove?'Твой ход':view.activeName?'Ход: '+view.activeName:'Ход не выбран';$('scene-next').title=$('scene-next').textContent;$('scene-footer').textContent=state.city?(state.personalTime?'Городская сцена. Действия расходуют личное время. Мастер синхронизирует группу.':'Городская сцена. Жители и расписание · торговля рядом с лавками. Переходы не меняют общие часы.'):view.fog?'Туман войны · видимость '+view.fog.radius+' фт. Ранее открытые клетки затемнены.':'Общая боевая сетка. Атаки и заклинания используют исходные правила.';
        $('scene-title').textContent=scene.name;$('scene-subtitle').textContent=state.city?'Свободное перемещение · '+view.hero.name:view.summonTurn?'Ход существа · '+view.summonTurn.name:view.canMove?'Твой ход · '+view.hero.name:view.activeName?'Ход: '+view.activeName:'Мастер не выбрал ход';
        if(rebuild){
            routeGoal=null;cameraReady=false;magicPlacement=false;ui.map.style.setProperty('--cols',view.grid.w);ui.map.style.setProperty('--rows',view.grid.h);
            drawArt();buildCells();focusKey=view.pos?G.key(view.pos.x,view.pos.y):G.key(0,0);
            buttons.get(focusKey)?.setAttribute('tabindex','0');applySize(cellSize);center();cameraReady=true;
        }
        renderProfile(view.hero,true);
        combatFx.update(String(view.sessionKey)+'|'+String(view.id)+'|'+String(view.templateId),view.grid,view.combatFx);
        spellZones.update(view.grid,view.spellZones);
        if(!boardCanMove()&&!pending&&(!wasBlocked||rebuild))ui.message.textContent=view.reason||'Движение закрыто.';
        else if(boardCanMove()&&!pending&&(rebuild||wasBlocked))ui.message.textContent='Выбери доступную клетку.';
        render();
        if(!prev||(view.pos&&(prev.x!==view.pos.x||prev.y!==view.pos.y)))revealHero();
    }
    function acceptLive(view,liveSession=false) {
        document.body.classList.remove('scene-loading');liveView=view;individualSession=liveSession===true;
        const select=$('scene-select'),wasWaiting=document.body.classList.contains('session-waiting');let option=select.querySelector('option[value="live"]');
        const waiting=individualSession&&!view;
        document.body.classList.toggle('session-waiting',waiting);$('scene-awaiting').hidden=!waiting;
        for(const o of select.options)if(o.value!=='live')o.disabled=individualSession;
        if(waiting){
            if(!wasWaiting){pending=null;liveChosen=false;combatFx.reset();spellZones.reset();window.MareMotion.reset();closeNpc();window.MareSceneLook?.close(false);if(option)option.remove();if(navigator.userActivation?.isActive)$('scene-awaiting').focus({preventScroll:true});}
            return;
        }
        if(view){
            const first=!option;
            if(!option){option=new Option('Игровая сессия','live');select.append(option);}
            if(individualSession||first&&!liveChosen){liveChosen=true;select.value='live';}
            if(select.value==='live')applyLive(view);
        }else if(option||wasWaiting||!state){
            const wasLive=select.value==='live'||wasWaiting;option?.remove();liveChosen=false;
            if(wasLive||!state){select.value=D.scenes[0].id;loadScene(select.value);if(wasLive)ui.message.textContent='Демонстрационная сцена вне игровой сессии.';}
        }
    }
    $('scene-wait-return').addEventListener('click',()=>parent.postMessage('mare-scene-close','*'));
    window.addEventListener('message',e=>{
        if(e.source!==parent||e.origin!==new URL(location.href).origin)return;
        if(e.data?.type==='mare-scene-fx-reset'){combatFx.reset();window.MareMotion.reset();closeNpc();return;}
        if(e.data?.type==='mare-scene-state'){acceptLive(e.data.view||null,e.data.liveSession===true||e.data.individual===true);return;}
        if((e.data?.type==='mare-room-rest-result'||e.data?.type==='mare-scene-result')&&e.data.requestId===restPending){restPending=null;restSig='';ui.message.textContent=e.data.ok?'Запрос отдыха отправлен мастеру.':e.data.error||'Запрос отдыха не принят.';renderRoomRest();return;}
        if(e.data?.type==='mare-npc-service-result'||e.data?.type==='mare-scene-result'&&String(e.data.requestId||'').startsWith('npc-service-')){receiveService(e.data);return;}
        if(e.data?.type==='mare-npc-dialogue-result'||e.data?.type==='mare-scene-result'&&String(e.data.requestId||'').startsWith('npc-dialogue-')){receiveTalk(e.data);return;}
        if(e.data?.type==='mare-scene-result'&&String(e.data.requestId||'').startsWith('npc-theft-')){ui.message.textContent=e.data.ok?e.data.loot:e.data.error||'Кража недоступна.';return;}
        if(e.data?.type==='mare-scene-result'&&e.data.requestId==='station-visit'){stationPending=false;if(!e.data.ok)ui.message.textContent=e.data.error||'Станок недоступен.';renderStationActions();return;}
        if(e.data?.type==='mare-scene-result'&&e.data.requestId==='npc-trade'){npcTradePending=false;if(!e.data.ok){$('scene-npc-trade-note').textContent=e.data.error||'Лавка недоступна.';ui.message.textContent=e.data.error||'Лавка недоступна.';$('scene-npc-trade').disabled=!npcTradeRequest;}return;}
        if(e.data?.type!=='mare-scene-result'||!state?.live||pending?.id!==e.data.requestId)return;
        if(!e.data.ok||pending.light||pending.loot){const loot=pending.loot;pending=null;ui.message.textContent=e.data.ok?(loot?e.data.loot||'Обыскано.':'Свет обновлён.'):e.data.error||'Действие отклонено.';render();}
        else ui.message.textContent='Движение подтверждено. Ждём обновления поля…';
    });
    function toggleMobileDetails(show){
        $('scene-side').classList.toggle('mobile-details-open',!!show);
        $('mobile-details-toggle').setAttribute('aria-expanded',String(!!show));
    }
    function togglePanel(show) {
        const panel=$('scene-character'), btn=$('scene-character-btn');
        if(show){toggleMobileDetails(false);window.MareSceneLook?.close(false);closeNpc();}
        panel.hidden=!show; btn.setAttribute('aria-expanded',String(show));
        if(show) $('scene-panel-close').focus({preventScroll:true});
        else btn.focus({preventScroll:true});
    }
    D.scenes.filter(s=>!s.interior).forEach(s=>{const o=document.createElement('option');o.value=s.id;o.textContent=s.id==='demo-whiterun'?'Вайтран (учебный)':s.name;$('scene-select').append(o);});
    $('scene-select').addEventListener('change',e=>{toggleMobileDetails(false);pending=null;if(e.target.value==='live'&&liveView)applyLive(liveView);else if(!individualSession)loadScene(e.target.value);});
    $('scene-next').addEventListener('click',()=>{if(state.live||state.city)return;state.turn++;state.remaining=state.scene.speedFt;ui.message.textContent='Начался новый тестовый ход.';render();});
    $('scene-zoom-out').addEventListener('click',()=>zoom(-8));
    $('scene-zoom-in').addEventListener('click',()=>zoom(8));
    $('scene-fit').addEventListener('click',fit);
    $('scene-center').addEventListener('click',()=>center(true));
    $('scene-follow').addEventListener('click',()=>{setFollow(!followCamera);if(followCamera)center(true);});
    ui.viewport.addEventListener('scroll',()=>{rememberFreeCamera();queueMobileArt();},{passive:true});
    new ResizeObserver(queueMobileArt).observe(ui.viewport);
    ui.viewport.addEventListener('wheel',()=>setFollow(false),{passive:true});
    ui.viewport.addEventListener('touchmove',()=>setFollow(false),{passive:true});
    // Middle-button camera panning does not activate a cell or its action.
    let cameraDrag=null;
    ui.viewport.addEventListener('pointerdown',e=>{
        if(e.button!==1)return;e.preventDefault();setFollow(false);clearRoute();
        cameraDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:ui.viewport.scrollLeft,top:ui.viewport.scrollTop};
        ui.viewport.setPointerCapture(e.pointerId);ui.viewport.classList.add('camera-drag');
    });
    ui.viewport.addEventListener('pointermove',e=>{
        if(cameraDrag?.id!==e.pointerId)return;
        ui.viewport.scrollTo({left:cameraDrag.left+cameraDrag.x-e.clientX,top:cameraDrag.top+cameraDrag.y-e.clientY,behavior:'instant'});
    });
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])ui.viewport.addEventListener(ev,e=>{
        if(cameraDrag?.id===e.pointerId){cameraDrag=null;ui.viewport.classList.remove('camera-drag');}
    });
    ui.minimap.addEventListener('click',e=>{
        if(!state)return;const m=ui.minimap.getScreenCTM();if(!m)return;
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()),x=Math.floor(p.x),y=Math.floor(p.y);
        if(x<0||y<0||x>=state.grid.w||y>=state.grid.h||state.fog&&!state.explored.has(G.key(x,y)))return;
        setFollow(false);const v=ui.viewport;
        v.scrollTo({left:ui.map.offsetLeft+(x+.5)*cellSize-v.clientWidth/2,top:ui.map.offsetTop+(y+.5)*cellSize-v.clientHeight/2,behavior:reducedMotion.matches?'instant':'smooth'});
    });
    $('mobile-details-toggle').addEventListener('click',()=>toggleMobileDetails($('mobile-details-toggle').getAttribute('aria-expanded')!=='true'));
    // Any main action or map click dismisses the non-modal details sheet.
    document.querySelector('.actionbar').addEventListener('click',()=>toggleMobileDetails(false),true);
    ui.cells.addEventListener('click',()=>toggleMobileDetails(false),true);
    $('scene-character-btn').addEventListener('click',()=>togglePanel($('scene-character').hidden));
    $('scene-open-hands').addEventListener('click',()=>window.MareSceneLook?.openHands());
    for(const b of document.querySelectorAll('[data-hero-reference]'))b.addEventListener('click',()=>window.MareSceneLook?.openReference(b.dataset.heroReference));
    $('scene-panel-close').addEventListener('click',()=>togglePanel(false));
    document.addEventListener('keydown',e=>{
        if(e.key==='Escape') {
            e.preventDefault();
            if(openedNpc)closeNpc();
            else if(window.MareSceneLook?.isOpen())window.MareSceneLook.close();
            else if(!$('scene-character').hidden)togglePanel(false);
            else if($('mobile-details-toggle').getAttribute('aria-expanded')==='true'){toggleMobileDetails(false);$('mobile-details-toggle').focus({preventScroll:true});}
            else if(parent!==window)parent.postMessage('mare-scene-close','*');
        }
    });
    const touchLandscape=matchMedia('(max-height:440px) and (pointer:coarse)');
    function layoutContextActions(){
        const actions=$('scene-context-actions');
        if(touchLandscape.matches)$('scene-side').append(actions);
        else{const status=document.querySelector('.world-status');status.parentElement.insertBefore(actions,status);}
    }
    touchLandscape.addEventListener('change',layoutContextActions);layoutContextActions();
    window.addEventListener('resize',()=>{
        if(resizeFrame)return;
        resizeFrame=requestAnimationFrame(()=>{
            if(!mobileLayout.matches)toggleMobileDetails(false);
            if(state){
                syncMobileArtMode();
                if(followCamera)center();
                else if(freeCameraAnchor){
                    const v=ui.viewport;resizeSettling=true;anchorView={width:v.clientWidth,height:v.clientHeight};
                    v.scrollTo({left:ui.map.offsetLeft+freeCameraAnchor.x*cellSize-v.clientWidth/2,top:ui.map.offsetTop+freeCameraAnchor.y*cellSize-v.clientHeight/2,behavior:'instant'});
                }
                refreshMapLabels();queueMobileArt();
            }
            resizeFrame=0;requestAnimationFrame(()=>requestAnimationFrame(()=>{resizeSettling=false;}));
        });
    });
    // The host chooses real session, waiting, or training. Avoid drawing a
    // throwaway training map before the first live session snapshot arrives.
    if(parent!==window)parent.postMessage({type:'mare-scene-ready'},'*');
    else{loadScene(D.scenes[0].id);document.body.classList.remove('scene-loading');}
})();
