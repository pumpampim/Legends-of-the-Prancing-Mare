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
    let state, cellSize = 48, focusKey = '', facing = 0;
    let buttons = new Map();
    const heroArt = '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><ellipse cx="24" cy="27" rx="20" ry="17" fill="#060a0a" opacity=".6"/><path d="M15 22L17 39Q24 44 31 39L33 22Z" fill="#5a3020" stroke="#291d19" stroke-width="1.5"/><path d="M17 28L13 36 15 42 21 41 23 32M31 28L35 36 33 42 27 41 25 32" fill="#3c392f" stroke="#181a18" stroke-width="1.5"/><path d="M10 19Q24 10 38 19L33 32Q24 37 15 32Z" fill="#65513b" stroke="#1b2221" stroke-width="2"/><path d="M13 18L18 15 22 22 16 28 10 24ZM35 18L30 15 26 22 32 28 38 24Z" fill="#a3a39a" stroke="#414641"/><path d="M18 23L30 23 31 31 17 31Z" fill="#927448" stroke="#34261b"/><path d="M17 33L31 33" stroke="#c6a066" stroke-width="3"/><circle cx="24" cy="15" r="9" fill="#787e7a" stroke="#222929" stroke-width="2"/><path d="M24 7V22M17 15L31 15" stroke="#c3c4b8" stroke-width="2"/><path d="M20 22L24 25 28 22" fill="#c6a383"/><ellipse cx="9" cy="26" rx="6" ry="9" fill="#714e30" stroke="#c3a274" stroke-width="2"/><path d="M9 18V34M4 26H14" stroke="#a18252" stroke-width="1"/><path d="M39 32L42 11 44 13 43 31Z" fill="#c1c6c1" stroke="#434946"/><path d="M35 32L44 34" stroke="#b18c4f" stroke-width="2.5"/><path d="M38 33L37 39" stroke="#31251b" stroke-width="3"/></svg>';
    ui.token.innerHTML = heroArt;
    $('scene-portrait').innerHTML = heroArt;
    $('scene-hero-name').textContent = D.hero.name;
    $('scene-hero-meta').textContent = D.hero.race + ' · уровень ' + D.hero.level;
    D.hero.equipment.forEach(item => {
        const row = document.createElement('div'), img = document.createElement('img'), label = document.createElement('div'), slot = document.createElement('span'), name = document.createElement('strong');
        row.className = 'gear'; img.src = 'img/ui/' + item.icon + '.webp'; img.alt = '';
        slot.textContent = item.slot; name.textContent = item.name; label.append(slot, name); row.append(img, label); $('scene-gear').append(row);
    });
    function svg(tag, attrs, parent) {
        const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [k,v] of Object.entries(attrs)) e.setAttribute(k, v);
        if (parent) parent.append(e); return e;
    }
    function drawArt() {
        const {grid, scene} = state, w = grid.w*S, h = grid.h*S;
        ui.art.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        ui.art.innerHTML = '<defs>' +
            '<pattern id="cobble" width="48" height="48" patternUnits="userSpaceOnUse"><rect width="48" height="48" fill="#575951"/><path d="M0 0H24L25 20 0 23ZM25 0H48V21L25 20ZM0 25L16 23 20 48H0ZM18 23L48 24V48H22Z" fill="#6a6c61" stroke="#3b403b" stroke-width="2"/><path d="M4 4H20M28 4H44M3 29L13 27M24 27H43" stroke="#929083" stroke-opacity=".42" stroke-width="1.8"/></pattern>' +
            '<pattern id="wood" width="48" height="24" patternUnits="userSpaceOnUse"><rect width="48" height="24" fill="#674b35"/><path d="M0 1H48M0 12H48M16 0V12M36 12V24" stroke="#2b271f" stroke-width="2"/><path d="M3 5L13 6M22 4H45M3 17H30" stroke="#9e7951" stroke-opacity=".55"/></pattern>' +
            '<pattern id="grass" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#414b36"/><path d="M2 19L5 12 7 19M13 7L15 1 17 7M17 23L20 16 22 23" stroke="#737b50" stroke-width="1.3"/><circle cx="10" cy="12" r="2" fill="#293d2d"/></pattern>' +
            '<pattern id="roof-tiles" width="18" height="12" patternUnits="userSpaceOnUse"><path d="M0 0H18M0 6H18M9 0V6M4 6V12" stroke="#181811" stroke-opacity=".48" stroke-width="1"/><path d="M1 1H8M10 1H17M5 7H17" stroke="#dcc28a" stroke-opacity=".17"/></pattern>' +
            '<pattern id="wall" width="24" height="16" patternUnits="userSpaceOnUse"><rect width="24" height="16" fill="#77736a"/><path d="M0 0H24M0 8H24M12 0V8M5 8V16" stroke="#44453e" stroke-width="2"/><path d="M1 2H10M14 2H23M6 10H23" stroke="#a6a296" stroke-opacity=".6"/></pattern>' +
            '<radialGradient id="canopy"><stop offset="0" stop-color="#64764a"/><stop offset="1" stop-color="#263b2b"/></radialGradient>' +
            '<radialGradient id="gold-canopy"><stop offset="0" stop-color="#c9b36b"/><stop offset="1" stop-color="#7c6435"/></radialGradient>' +
            '<radialGradient id="vignette"><stop offset=".45" stop-color="#0b1010" stop-opacity="0"/><stop offset="1" stop-color="#0b1010" stop-opacity=".45"/></radialGradient></defs>';
        svg('rect',{width:w,height:h,fill:'url(#'+(scene.surface==='wood'?'wood':'cobble')+')'},ui.art);
        for (let y=0;y<grid.h;y++) for(let x=0;x<grid.w;x++) {
            const type = D.types[scene.rows[y][x]], a=x*S,b=y*S;
            if(type==='grass') svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#grass)'},ui.art);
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
            if(type==='water') svg('rect',{x:a,y:b,width:S,height:S,fill:'#2c5361'},ui.art);
        }
        // Кровли — отдельный визуальный слой для зданий, их клетки уже
        // непроходимы. В дальнейшем интерьеры подключаются сценами, не по названию.
        for(const b of scene.buildings||[]) {
            const x=b.x*S,y=b.y*S,w=b.w*S,h=b.h*S,cx=x+w/2,cy=y+h/2;
            const palette={palace:['#615245','#a58a56','#4a4134'],stone:['#6d6d66','#99998a','#4a504e'],hall:['#75613c','#a48b56','#554729'],wood:['#634331','#967251','#473220']}[b.roof]||['#635648','#927e56','#443b31'];
            svg('rect',{x:x+4,y:y+7,width:w-2,height:h-2,rx:5,fill:'#151a17',opacity:.85},ui.art);
            svg('rect',{x:x+3,y:y+3,width:w-6,height:h-6,rx:3,fill:palette[0],stroke:'#262923','stroke-width':4},ui.art);
            svg('path',{d:'M'+(x+6)+' '+(y+6)+'H'+(x+w-6)+'L'+cx+' '+cy+'Z',fill:palette[1]},ui.art);
            svg('path',{d:'M'+(x+6)+' '+(y+h-6)+'H'+(x+w-6)+'L'+cx+' '+cy+'Z',fill:palette[2]},ui.art);
            svg('rect',{x:x+6,y:y+6,width:w-12,height:h-12,fill:'url(#roof-tiles)'},ui.art);
            svg('path',{d:'M'+(x+6)+' '+(y+6)+'L'+cx+' '+cy+'L'+(x+w-6)+' '+(y+6)+'M'+(x+6)+' '+(y+h-6)+'L'+cx+' '+cy+'L'+(x+w-6)+' '+(y+h-6),fill:'none',stroke:'#342e23','stroke-width':3},ui.art);
            if(b.roof==='palace'||b.roof==='hall') {
                svg('path',{d:'M'+(cx-w*.25)+' '+cy+'H'+(cx+w*.25),stroke:'#d1ba7e','stroke-width':5,'stroke-linecap':'round'},ui.art);
                svg('rect',{x:cx-10,y:y+h-7,width:20,height:7,fill:'#453321',stroke:'#9a8151','stroke-width':2},ui.art);
            }
            if(b.roof==='wood') svg('rect',{x:x+w-24,y:y+14,width:13,height:16,fill:'#777369',stroke:'#332c25','stroke-width':2},ui.art);
        }
        svg('rect',{width:w,height:h,fill:'url(#vignette)'},ui.art);
        // Точки интереса обозначены в данных, но они не ограничивают перемещение.
        for(const p of scene.points) {
            if((p.id===scene.entry || p.id==='well') && p.labelX==null) continue;
            const label=svg('text',{x:((p.labelX??p.x)+.5)*S,y:((p.labelY??(p.y-.3))+.5)*S,fill:'#f0dfb6','data-scene-label':'true','font-size':12,'font-weight':600,'text-anchor':'middle',stroke:'#171b18','stroke-width':2.5,'paint-order':'stroke'},ui.art);
            label.textContent=p.name;
        }
    }
    function drawMini() {
        const {grid, pos} = state;
        ui.minimap.setAttribute('viewBox','0 0 '+grid.w+' '+grid.h);
        ui.minimap.replaceChildren();
        svg('rect',{width:grid.w,height:grid.h,fill:'#454c42'},ui.minimap);
        for(let y=0;y<grid.h;y++) for(let x=0;x<grid.w;x++) if(!G.passable(grid,x,y)) svg('rect',{x,y,width:1,height:1,fill:'#1c2523'},ui.minimap);
        svg('circle',{cx:pos.x+.5,cy:pos.y+.5,r:.43,fill:'#f2d18a',stroke:'#0b1413','stroke-width':.12},ui.minimap);
    }
    function describe(x,y) {
        const p=state.scene.points.find(p=>p.x===x && p.y===y);
        return (p?p.name+' · ':'')+'клетка '+(x+1)+', '+(y+1);
    }
    function buildCells() {
        ui.cells.replaceChildren(); buttons = new Map();
        for(let y=0;y<state.grid.h;y++) for(let x=0;x<state.grid.w;x++) {
            const k=G.key(x,y), b=document.createElement('button');
            b.type='button'; b.className='cell'; b.dataset.cell=k; b.tabIndex=-1;
            b.addEventListener('click',()=>move(x,y));
            b.addEventListener('focus',()=>{ if(focusKey && buttons.has(focusKey)) buttons.get(focusKey).tabIndex=-1; focusKey=k; b.tabIndex=0; });
            b.addEventListener('keydown',e=>{
                const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]; if(!dir)return;
                e.preventDefault(); const next=buttons.get(G.key(x+dir[0],y+dir[1])); if(next)next.focus();
            });
            buttons.set(k,b); ui.cells.append(b);
        }
    }
    function render() {
        const {grid,pos,remaining,turn,scene}=state;
        const reachable=G.reachable(grid,pos,null,remaining), here=G.key(pos.x,pos.y);
        for(let y=0;y<grid.h;y++) for(let x=0;x<grid.w;x++) {
            const k=G.key(x,y), b=buttons.get(k), pass=G.passable(grid,x,y), active=k===here, reach=pass&&reachable.has(k)&&!active;
            b.classList.toggle('blocked',!pass); b.classList.toggle('reachable',reach); b.classList.toggle('current',active);
            b.setAttribute('aria-label',describe(x,y)+(active?' · персонаж':!pass?' · препятствие':reach?' · доступно':' · вне запаса движения'));
            if(active) b.setAttribute('aria-current','location'); else b.removeAttribute('aria-current');
        }
        ui.token.style.setProperty('--x',pos.x); ui.token.style.setProperty('--y',pos.y); ui.token.style.setProperty('--facing',facing+'deg');
        $('scene-turn').textContent=turn;
        $('scene-remaining').textContent=remaining+' / '+scene.speedFt+' фт';
        $('scene-progress').max=scene.speedFt; $('scene-progress').value=remaining;
        drawMini();
    }
    function move(x,y) {
        const {grid,pos,remaining}=state, to={x,y};
        if(x===pos.x && y===pos.y) { ui.message.textContent='Персонаж уже здесь.'; return; }
        if(!G.passable(grid,x,y)) { ui.message.textContent='Путь перекрыт препятствием.'; return; }
        const cost=G.pathFeet(grid,pos,to,null,remaining);
        // pathFeet может вернуть путь на один шаг длиннее лимита: строго проверяем стоимость.
        if(cost===null||cost>remaining||cost<=0) { ui.message.textContent='Недостаточно движения или нет прохода.'; return; }
        facing=Math.atan2(x-pos.x,-(y-pos.y))*180/Math.PI;
        state.pos=to; state.remaining-=cost;
        ui.message.textContent='Пройдено '+cost+' фт. Осталось '+state.remaining+' фт.';
        render();
    }
    function applySize(size) {
        cellSize=Math.round(Math.max(8,Math.min(96,size)));
        ui.map.style.setProperty('--cell',cellSize+'px');
        const textSize=Math.max(11,Math.min(24,Math.round(12*S/cellSize)));
        ui.art.querySelectorAll('[data-scene-label]').forEach(label=>label.setAttribute('font-size',textSize));
    }
    function center() {
        const {x,y}=state.pos;
        ui.viewport.scrollLeft=ui.map.offsetLeft+(x+.5)*cellSize-ui.viewport.clientWidth/2;
        ui.viewport.scrollTop=ui.map.offsetTop+(y+.5)*cellSize-ui.viewport.clientHeight/2;
    }
    function zoom(delta) { applySize(cellSize+delta); center(); }
    function fit() {
        const {grid}=state;
        applySize(Math.floor(Math.min(ui.viewport.clientWidth/grid.w,ui.viewport.clientHeight/grid.h)));
        ui.viewport.scrollLeft=0; ui.viewport.scrollTop=0;
    }
    function loadScene(id) {
        const scene=D.scenes.find(s=>s.id===id); if(!scene)return;
        const {grid,entry}=D.makeGrid(scene);
        state={scene,grid,pos:entry,remaining:scene.speedFt,turn:1};
        facing=0; focusKey=G.key(entry.x,entry.y);
        $('scene-title').textContent=scene.name; $('scene-subtitle').textContent=scene.subtitle;
        ui.map.style.setProperty('--cols',grid.w); ui.map.style.setProperty('--rows',grid.h);
        drawArt(); buildCells(); buttons.get(focusKey).tabIndex=0; render();
        applySize(innerWidth<761?44:48); center();
        ui.message.textContent='Выбери подсвеченную клетку.';
    }
    function togglePanel(show) {
        const panel=$('scene-character'), btn=$('scene-character-btn');
        panel.hidden=!show; btn.setAttribute('aria-expanded',String(show));
        if(show) $('scene-panel-close').focus({preventScroll:true});
        else btn.focus({preventScroll:true});
    }
    D.scenes.forEach(s=>{const o=document.createElement('option');o.value=s.id;o.textContent=s.name;$('scene-select').append(o);});
    $('scene-select').addEventListener('change',e=>loadScene(e.target.value));
    $('scene-next').addEventListener('click',()=>{state.turn++;state.remaining=state.scene.speedFt;ui.message.textContent='Начался новый тестовый ход.';render();});
    $('scene-zoom-out').addEventListener('click',()=>zoom(-8));
    $('scene-zoom-in').addEventListener('click',()=>zoom(8));
    $('scene-fit').addEventListener('click',fit);
    $('scene-center').addEventListener('click',center);
    $('scene-character-btn').addEventListener('click',()=>togglePanel($('scene-character').hidden));
    $('scene-panel-close').addEventListener('click',()=>togglePanel(false));
    document.addEventListener('keydown',e=>{
        if(e.key==='Escape') {
            e.preventDefault();
            if(!$('scene-character').hidden)togglePanel(false);
            else if(parent!==window)parent.postMessage('mare-scene-close','*');
        }
    });
    loadScene(D.scenes[0].id);
})();
