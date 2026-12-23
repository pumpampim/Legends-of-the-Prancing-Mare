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
    let state, cellSize = 48, focusKey = '', facing = 0, liveView=null, pending=null, liveChosen=false, liveShape='';
    let buttons = new Map();
    const heroArt = '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><ellipse cx="24" cy="27" rx="20" ry="17" fill="#060a0a" opacity=".6"/><path d="M15 22L17 39Q24 44 31 39L33 22Z" fill="#5a3020" stroke="#291d19" stroke-width="1.5"/><path d="M17 28L13 36 15 42 21 41 23 32M31 28L35 36 33 42 27 41 25 32" fill="#3c392f" stroke="#181a18" stroke-width="1.5"/><path d="M10 19Q24 10 38 19L33 32Q24 37 15 32Z" fill="#65513b" stroke="#1b2221" stroke-width="2"/><path d="M13 18L18 15 22 22 16 28 10 24ZM35 18L30 15 26 22 32 28 38 24Z" fill="#a3a39a" stroke="#414641"/><path d="M18 23L30 23 31 31 17 31Z" fill="#927448" stroke="#34261b"/><path d="M17 33L31 33" stroke="#c6a066" stroke-width="3"/><g data-part="helmet"><circle cx="24" cy="15" r="9" fill="#787e7a" stroke="#222929" stroke-width="2"/><path d="M24 7V22M17 15L31 15" stroke="#c3c4b8" stroke-width="2"/></g><path d="M20 22L24 25 28 22" fill="#c6a383"/><g data-part="shield"><ellipse cx="9" cy="26" rx="6" ry="9" fill="#714e30" stroke="#c3a274" stroke-width="2"/><path d="M9 18V34M4 26H14" stroke="#a18252" stroke-width="1"/></g><g data-part="weapon"><path d="M39 32L42 11 44 13 43 31Z" fill="#c1c6c1" stroke="#434946"/><path d="M35 32L44 34" stroke="#b18c4f" stroke-width="2.5"/><path d="M38 33L37 39" stroke="#31251b" stroke-width="3"/></g></svg>';
    function renderProfile(hero,live) {
        ui.token.innerHTML=heroArt;$('scene-portrait').innerHTML=heroArt;
        const gear=hero.equipment||[];
        if(live){
            for(const host of [ui.token,$('scene-portrait')]){
                const head=host.querySelector('[data-part="helmet"]');
                if(!gear.some(g=>g.id==='helmet'||g.id==='circlet')){
                    head?.remove();const svgEl=host.querySelector('svg');
                    svg('circle',{cx:24,cy:15,r:7,fill:'#c6a383',stroke:'#34261b','stroke-width':2},svgEl);
                }
                if(!gear.some(g=>g.id==='shield'))host.querySelector('[data-part="shield"]')?.remove();
                if(!gear.some(g=>g.id==='meleeWeapon'||g.id==='rangedWeapon'))host.querySelector('[data-part="weapon"]')?.remove();
            }
        }
        $('scene-hero-name').textContent=hero.name;
        $('scene-hero-meta').textContent=[hero.race,'уровень '+hero.level].filter(Boolean).join(' · ');
        $('scene-hero-note').textContent=live?'Снаряжение с листа':'Демонстрационное снаряжение';
        $('scene-gear').replaceChildren();
        gear.forEach(item=>{
            const row=document.createElement('div'),img=document.createElement('img'),label=document.createElement('div'),slot=document.createElement('span'),name=document.createElement('strong');
            row.className='gear';img.src='img/ui/'+item.icon+'.webp';img.alt='';
            slot.textContent=item.slot;name.textContent=item.name;label.append(slot,name);row.append(img,label);$('scene-gear').append(row);
        });
        if(!gear.length)$('scene-gear').textContent='Нет экипированных предметов.';
        $('scene-hero-vitals').textContent=live?'ХП '+hero.hp+'/'+hero.maxHp+' · МП '+hero.mp+'/'+hero.maxMp:'Эффекты: нет.';
        const box=$('scene-effects-list');box.replaceChildren();
        const effects=hero.effects||[];
        if(!effects.length)box.textContent=live?'Нет активных эффектов.':'Нет эффектов в тестовой сцене.';
        for(const e of effects){
            const row=document.createElement('div'),img=document.createElement('img'),name=document.createElement('span'),duration=document.createElement('b');
            row.className='scene-effect';img.src='img/ui/hourglass.webp';img.alt='';name.textContent=e.name;duration.textContent=e.turns==null?'∞':e.turns+' х.';row.append(img,name,duration);box.append(row);
        }
        $('scene-effects-note').hidden=live;
    }
    function svg(tag, attrs, parent) {
        const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [k,v] of Object.entries(attrs)) e.setAttribute(k, v);
        if (parent) parent.append(e); return e;
    }
    function drawArt(fallback=false) {
        const {grid, scene} = state, w = grid.w*S, h = grid.h*S;
        ui.art.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        ui.map.classList.toggle('painted-scene',!!scene.art&&!fallback);
        if(scene.art&&!fallback){
            ui.art.replaceChildren();
            const background=svg('image',{href:scene.art,width:w,height:h,'data-scene-art':'true'},ui.art);
            background.addEventListener('load',()=>background.setAttribute('data-art-loaded','true'),{once:true});
            background.addEventListener('error',()=>{if(state.scene.id===scene.id&&background.isConnected)drawArt(true);},{once:true});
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
        svg('rect',{width:w,height:h,fill:'url(#'+(scene.surface==='wood'?'wood':scene.surface==='dirt'?'dirt':scene.surface==='snow'?'snow':'cobble')+')'},ui.art);
        for (let y=0;y<grid.h;y++) for(let x=0;x<grid.w;x++) {
            const type = D.types[scene.rows[y][x]], a=x*S,b=y*S;
            if(type==='grass') svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#grass)'},ui.art);
            if(type==='snow')svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#snow)'},ui.art);
            if(type==='ruin'){svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#snow)'},ui.art);svg('path',{d:'M'+(a+5)+' '+(b+38)+'v-30h12v17h12v-8h14v21Z',fill:'url(#wall)',stroke:'#4d5656','stroke-width':3},ui.art);}
            if(type==='dirt')svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#dirt)'},ui.art);
            if(type==='deck')svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#wood)',stroke:'#43382b','stroke-width':1},ui.art);
            if(type==='farm')svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#field)'},ui.art);
            if(type==='cliff')svg('rect',{x:a,y:b,width:S,height:S,fill:'url(#cliff)'},ui.art);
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
            if(type==='water'){svg('rect',{x:a,y:b,width:S,height:S,fill:'#2b4d5a'},ui.art);svg('path',{d:'M'+(a+4)+' '+(b+15)+'q10 -4 20 0t20 0M'+(a+8)+' '+(b+32)+'q8 -3 16 0t16 0',fill:'none',stroke:'#5b838c','stroke-width':1.5,opacity:.55},ui.art);}
        }
        // Кровли — отдельный визуальный слой для зданий, их клетки уже
        // непроходимы. В дальнейшем интерьеры подключаются сценами, не по названию.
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
            const label=svg('text',{x:((p.labelX??p.x)+.5)*S,y:((p.labelY??(p.y-.3))+.5)*S,fill:'#f0dfb6','data-scene-label':'true','font-size':12,'font-weight':600,'text-anchor':'middle',stroke:'#171b18','stroke-width':2.5,'paint-order':'stroke'},ui.art);
            label.textContent=p.name;
            if(scene.art&&['residents','underforge','dungeon','well','forge','talos','heimskr','uthgerd','amren','carlotta','pelagia','ysolda','olava','barracks-west','barracks-east'].includes(p.id))label.setAttribute('data-detail-label','true');
        }
    }
    function drawMini() {
        const {grid, pos} = state;
        ui.minimap.setAttribute('viewBox','0 0 '+grid.w+' '+grid.h);
        ui.minimap.replaceChildren();
        svg('rect',{width:grid.w,height:grid.h,fill:'#454c42'},ui.minimap);
        for(let y=0;y<grid.h;y++) for(let x=0;x<grid.w;x++) if(!G.passable(grid,x,y)) svg('rect',{x,y,width:1,height:1,fill:'#1c2523'},ui.minimap);
        if(pos)svg('circle',{cx:pos.x+.5,cy:pos.y+.5,r:.43,fill:'#f2d18a',stroke:'#0b1413','stroke-width':.12},ui.minimap);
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
    function liveBlock(x,y) {
        return !!state.live && state.occupied.has(G.key(x,y));
    }
    function renderOthers(){
        const layer=$('scene-others');layer.replaceChildren();
        if(!state.live)return;
        for(const t of state.tokens||[]){
            if(t.own)continue;
            const node=document.createElement('div'),mark=document.createElement('i'),name=document.createElement('span');
            node.className='other-token '+(t.kind==='e'?'enemy':t.kind==='s'?'summon':'ally')+(t.dead?' dead':'');
            for(const [k,v] of [['--x',t.x],['--y',t.y],['--size',t.size]])node.style.setProperty(k,v);
            mark.textContent=t.dead?'☠':t.kind==='e'?'✦':t.kind==='s'?'✧':'◆';name.textContent=t.name;node.append(mark,name);layer.append(node);
        }
    }
    function render() {
        const {grid,pos,remaining,turn,scene}=state;
        const limit=state.city?grid.w*grid.h*5:remaining;
        const reachable=pos&&(!state.live||state.canMove&&!pending)?G.reachable(grid,pos,liveBlock,limit):new Set(), here=pos?G.key(pos.x,pos.y):'';
        for(let y=0;y<grid.h;y++) for(let x=0;x<grid.w;x++) {
            const k=G.key(x,y), b=buttons.get(k), pass=G.passable(grid,x,y)&&!liveBlock(x,y), active=k===here, reach=pass&&reachable.has(k)&&!active;
            b.classList.toggle('blocked',!pass); b.classList.toggle('reachable',reach); b.classList.toggle('current',active);
            b.setAttribute('aria-label',describe(x,y)+(active?' · персонаж':!pass?' · препятствие/фигура':reach?' · доступно':' · вне запаса движения'));
            if(active) b.setAttribute('aria-current','location'); else b.removeAttribute('aria-current');
        }
        ui.token.hidden=!pos;
        if(pos){ui.token.style.setProperty('--x',pos.x);ui.token.style.setProperty('--y',pos.y);ui.token.style.setProperty('--facing',facing+'deg');}
        $('scene-turn-label').textContent=state.city?'Вне боя ·':'Движение · ход';
        $('scene-turn').textContent=state.city?'свободно':String(turn);
        $('scene-remaining').textContent=state.city?scene.speedFt+' фт/ход в бою':remaining+' / '+scene.speedFt+' фт';
        $('scene-progress').hidden=!!state.city;$('scene-progress').max=Math.max(1,scene.speedFt);$('scene-progress').value=remaining;
        renderCityActions();
        renderOthers();drawMini();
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
    function renderCityActions(){
        const box=$('scene-city-actions');box.hidden=!state.city;box.replaceChildren();if(!state.city)return;
        const make=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=!!pending;b.addEventListener('click',fn);box.append(b);return b;};
        if(state.live&&!state.pos&&state.canEnter){make('Войти в город',()=>cityCommand('enter')).id='scene-city-enter';return;}
        const links=state.live?state.portals||[]:state.pos?(state.scene.portals||[]).filter(p=>G.feet(state.pos,p)<=5&&G.losFigures(state.grid,state.pos,p)):[];
        for(const p of links){const b=make(p.label,()=>cityCommand('portal',{portalId:p.id}));b.dataset.portal=p.id;}
        if(!links.length)box.textContent=state.pos?'Подойди к входу на 5 футов, чтобы перейти.':state.reason||'Ожидаем размещение.';
    }
    function move(x,y) {
        const {grid,pos,remaining}=state, to={x,y};
        if(state.city){
            if(!pos||state.live&&(!state.canMove||pending)){ui.message.textContent=state.reason||'Сейчас движение закрыто.';return;}
            if(x===pos.x&&y===pos.y)return;
            const cost=G.pathFeet(grid,pos,to,liveBlock,grid.w*grid.h*5);
            if(cost==null||cost<=0){ui.message.textContent='Нет прохода к клетке.';return;}
            if(state.live){cityCommand('move',{x,y,expectedCost:cost});return;}
            state.pos=to;facing=Math.atan2(x-pos.x,-(y-pos.y))*180/Math.PI;ui.message.textContent='Пройдено '+cost+' фт. Общие часы не изменились.';render();return;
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
        render();
    }
    function applySize(size) {
        cellSize=Math.round(Math.max(1,Math.min(96,size)));
        ui.map.style.setProperty('--cell',cellSize+'px');
        const textSize=Math.max(11,Math.min(24,Math.round(12*S/cellSize)));
        ui.art.querySelectorAll('[data-scene-label]').forEach(label=>label.setAttribute('font-size',textSize));
        ui.map.classList.toggle('scene-overview',cellSize<18);
    }
    function center() {
        const {x,y}=state.pos||{x:Math.floor(state.grid.w/2),y:Math.floor(state.grid.h/2)};
        ui.viewport.scrollLeft=ui.map.offsetLeft+(x+.5)*cellSize-ui.viewport.clientWidth/2;
        ui.viewport.scrollTop=ui.map.offsetTop+(y+.5)*cellSize-ui.viewport.clientHeight/2;
    }
    function revealHero() {
        if(!state.pos)return;
        const x=ui.map.offsetLeft+state.pos.x*cellSize,y=ui.map.offsetTop+state.pos.y*cellSize;
        const v=ui.viewport;
        if(x<v.scrollLeft||y<v.scrollTop||x+cellSize>v.scrollLeft+v.clientWidth||y+cellSize>v.scrollTop+v.clientHeight)center();
    }
    function zoom(delta) { applySize(cellSize+delta); center(); }
    function fit() {
        const {grid}=state;
        applySize(Math.floor(Math.min(ui.viewport.clientWidth/grid.w,ui.viewport.clientHeight/grid.h)));
        ui.viewport.scrollLeft=0; ui.viewport.scrollTop=0;
    }
    function loadScene(id,entryOverride) {
        const scene=D.scenes.find(s=>s.id===id); if(!scene)return;
        const {grid,entry}=D.makeGrid(scene);
        state={scene,grid,pos:entryOverride||entry,remaining:scene.speedFt,turn:1,live:false,city:!!scene.cityId};
        pending=null;liveShape='';document.body.classList.remove('live-scene');document.body.classList.toggle('city-scene',state.city);renderProfile(D.hero,false);
        $('scene-mode').textContent='ТЕСТОВЫЙ РЕЖИМ';$('scene-next').disabled=state.city;$('scene-next').textContent=state.city?'Свободная прогулка':'Следующий тестовый ход';$('scene-footer').textContent='Движение и экипировка здесь демонстрационные. Лист персонажа, общие часы и игровая сессия не изменяются.';
        facing=0; focusKey=G.key(state.pos.x,state.pos.y);
        $('scene-title').textContent=scene.name; $('scene-subtitle').textContent=scene.subtitle;
        ui.map.style.setProperty('--cols',grid.w); ui.map.style.setProperty('--rows',grid.h);
        drawArt(); buildCells(); buttons.get(focusKey).tabIndex=0; render();
        applySize(innerWidth<761?44:48); center();
        ui.message.textContent='Выбери подсвеченную клетку.';
    }
    function liveScene(view) {
        const template=D.scenes.find(s=>s.id===view.templateId),g=view.grid;
        if(template){
            const original=D.makeGrid(template).grid;
            const keys=new Set([...Object.keys(g.cells||{}),...Object.keys(original.cells||{})]);
            if(original.w===g.w&&original.h===g.h&&[...keys].every(k=>g.cells[k]===original.cells[k]))return {...template,speedFt:view.speed};
        }
        const chars={wall:'#',rock:'R',tree:'T',water:'W',bush:'g'};
        return {id:'session-grid',name:'Боевая сетка',subtitle:'Общая сцена мастера',surface:'stone',speedFt:view.speed,
            rows:Array.from({length:g.h},(_,y)=>Array.from({length:g.w},(_,x)=>chars[g.cells[G.key(x,y)]]||'.').join('')),points:[]};
    }
    function applyLive(view) {
        const shape=JSON.stringify([view.id,view.templateId,view.sceneId,view.grid]), rebuild=!state?.live||shape!==liveShape;
        const prev=state?.pos;
        if(prev&&view.pos&&(prev.x!==view.pos.x||prev.y!==view.pos.y))facing=Math.atan2(view.pos.x-prev.x,-(view.pos.y-prev.y))*180/Math.PI;
        if(pending&&(view.id!==pending.controlId||view.sessionKey!==pending.sessionKey||view.rev!==pending.rev||(view.mode==='city'?view.positionRev!==pending.positionRev:view.tick!==pending.tick||!view.canMove||view.pos?.x!==pending.fromX||view.pos?.y!==pending.fromY||view.used!==pending.used))){
            pending=null;ui.message.textContent='Положение подтверждено.';
        }
        const scene=liveScene(view);
        state={scene,grid:view.grid,pos:view.pos,remaining:view.mode==='city'?view.speed:view.left,turn:view.turn,live:true,city:view.mode==='city',cityId:view.cityId,positionRev:view.positionRev,portals:view.portals,canEnter:view.canEnter,tokens:view.tokens,canMove:view.canMove,reason:view.reason,sessionKey:view.sessionKey,controlId:view.id,rev:view.rev,tick:view.tick,used:view.used,occupied:new Set(view.tokens.filter(t=>!t.own&&!t.dead).flatMap(t=>G.footprint(t).map(p=>G.key(p.x,p.y))))};
        liveShape=shape;document.body.classList.add('live-scene');document.body.classList.toggle('city-scene',state.city);
        $('scene-mode').textContent='ИГРОВАЯ СЕССИЯ';$('scene-next').disabled=true;$('scene-next').textContent=state.city?'Время у мастера':'Ход ведёт мастер';$('scene-footer').textContent=state.city?'Городская сцена. Переходы не меняют общие часы; NPC и услуги пока не подключены.':'Общая боевая сетка. Демонстрационные кнопки действий пока не подключены.';
        $('scene-title').textContent=scene.name;$('scene-subtitle').textContent=state.city?'Свободное перемещение · '+view.hero.name:view.canMove?'Твой ход · '+view.hero.name:view.activeName?'Ход: '+view.activeName:'Мастер не выбрал ход';
        if(rebuild){
            ui.map.style.setProperty('--cols',view.grid.w);ui.map.style.setProperty('--rows',view.grid.h);
            drawArt();buildCells();focusKey=view.pos?G.key(view.pos.x,view.pos.y):G.key(0,0);
            buttons.get(focusKey)?.setAttribute('tabindex','0');applySize(cellSize);center();
        }
        renderProfile(view.hero,true);
        if(!view.canMove&&!pending)ui.message.textContent=view.reason||'Движение закрыто.';
        else if(rebuild)ui.message.textContent='Выбери доступную клетку.';
        render();
        if(!prev||(view.pos&&(prev.x!==view.pos.x||prev.y!==view.pos.y)))revealHero();
    }
    function acceptLive(view) {
        liveView=view;
        const select=$('scene-select');let option=select.querySelector('option[value="live"]');
        if(view){
            const first=!option;
            if(!option){option=new Option('Игровая сессия','live');select.append(option);}
            if(first&&!liveChosen){liveChosen=true;select.value='live';}
            if(select.value==='live')applyLive(view);
        }else if(option){
            const wasLive=select.value==='live';option.remove();liveChosen=false;
            if(wasLive){select.value=D.scenes[0].id;loadScene(select.value);ui.message.textContent='Мастер закрыл общую сцену; открыта демонстрация.';}
        }
    }
    window.addEventListener('message',e=>{
        if(e.source!==parent||e.origin!==new URL(location.href).origin)return;
        if(e.data?.type==='mare-scene-state'){acceptLive(e.data.view||null);return;}
        if(e.data?.type!=='mare-scene-result'||!state?.live||pending?.id!==e.data.requestId)return;
        if(!e.data.ok){pending=null;ui.message.textContent=e.data.error||'Движение отклонено.';render();}
        else ui.message.textContent='Движение подтверждено. Ждём обновления поля…';
    });
    function togglePanel(show) {
        const panel=$('scene-character'), btn=$('scene-character-btn');
        panel.hidden=!show; btn.setAttribute('aria-expanded',String(show));
        if(show) $('scene-panel-close').focus({preventScroll:true});
        else btn.focus({preventScroll:true});
    }
    D.scenes.filter(s=>!s.interior).forEach(s=>{const o=document.createElement('option');o.value=s.id;o.textContent=s.id==='demo-whiterun'?'Вайтран (учебный)':s.name;$('scene-select').append(o);});
    $('scene-select').addEventListener('change',e=>{pending=null;if(e.target.value==='live'&&liveView)applyLive(liveView);else loadScene(e.target.value);});
    $('scene-next').addEventListener('click',()=>{if(state.live||state.city)return;state.turn++;state.remaining=state.scene.speedFt;ui.message.textContent='Начался новый тестовый ход.';render();});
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
    window.addEventListener('resize',()=>{if(state)center();});
    loadScene(D.scenes[0].id);
    if(parent!==window)parent.postMessage({type:'mare-scene-ready'},'*');
})();
