// Боевая сетка мастера: расстановка игроков, их существ и врагов, окружение, руны, длительные зоны, скорость.
// Данные — session.grid (см. grid-core.js). Пишет только мастер; игроки читают (дальность атак) и шлют
// заявки (pendingRunes / pendingZones), которые мастер ставит на поле.
(function () {
    const G = () => window.GridCore;
    const B = () => window.GmBridge;
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const LS = 'skyrim_gm_grid_view';
    let view = { cs: 26, labels: true }; try { Object.assign(view, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { }
    let grid = null;           // локальная копия session.grid
    let gmCombatFx=null;
    let data = null;           // последний снимок сессии
    let gridBase = null;       // версия сетки, от которой началось редактирование
    let sceneActorSig = '',containerInit=false;
    let tool = 'select';       // select | wall | rock | tree | water | bush | erase | ruler | rune
    let selKey = null;         // выбранная фигура
    let placing = null;        // { type:'token', key } | { type:'pending', id } | { type:'custom' } | { type:'zone', id, start? }
    let painting = false, paintDirty = false, dragFrom = null, rulerFrom = null, hover = null;
    const DEFAULT_ENEMY_SPEED = 30;

    // Руны: тип по названию заклинания
    const RUNES = {
        'Огненная руна': { icon: '🔥', dmgType: 'fire', label: 'огнём' },
        'Морозная руна': { icon: '❄', dmgType: 'frost', label: 'холодом' },
        'Грозовая руна': { icon: '⚡', dmgType: 'shock', label: 'электричеством' },
        'Ядовитая руна': { icon: '☠', dmgType: 'poison', label: 'ядом' },
        'Руна солнца': { icon: '☀', dmgType: 'magic', label: 'светом (только нежить)', undeadOnly: true },
        'Руна гейзера': { icon: '💦', dmgType: '', label: 'подбрасывает', knock: true }
    };
    window.GRID_RUNES = RUNES;
    const ZONE_COLORS = { fire: 'rgba(231,76,60,.28)', frost: 'rgba(52,152,219,.28)', shock: 'rgba(155,89,182,.3)', magic: 'rgba(241,196,15,.22)', poison: 'rgba(46,204,113,.25)', '': 'rgba(200,200,200,.18)' };

    function norm(g) {
        const o = g && typeof g === 'object' ? JSON.parse(JSON.stringify(g)) : {};
        o.w = Math.max(5, Math.min(100, parseInt(o.w) || 50)); o.h = Math.max(5, Math.min(100, parseInt(o.h) || 50));
        o.cells = o.cells || {}; o.tokens = o.tokens || {}; o.runes = o.runes || {}; o.zones = o.zones || {};
        return o;
    }
    const isUndead = e => (e && (e.kind === 'undead' || /скелет|драугр|нежить|привед|зомби|вампир/i.test(e.name || '')));
    // Все фигуры, которые можно поставить: враги, игроки, существа игроков.
    function entitiesOf(d) {
        const out = {}; d = d || {};
        (d.enemies || []).forEach(e => {
            const k = G().tokenKey('e', e.id);
            out[k] = { key: k, kind: 'e', ref: e.id, name: e.name, hp: e.curHp || 0, maxHp: e.maxHp || 0, mp: e.curMp || 0, maxMp: e.maxMp || 0, dmg: B().enemyDmg(e), dead: (e.curHp || 0) <= 0, speed: parseInt(e.speed) || DEFAULT_ENEMY_SPEED, src: e };
        });
        const parts = d.participants || {};
        Object.keys(parts).forEach(uid => {
            const p = parts[uid] || {};
            const k = G().tokenKey('p', uid);
            out[k] = { key: k, kind: 'p', ref: uid, name: p.name || 'Игрок', hp: p.curHp || 0, maxHp: p.maxHp || 0, mp: p.curMp || 0, maxMp: p.maxMp || 0, dmg: p.dmg || 0, dead: !!p.fallen, actor:window.MareSharedActor?.sanitize(p.sceneActorProfile), speed: Number.isFinite(Number(p.speed)) ? Number(p.speed) : 30 };
            (p.summons || []).forEach(s => {
                const ks = G().tokenKey('s', s.id, uid);
                out[ks] = { key: ks, kind: 's', ref: s.id, owner: uid, name: s.name, ownerName: p.name, hp: s.curHp || 0, maxHp: s.maxHp || 0, mp: s.curMp || 0, maxMp: s.maxMp || 0, dmg: s.dmg || 0, dead: (s.curHp || 0) <= 0, speed: parseInt(s.speed) || 30, rangeFt: parseInt(s.rangeFt) || 15 };
            });
            // животные игрока — фигуры того же вида 's' (удар руны/площади по ним хозяин применяет к животному)
            (p.pets || []).forEach(pt => {
                const kp = G().tokenKey('s', pt.id, uid);
                out[kp] = { key: kp, kind: 's', pet: true, ref: pt.id, owner: uid, name: (pt.icon || '🐾') + ' ' + pt.name, ownerName: p.name, hp: pt.hp || 0, maxHp: pt.maxHp || 0, mp: 0, maxMp: 0, dmg: 0, dead: (pt.hp || 0) <= 0, speed: 30 };
            });
        });
        return out;
    }
    const entities = () => entitiesOf(data);
    // занятость с учётом крупных фигур
    function occupiedBy(x, y, exceptKey, gr, ents) {
        gr = gr || grid; ents = ents || entities();
        return Object.keys(gr.tokens).find(k => {
            if (k === exceptKey || !ents[k] || ents[k].dead) return false;
            const t = gr.tokens[k], n = G().size(t);
            return x >= t.x && x < t.x + n && y >= t.y && y < t.y + n;
        }) || null;
    }
    const tokenAt = (x, y, exceptKey) => occupiedBy(x, y, exceptKey);
    function anyTokenAt(x, y) { // включая мёртвых (выбрать труп)
        return Object.keys(grid.tokens).find(k => { const t = grid.tokens[k], n = G().size(t); return x >= t.x && x < t.x + n && y >= t.y && y < t.y + n; }) || null;
    }
    function save(extra) {
        const b = B(); if (!b || !b.code()) return Promise.resolve(false);
        const ents = entities();
        Object.keys(grid.tokens).forEach(k => { if (!ents[k]) delete grid.tokens[k]; });
        const patch = Object.assign({ grid: b.strip(grid) }, extra || {});
        const ref=b.db().collection('sessions').doc(b.code()), base=gridBase;
        // Снимок сетки фиксируется до транзакции: повтор SDK не должен
        // незаметно стереть движение героя из другой вкладки.
        return b.db().runTransaction(async tx=>{
            const doc=await tx.get(ref), d=doc.data()||{};
            if(!extra?.combatLog)delete patch.combatLog;
            if(d.sceneControl?.enabled && window.MareSceneSession.fingerprint(d.grid||null)!==base)
                throw new Error('Игровая сцена изменилась. Повтори действие на свежем поле.');
            if(d.sceneControl?.fog&&patch.grid){const explored=window.MareSceneSession.recordFog(d,patch.grid);if(explored)patch.grid.explored=explored;}
            if(!patch.combatLog&&d.sceneControl?.enabled&&window.MareCombatFX){
                const fresh={...d,grid:patch.grid},events=Object.entries(patch.grid.tokens||{}).filter(([k,t])=>t.kind==='s'&&!d.grid?.tokens?.[k]&&d.participants?.[t.owner]?.summons?.some(s=>s.id===t.ref&&Number(s.curHp)>0)).map(([k,t])=>({from:G().tokenKey('p',t.owner),to:k,kind:'summon'}));
                const visual=window.MareCombatFX.list(fresh,events);
                if(visual.fxList)patch.combatLog=firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:'Мастер',text:'✴ Призванное существо размещено на поле.',...visual});
            }
            tx.update(ref,patch);return true;
        }).then(ok=>{if(gridBase===base)gridBase=window.MareSceneSession.fingerprint(patch.grid);return ok;})
          .catch(e=>{alert('Сетка не сохранилась: '+e.message);grid=norm(data?.grid);gridBase=window.MareSceneSession.fingerprint(data?.grid||null);refresh();return false;});
    }
    const curTick = () => parseInt((data || {}).sessionTickCounter) || 0;
    function movementStamp(en) {
        return en.src?.ownTurn?.active ? { ownTurn: en.src.ownTurn.seq } : { tick: curTick() };
    }
    function movementUsed(token, en) {
        const stamp = movementStamp(en);
        const key = stamp.ownTurn === undefined ? 'tick' : 'ownTurn';
        return token.mv?.[key] === stamp[key] ? (token.mv.ft || 0) : 0;
    }
    function tokenSpeed(token, en) {
        if (en.kind === 'e') return window.StCombat.enemySpeed(en.src, token.speed);
        if(en.kind==='p'){const feet=window.MareSceneSession.playerSpeed(data?.participants?.[en.ref]);return {base:feet,feet};}
        const base = Number.isFinite(token.speed) ? token.speed : en.speed;
        return { base, feet: base };
    }
    function moveLeft(key) {
        const t = grid.tokens[key], en = entities()[key]; if (!t || !en) return 0;
        return Math.max(0, tokenSpeed(t, en).feet - movementUsed(t, en));
    }

    // ---------- зоны (плащи, ауры, круги, стены, камень) ----------
    // Клетки, на которые действует зона в данный момент.
    function zoneCovers(z, t, gr) {
        if (!t) return false;
        if (z.kind === 'wall') return G().footprint(t).some(c => (z.cells || []).some(w => w[0] === c.x && w[1] === c.y));
        const rc = Math.floor((z.radiusFt || 5) / 5);
        const center = z.follow ? gr.tokens[z.follow] : { x: z.x, y: z.y };
        if (!center || typeof center.x !== 'number') return false;
        return G().cells(center, t) <= rc;
    }
    function zoneDrawCells(z) { return window.MareCombatFX.zoneCells(z,grid); }
    // Тик зон (вызывается из gm.js в транзакции «следующего хода»): возвращает новых врагов, сетку, журнал и удары по игрокам.
    // Кто ранил/добил врага руной или зоной — добыча с трупа по умолчанию уходит убийце (как при обычной атаке игрока).
    function markHitBy(e, uid, hurt, died) {
        if (!uid) return; // руну/зону поставил мастер
        if (hurt || died) e.lastHitBy = uid;
        if (died) e.killedBy = uid;
    }
    function zoneTick(d, enemiesIn) {
        const gr = norm(d.grid); const ents = entitiesOf(Object.assign({}, d, { enemies: enemiesIn }));
        const enemies = enemiesIn.map(e => Object.assign({}, e));
        const logs = [], hits = [], fxEvents=[];
        // Святой круг паладина: чужие магические стены, чьи клетки попали в круг, рассеиваются (клетки внутри круга снимаются).
        Object.keys(gr.zones).forEach(hid => {
            const hz = gr.zones[hid]; if (!hz || !hz.holyBan) return;
            const hc = hz.follow ? gr.tokens[hz.follow] : { x: hz.x, y: hz.y }; if (!hc || typeof hc.x !== 'number') return;
            const rc = Math.floor((hz.radiusFt || 5) / 5);
            Object.keys(gr.zones).forEach(wid => {
                const w = gr.zones[wid]; if (!w || w.kind !== 'wall' || w.holyBan || (hz.uid && w.uid === hz.uid)) return;
                const left = (w.cells || []).filter(c => G().cells(hc, { x: c[0], y: c[1] }) > rc);
                if (left.length === (w.cells || []).length) return;
                if (left.length) w.cells = left; else delete gr.zones[wid];
                logs.push(`✝ Святой круг рассеивает «${w.spell || 'стену'}»${left.length ? ' (часть клеток)' : ''}.`);
            });
        });
        Object.keys(gr.zones).forEach(zid => {
            const z = gr.zones[zid]; const names = [];
            const curRH = parseInt(d.sessionRoundCounter) || 0, holyNew = !!z.holyBan && z.holyLastRound !== curRH, holySeen = {};
            Object.keys(gr.tokens).forEach(k => {
                const en = ents[k]; if (!en || en.dead || !zoneCovers(z, gr.tokens[k], gr)) return;
                if (z.follow === k) return; // заклинатель не бьёт сам себя своей аурой
                if (en.kind !== 'e') {
                    if (z.who !== 'all' || !z.dmg) return;
                    hits.push({ uid: en.kind === 'p' ? en.ref : en.owner, summonId: en.kind === 's' ? en.ref : '', dmg: z.dmg, dmgType: z.dmgType || '', from: z.spell });
                    names.push(en.name + ' −' + z.dmg); return;
                }
                const e = enemies.find(x => x.id === en.ref); if (!e || (e.curHp || 0) <= 0) return;
                if (z.who === 'undead' && !isUndead(e)) return;
                if (z.effect === 'flee') {
                    if (z.maxLevel && e.level && e.level > z.maxLevel) return;
                    if ((e.statusEffects || []).some(s => s.name === 'Бегство')) return;
                    e.statusEffects = (e.statusEffects || []).concat([{ id: 'zf' + Date.now() + Math.random().toString(36).slice(2, 5), name: 'Бегство', desc: 'Бежит из «' + z.spell + '»', turns: z.fleeTurns || 2, noAttack: true }]);
                    names.push(e.name + ' бежит'); return;
                }
                if (z.holyBan && e.summoned === true) { // Круг дозорного: призванные враги в круге — 5 святого урона за круг и изгнание через 3 круга подряд
                    z.holy = z.holy || {}; holySeen[e.id] = 1;
                    if (holyNew) {
                        z.holy[e.id] = (z.holy[e.id] || 0) + 1;
                        if (z.holy[e.id] >= 3) { e._banish = true; names.push(e.name + ' изгнан'); }
                        else { const was = e.curHp || 0; e.curHp = Math.max(0, was - 5); if (was > 0 && e.curHp <= 0) { e.diedAtTurn = d.sessionTurnCounter || 0; e.deathSeq = (Number(e.deathSeq) || 0) + 1; } markHitBy(e, z.uid, true, was > 0 && e.curHp <= 0); names.push(e.name + ' −5 святого (' + z.holy[e.id] + '/3)'); }
                    }
                }
                if (z.slow) {
                    e.statusEffects = (e.statusEffects || []).filter(s => s.name !== 'Замедление (' + z.spell + ')').concat([{ id: 'zs' + Date.now() + Math.random().toString(36).slice(2, 5), name: 'Замедление (' + z.spell + ')', desc: '−' + z.slow + ' фт скорости', turns: 1 }]);
                }
                if (z.dmg) {
                    const pv = window.StCombat ? window.StCombat.previewDamage(e, z.dmg, z.noResist ? '' : (z.dmgType || ''), 0) : { finalDmg: z.dmg };
                    if (z.dmg2) { // вторая стихия плаща лича (огонь + холод): считается отдельно — у каждой свои сопротивления и уязвимости
                        const pv2 = window.StCombat ? window.StCombat.previewDamage(e, z.dmg2, z.dmgType2 || '', 0) : { finalDmg: z.dmg2 };
                        pv.finalDmg += pv2.finalDmg;
                    }
                    const was = e.curHp || 0; e.curHp = Math.max(0, was - pv.finalDmg);
                    if (pv.finalDmg > 0 && Array.isArray(e.statusEffects)) e.statusEffects = e.statusEffects.filter(st => !(st && st.breakOnDamage)); // Полиморф и т.п. спадают от урона
                    if (z.mpDmg) e.curMp = Math.max(0, (e.curMp || 0) - z.mpDmg);
                    if (was > 0 && e.curHp <= 0) { e.diedAtTurn = d.sessionTurnCounter || 0; e.deathSeq = (Number(e.deathSeq) || 0) + 1; }
                    markHitBy(e, z.uid, pv.finalDmg > 0, was > 0 && e.curHp <= 0);
                    fxEvents.push({from:'',to:k,kind:window.MareCombatFX.kind(z.dmgType,'area'),amount:was-e.curHp});
                    names.push(e.name + ' −' + pv.finalDmg + (e.curHp <= 0 ? ' ☠' : ''));
                } else if (z.slow) names.push(e.name + ' замедлен');
                if (z.vuln) { // «Аура смерти» высшего лича: уязвимость к магии и стихиям, пока существо в радиусе (обновляется каждый тик)
                    e.statusEffects = (e.statusEffects || []).filter(s => s.name !== 'Аура смерти').concat([{ id: 'zv' + Date.now() + Math.random().toString(36).slice(2, 5), name: 'Аура смерти', desc: 'Уязвимость к магии и стихиям +' + z.vuln + '%', turns: 1, res: { magic: -z.vuln } }]);
                    if (!z.dmg && !z.slow) names.push(e.name + ' уязвим');
                }
                if (z.resistDown) {
                    const st = (e.statusEffects || []).find(s => s.name === 'Гул камня');
                    const add = { fire: -z.resistDown, frost: -z.resistDown, shock: -z.resistDown, physical: -z.resistDown, poison: -z.resistDown, magic: -z.resistDown };
                    if (st) { Object.keys(add).forEach(k2 => { st.res = st.res || {}; st.res[k2] = (st.res[k2] || 0) + add[k2]; }); st.turns = 2; }
                    else e.statusEffects = (e.statusEffects || []).concat([{ id: 'zr' + Date.now() + Math.random().toString(36).slice(2, 5), name: 'Гул камня', desc: 'Сопротивления снижены', turns: 2, res: add }]);
                }
            });
            if (z.holyBan && holyNew) { z.holyLastRound = curRH; Object.keys(z.holy || {}).forEach(id => { if (!holySeen[id]) delete z.holy[id]; }); }
            if (names.length) logs.push(`${z.icon || '✴'} «${z.spell}» (${z.ownerName || 'мастер'}): ${names.join(', ')}.`);
            if (z.unit === 'round' && typeof z.rounds === 'number') {
                // Плащи: длительность в кругах. Счёт ведём по общему счётчику кругов сессии: сколько кругов сменилось с прошлого тика — столько и списываем.
                const curR = parseInt(d.sessionRoundCounter) || 0;
                if (typeof z.lastRound !== 'number') z.lastRound = curR;
                if (curR > z.lastRound) { z.rounds -= curR - z.lastRound; z.lastRound = curR; }
                if (z.rounds <= 0) { delete gr.zones[zid]; logs.push(`${z.icon || '✴'} «${z.spell}» рассеивается.`); }
            } else if (typeof z.turns === 'number') { z.turns -= 1; if (z.turns <= 0) { delete gr.zones[zid]; logs.push(`${z.icon || '✴'} «${z.spell}» рассеивается.`); } }
        });
        return { enemies: enemies.filter(e => !e._banish), grid: gr, logs, hits, fxEvents };
    }

    // ---------- рисование ----------
    const COLORS = { e: '#b03a2e', p: '#2e86c1', s: '#8e44ad' };
    // Портрет врага на фишке: рисованный аватар (art-data.js), грузится один раз, после загрузки перерисовывает сетку.
    const _tokPics = {};
    function loadTokenPic(url) {
        if(!url)return null;
        const v = _tokPics[url]; if (v !== undefined) return v || null;
        _tokPics[url] = null; const im = new Image(); im.onload = () => { _tokPics[url] = im; try { render(); } catch (e) { } }; im.onerror = () => { _tokPics[url] = false; }; im.src = url; return null;
    }
    function tokenPic(en) {
        return en?.kind==='e'?loadTokenPic(window.enemyArtUrl?.(en.name)):null;
    }
    function tokenModel(en){
        return en&&['e','s'].includes(en.kind)?loadTokenPic(window.MareEnemyActor?.sprite(en.name)):null;
    }
    function playerModel(en){
        if(en?.kind!=='p'||!en.actor||!window.MareActorVisual)return null;
        const layers=window.MareActorVisual.layers(window.MareActorVisual.spec(en.actor),{map:true});
        const images=layers.map(layer=>({layer,image:loadTokenPic(layer.href)}));
        return images.every(l=>l.image)?images:null;
    }
    function drawPlayerModel(c,images,cx,cy,extent){
        const scale=extent/64;
        for(const {layer:l,image} of images){
            c.save();
            if(l['data-actor-bound']==='true'){
                c.globalAlpha*=.88;c.shadowColor='#bc94ff';c.shadowBlur=Math.max(2,extent*.10);
            }
            c.drawImage(image,cx-extent/2+l.x*scale,cy-extent/2+l.y*scale,l.width*scale,l.height*scale);
            c.restore();
        }
    }
    const terrainImages=new Map();
    function mapImage(url){let im=terrainImages.get(url);if(!im){im=new Image();terrainImages.set(url,im);im.onload=()=>render();im.src=url;}return im.complete&&im.naturalWidth?im:null;}
    function render() {
        const cv = $('gg-canvas'); if (!cv || !grid) return;
        const cs = view.cs, W = grid.w * cs, H = grid.h * cs;
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        const fx=$('gg-combat-fx');if(fx){fx.style.width=W+'px';fx.style.height=H+'px';}
        const c = cv.getContext('2d');
        c.fillStyle = '#1b1712'; c.fillRect(0, 0, W, H);
        const template=window.MareDungeonMaps.forGrid(data?.sceneControl?.templateId||grid.templateId||'',grid),M=window.MareMapMaterials,P=window.MareMapProps;
        let art=null,original=template?window.MareSceneData.makeGrid(template).grid:null;const detail=M.detailCompatible(template,grid)?mapImage(M.artUrl(template.detailArt)):null;
        if(template?.art)art=mapImage(M.artUrl(template.art));
        const patterns=new Map();
        function materialPattern(key){if(patterns.has(key))return patterns.get(key);const im=mapImage(M.url(key));if(!im)return null;const p=c.createPattern(im,'repeat'),[cols,rows]=M.period(key);if(p?.setTransform)p.setTransform(new DOMMatrix().scale(cols*cs/im.naturalWidth,rows*cs/im.naturalHeight));if(p)patterns.set(key,p);return p;}
        function fill(key,x,y,w,h){const p=materialPattern(key);if(p){c.fillStyle=p;c.fillRect(x,y,w,h);}}
        function drawObject(type,x,y,w,h,stretch=false){const im=mapImage(P.url(type));if(!im)return false;const ratio=Math.min((w-2)/im.naturalWidth,(h-2)/im.naturalHeight),dw=stretch?w:im.naturalWidth*ratio,dh=stretch?h:im.naturalHeight*ratio;c.drawImage(im,x+(w-dw)/2,y+(h-dh)/2,dw,dh);return true;}
        if(art||detail)c.drawImage(art||detail,0,0,W,H);
        else if(template?.dungeon){fill(M.floorMaterial(template.theme,template.surface),0,0,W,H);
          for(let y=0;y<grid.h;y++)for(let x=0;x<grid.w;x++){const ch=template.rows[y]?.[x];if(['g','d','n','k','s'].includes(ch)&&!grid.cells[G().key(x,y)])fill(M.floorForChar(template.theme,template.surface,ch),x*cs,y*cs,cs,cs);}
        }
        const props=template&&!art?P.project(template,grid):[],byCell=new Map();
        for(const p of props)for(const v of p.cells)byCell.set(G().key(v.x,v.y),p);
        Object.keys(grid.cells).forEach(k=>{
          const type=grid.cells[k],t=G().TERRAIN[type];if(!t)return;const [x,y]=k.split('_').map(Number);
          if(detail||art&&original.cells[k]===type||type==='container')return;
          if(template?.dungeon&&(template.rows[y]?.[x]==='c'&&type==='rock'||type==='water'))return;
          const p=byCell.get(k);if(p&&!p.overlay&&!p.decor)return;
          c.fillStyle=t.color;c.fillRect(x*cs,y*cs,cs,cs);
          if(template?.dungeon){
            fill(M.materialForTerrain[type]||'stone',x*cs,y*cs,cs,cs);
            if(type==='wall'){c.strokeStyle='rgba(10,16,19,.78)';c.lineWidth=Math.max(1,cs*.07);
              for(const [dx,dy,x1,y1,x2,y2] of [[0,-1,x,y,x+1,y],[-1,0,x,y,x,y+1],[0,1,x,y+1,x+1,y+1],[1,0,x+1,y,x+1,y+1]])if(grid.cells[G().key(x+dx,y+dy)]!=='wall'){c.beginPath();c.moveTo(x1*cs,y1*cs);c.lineTo(x2*cs,y2*cs);c.stroke();}
              return;
            }
          }
          const visual=P.terrainProp(type,template?.theme);
          if(visual&&drawObject(visual,x*cs,y*cs,cs,cs))return;
          if(cs>=18){c.font=Math.floor(cs*.6)+'px serif';c.textAlign='center';c.textBaseline='middle';c.fillText(t.icon,x*cs+cs/2,y*cs+cs/2+1);}
        });
        if(template?.dungeon&&!art&&!detail){M.paintCave(c,template,grid,cs,mapImage(M.url('mixed-rock')));M.paintWater(c,template,grid,cs,mapImage(M.url('water')));}
        for(const p of props){const scale=p.scale||1,w=p.w*cs*scale,h=p.h*cs*scale;c.save();c.beginPath();for(const v of p.cells)c.rect(v.x*cs,v.y*cs,cs,cs);c.clip();drawObject(p.type,p.x*cs+(p.w*cs-w)/2,p.y*cs+(p.h*cs-h)/2,w,h,p.stretch);c.restore();}
        for(const p of window.MareMapContainers?.visible({...data,grid},null,null)||[]){if(p.ground){const im=mapImage(p.art);if(im){const r=Math.min(cs*.72/im.naturalWidth,cs*.72/im.naturalHeight),w=im.naturalWidth*r,h=im.naturalHeight*r;c.drawImage(im,(p.x+.5)*cs-w/2,(p.y+.5)*cs-h/2,w,h);}}else drawObject(window.MareMapContainers.sprite(p),p.x*cs,p.y*cs,cs,cs);}
        if(art&&original)for(const k of Object.keys(original.cells))if(!grid.cells[k]){const [x,y]=k.split('_').map(Number);c.fillStyle='#777568';c.fillRect(x*cs,y*cs,cs,cs);}
        if(template){
          const L=window.MareMapLighting,period=Number.isInteger(data?.clockMinute)?window.GameClock.period(data.clockMinute):data?.timePeriod||'День',ambient=L.ambient(template,period);
          if(ambient){c.fillStyle='rgba('+ambient.rgb.join(',')+','+ambient.opacity+')';c.fillRect(0,0,W,H);}
          const sources=[...window.MareSceneSession.lights({...data,grid}),...(template.dungeon||ambient&&!template.interior?L.decorative({...template,visualProps:P.project(template,grid)}):[])];
          for(const l of sources){const cells=L.sourceCells(grid,l,null);if(!cells.length)continue;const color=L.palette(l.kind),cx=(l.x+.5)*cs,cy=(l.y+.5)*cs,r=Math.max(cs*.45,(l.radius/5+.35)*cs),grad=c.createRadialGradient(cx,cy,0,cx,cy,r);
            for(const [offset,op] of [[0,color.strength],[.37,color.strength*.64],[.72,color.strength*.22],[1,0]])grad.addColorStop(offset,'rgba('+color.rgb.join(',')+','+op+')');
            if(detail){L.paintFeather(c,cells,cs,cx,cy,r,color);continue;}
            c.save();c.beginPath();for(const rr of L.runs(cells))c.rect(rr.x*cs,rr.y*cs,rr.w*cs,cs);c.clip();c.fillStyle=grad;c.fillRect(cx-r,cy-r,r*2,r*2);c.restore();
          }
        }
        if(template)window.MareMapAtmosphere.paintWeather(c,template,data,W,H);
        for(const lamp of Object.values(grid.lights||{})){
            if(lamp.untilTick!=null&&curTick()>=lamp.untilTick)continue;
            const t=lamp.follow?grid.tokens[lamp.follow]:lamp;if(!t)continue;
            const rad=Math.max(0,Number(lamp.radius)||0)/5;
            c.beginPath();c.arc((t.x+.5)*cs,(t.y+.5)*cs,rad*cs,0,Math.PI*2);c.strokeStyle='#d9b46477';c.lineWidth=2;c.stroke();
            c.fillStyle='#ffcb66';c.beginPath();c.arc((t.x+.5)*cs,(t.y+.5)*cs,Math.max(3,cs*.15),0,Math.PI*2);c.fill();
        }
        // зоны
        Object.keys(grid.zones).forEach(zid => {
            const z = grid.zones[zid];
            c.fillStyle = ZONE_COLORS[z.dmgType || ''] || ZONE_COLORS[''];
            zoneDrawCells(z).forEach(p => c.fillRect(p.x * cs, p.y * cs, cs, cs));
            const first = zoneDrawCells(z)[0];
            if (first && z.kind !== 'aura') { c.font = Math.floor(cs * 0.6) + 'px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(z.icon || '✴', (z.kind === 'wall' ? first.x : z.x) * cs + cs / 2, (z.kind === 'wall' ? first.y : z.y) * cs + cs / 2 + 1); }
        });
        if(detail&&tool==='select')c.restore();
        // подсветка, куда дойдёт выбранная фигура в этом ходу
        if (selKey && grid.tokens[selKey] && !placing && tool === 'select') {
            const t = grid.tokens[selKey], ents = entities();
            const left = moveLeft(selKey);
            const reach = G().reachable(grid, t, (x, y) => !!occupiedBy(x, y, selKey, grid, ents), left);
            c.fillStyle = 'rgba(46,204,113,.13)';
            reach.forEach(k => { const [x, y] = k.split('_').map(Number); c.fillRect(x * cs, y * cs, cs, cs); });
        }
        if(detail&&tool==='select'){c.save();c.beginPath();for(let y=0;y<grid.h;y++)for(let x=0;x<grid.w;x++)if(template.rows[y][x]!=='c')c.rect(x*cs,y*cs,cs,cs);c.clip();}
        for (let i = 0; i <= grid.w; i++) { c.strokeStyle = i % 5 ? 'rgba(255,255,255,.055)' : (template?.dungeon&&tool==='select'?'rgba(200,165,102,.13)':'rgba(200,165,102,.28)'); c.beginPath(); c.moveTo(i * cs + .5, 0); c.lineTo(i * cs + .5, H); c.stroke(); }
        for (let j = 0; j <= grid.h; j++) { c.strokeStyle = j % 5 ? 'rgba(255,255,255,.055)' : (template?.dungeon&&tool==='select'?'rgba(200,165,102,.13)':'rgba(200,165,102,.28)'); c.beginPath(); c.moveTo(0, j * cs + .5); c.lineTo(W, j * cs + .5); c.stroke(); }
        if(template?.dungeon&&view.labels&&cs>=18){c.save();c.font='600 '+Math.max(10,Math.min(14,cs*.48))+'px sans-serif';c.textAlign='center';c.textBaseline='middle';for(const p of template.points||[]){const x=(p.x+.5)*cs,y=(p.y+.5)*cs;c.strokeStyle='#101715';c.lineWidth=3;c.strokeText(p.name,x,y);c.fillStyle='#e2d2ad';c.fillText(p.name,x,y);}c.restore();}
        Object.keys(grid.runes).forEach(id => {
            const r = grid.runes[id]; const R = RUNES[r.spell] || {};
            c.strokeStyle = '#f1c40f'; c.setLineDash([3, 3]); c.strokeRect((r.x - 1) * cs + 1, (r.y - 1) * cs + 1, cs * 3 - 2, cs * 3 - 2); c.setLineDash([]);
            c.font = Math.floor(cs * 0.7) + 'px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(R.icon || '✴', r.x * cs + cs / 2, r.y * cs + cs / 2 + 1);
        });
        for(const t of data?.placedTraps||[]){const loc=window.MareSceneSession?.mapTrapPlacement({...data,grid},t);if(!loc)continue;const x=(loc.x+.5)*cs,y=(loc.y+.5)*cs;c.save();c.fillStyle=loc.revealed?'#c9a34e':'#614a81';c.strokeStyle='#19191b';c.lineWidth=2;c.beginPath();c.arc(x,y,Math.max(4,cs*.28),0,Math.PI*2);c.fill();c.stroke();if(cs>=16){c.font=Math.floor(cs*.42)+'px serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff3cf';c.fillText(loc.revealed?'!':'?',x,y);}c.restore();}
        const ents = entities();
        const from = rulerFrom || (selKey && grid.tokens[selKey]);
        if (from && hover) {
            c.strokeStyle = G().losFigures(grid, from, hover) ? 'rgba(241,196,15,.9)' : 'rgba(231,76,60,.9)';
            const fn = G().size(from);
            c.lineWidth = 2; c.beginPath(); c.moveTo(from.x * cs + fn * cs / 2, from.y * cs + fn * cs / 2); c.lineTo(hover.x * cs + cs / 2, hover.y * cs + cs / 2); c.stroke(); c.lineWidth = 1;
        }
        if (placing && placing.type === 'zone' && placing.start && hover) {
            line(placing.start, hover, placing.maxLen).forEach(p => { c.fillStyle = 'rgba(231,76,60,.35)'; c.fillRect(p.x * cs, p.y * cs, cs, cs); });
        }
        // Residents in the active inhabited dungeon are visual figures, like
        // city NPCs; never add them to the combat token/initiative data.
        for(const n of dungeonResidents()){
            if(!G().passable(grid,n.x,n.y))continue;
            const cx=(n.x+.5)*cs,cy=(n.y+.5)*cs,model=playerModel({kind:'p',actor:window.MareNpcCatalog.visual(n)});
            c.save();c.fillStyle='rgba(190,166,100,.18)';c.strokeStyle='#c9ac71';c.lineWidth=1;c.beginPath();c.arc(cx,cy,cs*.40,0,Math.PI*2);c.fill();c.stroke();
            if(model)drawPlayerModel(c,model,cx,cy,cs*.86);else{c.fillStyle='#dbc995';c.font='bold '+Math.max(9,cs*.35)+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(n.name.charAt(0),cx,cy);}
            if(n.id===$('gg-npc-select')?.value&&npcStatus==='ready'){c.strokeStyle='#ffe0a1';c.strokeRect(n.x*cs+2,n.y*cs+2,cs-4,cs-4);}c.restore();
        }
        Object.keys(grid.tokens).forEach(k => {
            const t = grid.tokens[k], en = ents[k]; if (!en) return;
            const n = G().size(t);
            const cx = t.x * cs + n * cs / 2, cy = t.y * cs + n * cs / 2, r = n * cs * 0.44;
            const model=en.dead?null:tokenModel(en),player=en.dead?null:playerModel(en),illustrated=!!(model||player),pic=en.dead||illustrated?null:tokenPic(en);
            c.globalAlpha = en.dead ? 0.35 : 1;
            c.fillStyle = illustrated?(en.kind==='p'?'rgba(46,134,193,.20)':en.kind==='e'?'rgba(176,58,46,.20)':'rgba(142,68,173,.20)'):(COLORS[en.kind] || '#777');
            c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
            if (pic) { c.save(); c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.clip(); c.drawImage(pic, cx - r, cy - r, r * 2, r * 2); c.restore(); }
            c.strokeStyle = k === selKey ? '#f1c40f' : illustrated?(COLORS[en.kind]||'#777'):'rgba(0,0,0,.6)'; c.lineWidth = k === selKey ? 3 : 1.5; c.stroke(); c.lineWidth = 1;
            if(model){const half=n*cs*.49;c.drawImage(model,cx-half,cy-half,half*2,half*2);}
            if(player)drawPlayerModel(c,player,cx,cy,n*cs*.98);
            c.fillStyle = '#fff'; c.font = 'bold ' + Math.max(9, Math.floor(cs * 0.42 * (n > 1 ? 1.6 : 1))) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
            if (!illustrated&&!pic) c.fillText(en.dead ? '☠' : String(en.name || '?').trim().charAt(0).toUpperCase(), cx, cy + 1);
            c.globalAlpha = 1;
        });
        if(view.labels){
            // Arrange stat plates around the actual figures instead of
            // overlapping several unreadable labels in the same row.
            const keys=Object.keys(grid.tokens).filter(k=>ents[k]&&!ents[k].dead);
            keys.sort((a,b)=>(b===selKey)-(a===selKey)||grid.tokens[a].y-grid.tokens[b].y||grid.tokens[a].x-grid.tokens[b].x||a.localeCompare(b));
            const figures=keys.map(k=>{const t=grid.tokens[k],n=G().size(t),inset=cs*.12;return {x:t.x*cs+inset,y:t.y*cs+inset,w:n*cs-2*inset,h:n*cs-2*inset};});
            const labels=[],overlap=(a,b)=>a.x<b.x+b.w+2&&a.x+a.w+2>b.x&&a.y<b.y+b.h+2&&a.y+a.h+2>b.y;
            c.font='10px sans-serif';c.textAlign='left';c.textBaseline='top';
            for(const k of keys){
                const t=grid.tokens[k],en=ents[k],n=G().size(t),cx=(t.x+n/2)*cs,top=t.y*cs,bottom=(t.y+n)*cs;
                const txt=`❤${en.hp}/${en.maxHp}`+(en.maxMp?` 🔷${en.mp}/${en.maxMp}`:'')+(en.dmg?` ⚔${en.dmg}`:'');
                const w=c.measureText(txt).width+8,h=14,tryAt=(x,y)=>({x:Math.max(1,Math.min(W-w-1,x)),y:Math.max(1,Math.min(H-h-1,y)),w,h});
                const candidates=[];
                for(let row=0;row<5;row++)for(const shift of [0,-cs*.48,cs*.48,-cs,cs]){
                    candidates.push(tryAt(cx-w/2+shift,top-16-row*17),tryAt(cx-w/2+shift,bottom+2+row*17));
                }
                const box=candidates.find(b=>!labels.some(l=>overlap(l,b))&&!figures.some(f=>overlap(f,b)))||
                    (k===selKey?candidates.find(b=>!labels.some(l=>overlap(l,b))):null);
                // When a tile is densely packed, the selected creature and
                // its full stats stay visible; other stats remain in sidebar.
                if(!box)continue;
                labels.push(box);
                const bx=box.x,by=box.y;
                if(Math.abs(bx+w/2-cx)>cs*.23||Math.abs(by+14-top)>20){
                    c.strokeStyle='rgba(10,12,14,.80)';c.lineWidth=1.5;c.beginPath();c.moveTo(cx,by<top?top:bottom);c.lineTo(bx+w/2,by<top?by+14:by);c.stroke();
                }
                c.fillStyle='rgba(0,0,0,.78)';c.fillRect(bx,by,w,h);
                const hpPct=en.maxHp?Math.max(0,Math.min(1,en.hp/en.maxHp)):0;
                c.fillStyle=hpPct>.5?'#2ecc71':hpPct>.25?'#f39c12':'#e74c3c';c.fillRect(bx,by+12,w*hpPct,2);
                c.fillStyle='#f0e6d2';c.fillText(txt,bx+4,by+1);
            }
        }
        if (hover && placing) { c.strokeStyle = '#2ecc71'; c.lineWidth = 2; c.strokeRect(hover.x * cs + 1, hover.y * cs + 1, cs - 2, cs - 2); c.lineWidth = 1; }
    }
    // прямая из клеток (для стен), не длиннее maxLen
    function line(a, b, maxLen) {
        const out = []; let x0 = a.x, y0 = a.y; const dx = Math.abs(b.x - x0), dy = Math.abs(b.y - y0), sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1; let err = dx - dy;
        for (let i = 0; i < 200; i++) {
            out.push({ x: x0, y: y0 });
            if ((x0 === b.x && y0 === b.y) || out.length >= (maxLen || 6)) break;
            const e2 = 2 * err; if (e2 > -dy) { err -= dy; x0 += sx; } if (e2 < dx) { err += dx; y0 += sy; }
        }
        return out;
    }

    // ---------- боковая панель ----------
    function renderSide() {
        const box = $('gg-side'); if (!box || !grid) return;
        const ents = entities();
        const off = Object.values(ents).filter(en => !en.dead && !grid.tokens[en.key]);
        const grp = (title, list) => list.length ? `<div class="gg-sub">${title}</div>` + list.map(en => `<button type="button" class="gg-pick${placing && placing.key === en.key ? ' on' : ''}" onclick="GmGrid.pickToPlace('${en.key}')">${en.kind === 'e' ? '👹' : en.kind === 'p' ? '🧑' : '🐾'} ${esc(en.name)}${en.ownerName ? ' <span style="opacity:.6">(' + esc(en.ownerName) + ')</span>' : ''}</button>`).join('') : '';
        let html = '<div class="gg-sub">Не на поле — нажми и затем клетку</div>';
        html += grp('Игроки', off.filter(e => e.kind === 'p')) + grp('Существа игроков', off.filter(e => e.kind === 's')) + grp('Враги', off.filter(e => e.kind === 'e'));
        if (!off.length) html += '<p class="gg-note">Все на поле.</p>';
        if (off.length) html += '<button type="button" onclick="GmGrid.autoPlace()" style="width:100%; margin-top:4px;">⚡ Расставить всех автоматически</button>';
        const pend = (data && Array.isArray(data.pendingRunes)) ? data.pendingRunes : [];
        html += '<div class="gg-sub" style="margin-top:8px;">✴ Руны к установке</div>';
        html += pend.length ? pend.map(r => `<button type="button" class="gg-pick${placing && placing.id === r.id ? ' on' : ''}" onclick="GmGrid.pickRune('${esc(r.id)}')">${(RUNES[r.spell] || {}).icon || '✴'} ${esc(r.spell)} — ${esc(r.ownerName || '')}${r.dmg ? ' · ' + r.dmg : ''} <span style="opacity:.6">(до ${r.maxFt || 25} фт)</span></button>`).join('') : '<p class="gg-note">Нет. Когда игрок кастует руну, она появится здесь.</p>';
        const pz = ((data && data.pendingZones) || []).filter(z => z.place === 'gm');
        if (pz.length) html += '<div class="gg-sub" style="margin-top:8px;">🔥 Стены/камни к установке</div>' + pz.map(z => `<button type="button" class="gg-pick${placing && placing.id === z.id ? ' on' : ''}" onclick="GmGrid.pickZone('${esc(z.id)}')">${z.icon || '✴'} ${esc(z.spell)} — ${esc(z.ownerName || '')} <span style="opacity:.6">(${z.kind === 'wall' ? 'клик: начало и конец, до ' + (z.maxLen || 6) * 5 + ' фт' : 'клик: центр'})</span></button>`).join('');
        const waiting = ((data && data.pendingZones) || []).filter(z => z.place !== 'gm');
        if (waiting.length) html += '<p class="gg-note">⏳ Ждут, пока заклинатель встанет на поле: ' + waiting.map(z => esc(z.spell) + ' (' + esc(z.ownerName || '') + ')').join(', ') + '</p>';
        if (selKey && ents[selKey]) {
            const en = ents[selKey], t = grid.tokens[selKey];
            html += `<div class="gg-card"><strong>${esc(en.name)}</strong>${t ? ` · клетка ${t.x + 1}:${t.y + 1}` : ''}<br>❤ ${en.hp}/${en.maxHp}${en.maxMp ? ' · 🔷 ' + en.mp + '/' + en.maxMp : ''}${en.dmg ? ' · ⚔ ' + en.dmg : ''}`;
            if (t) {
                const speed = tokenSpeed(t, en);
                html += `<br>🏃 Скорость ${speed.feet} фт${speed.flags?.immobile ? ' (обездвижен статусом)' : speed.feet < speed.base ? ` (базовая ${speed.base} фт)` : ''} · в этом ходу осталось <strong>${moveLeft(selKey)}</strong> фт`;
                if(en.kind!=='p')html += `<br><span class="gg-note">Базовая скорость: </span><input type="number" min="0" max="200" value="${speed.base}" style="width:60px; margin:2px 0;" onchange="GmGrid.setSpeed('${selKey}', this.value)">`;
                if (en.kind === 'e') html += `<br><span class="gg-note">Размер: </span>${[1, 2, 3, 4].map(n => `<button type="button" style="width:auto; margin:1px; padding:1px 7px;${G().size(t) === n ? ' outline:2px solid #f1c40f;' : ''}" onclick="GmGrid.setSize('${selKey}', ${n})">${n}×${n}</button>`).join('')}`;
            }
            if (en.kind !== 'e' && !en.dead) html += `<br><button type="button" style="width:100%; margin-top:4px;" onclick="GmGrid.targetForEnemy('${selKey}')">🎯 Цель для атаки противника</button>`;
            html += `<br><span class="gg-note">Клик по клетке — переместить (зелёным — куда дойдёт в этом ходу). Наведи — расстояние.</span><br><button type="button" class="btn-danger" style="width:100%; margin-top:4px;" onclick="GmGrid.removeToken('${selKey}')">Убрать с поля</button></div>`;
        }
        const runes = Object.keys(grid.runes);
        if (runes.length) html += '<div class="gg-sub" style="margin-top:8px;">Руны на поле</div>' + runes.map(id => { const r = grid.runes[id]; return `<div class="gg-note">${(RUNES[r.spell] || {}).icon || '✴'} ${esc(r.spell)} (${esc(r.ownerName || 'мастер')}) · ${r.x + 1}:${r.y + 1} <a href="#" onclick="GmGrid.removeRune('${esc(id)}'); return false;">убрать</a></div>`; }).join('');
        const zones = Object.keys(grid.zones);
        if (zones.length) html += '<div class="gg-sub" style="margin-top:8px;">Зоны на поле</div>' + zones.map(id => { const z = grid.zones[id]; return `<div class="gg-note">${z.icon || '✴'} ${esc(z.spell)} (${esc(z.ownerName || 'мастер')})${z.dmg ? ' · ' + z.dmg + '/ход' : ''}${typeof z.turns === 'number' ? ' · ещё ' + z.turns + ' х.' : ' · пока держит'} <a href="#" onclick="GmGrid.removeZone('${esc(id)}'); return false;">убрать</a></div>`; }).join('');
        box.innerHTML = html;
        const tb = $('gg-tools'); if (tb) tb.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
        const st = $('gg-status'); if (st) st.textContent = `Сетка ${grid.w}×${grid.h} клеток (${grid.w * 5}×${grid.h * 5} фт) · клетка = 5 фт` + (placing ? (placing.type === 'zone' && placing.start ? ' · выбери конец стены' : ' · выбери клетку для установки') : '');
    }
    function refresh() { render(); renderSide(); }

    // ---------- действия ----------
    function canStand(x, y, key, size) {
        const n = size || 1;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (!G().passable(grid, x + i, y + j) || tokenAt(x + i, y + j, key)) return false; }
        return true;
    }
    function setToken(key, x, y) {
        const en = entities()[key]; if (!en) return false;
        const prev = grid.tokens[key];
        const size = prev ? G().size(prev) : (en.kind === 'e' ? G().defaultSize(en.name) : 1);
        if (!canStand(x, y, key, size)) { alert('Сюда нельзя: клетка занята или непроходима' + (size > 1 ? ' (фигура ' + size + '×' + size + ')' : '') + '.'); return false; }
        if (prev) {
            // ограничение скоростью: путь в обход стен и чужих фигур
            const ents = entities();
            const need = G().pathFeet(grid, prev, { x, y }, (xx, yy) => !!occupiedBy(xx, yy, key, grid, ents), null);
            const left = moveLeft(key);
            if (need === null && !confirm('Пути нет (стены/фигуры). Всё равно переставить?')) return false;
            if (need !== null && need > left && !confirm(`«${en.name}» не успевает: нужно ${need} фт, а в этом ходу осталось ${left} фт (скорость ${tokenSpeed(prev, en).feet}). Всё равно переместить?`)) return false;
            grid.tokens[key] = Object.assign({}, prev, { x, y, mv: { ...movementStamp(en), ft: movementUsed(prev, en) + (need || 0) } });
        } else {
            // существо при призыве — не дальше 15 фт от хозяина (перки «Призыватель» / «Усиление связи» — дальше, лист игрока присылает rangeFt)
            if (en.kind === 's') {
                const owner = G().tokenOf(grid, 'p', en.owner), maxFt = en.pet ? 15 : (en.rangeFt || 15);
                if (owner && G().feet(owner, { x, y }) > maxFt && !confirm(`Существо призывается не дальше ${maxFt} фт от хозяина, а тут ${G().feet(owner, { x, y })} фт. Всё равно поставить?`)) return false;
            }
            grid.tokens[key] = { kind: en.kind, ref: en.ref, owner: en.owner || '', x, y, size };
        }
        return true;
    }
    function moveOrPlace(key, x, y) {
        if (!setToken(key, x, y)) return;
        const fired = entities()[key].kind === 'e' ? runesTriggeredBy(key) : [];
        if (fired.length) explodeRunes(fired); else save();
        refresh();
    }
    function cellFromEvent(ev) {
        const cv = $('gg-canvas'); const r = cv.getBoundingClientRect();
        const x = Math.floor((ev.clientX - r.left) / view.cs), y = Math.floor((ev.clientY - r.top) / view.cs);
        if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) return null;
        return { x, y };
    }
    function paintCell(p) {
        const k = G().key(p.x, p.y);
        if(grid.cells[k]==='container'||tool==='container'||grid.mapContainers?.positions?.some(q=>q.ground&&q.x===p.x&&q.y===p.y))return;
        if (tool === 'erase') { if (grid.cells[k]) { delete grid.cells[k]; paintDirty = true; } }
        else if (grid.cells[k] !== tool) {
            if (tokenAt(p.x, p.y) && !G().TERRAIN[tool].pass) return;
            grid.cells[k] = tool; paintDirty = true;
        }
        if(!['door','openDoor'].includes(grid.cells[k])&&grid.doorLocks?.doors?.[k])delete grid.doorLocks.doors[k];
        render();
    }
    function onDown(ev) {
        if (!grid) return; const p = cellFromEvent(ev); if (!p) return;
        ev.preventDefault();
        if(npcPickCell&&inhabitedDungeon()){
            if(!G().passable(grid,p.x,p.y)){$('gg-npc-status').textContent='Выбери проходимую клетку.';return;}
            $('gg-npc-x').value=p.x;$('gg-npc-y').value=p.y;npcPickCell=false;$('gg-npc-pick-cell').setAttribute('aria-pressed','false');$('gg-npc-status').textContent='Клетка выбрана. Нажми «Переставить». ';render();return;
        }
        if (G().TERRAIN[tool] || tool === 'erase') { painting = true; paintCell(p); return; }
        if(tool==='light'){
            const duration=Math.max(0,Math.min(200,parseInt($('gg-light-turns')?.value)||0)),radius=Math.max(5,Math.min(200,parseInt($('gg-light-range')?.value)||30));
            const id='light-'+p.x+'-'+p.y;grid.lights=grid.lights||{};
            if(grid.lights[id])delete grid.lights[id];else grid.lights[id]={x:p.x,y:p.y,radius,untilTick:duration?curTick()+duration:null};
            save();refresh();return;
        }
        if (tool === 'ruler') { rulerFrom = rulerFrom ? null : p; render(); return; }
        if (placing) {
            if(placing.type==='container'){const id=placing.id;placing=null;containerAction('move',id,p.x,p.y);refresh();return;}
            if(placing.type==='trap'){const id=placing.id;placing=null;trapMapAction('move',id,p.x,p.y);refresh();return;}
            if (placing.type === 'token') { moveOrPlace(placing.key, p.x, p.y); placing = null; }
            else if (placing.type === 'pending') placePendingRune(placing.id, p);
            else if (placing.type === 'zone') placePendingZone(placing.id, p);
            else placeCustomRune(p);
            refresh(); return;
        }
        if (tool === 'rune') { placeCustomRune(p); return; }
        const k = tokenAt(p.x, p.y) || anyTokenAt(p.x, p.y);
        if (k) { selKey = k; dragFrom = { key: k, x: p.x, y: p.y, ox: p.x - grid.tokens[k].x, oy: p.y - grid.tokens[k].y }; refresh(); return; }
        if (selKey && grid.tokens[selKey]) { moveOrPlace(selKey, p.x, p.y); return; }
        selKey = null; refresh();
    }
    function onMove(ev) {
        if (!grid) return; const p = cellFromEvent(ev);
        const changed=hover?.x!==p?.x||hover?.y!==p?.y;
        hover = p;
        // Pointer coordinates within the same 5-ft square do not change the
        // ruler, placement preview or terrain. Keep the tooltip following
        // the cursor, but repaint only when the hovered square changes.
        if(changed){if (painting && p) paintCell(p); else render();}
        const tip = $('gg-tip');
        if (tip) {
            const from = rulerFrom || (selKey && grid.tokens[selKey]);
            const kk = p && anyTokenAt(p.x, p.y); const en = kk ? entities()[kk] : null;
            let t = '';
            if(p){const n=dungeonResidents().find(n=>n.x===p.x&&n.y===p.y);if(n)t+=`<strong>${esc(n.name)}</strong> · ${esc(n.activity||'Житель')}`;}
            if (en) t += `<strong>${esc(en.name)}</strong>${en.ownerName ? ' (' + esc(en.ownerName) + ')' : ''}<br>❤ ${en.hp}/${en.maxHp}${en.maxMp ? ' · 🔷 ' + en.mp + '/' + en.maxMp : ''}${en.dmg ? ' · ⚔ ' + en.dmg : ''}${en.dead ? ' · ☠' : ''}`;
            if (p && G().cellType(grid, p.x, p.y)) t += (t ? '<br>' : '') + G().TERRAIN[G().cellType(grid, p.x, p.y)].name;
            if (p) Object.keys(grid.zones).forEach(zid => { const z = grid.zones[zid]; if (zoneDrawCells(z).some(c => c.x === p.x && c.y === p.y)) t += (t ? '<br>' : '') + (z.icon || '✴') + ' ' + esc(z.spell); });
            if (from && p && (from.x !== p.x || from.y !== p.y)) t += (t ? '<br>' : '') + `📏 ${G().feet(from, p)} фт${G().losFigures(grid, from, p) ? '' : ' · ⛔ нет видимости'}`;
            if(tip.innerHTML!==t)tip.innerHTML = t; tip.style.display = t ? 'block' : 'none';
            if (t) { const wrap = $('gg-wrap').getBoundingClientRect(); tip.style.left = (ev.clientX - wrap.left + 14) + 'px'; tip.style.top = (ev.clientY - wrap.top + 14) + 'px'; }
        }
    }
    function onUp(ev) {
        if (painting) { painting = false; if (paintDirty) { paintDirty = false; save(); } return; }
        if (dragFrom) {
            const p = cellFromEvent(ev);
            const df = dragFrom; dragFrom = null;
            if (p && (p.x !== df.x || p.y !== df.y)) moveOrPlace(df.key, p.x - df.ox, p.y - df.oy);
        }
    }

    // ---------- руны ----------
    function runesTriggeredBy(key) {
        const t = grid.tokens[key]; if (!t) return [];
        return Object.keys(grid.runes).filter(id => G().cells(grid.runes[id], t) <= 1);
    }
    // Урон рун считается по свежему списку врагов в транзакции: раньше список целиком перезаписывался
    // из локальной копии и мог стереть удар игрока, нанесённый в ту же секунду.
    function breakOnDamageStatuses(e) {
        if (Array.isArray(e.statusEffects) && e.statusEffects.some(st => st && st.breakOnDamage)) e.statusEffects = e.statusEffects.filter(st => !(st && st.breakOnDamage)); // Полиморф и т.п. спадают от урона
    }
    function explodeRunes(ids) {
        const b = B(), ents = entities();
        const runes = ids.map(id => ({ id, r: grid.runes[id] })).filter(x => x.r);
        runes.forEach(x => { delete grid.runes[x.id]; });
        const targets = runes.map(x => ({ r: x.r, toks: G().tokensInRadius(grid, x.r, 5) }));
        Object.keys(grid.tokens).forEach(k => { if (!ents[k]) delete grid.tokens[k]; }); // как в save()
        const ref = b.db().collection('sessions').doc(b.code());
        const base=gridBase, nextGrid=b.strip(grid);
        let logs = [];
        b.db().runTransaction(tx => tx.get(ref).then(doc => {
            const dd = doc.data() || {};
            if(dd.sceneControl?.enabled && window.MareSceneSession.fingerprint(dd.grid||null)!==base) throw new Error('Поле изменилось. Повтори действие.');
            const enemies = (Array.isArray(dd.enemies) ? dd.enemies : []).map(e => Object.assign({}, e));
            logs = []; const playerHits = [], visualLogs=[];
            targets.forEach(({ r, toks }) => {
                const R = RUNES[r.spell] || {};
                const hit = [],fxEvents=[];
                toks.forEach(t => {
                    const en = ents[t.key]; if (!en || en.dead) return;
                    if (en.kind === 'e') {
                        const e = enemies.find(x => x.id === en.ref); if (!e || (e.curHp || 0) <= 0) return;
                        if (R.undeadOnly && !isUndead(e)) return;
                        if (R.knock) { e.statusEffects = (e.statusEffects || []).concat([{ id: 'knock' + Date.now() + Math.random().toString(36).slice(2, 5), name: 'Подброшен', desc: 'Подброшен гейзером — пропускает ход', turns: 1, noAttack: true }]); hit.push(e.name + ' подброшен'); return; }
                        const pv = window.StCombat ? window.StCombat.previewDamage(e, r.dmg || 0, R.dmgType || '', 0) : { finalDmg: r.dmg || 0 };
                        const was = e.curHp || 0; e.curHp = Math.max(0, was - pv.finalDmg);
                        if (pv.finalDmg > 0) breakOnDamageStatuses(e);
                        if (was > 0 && e.curHp <= 0) { e.diedAtTurn = dd.sessionTurnCounter || 0; e.deathSeq = (Number(e.deathSeq) || 0) + 1; }
                        markHitBy(e, r.uid, pv.finalDmg > 0, was > 0 && e.curHp <= 0);
                        fxEvents.push({from:'',to:t.key,kind:window.MareCombatFX.kind(R.dmgType,'area'),amount:was-e.curHp});
                        hit.push(e.name + ' −' + pv.finalDmg + (e.curHp <= 0 ? ' ☠' : ''));
                    } else if (!R.undeadOnly) {
                        playerHits.push({ uid: en.kind === 'p' ? en.ref : en.owner, summonId: en.kind === 's' ? en.ref : '', dmg: R.knock ? 0 : (r.dmg || 0), dmgType: R.dmgType || '', knock: !!R.knock, from: r.spell });
                        hit.push(en.name + (R.knock ? ' подброшен' : ' −' + (r.dmg || 0) + ' (до резистов)'));
                    }
                });
                logs.push(`💥 ${r.spell} (${r.ownerName || 'мастер'}) срабатывает: ${hit.length ? hit.join(', ') : 'никого не задело'}.`);
                visualLogs.push(window.MareCombatFX.list(dd,fxEvents));
            });
            const patch = Object.assign({ grid: nextGrid, enemies: b.strip(enemies) }, hitsPatch(playerHits));
            if (logs.length) patch.combatLog = firebase.firestore.FieldValue.arrayUnion(...logs.map((t, i) => ({ ts: Date.now() + i, author: 'Мастер', text: t, ...visualLogs[i] })));
            tx.update(ref, patch);
        })).then(() => {
            if(gridBase===base)gridBase=window.MareSceneSession.fingerprint(nextGrid);
            if (logs.length) setTimeout(() => alert(logs.join('\n')), 30);
        }).catch(e => alert('Руны не сработали: ' + e.message));
    }
    // удары по игрокам/их существам — в очереди игроков (одним arrayUnion на игрока)
    function hitsPatch(hits) {
        const byUid = {}, patch = {};
        hits.forEach(h => { (byUid[h.uid] = byUid[h.uid] || []).push({ id: 'aoe' + Date.now() + Math.random().toString(36).slice(2, 6), cmd: 'aoeHit', dmg: h.dmg, dmgType: h.dmgType, summonId: h.summonId || '', knock: !!h.knock, from: h.from }); });
        Object.keys(byUid).forEach(uid => { patch['participants.' + uid + '.pendingStatusEffects'] = firebase.firestore.FieldValue.arrayUnion(...byUid[uid]); });
        return patch;
    }
    function placePendingRune(id, p) {
        const pend = (data.pendingRunes || []); const r = pend.find(x => x.id === id); if (!r) { placing = null; return; }
        if (!G().passable(grid, p.x, p.y)) { alert('Руну нельзя поставить в стену/воду.'); return; }
        const caster = G().tokenOf(grid, 'p', r.uid);
        if (caster && G().feet(caster, p) > (r.maxFt || 25) && !confirm(`Это ${G().feet(caster, p)} фт от заклинателя, а руну можно нанести не дальше ${r.maxFt || 25} фт. Всё равно поставить?`)) return;
        grid.runes[id] = { spell: r.spell, dmg: r.dmg || 0, ownerName: r.ownerName || '', uid: r.uid || '', x: p.x, y: p.y };
        placing = null;
        const fired = Object.keys(grid.tokens).some(k => { const en = entities()[k]; return en && en.kind === 'e' && !en.dead && G().cells(grid.tokens[k], p) <= 1; }) ? [id] : [];
        const extra = { pendingRunes: pend.filter(x => x.id !== id) };
        if (fired.length) { save(extra).then(ok => { if(ok){ data.pendingRunes = extra.pendingRunes; explodeRunes(fired); } }); }
        else save(extra);
        refresh();
    }
    function placeCustomRune(p) {
        if (!G().passable(grid, p.x, p.y)) { alert('Руну нельзя поставить в стену/воду.'); return; }
        const spell = ($('gg-rune-type') || {}).value || 'Огненная руна';
        const dmg = Math.max(0, parseInt(($('gg-rune-dmg') || {}).value) || 0);
        const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        grid.runes[id] = { spell, dmg, ownerName: 'мастер', uid: '', x: p.x, y: p.y };
        placing = null; save(); refresh();
    }
    // ---------- зоны: установка ----------
    function zoneFromPending(z) {
        const o = Object.assign({}, z); delete o.place; delete o.id;
        return o;
    }
    function placePendingZone(id, p) {
        const pend = (data.pendingZones || []); const z = pend.find(x => x.id === id); if (!z) { placing = null; return; }
        const caster = G().tokenOf(grid, 'p', z.uid);
        if (z.kind === 'wall') {
            if (!placing.start) { placing.start = p; placing.maxLen = z.maxLen || 6; render(); renderSide(); return; }
            const cellsL = line(placing.start, p, z.maxLen || 6).filter(c => G().passable(grid, c.x, c.y));
            if (!cellsL.length) { alert('Стену некуда поставить.'); placing = null; return; }
            if (caster && cellsL.every(c => G().feet(caster, c) > 60) && !confirm('Стена дальше 60 фт от заклинателя. Всё равно поставить?')) return;
            grid.zones[id] = Object.assign(zoneFromPending(z), { cells: cellsL.map(c => [c.x, c.y]) });
        } else {
            if (caster && G().feet(caster, p) > 60 && !confirm('Это дальше 60 фт от заклинателя. Всё равно поставить?')) return;
            grid.zones[id] = Object.assign(zoneFromPending(z), { x: p.x, y: p.y });
        }
        placing = null;
        save({ pendingZones: pend.filter(x => x.id !== id), combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: 'Мастер', text: `${z.icon || '✴'} «${z.spell}» (${z.ownerName || ''}) установлена на поле.` }) });
        refresh();
    }
    // Ауры/круги вокруг заклинателя ставятся сами, как только он есть на поле; зоны снятых эффектов убираются.
    function autoZones() {
        if (!data || !B() || !B().code()) return;
        let changed = false; const pend = data.pendingZones || []; const rest = [];
        pend.forEach(z => {
            if (z.place === 'gm') { rest.push(z); return; }
            const key = G().tokenKey('p', z.uid); const tok = grid.tokens[key];
            if (!tok) { rest.push(z); return; }
            grid.zones[z.id] = Object.assign(zoneFromPending(z), z.place === 'follow' ? { follow: key } : { x: tok.x, y: tok.y, kind: 'area' });
            changed = true;
        });
        const parts = data.participants || {};
        Object.keys(grid.zones).forEach(zid => {
            const z = grid.zones[zid]; if (!z.uid || !z.effId) return;
            const p = parts[z.uid];
            if (!p) return; // игрок вышел — зону не трогаем (вернётся)
            if (Array.isArray(p.zoneEffs) && p.zoneEffs.indexOf(z.effId) === -1) { delete grid.zones[zid]; changed = true; }
        });
        if (changed) save({ pendingZones: rest });
    }

    // Управление экспериментальной сценой — отдельное метаполе; единственная
    // боевая сетка по-прежнему session.grid. Подключение шаблона разрешено
    // только к пустому полю, чтобы не удалять расставленные фигуры и зоны.
    function fillSceneTemplates(){
        const sel=$('gg-scene-template'),query=String($('gg-scene-search')?.value||'').trim().toLowerCase(),prev=sel.value;
        const rows=[...window.MareSceneData.scenes.map(s=>({id:s.id,name:s.name,hold:s.cityId?'Городские сцены':'Тестовые сцены'})),
          ...window.MareDungeonMaps.list];
        const groups=new Map();
        for(const s of rows){
            const label=s.name+(s.category?' · '+s.category:'');
            if(query&&!(label+' '+s.hold).toLowerCase().includes(query)&&s.id!==prev)continue;
            const key=s.hold||'Карты';if(!groups.has(key))groups.set(key,[]);
            groups.get(key).push(new Option(label,s.id));
        }
        sel.replaceChildren(new Option('Текущее боевое поле',''));
        for(const [name,opts] of groups){const group=document.createElement('optgroup');group.label=name;group.append(...opts);sel.append(group);}
        if([...sel.options].some(o=>o.value===prev))sel.value=prev;
    }
    // The Scene tab is the single entry point for named dungeon maps and a
    // selected party. Existing city or dungeon state is never discarded.
    let dungeonRosterSig='',dungeonLaunchBusy=false;
    function fillDungeonLaunch(){
        const sel=$('gg-dungeon-template');if(!sel)return;
        const previous=sel.value,query=String($('gg-dungeon-search')?.value||'').trim().toLowerCase(),groups=new Map();
        for(const row of window.MareDungeonMaps.list){const label=row.name+' · '+row.category;if(query&&!(label+' '+row.hold).toLowerCase().includes(query)&&row.id!==previous)continue;if(!groups.has(row.hold))groups.set(row.hold,[]);groups.get(row.hold).push(new Option(label,row.id));}
        sel.replaceChildren(new Option('— Выбери подземелье —',''));for(const [hold,opts] of groups){const g=document.createElement('optgroup');g.label=hold;g.append(...opts);sel.append(g);}if([...sel.options].some(o=>o.value===previous))sel.value=previous;
    }
    function dungeonEligible(d,uid){const p=d.participants?.[uid];return window.MareSceneSession.isMember(d,uid)&&!p.fallen&&Number(p.curHp)>0&&!d.roadByUid?.[uid];}
    function renderDungeonLaunch(){
        const box=$('gg-dungeon-roster'),open=$('gg-dungeon-open'),status=$('gg-dungeon-status');if(!box||!open||!status)return;
        const d=data||{},individual=window.MareCitySession.individual(d),ctl=d.sceneControl||{},people=Object.entries(d.participants||{}).filter(([u])=>window.MareSceneSession.isMember(d,u));
        const sig=JSON.stringify([B()?.code(),individual,people.map(([uid,p])=>[uid,p.name,dungeonEligible(d,uid),d.cityAssignments?.[uid]?.cityId])]);
        if(sig!==dungeonRosterSig){const prev=new Map([...box.querySelectorAll('input')].map(e=>[e.value,e.checked]));const sameSession=box.dataset.session===String(B()?.code()||'');box.dataset.session=String(B()?.code()||'');box.replaceChildren();
            for(const [uid,p] of people){const label=document.createElement('label'),ck=document.createElement('input'),eligible=dungeonEligible(d,uid);ck.type='checkbox';ck.value=uid;ck.checked=eligible&&(!individual||sameSession&&prev.get(uid)===true);ck.disabled=!eligible||!individual;ck.onchange=renderDungeonLaunch;label.append(ck,document.createTextNode(' '+(p.name||'Игрок')+(d.roadByUid?.[uid]?' · в пути':!eligible?' · недоступен':'')));box.append(label);}dungeonRosterSig=sig;
        }
        const activeBattle=ctl.enabled&&ctl.mode!=='city',chosen=[...box.querySelectorAll('input:checked')].length;
        open.disabled=dungeonLaunchBusy||!$('gg-dungeon-template')?.value||!chosen||activeBattle;
        $('gg-dungeon-all').disabled=!individual||activeBattle||dungeonLaunchBusy;
        status.textContent=activeBattle?'Боевая сцена уже открыта. Заверши её или вернись в город.':!chosen?'Выбери хотя бы одного доступного героя.':'Выбрано героев: '+chosen+'. Существующее поле не будет очищено.';
    }
    function dungeonLaunchPlan(d,src,uids,sceneId,prepared){
        const C=window.MareCitySession,S=window.MareSceneSession,ctl=d.sceneControl||{},old=norm(d.grid),individual=C.individual(d);
        if(ctl.enabled&&ctl.mode!=='city')throw Error('Сначала завершите текущую боевую сцену.');
        const selected=[...new Set(individual?uids:Object.keys(d.participants||{}).filter(u=>dungeonEligible(d,u)))];
        if(!selected.length||selected.some(u=>!dungeonEligible(d,u)))throw Error('Состав группы изменился. Выберите доступных героев заново.');
        if(d.currentDungeon?.presetId&&src.id!=='dungeon-'+d.currentDungeon.presetId)throw Error('Сначала завершите другой открытый данж. Его добыча сохранена.');
        const occupied=['tokens','cells','runes','zones','lights'].some(k=>Object.keys(old[k]||{}).length)||!!old.mapContainers;
        if(occupied&&old.templateId!==src.id)throw Error('Боевое поле занято другим шаблоном. Сохраните или очистите его вручную.');
        const actual=occupied?window.MareDungeonMaps.forGrid(src.id,old):src;if(!actual)throw Error('Размер сохранённой карты не совпадает. Открой её прежним способом, не сбрасывая данные.');
        const made=window.MareSceneData.makeGrid(actual),next=occupied?old:{...made.grid,runes:{},zones:{},templateId:src.id};
        if(Object.values(next.tokens).some(t=>t.kind==='p'&&!selected.includes(t.ref)||t.kind==='s'&&!selected.includes(t.owner)))throw Error('На сохранённой карте есть другие герои. Сначала уберите их вручную.');
        const spots=[...G().reachable(next,made.entry,null,next.w*next.h*5)].map(k=>{const [x,y]=k.split('_').map(Number);return{x,y};}).sort((a,b)=>G().feet(a,made.entry)-G().feet(b,made.entry)||a.y-b.y||a.x-b.x);
        const busy=new Set(Object.values(next.tokens).flatMap(t=>G().footprint(t).map(p=>G().key(p.x,p.y))));
        for(const u of selected){const k=G().tokenKey('p',u);if(next.tokens[k])continue;const spot=spots.find(p=>G().passable(next,p.x,p.y)&&!busy.has(G().key(p.x,p.y)));if(!spot)throw Error('У входа не хватает свободных клеток.');busy.add(G().key(spot.x,spot.y));next.tokens[k]={kind:'p',ref:u,owner:'',x:spot.x,y:spot.y,size:1};}
        const control={enabled:true,mode:'battle',id:sceneId,templateId:src.id,activeUid:'',rev:0,fog:true,visionFt:15,visionByUid:{},entryRoster:selected};
        if(ctl.enabled&&ctl.mode==='city'){const city=C.validCity(ctl.cityId);if(city)control.returnCity={cityId:city.id,sceneId:city.root,syncPositions:false};}
        const patch={...GameClock.advanceGroupSeconds(d,selected),grid:next,sceneControl:control};
        if(prepared&&!d.currentDungeon){patch.currentDungeon=prepared.dungeon;patch.enemies=[...(d.enemies||[]),...prepared.enemies];}
        const context={...d,...patch};if(context.currentDungeon)patch.grid=window.MareMapContainers.reconcile(context,next,control);
        patch.grid.explored=S.recordFog(context,patch.grid);return patch;
    }
    async function launchDungeon(){
        const b=B(),code=b?.code(),src=window.MareDungeonMaps.get($('gg-dungeon-template')?.value),uids=[...$('gg-dungeon-roster').querySelectorAll('input:checked')].map(x=>x.value),deploy=$('gg-dungeon-deploy').checked;
        if(!code||!src?.dungeon||!uids.length||dungeonLaunchBusy)return;
        if(!confirm('Открыть «'+src.name+'» для '+uids.length+' героев? '+(deploy?'Подключить пресет, если он ещё не развёрнут. ':'')+'Городские позиции сохранятся, текущие часы выбранных героев будут согласованы.'))return;
        dungeonLaunchBusy=true;renderDungeonLaunch();
        try{const id='scene-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),prepared=deploy&&!data?.currentDungeon?await window.gmPrepareDungeonScene(src.id.slice(8)):null;const ref=b.db().collection('sessions').doc(code);await b.db().runTransaction(async tx=>{const doc=await tx.get(ref),d=doc.data();if(b.code()!==code||d?.status!=='active'||d.gmUid!==firebase.auth().currentUser?.uid)throw Error('Только мастер активной сессии может открыть данж.');if(deploy&&!prepared&&!d.currentDungeon)throw Error('Пресет изменился. Повтори открытие.');const patch=dungeonLaunchPlan(d,src,uids,id,prepared);patch.combatLog=firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:'Мастер',text:'🏰 Открыта карта «'+src.name+'».'});tx.update(ref,patch);});gmDeskOpen('gg-scene-controls');}
        catch(e){alert('Не удалось открыть данж: '+e.message);}finally{dungeonLaunchBusy=false;renderDungeonLaunch();}
    }
    async function containerAction(kind,id,x,y){
        const b=B(),code=b?.code();if(!code)return;
        try{await b.db().runTransaction(async tx=>{const ref=b.db().collection('sessions').doc(code),doc=await tx.get(ref),d=doc.data()||{};
            if(d.status!=='active'||d.gmUid!==firebase.auth().currentUser?.uid||b.code()!==code)throw Error('Только мастер управляет контейнерами.');
            if(!window.MareMapContainers.mapActive(d))throw Error('Открой карту текущего данжа.');
            if(kind==='doorTier'||kind==='doorOpen'||kind==='doorClose'){
                const p=window.MareMapContainers.door(d,id);if(!p)throw Error('Дверь не найдена.');
                const patch=window.MareMapContainers.doorChange(d,id,kind==='doorOpen'||kind==='doorTier'&&x===null&&p.opened,{master:true,...(kind==='doorTier'?{tier:x}:{}),unlock:kind==='doorOpen'});tx.update(ref,patch);return;
            }
            if(kind==='lock'||kind==='unlock'){
                const dg=d.currentDungeon,items=(dg.items||[]).slice(),i=items.findIndex(c=>String(c.id)===String(id));
                if(i<0||(dg.lootTaken||[]).map(String).includes(String(id)))throw Error('Контейнер уже обыскан или отсутствует.');
                if(window.MareMapContainers.positions(d).find(p=>p.id===String(id))?.ground)throw Error('У предмета на полу нет замка.');
                let unlocked=(dg.unlocked||[]).map(String).filter(k=>k!==String(id));
                if(kind==='lock'){
                    if(x!==null&&(!Number.isInteger(x)||x<0||x>3))throw Error('Некорректная сложность замка.');
                    items[i]={...items[i],lockTier:x};
                }else if(window.MareMapContainers.lockTier(items[i])!==null)unlocked.push(String(id));
                tx.update(ref,{'currentDungeon.items':items,'currentDungeon.unlocked':unlocked});return;
            }
            const next=kind==='move'?window.MareMapContainers.move(d,id,x,y):kind==='ground'?window.MareMapContainers.setGround(d,id,x):window.MareMapContainers.reconcile(d,d.grid,d.sceneControl,kind==='force');
            if(d.sceneControl?.fog)next.explored=window.MareSceneSession.recordFog(d,next);
            tx.update(ref,{grid:next});
        });}catch(e){if(kind!=='init')alert(e.message);}
    }
    async function trapMapAction(kind,id,x,y){const b=B(),code=b?.code();if(!code)return false;const ref=b.db().collection('sessions').doc(code);try{return await b.db().runTransaction(async tx=>{const d=(await tx.get(ref)).data(),ctl=d?.sceneControl,g=d?.grid;if(!ctl?.enabled||ctl.mode==='city'||!window.MareSceneSession.validGrid(g))throw Error('Сначала открой боевую сцену.');const list=d.placedTraps||[],i=list.findIndex(t=>t.id===id);if(i<0)throw Error('Ловушка больше не существует.');const tr=list[i],old=window.MareSceneSession.mapTrapPlacement(d,tr);if(old?.pending)throw Error('Сначала завершите обезвреживание.');let loc;
        if(kind==='move'){if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=g.w||y>=g.h)throw Error('Клетка вне карты.');loc={sceneId:ctl.id,x,y,revealed:false};}
        else if(kind==='reveal'||kind==='hide'){if(!old)throw Error('Ловушка не размещена.');loc={...old,revealed:kind==='reveal'};}
        else if(kind==='remove'){loc=null;}else throw Error('Неизвестное действие.');const next=list.slice();next[i]={...tr,sceneMap:loc};tx.update(ref,{placedTraps:next});return true;});}catch(e){alert(e.message);return false;}}
    function renderTrapControls(){const box=$('gg-trap-controls');if(!box)return;box.hidden=!data?.sceneControl?.enabled||data.sceneControl.mode==='city';if(box.hidden){box.replaceChildren();delete box.dataset.sig;return;}const traps=data.placedTraps||[],requests=Object.entries(data.trapRequests||{}).filter(([,r])=>r.status==='pending'),sig=JSON.stringify([data.sceneControl.id,traps,requests]);if(box.dataset.sig===sig)return;box.dataset.sig=sig;const prev=box.querySelector('select')?.value;box.replaceChildren();const title=document.createElement('strong');title.textContent='Ловушки на поле';box.append(title);if(traps.length){const select=document.createElement('select');select.id='gg-trap-select';select.setAttribute('aria-label','Ловушка');for(const t of traps){const loc=window.MareSceneSession.mapTrapPlacement(data,t),name=(window.TRAP_TYPES||[]).find(v=>v.id===t.type)?.name||t.type;select.append(new Option(name+(t.label?' · '+t.label:'')+(loc?' ('+(loc.x+1)+':'+(loc.y+1)+')'+(loc.pending?' · обезвреживается':''):' · вне карты'),t.id));}if([...select.options].some(o=>o.value===prev))select.value=prev;box.append(select);const add=(label,id,fn)=>{const a=document.createElement('button');a.type='button';a.id=id;a.textContent=label;a.onclick=fn;box.append(a);return a;};add('Разместить скрытно','gg-trap-place',()=>{placing={type:'trap',id:select.value};tool='select';refresh();});add('Показать игрокам','gg-trap-reveal',()=>trapMapAction('reveal',select.value));add('Скрыть','gg-trap-hide',()=>trapMapAction('hide',select.value));add('Убрать с карты','gg-trap-remove',()=>trapMapAction('remove',select.value));}
        for(const [uid,r] of requests){const line=document.createElement('span');line.textContent=(data.participants?.[uid]?.name||'Игрок')+' просит обезвредить '+((window.TRAP_TYPES||[]).find(t=>t.id===(traps.find(t=>t.id===r.trapId)?.type))?.name||'ловушку');box.append(line);for(const [ok,label] of [[true,'Разрешить бросок'],[false,'Отклонить']]){const b=document.createElement('button');b.type='button';b.dataset.trapRequest=uid;b.dataset.accept=String(ok);b.textContent=label;b.onclick=()=>window.gmResolveMapTrapRequest(uid,r.id,ok);box.append(b);}}
    }
    function renderContainersControl(){
      const box=$('gg-container-controls');if(!box)return;box.hidden=!window.MareMapContainers.mapActive(data||{});box.replaceChildren();if(box.hidden)return;
      const title=document.createElement('strong');title.textContent='Контейнеры данжа';box.append(title);
      const positions=window.MareMapContainers.positions(data),taken=new Set((data.currentDungeon.lootTaken||[]).map(String));
      for(const item of data.currentDungeon.items||[]){const id=String(item.id),p=positions.find(p=>p.id===id),b=document.createElement('button');b.type='button';b.textContent=(item.label||'Контейнер')+' · '+(p?'('+p.x+', '+p.y+')':'не размещён')+(taken.has(id)?' ✓':'');b.onclick=()=>{placing={type:'container',id};tool='select';refresh();};box.append(b);if(!taken.has(id)&&!p?.ground){
          const l=window.MareMapContainers.lock(data,id),select=document.createElement('select');select.dataset.containerLock=id;select.setAttribute('aria-label','Замок: '+(item.label||'Контейнер'));
          select.append(new Option('Без замка','none'),...['Новичок','Ученик','Адепт','Эксперт'].map((name,i)=>new Option(name,String(i))));
          select.value=l?String(l.tier):'none';select.onchange=()=>containerAction('lock',id,select.value==='none'?null:Number(select.value));box.append(select);
          if(l){const open=document.createElement('button');open.type='button';open.dataset.containerUnlock=id;open.textContent=l.locked?'Открыть мастером':'Запереть снова';open.onclick=()=>containerAction(l.locked?'unlock':'lock',id,l.tier);box.append(open);}
      }if(p&&!taken.has(id)&&window.MareMapContainers.groundItem(item)){const toggle=document.createElement('button');toggle.type='button';toggle.textContent=p.ground?'В контейнер':'На пол';toggle.dataset.groundToggle=id;toggle.onclick=()=>containerAction('ground',id,!p.ground);box.append(toggle);}}
      const doors=window.MareMapContainers.doorView(data);
      if(doors.length){const h=document.createElement('strong');h.textContent='Двери данжа';box.append(h);}
      for(const p of doors){const row=document.createElement('span');row.textContent=p.label;const select=document.createElement('select');select.dataset.doorLock=p.id;select.setAttribute('aria-label','Замок: '+p.label);
        select.append(new Option('Без замка','none'),...['Новичок','Ученик','Адепт','Эксперт'].map((name,i)=>new Option(name,String(i))));select.value=p.lockTier===undefined?'none':String(p.lockTier);select.onchange=()=>containerAction('doorTier',p.id,select.value==='none'?null:Number(select.value));
        const b=document.createElement('button');b.type='button';b.dataset.doorToggle=p.id;b.textContent=p.opened?'Закрыть':'Открыть';b.onclick=()=>containerAction(p.opened?'doorClose':'doorOpen',p.id);box.append(row,select,b);}
      const all=document.createElement('button');all.type='button';all.textContent='Расставить неразмещённые';all.onclick=()=>containerAction('force');box.append(all);
    }
    function renderSceneControls() {
        const a=$('gg-scene-actor'),e=$('gg-scene-enable'),dis=$('gg-scene-disable'),info=$('gg-scene-state'),tpl=$('gg-scene-template');
        if(!a||!e||!dis||!info||!tpl)return;
        const control=data?.sceneControl||{},on=!!control.enabled;
        const opts=[new Option('Движение закрыто','')];
        Object.entries(data?.participants||{}).forEach(([uid,p])=>{
            if(!Object.hasOwn(data?.kicked||{},uid)&&!p.fallen&&Number(p.curHp)>0)opts.push(new Option(p.name||'Игрок',uid));
        });
        const actorOpts=opts.filter(o=>!o.value||!window.MareSceneSession.outsideBattle(data,o.value));
        if(window.MareSceneSession.hasSceneSummonTurns(data))for(const [key] of Object.entries(data.grid?.tokens||{})){const actor=window.MareSceneSession.summonActor(data,key);if(actor)actorOpts.push(new Option('Призыв: '+actor.sm.name+' · '+(data.participants?.[actor.t.owner]?.name||'Игрок'),'summon@'+key));}
        const selected=control.activeSummonKey?'summon@'+control.activeSummonKey:control.activeUid||'';
        const sig=JSON.stringify([actorOpts.map(o=>[o.value,o.text]),selected]);
        if(sig!==sceneActorSig){a.replaceChildren(...actorOpts);a.value=selected;sceneActorSig=sig;}
        a.disabled=!on||control.mode==='city';const back=$('gg-return-city');if(back)back.disabled=!on||!control.returnCity;
        e.disabled=on;dis.disabled=!on;tpl.disabled=on;
        const fog=$('gg-fog'),vision=$('gg-vision'),vp=$('gg-vision-player'),apply=$('gg-vision-apply'),reset=$('gg-fog-reset');
        if(fog&&vision&&vp&&apply&&reset){
            const old=vp.value,sig2=JSON.stringify(opts.map(o=>[o.value,o.text]));
            if(vp.dataset.sig!==sig2){vp.replaceChildren(new Option('Все (по умолчанию)',''),...opts.slice(1).map(o=>new Option(o.text,o.value)));if([...vp.options].some(o=>o.value===old))vp.value=old;vp.dataset.sig=sig2;}
            apply.disabled=!on||control.mode==='city';reset.disabled=!on||control.mode==='city'||!control.fog;
            // Do not overwrite unfinished user edits on subscription updates.
            if(on&&fog.dataset.control!==String(control.id)){fog.checked=!!control.fog;vision.value=control.visionFt??15;fog.dataset.control=String(control.id);}
            if(!on)delete fog.dataset.control;
        }
        renderContainersControl();renderTrapControls();
        const name=window.MareSceneSession.activeOrderName(data||{});
        info.textContent=on?(control.mode==='city'?'Открыт город. Боевая сетка сохранена отдельно.':(control.fog?'Туман войны активен. ':'')+(name?'Текущий ход: '+name+'.':'Ход не выбран. Выбери участника в порядке ходов или здесь.')):'Выбери карту или открой текущее поле.';
    }
    async function sceneControlChange(kind,value) {
        const b=B(),code=b?.code();if(!code)return;
        const ref=b.db().collection('sessions').doc(code);
        try {
            await b.db().runTransaction(async tx=>{
                const doc=await tx.get(ref),d=doc.data()||{};
                if(d.status!=='active'||b.code()!==code||d.gmUid!==firebase.auth().currentUser?.uid)throw new Error('Только мастер активной сессии управляет сценой.');
                const control=d.sceneControl||{},patch={};
                if(kind==='enable'){
                    if(control.enabled)return;
                    const src=window.MareDungeonMaps.get(value),g=norm(d.grid);
                    if(value&&!src)throw new Error('Неизвестный шаблон сцены.');
                    let templateId=src?.id||g.templateId||control.templateId||'';
                    if(src){
                        const hasData=['tokens','cells','runes','zones','lights'].some(k=>Object.keys(g[k]||{}).length);
                        const next=window.MareSceneData.makeGrid(src).grid;
                        if(hasData){
                            // Повторное открытие того же шаблона не переставляет
                            // игроков и не сбрасывает редактированное поле.
                            if((g.templateId||control.templateId)!==src.id||g.w!==next.w||g.h!==next.h)throw new Error('Новый шаблон можно открыть только на пустой сетке; используй текущее поле или очисти его вручную.');
                        }else patch.grid={...next,runes:{},zones:{},templateId:src.id};
                    }else if(!window.MareSceneSession.validGrid(d.grid)){patch.grid=g;templateId='';}
                    const fog=!!$('gg-fog')?.checked,visionFt=Math.max(0,Math.min(200,Number($('gg-vision')?.value)||0));
                    patch.sceneControl={enabled:true,mode:'battle',id:'scene-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),templateId,activeUid:'',rev:0,fog,visionFt,visionByUid:{}};
                    if(d.currentDungeon)patch.grid=window.MareMapContainers.reconcile({...d,grid:patch.grid||g,sceneControl:patch.sceneControl},patch.grid||g,patch.sceneControl);
                    if(fog){const next=patch.grid||g;next.explored=window.MareSceneSession.recordFog({...d,sceneControl:patch.sceneControl},next);patch.grid=next;}
                }else if(kind==='vision'){
                    if(!control.enabled||control.mode==='city')return;
                    const uid=value.uid,range=Math.max(0,Math.min(200,Number(value.range)||0));
                    if(uid&&!window.MareSceneSession.isMember(d,uid))throw Error('Герой не участвует в сессии.');
                    const byUid={...(control.visionByUid||{})};if(uid)byUid[uid]=range;
                    patch.sceneControl={...control,fog:!!value.fog,visionFt:uid?control.visionFt:range,visionByUid:byUid,rev:(Number(control.rev)||0)+1};
                    if(patch.sceneControl.fog){const g=norm(d.grid);g.explored=window.MareSceneSession.recordFog({...d,sceneControl:patch.sceneControl},g);patch.grid=g;}
                }else if(kind==='resetFog'){
                    if(!control.enabled||control.mode==='city'||!control.fog)return;
                    const g=norm(d.grid);delete g.explored;g.explored=window.MareSceneSession.recordFog(d,g);
                    patch.grid=g;patch.sceneControl={...control,rev:(Number(control.rev)||0)+1};
                }else if(kind==='returnCity'){
                    const back=control.returnCity,C=window.MareCitySession,M=window.MareCityMaps;
                    if(!control.enabled||!back||!C.individual(d)&&!C.arrived(d,back.cityId))throw Error('Группа не находится в исходном городе.');
                    const s=M.get(back.sceneId),g=M.grid(s.id);
                    if(back.syncPositions){
                        const old=d.cityScenes?.[back.cityId]?.positions||{},positions={...old};
                        for(const [k,t] of Object.entries(d.grid?.tokens||{})){
                            if(t.kind!=='p'||!window.MareSceneSession.isMember(d,t.ref)||C.individual(d)&&C.assigned(d,t.ref)?.cityId!==back.cityId)continue;
                            const p=old[t.ref];
                            if(p?.sceneId!==s.id||!C.validPos(back.cityId,p))continue;
                            if(!G().passable(g,t.x,t.y))throw Error('Фигура на клетке, непроходимой в городе. Перемести её перед возвратом.');
                            positions[t.ref]={...p,x:t.x,y:t.y,rev:p.rev+1};
                        }
                        const cells=new Set();for(const [uid,p] of Object.entries(positions)){
                            if(!window.MareSceneSession.isMember(d,uid)||C.individual(d)&&C.assigned(d,uid)?.cityId!==back.cityId||p.sceneId!==s.id||!C.validPos(back.cityId,p)||d.participants[uid].fallen||Number(d.participants[uid].curHp)<=0)continue;
                            const k=G().key(p.x,p.y);if(cells.has(k))throw Error('Две фигуры занимают одну городскую клетку. Переставь фигуры перед возвратом.');cells.add(k);
                        }
                        patch['cityScenes.'+back.cityId+'.positions']=positions;
                    }
                    patch.sceneControl={enabled:true,mode:'city',cityId:back.cityId,cityVersion:M.version,id:'city-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),rev:0,activeUid:''};
                }else if(kind==='disable'){
                    if(!control.enabled)return;patch.sceneControl={...control,enabled:false,activeUid:'',activeSummonKey:'',activeOrderId:'',activeOrderKind:'',activeOrderRef:'',rev:(Number(control.rev)||0)+1};
                }else if(kind==='actor'||kind==='order'){
                    if(!control.enabled||control.mode==='city')return;
                    const S=window.MareSceneSession;
                    let row=null,actor=null,choice=value||'';
                    if(kind==='order'){
                        row=(d.turnOrder||[]).find(r=>r.id===value);if(!row)throw Error('Запись порядка ходов исчезла.');
                        actor=S.orderActor(d,row);if(!actor?.available)throw Error('Участник недоступен или имя неоднозначно. Добавь его заново из списка.');
                        choice=actor.choice;
                    }else{row=S.orderForChoice(d,choice);actor=row?S.orderActor(d,row):null;}
                    const summon=typeof choice==='string'&&choice.startsWith('summon@')?S.summonActor(d,choice.slice(7)):null;
                    if(typeof choice==='string'&&choice.startsWith('summon@')&&!summon)throw Error('Это призванное существо больше не может двигаться.');
                    const owner=summon?summon.t.owner:choice||'',key=summon?summon.key:'';
                    if(!summon&&owner&&(!S.isMember(d,owner)||S.outsideBattle(d,owner)||d.participants[owner].fallen||Number(d.participants[owner].curHp)<=0))throw Error('Этот герой не участвует в текущей боевой сцене или не может двигаться.');
                    const activeOrderId=row?.id||'',activeOrderKind=actor?.kind||'',activeOrderRef=actor?.ref||'';
                    if(control.activeUid===owner&&(control.activeSummonKey||'')===key&&(control.activeOrderId||'')===activeOrderId&&(control.activeOrderKind||'')===activeOrderKind&&(control.activeOrderRef||'')===activeOrderRef)return;
                    patch.sceneControl={...control,activeUid:owner,activeSummonKey:key,activeOrderId,activeOrderKind,activeOrderRef,rev:(Number(control.rev)||0)+1};
                }
                if(Object.keys(patch).length)tx.update(ref,patch);
            });
        }catch(e){alert('Не удалось изменить сцену: '+e.message);sceneActorSig='';renderSceneControls();}
    }

    let cityUiSig='',cityPositionSig='',cityMapSig='',cityListSig='';
    const cityArtCache=new Map();
    let npcWatch=null,npcWatchCode='',npcOverrides={},npcStatus='unavailable',npcEditSig='',npcPickCell=false,dungeonNpcCache=null;
    function inhabitedDungeon(){const ctl=data?.sceneControl;return ctl?.enabled&&ctl.mode==='battle'&&window.MareDungeonMaps.list.some(d=>d.id===ctl.templateId&&d.citySceneId)&&window.MareNpcCatalog.forScene(ctl.templateId).length?ctl.templateId:null;}
    function dungeonResidents(){const scene=inhabitedDungeon();if(!scene)return [];const uid=GameClock.personalEnabled(data)?data.sceneControl.activeUid:null,minute=uid?GameClock.heroMinute(data,uid):data?.clockMinute;if(dungeonNpcCache?.scene===scene&&dungeonNpcCache.minute===minute&&dungeonNpcCache.overrides===npcOverrides)return dungeonNpcCache.rows;
        const rows=window.MareNpcSchedule.forScene(scene,minute,npcOverrides);dungeonNpcCache={scene,minute,overrides:npcOverrides,rows};return rows;}

    function watchNpcs(active){
        const code=active?B()?.code()||'':'';
        if(code===npcWatchCode)return;
        npcWatch?.();npcWatch=null;npcWatchCode=code;npcOverrides={};npcStatus=code?'loading':'unavailable';npcEditSig='';
        if(code){npcWatch=B().db().collection('sessions').doc(code).collection('npcState').doc('world').onSnapshot(doc=>{
            if(npcWatchCode!==code)return;npcOverrides=window.MareNpcSchedule.read(doc.exists?doc.data():null);npcStatus='ready';npcEditSig='';if(inhabitedDungeon())render();else renderCityOverview(true);renderNpcControls();
        },()=>{if(npcWatchCode===code){npcStatus='unavailable';renderNpcControls();}});}
    }
    function npcRosterForCity(cityId){
        const city=window.MareCityMaps.cities.find(c=>c.id===cityId);if(!city)return [];
        return window.MareNpcCatalog.list.filter(n=>{
            const base=window.MareDungeonMaps.get(n.sceneId||'');
            if(base?.cityId===cityId)return true;
            return (n.locations||[]).some(l=>l.hold===city.hold&&(l.settlement===city.name||cityId==='windhelm'&&['Порт Виндхельма','Пригород Виндхельма'].includes(l.settlement)));
        });
    }
    function renderNpcControls(){
        const select=$('gg-npc-select'),status=$('gg-npc-status');if(!select||!status)return;
        const dungeon=inhabitedDungeon(),tools=$('gg-npc-tools'),host=$(dungeon?'gg-dungeon-npc-host':'gg-city-npc-host'),panel=$('gg-dungeon-npc-panel');if(panel)panel.hidden=!dungeon;if(tools&&host&&tools.parentNode!==host)host.append(tools);if(!dungeon)npcPickCell=false;
        const position=$('gg-dungeon-npc-position');if(position)position.hidden=!dungeon;
        const city=window.MareCitySession.individual(data)?$('gg-city-select')?.value:data?.sceneControl?.cityId,roster=dungeon?window.MareNpcCatalog.list.filter(n=>n.sceneId===dungeon||npcOverrides[n.id]?.position?.sceneId===dungeon):npcRosterForCity(city),previous=select.value,sig=roster.map(n=>n.id).join('|');
        if(select.dataset.roster!==sig){select.dataset.roster=sig;select.replaceChildren(...roster.map(n=>new Option(window.MareNpcCatalog.aliases[n.id]?n.name+' · прежний ID (старые диалоги)':window.MareNpcCatalog.activeGet(n.id).name,n.id)));if(roster.some(n=>n.id===previous))select.value=previous;npcEditSig='';}
        status.textContent=npcStatus==='ready'?'Синхронизация подключена.':npcStatus==='loading'?'Подключаем расписание жителей…':'Синхронизация недоступна: используются исходные часы. Для записи требуется узкое правило NPC.';
        const n=window.MareNpcCatalog.activeGet(select.value),override=npcOverrides[window.MareNpcCatalog.canonicalId(select.value)]||{},editable=!!n&&npcStatus==='ready';
        for(const id of ['gg-npc-save','gg-npc-move','gg-npc-reset'])$(id).disabled=!editable;
        if(!n)return;
        const pocketStatus=$('gg-npc-pocket-status');if(pocketStatus&&pocketStatus.dataset.npc!==n.id){pocketStatus.dataset.npc=n.id;pocketStatus.textContent='';}
        const key=JSON.stringify([n.id,override]);if(key!==npcEditSig){
            npcEditSig=key;const h=override.hours||window.MareNpcSchedule.defaults[n.id],time=v=>Number.isInteger(v)?window.MareNpcSchedule.textTime(v):'';
            if(dungeon){const pos=override.position?.sceneId===dungeon?override.position:n;$('gg-npc-x').value=pos.x??'';$('gg-npc-y').value=pos.y??'';}
            $('gg-npc-from').value=h?.intervals?'':time(h?.from);$('gg-npc-to').value=h?.intervals?'':time(h?.to);$('gg-npc-hidden').checked=typeof override.hidden==='boolean'?override.hidden:n.defaultHidden===true;
        }
        const personal=GameClock.personalEnabled(data)?dungeon?data.sceneControl.activeUid:$('gg-city-player')?.value:null;
        const now=window.MareNpcSchedule.effective(n,personal?GameClock.heroMinute(data,personal):data?.clockMinute,npcOverrides);
        $('gg-npc-summary').textContent=(now.hidden?'Скрыт · ':'')+(window.MareDungeonMaps.get(now.sceneId||'')?.name||'Не размещён')+' · '+now.activity+(now.schedule?' · '+window.MareNpcSchedule.format(now.schedule):'')+(now.schedule?.intervals?' (пустые поля сохраняют исходные интервалы)':'');
    }
    async function saveNpc(action){
        const code=B()?.code(),sel=$('gg-npc-select'),id=window.MareNpcCatalog.canonicalId(sel?.value);if(!code||!id||npcStatus!=='ready')return;
        const status=$('gg-npc-status'),db=B().db(),parent=db.collection('sessions').doc(code),ref=parent.collection('npcState').doc('world');
        for(const button of ['gg-npc-save','gg-npc-move','gg-npc-reset'])$(button).disabled=true;
        try{
            const uid=firebase.auth().currentUser?.uid;if(!uid)throw Error('Нет авторизации мастера.');
            const previous=npcOverrides[id]||{};let requested={...previous};
            if(action==='save'){
                const parse=v=>/^\d{2}:\d{2}$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
                const from=parse($('gg-npc-from').value),to=parse($('gg-npc-to').value);if((from==null)!==(to==null))throw Error('Укажите оба времени или оставьте оба пустыми.');
                requested.hidden=$('gg-npc-hidden').checked;if(from==null)delete requested.hours;else requested.hours={from,to};
            }else if(action==='move'&&inhabitedDungeon()){
                const scene=inhabitedDungeon(),x=Number($('gg-npc-x').value),y=Number($('gg-npc-y').value);
                if(!$('gg-npc-x').value||!$('gg-npc-y').value||!Number.isInteger(x)||!Number.isInteger(y)||!G().passable(grid,x,y))throw Error('Выберите проходимую клетку подземной сцены.');
                requested.position=window.MareNpcSchedule.position(scene,x,y);requested.control={id:data.sceneControl.id,rev:data.sceneControl.rev};
            }else if(action==='move'){
                const s=window.MareCityMaps.get($('gg-city-area').value),point=$('gg-city-point').value,custom=/^cell:(\d+):(\d+)$/.exec(point);
                const p=custom?{x:Number(custom[1]),y:Number(custom[2])}:s?.points.find(p=>p.id===point);
                if(!s||s.cityId!==(window.MareCitySession.individual(data)?$('gg-city-select')?.value:data?.sceneControl?.cityId)||!p)throw Error('Выберите точку действующего города.');
                requested.position=window.MareNpcSchedule.position(s.id,p.x,p.y);
            }
            // Read the latest state in the transaction; only the touched NPC
            // and selected fields change, concurrent GM edits do not erase others.
            await db.runTransaction(async tx=>{
                const session=await tx.get(parent),snap=await tx.get(ref);
                if(!session.exists||session.data().gmUid!==uid||session.data().status!=='active'||B().code()!==code)throw Error('Нет прав мастера активной сессии.');
                if(requested.control){const d=session.data(),s=d.sceneControl;if(!s?.enabled||s.mode!=='battle'||s.id!==requested.control.id||s.rev!==requested.control.rev||s.templateId!==requested.position.sceneId||!G().passable(d.grid,requested.position.x,requested.position.y))throw Error('Подземная сцена изменилась. Выберите клетку заново.');}
                const map=window.MareNpcSchedule.read(snap.exists?snap.data():null);
                if(action==='reset')delete map[id];
                else {
                    let latest={...(map[id]||{})};
                    if(action==='move')latest.position=requested.position;
                    if(action==='save'){latest.hidden=requested.hidden;if(requested.hours)latest.hours=requested.hours;else delete latest.hours;}
                    map[id]=window.MareNpcSchedule.sanitize(id,latest);
                }
                tx.set(ref,{version:1,overrides:map});
            });
            status.textContent='Изменение сохранено.';
        }catch(e){status.textContent='Не удалось сохранить: '+e.message;}
        finally{for(const button of ['gg-npc-save','gg-npc-move','gg-npc-reset'])$(button).disabled=npcStatus!=='ready';}
    }

    function renderCityOverview(force=false){
        const canvas=$('gg-city-map'),a=$('gg-city-area'),p=$('gg-city-point');if(!canvas||!a||!p)return;
        const s=window.MareCityMaps.get(a.value);if(!s)return;
        const positions=Object.entries(data?.cityScenes?.[s.cityId]?.positions||{}).filter(([uid,pos])=>window.MareSceneSession.isMember(data,uid)&&(!window.MareCitySession.individual(data)||window.MareCitySession.currentCity(data,uid)===s.cityId)&&pos.sceneId===s.id&&window.MareCitySession.validPos(s.cityId,pos));
        const personal=GameClock.personalEnabled(data)?$('gg-city-player')?.value:null,clock=personal?GameClock.heroData(data,personal):data;
        const period=Number.isInteger(clock?.clockMinute)?window.GameClock.period(clock.clockMinute):clock?.timePeriod||'День';
        const sig=JSON.stringify([s.id,p.value,personal,period,clock?.clockMinute,data?.currentWeather,npcOverrides,positions.map(([uid,pos])=>[uid,pos.x,pos.y,data.participants[uid]?.name])]);
        if(!force&&sig===cityMapSig)return;cityMapSig=sig;
        const n=16,g=window.MareCityMaps.grid(s.id),ctx=canvas.getContext('2d');canvas.width=g.w*n;canvas.height=g.h*n;
        const colors={'.':s.surface==='wood'?'#705339':s.surface==='dirt'?'#75684d':'#77786b',g:'#4c6043',c:'#424b50',o:'#303a34',W:'#35576b',H:'#9a6e4a','#':'#474b49',d:'#8b7959',k:'#72543a',f:'#6e743f',v:'#77766a',p:'#263d30',T:'#425641',F:'#a85425',R:'#777d76',Q:'#4d3728',s:'#909184',m:'#a78958',Y:'#b19b54',n:'#afbfc0',q:'#7c8889'};
        for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++){ctx.fillStyle=colors[s.rows[y][x]]||'#77786b';ctx.fillRect(x*n,y*n,n,n);ctx.strokeStyle='#1a201d33';ctx.strokeRect(x*n,y*n,n,n);}
        if(s.art){
            const url=window.MareMapMaterials.artUrl(s.art);
            let art=cityArtCache.get(url);
            if(!art){
                art=new Image();cityArtCache.set(url,art);
                art.onload=()=>{if($('gg-city-area')?.value===s.id)renderCityOverview(true);};
                art.src=url;
            }
            if(art.complete&&art.naturalWidth){ctx.drawImage(art,0,0,canvas.width,canvas.height);window.MareMapAtmosphere.paintCity(ctx,s,clock,canvas.width,canvas.height);}
        }
        const residents=window.MareNpcSchedule.forScene(s.id,clock?.clockMinute,npcOverrides);
        for(const npc of residents){const x=(npc.x+.5)*n,y=(npc.y+.5)*n;ctx.beginPath();ctx.arc(x,y,3.8,0,Math.PI*2);ctx.fillStyle='#dbc995';ctx.fill();ctx.strokeStyle='#51472d';ctx.lineWidth=1;ctx.stroke();}
        const count=$('gg-city-npc-count'),list=$('gg-city-npc-list');
        if(count)count.textContent='Жители сцены: '+residents.length+(personal?' · время '+(data.participants?.[personal]?.name||'героя')+' '+GameClock.label(clock):' (визуальные)');
        if(list){list.replaceChildren();for(const npc of residents){const row=document.createElement('div');row.textContent=npc.name+(npc.role?' · '+npc.role:'')+' · '+npc.activity;list.append(row);}}
        const dungeon=$('gg-city-dungeon');if(dungeon)dungeon.disabled=!window.MareDungeonMaps.linked(s.id,p.value)||!data?.sceneControl?.enabled;
        for(const portal of s.portals){ctx.fillStyle='#f0d08a';ctx.fillRect(portal.x*n+5,portal.y*n+5,6,6);}
        ctx.font='9px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
        for(const pt of s.points){
            const x=((pt.labelX??pt.x)+.5)*n,y=((pt.labelY??pt.y)+.5)*n;
            ctx.strokeStyle='#20251f';ctx.lineWidth=2;ctx.strokeText(pt.name,x,y);ctx.fillStyle='#e7dcc1';ctx.fillText(pt.name,x,y);
        }
        const custom=/^cell:(\d+):(\d+)$/.exec(p.value),sel=custom?{x:+custom[1],y:+custom[2]}:s.points.find(pt=>pt.id===p.value);
        if(sel){ctx.strokeStyle='#ffe0a1';ctx.lineWidth=2;ctx.strokeRect(sel.x*n+1,sel.y*n+1,n-2,n-2);}
        for(const [uid,pos] of positions){
            const x=(pos.x+.5)*n,y=(pos.y+.5)*n,pl=data.participants[uid];
            ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fillStyle=pl?.fallen?'#8a6154':'#63a9ba';ctx.fill();ctx.strokeStyle='#e7dfc7';ctx.lineWidth=1.5;ctx.stroke();
            ctx.strokeStyle='#0c191d';ctx.lineWidth=2;ctx.strokeText(String(pl?.name||'Игрок'),x,y-9);ctx.fillStyle='#fff0cd';ctx.fillText(String(pl?.name||'Игрок'),x,y-9);
        }
    }
    function renderCityPoints(){
        const area=$('gg-city-area'),points=$('gg-city-point');if(!area||!points)return;
        const s=window.MareCityMaps.get(area.value),old=points.value;
        const options=(s?.points||[]).filter(p=>G().passable(window.MareCityMaps.grid(s.id),p.x,p.y)).map(p=>new Option(p.name,p.id));
        points.replaceChildren(...options);if(options.some(o=>o.value===old))points.value=old;renderCityOverview(true);
    }
    function renderCityControls(){
        const ctl=data?.sceneControl||{},solo=window.MareCitySession.individual(data),chosen=$('gg-city-select')?.value,city=window.MareCitySession.validCity(solo&&chosen?chosen:ctl.cityId),on=!!(ctl.enabled&&ctl.mode==='city'&&city);
        const sel=$('gg-city-select'),open=$('gg-city-open'),box=$('gg-city-party'),status=$('gg-city-status'),party=$('gg-city-positions');
        if(!sel||!open||!box||!status||!party)return;watchNpcs(on||!!inhabitedDungeon());renderNpcControls();
        const list=window.MareCityMaps.cities,ls=JSON.stringify(list.map(c=>[c.id,c.name]));
        if(ls!==cityListSig){const old=sel.value;sel.replaceChildren(...list.map(c=>new Option(c.name,c.id)));if(list.some(c=>c.id===old))sel.value=old;cityListSig=ls;}
        const legacy=!!(ctl.enabled&&ctl.mode==='city'&&ctl.cityId==='dawnstar-outskirts');
        open.disabled=!!ctl.enabled;sel.disabled=!!ctl.enabled&&!solo;box.hidden=!on;const closeCity=$('gg-city-close');if(closeCity)closeCity.disabled=!(on||legacy);
        const arrived=on&&(solo||window.MareCitySession.arrived(data,city.id));
        status.textContent=legacy?'Карта окрестностей Данстара разделена. Закрой старую сцену, выбери на глобальной карте Ночные Ворота, ферму Лорея или лесопилку Анги и открой её. Старые позиции сохранены.':on?(ctl.cityVersion!==window.MareCityMaps.version?'Карта обновлена. Закрой и снова открой город; игрокам нужно обновить страницу.':arrived?(solo?(GameClock.personalEnabled(data)?'Личные часы: карта жителей показана на время выбранного героя.':'Индивидуальные сцены: выбери город и героя. Часы общие, переносится только выбранный.'):'Город открыт. Вне боя герои гуляют независимо, общие часы не меняются.'):'Партия покинула город: движение закрыто.'):'Сначала поставь метку партии в городе или связанной области на глобальной карте.';
        if(!on){cityUiSig='';cityPositionSig='';cityMapSig='';return;}
        const users=Object.entries(data.participants||{}).filter(([uid])=>window.MareSceneSession.isMember(data,uid));
        const scenes=window.MareCityMaps.scenes.filter(s=>s.cityId===city.id);
        const sig=JSON.stringify([city.id,users.map(([u,p])=>[u,p.name]),scenes.map(s=>s.id)]);
        if(sig!==cityUiSig){
            const u=$('gg-city-player'),a=$('gg-city-area'),oldU=u.value,oldA=a.value;
            u.replaceChildren(...users.map(([uid,p])=>new Option(p.name||'Игрок',uid)));
            if(users.some(([uid])=>uid===oldU))u.value=oldU;
            a.replaceChildren(...scenes.sort((a,b)=>Number(a.interior)-Number(b.interior)||a.name.localeCompare(b.name)).map(s=>new Option(s.name,s.id)));
            a.value=scenes.some(s=>s.id===oldA)?oldA:city.root;
            cityUiSig=sig;renderCityPoints();
        }
        const positions=users.map(([uid,p])=>{
            if(data.roadByUid?.[uid]){const r=data.roadByUid[uid];return (p.name||'Игрок')+': в пути · '+r.elapsed+'/'+r.duration+' мин.';}
            const ownCity=solo?window.MareCitySession.currentCity(data,uid):city.id,pos=ownCity&&window.MareCitySession.position(data,ownCity,uid),s=pos&&window.MareCityMaps.get(pos.sceneId);
            return (p.name||'Игрок')+': '+(s&&window.MareCitySession.validPos(ownCity,pos)?s.name+' · '+(pos.x+1)+':'+(pos.y+1):'ещё не вошёл');
        });
        const ps=positions.join(' | ');if(ps!==cityPositionSig){party.textContent=ps;cityPositionSig=ps;}renderCityOverview();
    }
    async function cityMasterAction(kind){
        const b=B(),code=b?.code();if(!code)return;
        const chosen=$('gg-city-select')?.value,uid=$('gg-city-player')?.value,area=$('gg-city-area')?.value,point=$('gg-city-point')?.value;
        if(kind==='battle'&&!confirm('Начать бой на выбранной городской карте? Координаты героев в этой области перенесутся в бой.'+(GameClock.personalEnabled(data)?' Их личные часы будут подогнаны к самому позднему.':'')))return;
        if(kind==='dungeon'&&!confirm('Закрыть город и открыть связанный данж? Позиции в городе останутся сохранены.'))return;
        if(kind==='gather'&&!confirm('Переместить всех участников к выбранной городской точке?'+(GameClock.personalEnabled(data)?' Синхронизировать их время.':'')))return;
        const ref=b.db().collection('sessions').doc(code);
        try{
            await b.db().runTransaction(async tx=>{
                const doc=await tx.get(ref),d=doc.data()||{},ctl=d.sceneControl||{},C=window.MareCitySession;
                if(d.status!=='active'||b.code()!==code||d.gmUid!==firebase.auth().currentUser?.uid)throw Error('Только мастер активной сессии управляет городом.');
                if(kind==='open'){
                    if(ctl.enabled)throw Error('Сначала закрой текущую сцену.');
                    const city=C.validCity(chosen);
                    if(!city||!C.individual(d)&&!C.arrived(d,chosen))throw Error('Поставь метку партии в этом городе или связанной области на глобальной карте. Городской экран не переносит отряд.');
                    const patch={sceneControl:{enabled:true,mode:'city',cityId:chosen,cityVersion:window.MareCityMaps.version,id:'city-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),rev:0,activeUid:''}};
                    if(!d.cityScenes?.[chosen])patch['cityScenes.'+chosen]={positions:{}};
                    if(C.individual(d))for(const u of Object.keys(d.participants||{}))if(window.MareSceneSession.isMember(d,u)&&!C.assigned(d,u))patch['cityAssignments.'+u]={cityId:chosen,rev:1};
                    tx.update(ref,patch);return;
                }
                if(!ctl.enabled||ctl.mode!=='city'||ctl.cityVersion!==window.MareCityMaps.version||!C.individual(d)&&!C.arrived(d,ctl.cityId))throw Error('Городская сцена закрыта или отряд ушёл.');
                const cityId=C.individual(d)?chosen:ctl.cityId;
                if(!C.validCity(cityId))throw Error('Выбери город.');
                if(C.individual(d)&&kind!=='battle'&&kind!=='dungeon'){
                    const ids=kind==='gather'?Object.keys(d.participants||{}).filter(u=>window.MareSceneSession.isMember(d,u)):[uid],patch={};
                    if(!ids.length)throw Error('Нет участников.');
                    if(kind==='gather'&&GameClock.personalEnabled(d))Object.assign(patch,GameClock.synchronize(d));
                    for(const u of ids){const t=C.transfer(d,cityId,u,area,point);patch['cityAssignments.'+u]=t.assignment;patch['cityScenes.'+cityId+'.positions.'+u]=t.position;}
                    tx.update(ref,patch);return;
                }
                if(kind==='battle'){
                    const s=C.scene(area),M=window.MareCityMaps;
                    if(!s||s.cityId!==cityId)throw Error('Выбери область текущего города.');
                    const old=norm(d.grid);
                    if(['tokens','cells','runes','zones','lights'].some(k=>Object.keys(old[k]||{}).length))throw Error('Боевое поле занято. Очисти его вручную перед новым боем.');
                    const next={...window.MareSceneData.makeGrid(s).grid,runes:{},zones:{},templateId:s.id};
                    const busy=new Set();
                    for(const [u,p] of Object.entries(d.cityScenes?.[cityId]?.positions||{})){
                        if(!window.MareSceneSession.isMember(d,u)||p.sceneId!==s.id||C.individual(d)&&C.currentCity(d,u)!==cityId||!C.validPos(cityId,p))continue;
                        const pl=d.participants[u];if(pl.fallen||Number(pl.curHp)<=0)continue;
                        if(busy.has(G().key(p.x,p.y)))throw Error('Две фигуры занимают одну клетку.');
                        busy.add(G().key(p.x,p.y));next.tokens[G().tokenKey('p',u)]={kind:'p',ref:u,owner:'',x:p.x,y:p.y,size:1};
                    }
                    tx.update(ref,{...GameClock.advanceGroupSeconds(d,Object.values(next.tokens).filter(t=>t.kind==='p').map(t=>t.ref)),grid:next,sceneControl:{enabled:true,mode:'battle',id:'scene-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),templateId:s.id,activeUid:'',rev:0,fog:false,visionFt:15,visionByUid:{},returnCity:{cityId,sceneId:s.id,syncPositions:true}}});
                    return;
                }
                if(kind==='dungeon'){
                    const linked=window.MareDungeonMaps.linked(area,point),src=linked&&window.MareDungeonMaps.get(linked.id);
                    if(!src||C.scene(area)?.cityId!==cityId)throw Error('Выбери вход в данж в текущем городе.');
                    const old=norm(d.grid),occupied=['tokens','cells','runes','zones','lights'].some(k=>Object.keys(old[k]||{}).length);
                    if(occupied&&(old.templateId||ctl.templateId)!==src.id)throw Error('Боевое поле занято. Очисти его вручную после сохранения нужной сцены.');
                    const next=occupied?old:{...window.MareSceneData.makeGrid(src).grid,runes:{},zones:{},templateId:src.id};
                    tx.update(ref,{grid:next,sceneControl:{enabled:true,mode:'battle',id:'scene-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),templateId:src.id,activeUid:'',rev:0,fog:true,visionFt:15,visionByUid:{},returnCity:{cityId,sceneId:area,syncPositions:false}}});
                    return;
                }
                const patch={},ids=kind==='gather'?Object.keys(d.participants||{}).filter(u=>window.MareSceneSession.isMember(d,u)):[uid];
                if(!ids.length)throw Error('Нет участников.');
                // Все размещения в одном атомарном действии; учитываем уже
                // занятые позиции следующего героя, не делаем частичной записи.
                d.cityScenes=d.cityScenes||{};d.cityScenes[ctl.cityId]=d.cityScenes[ctl.cityId]||{positions:{}};d.cityScenes[ctl.cityId].positions=d.cityScenes[ctl.cityId].positions||{};
                for(const u of ids){
                    const pos=C.masterPlace(d,ctl.cityId,u,area,point);
                    d.cityScenes[ctl.cityId].positions[u]=pos;patch['cityScenes.'+ctl.cityId+'.positions.'+u]=pos;
                }
                tx.update(ref,patch);
            });
        }catch(e){alert('Город: '+e.message);renderCityControls();}
    }

    // ---------- публичное ----------
    // Стоит ли игрок в святом круге паладина (для ловушек: внутри круга они считаются обезвреженными).
    function inHolyCircle(g, uid) {
        const gr = norm(g); const t = gr.tokens[G().tokenKey('p', uid)]; if (!t) return false;
        return Object.keys(gr.zones).some(k => gr.zones[k] && gr.zones[k].holyBan && zoneCovers(gr.zones[k], t, gr));
    }
    window.GmGrid = {
        inHolyCircle,
        citySelection(){cityUiSig='';renderCityControls();},
        stageEntranceRequest(id){
            const w=(data?.whispers||[]).find(w=>w.id===id),e=w?.dungeonEntrance;if(!e)return;
            try{const actual=window.MareCitySession.entranceRequest(data,w.fromUid,{id:e.controlId,rev:e.rev,positionRev:e.positionRev,sceneId:e.sceneId,pointId:e.pointId});if(actual.id!==id||actual.dungeonId!==e.dungeonId)throw Error('Запрос устарел.');
                $('gg-dungeon-search').value='';fillDungeonLaunch();$('gg-dungeon-template').value=actual.dungeonId;renderDungeonLaunch();if(window.MareCitySession.individual(data)){this.selectDungeonHeroes(false);const ck=[...$('gg-dungeon-roster').querySelectorAll('input')].find(x=>x.value===w.fromUid);if(ck&&!ck.disabled)ck.checked=true;renderDungeonLaunch();}gmDeskOpen('gg-dungeon-template');
            }catch(err){alert('Запрос входа: '+err.message);}
        },
        launchDungeon,selectDungeonHeroes(on){for(const ck of $('gg-dungeon-roster').querySelectorAll('input:not(:disabled)'))ck.checked=on;renderDungeonLaunch();},
        openCity(){return cityMasterAction('open');},
        placeCityHero(){return cityMasterAction('place');},
        gatherCityParty(){return cityMasterAction('gather');},
        async startCityBattle(){await cityMasterAction('battle');openGmTab('combat');},
        async returnToCity(){await sceneControlChange('returnCity');openGmTab('scene');},
        async openCityDungeon(){await cityMasterAction('dungeon');if(data?.sceneControl?.mode==='battle')openGmTab('combat');},
        cityPoints:renderCityPoints,
        cityTimeView(){renderNpcControls();renderCityOverview(true);},
        selectDungeon(presetId){
            if(!presetId){alert('Сначала выбери пресет.');return;}
            const s=window.MareDungeonMaps.byPreset(presetId);if(!s){alert('Для пользовательского пресета выбери ближайшую карту или создай поле вручную.');return;}
            if(data?.sceneControl?.enabled){alert('Сначала закрой текущую сцену.');return;}
            openGmTab('combat');const search=$('gg-scene-search');if(search)search.value='';fillSceneTemplates();const select=$('gg-scene-template');select.value=s.id;$('gg-fog').checked=true;$('gg-scene-controls').scrollIntoView({block:'center'});
        },
        applyVision(){return sceneControlChange('vision',{uid:$('gg-vision-player')?.value||'',range:$('gg-vision')?.value,fog:$('gg-fog')?.checked});},
        followLight(){
            const key=selKey,t=key&&grid.tokens[key];if(!t){alert('Выбери фигуру, за которой следует свет.');return;}
            const duration=Math.max(0,Math.min(200,parseInt($('gg-light-turns')?.value)||0)),radius=Math.max(5,Math.min(200,parseInt($('gg-light-range')?.value)||30));
            const id='follow-'+key;grid.lights=grid.lights||{};if(grid.lights[id])delete grid.lights[id];else grid.lights[id]={follow:key,radius,untilTick:duration?curTick()+duration:null};save();refresh();
        },
        clearLights(){if(confirm('Убрать все источники света с сетки?')){delete grid.lights;save();refresh();}},
        resetFog(){if(confirm('Сбросить исследованную часть карты для всех игроков?'))return sceneControlChange('resetFog');},
        enableScene(){return sceneControlChange('enable',$('gg-scene-template')?.value||'');},
        disableScene(){return sceneControlChange('disable');},
        setSceneActor(uid){return sceneControlChange('actor',uid);},
        selectOrder(id){return sceneControlChange('order',id);},
        onSnapshot(d) {
            data = d || {};
            if (!painting && !dragFrom) { grid = norm(data.grid); gridBase=window.MareSceneSession.fingerprint(data.grid||null); }
            renderSceneControls();renderCityControls();renderDungeonLaunch();
            if(!containerInit&&window.MareMapContainers.needsInit(data)){containerInit=true;containerAction('init').finally(()=>{containerInit=false;});}
            const ws = $('gg-w'), hs = $('gg-h');
            if (ws && document.activeElement !== ws) ws.value = grid.w;
            if (hs && document.activeElement !== hs) hs.value = grid.h;
            if (selKey && !grid.tokens[selKey] && !(entities()[selKey])) selKey = null;
            try { autoZones(); } catch (e) { console.error(e); }
            refresh();
            const fx=$('gg-combat-fx');if(fx&&window.MareCombatFX){gmCombatFx||=window.MareCombatFX.tracker(fx);gmCombatFx.update(String(B()?.code()||'')+'|'+String(data.sceneControl?.id||''),grid,data.sceneControl?.enabled&&data.sceneControl.mode!=='city'?window.MareCombatFX.project(data):null);}
        },
        zoneTick,
        hitsPatch,
        setTool(t) { tool = t; placing = null; rulerFrom = null; if (t === 'rune') placing = { type: 'custom' }; refresh(); },
        placeContainer(id,x,y){return containerAction('move',id,x,y);},
        placeTrap(id,x,y){return trapMapAction('move',id,x,y);}, revealTrap(id){return trapMapAction('reveal',id);},
        pickToPlace(key) { placing = (placing && placing.key === key) ? null : { type: 'token', key }; tool = 'select'; refresh(); },
        pickRune(id) { placing = (placing && placing.id === id) ? null : { type: 'pending', id }; tool = 'select'; refresh(); },
        pickZone(id) { placing = (placing && placing.id === id) ? null : { type: 'zone', id }; tool = 'select'; refresh(); },
        // Выставить фигуру целью в панели «Атака противника» (игрок — uid, существо — summon:uid:id, животное — pet:uid:id).
        targetForEnemy(key) {
            const en = entities()[key]; const sel = $('gm-attack-target-select'); if (!en || !sel) return;
            if (typeof window.populateGmAttackSelects === 'function') window.populateGmAttackSelects();
            const v = en.kind === 'p' ? en.ref : (en.pet ? 'pet:' : 'summon:') + en.owner + ':' + en.ref;
            if (!Array.from(sel.options).some(o => o.value === v)) { alert('«' + en.name + '» нет среди целей атаки (нет ХП?).'); return; }
            sel.value = v;
            try { sel.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { }
        },
        removeToken(key) { for(const [id,l] of Object.entries(grid.lights||{}))if(l.follow===key)delete grid.lights[id];delete grid.tokens[key]; if (selKey === key) selKey = null; save(); refresh(); },
        removeRune(id) { delete grid.runes[id]; save(); refresh(); },
        removeZone(id) { delete grid.zones[id]; save(); refresh(); },
        setSize(key, n) {
            const t = grid.tokens[key]; if (!t) return;
            const old = t.size; t.size = n;
            if (!canStand(t.x, t.y, key, n)) { t.size = old; alert('Фигура ' + n + '×' + n + ' здесь не помещается — сдвинь её.'); return; }
            save(); refresh();
        },
        setSpeed(key, v) { const t = grid.tokens[key]; if (!t||t.kind==='p') return; t.speed = Math.max(0, Math.min(200, parseInt(v) || 0)); save(); refresh(); },
        resize() {
            const w = Math.max(5, Math.min(100, parseInt($('gg-w').value) || 50)), h = Math.max(5, Math.min(100, parseInt($('gg-h').value) || 50));
            const lost = Object.keys(grid.tokens).filter(k => grid.tokens[k].x + G().size(grid.tokens[k]) > w || grid.tokens[k].y + G().size(grid.tokens[k]) > h);
            if (lost.length && !confirm(`${lost.length} фигур(ы) окажутся за краем и уйдут с поля. Продолжить?`)) return;
            lost.forEach(k => delete grid.tokens[k]);
            Object.keys(grid.cells).forEach(k => { const [x, y] = k.split('_').map(Number); if (x >= w || y >= h) delete grid.cells[k]; });
            Object.keys(grid.runes).forEach(k => { const r = grid.runes[k]; if (r.x >= w || r.y >= h) delete grid.runes[k]; });
            grid.w = w; grid.h = h;if(grid.mapContainers)grid.mapContainers.positions=window.MareMapContainers.positions({...data,grid},grid);
            for(const [id,l] of Object.entries(grid.lights||{}))if(l.follow?!grid.tokens[l.follow]:l.x<0||l.y<0||l.x>=w||l.y>=h)delete grid.lights[id]; save(); refresh();
        },
        zoom(d) { view.cs = Math.max(12, Math.min(48, view.cs + d)); try { localStorage.setItem(LS, JSON.stringify(view)); } catch (e) { } render(); },
        toggleLabels() { view.labels = !view.labels; try { localStorage.setItem(LS, JSON.stringify(view)); } catch (e) { } render(); },
        clearTerrain() { if (!confirm('Убрать всё окружение (стены, деревья, воду…)?')) return; grid.cells = {}; save(); refresh(); },
        clearAll() { if (!confirm('Очистить поле целиком: фигуры, окружение, руны и зоны?')) return; grid.cells = {}; grid.tokens = {}; grid.runes = {}; grid.zones = {}; delete grid.explored; delete grid.lights; delete grid.templateId;if(grid.mapContainers)grid.mapContainers={...grid.mapContainers,positions:[],manualOnly:true}; selKey = null; save(); refresh(); },
        fullscreen() { const p = $('gg-panel'); if (p) p.classList.toggle('gg-full'); render(); },
        autoPlace() {
            const ents = entities(),roster=data?.sceneControl?.enabled?data.sceneControl.entryRoster:null,allow=en=>!Array.isArray(roster)||en.kind==='e'||roster.includes(en.kind==='p'?en.ref:en.owner)||!!grid.tokens[G().tokenKey('p',en.kind==='p'?en.ref:en.owner)];
            const free = (xs, kinds) => {
                Object.values(ents).filter(en => !en.dead && allow(en) && kinds.includes(en.kind) && !grid.tokens[en.key]).forEach(en => {
                    const size = en.kind === 'e' ? G().defaultSize(en.name) : 1;
                    for (const x0 of xs) for (let dy = 0; dy < grid.h; dy++) {
                        const x = Math.min(Math.max(0, x0), grid.w - size);
                        const y = Math.floor(grid.h / 2) + (dy % 2 ? -Math.ceil(dy / 2) : Math.ceil(dy / 2));
                        if (y >= 0 && y + size <= grid.h && canStand(x, y, en.key, size)) { grid.tokens[en.key] = { kind: en.kind, ref: en.ref, owner: en.owner || '', x, y, size }; return; }
                    }
                });
            };
            const template=window.MareDungeonMaps.forGrid(data?.sceneControl?.templateId||grid.templateId||'',grid);
            if(template?.dungeon){
                const placeNear=(point,kinds)=>{
                    if(!point)return;
                    const spots=[];for(let y=0;y<grid.h;y++)for(let x=0;x<grid.w;x++)spots.push({x,y});
                    spots.sort((a,b)=>G().feet(a,point)-G().feet(b,point)||a.y-b.y||a.x-b.x);
                    for(const en of Object.values(ents).filter(en=>!en.dead&&allow(en)&&kinds.includes(en.kind)&&!grid.tokens[en.key])){
                        const size=en.kind==='e'?G().defaultSize(en.name):1;
                        const spot=spots.find(p=>canStand(p.x,p.y,en.key,size)&&G().pathFeet(grid,point,p,null,grid.w*grid.h*5)!==null);
                        if(spot)grid.tokens[en.key]={kind:en.kind,ref:en.ref,owner:en.owner||'',x:spot.x,y:spot.y,size};
                    }
                };
                placeNear(template.points.find(p=>p.id==='entry'),['p','s']);placeNear(template.points.find(p=>p.id==='encounter'),['e']);
            }else{
                const L = [2, 3, 4, 5, 1, 6], R = [grid.w - 3, grid.w - 5, grid.w - 7, grid.w - 9, grid.w - 2, grid.w - 11];
                free(L, ['p', 's']); free(R, ['e']);
            }
            save(); refresh();
        },
        // для тестов/скриптов
        _state: () => ({ grid, tool, selKey, placing }),
        _place: (key, x, y) => moveOrPlace(key, x, y),
        _paint: (x, y, t) => { const old = tool; tool = t; paintCell({ x, y }); tool = old; return save(); },
        _placeRune: (id, x, y) => placePendingRune(id, { x, y }),
        _placeZone: (id, x, y, x2, y2) => { placing = { type: 'zone', id }; placePendingZone(id, { x, y }); if (x2 !== undefined && placing) placePendingZone(id, { x: x2, y: y2 }); },
        _customRune: (x, y) => placeCustomRune({ x, y }),
        _moveLeft: key => moveLeft(key)
    };

    function init() {
        const cv = $('gg-canvas'); if (!cv) return;
        fillSceneTemplates();fillDungeonLaunch();$('gg-dungeon-search')?.addEventListener('input',()=>{fillDungeonLaunch();renderDungeonLaunch();});$('gg-dungeon-template')?.addEventListener('change',renderDungeonLaunch);
        $('gg-scene-search')?.addEventListener('input',fillSceneTemplates);
        $('gg-scene-template')?.addEventListener('change',()=>{$('gg-fog').checked=!!window.MareDungeonMaps.get($('gg-scene-template').value)?.dungeon;});
        $('gg-vision-player')?.addEventListener('change',()=>{const uid=$('gg-vision-player').value,ctl=data?.sceneControl||{};$('gg-vision').value=ctl.visionByUid?.[uid]??ctl.visionFt??15;});
        $('gg-city-point')?.addEventListener('change',()=>renderCityOverview(true));
        $('gg-npc-select')?.addEventListener('change',()=>{npcEditSig='';renderNpcControls();if(inhabitedDungeon())render();});
        $('gg-npc-save')?.addEventListener('click',()=>saveNpc('save'));
        $('gg-npc-pick-cell')?.addEventListener('click',()=>{if(!inhabitedDungeon()||npcStatus!=='ready')return;npcPickCell=!npcPickCell;$('gg-npc-pick-cell').setAttribute('aria-pressed',String(npcPickCell));$('gg-npc-status').textContent=npcPickCell?'Кликните по проходимой клетке поля.':'Выбор клетки отменён.';});
        $('gg-npc-move')?.addEventListener('click',()=>saveNpc('move'));
        $('gg-npc-reset')?.addEventListener('click',()=>saveNpc('reset'));
        $('gg-city-map')?.addEventListener('click',ev=>{
            const canvas=$('gg-city-map'),s=window.MareCityMaps.get($('gg-city-area')?.value),p=$('gg-city-point');
            if(!s||!p)return;const r=canvas.getBoundingClientRect(),g=window.MareCityMaps.grid(s.id);
            const x=Math.floor((ev.clientX-r.left)*g.w/r.width),y=Math.floor((ev.clientY-r.top)*g.h/r.height);
            if(!G().passable(g,x,y))return;
            p.querySelectorAll('option[value^="cell:"]').forEach(o=>o.remove());
            const v='cell:'+x+':'+y;p.append(new Option('Клетка '+(x+1)+':'+(y+1),v));p.value=v;renderCityOverview(true);
        });
        cv.addEventListener('pointerdown', onDown);
        cv.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        cv.addEventListener('pointerleave', () => { hover = null; const tip = $('gg-tip'); if (tip) tip.style.display = 'none'; render(); });
        const rt = $('gg-rune-type');
        if (rt && !rt.options.length) rt.innerHTML = Object.keys(RUNES).map(n => `<option>${esc(n)}</option>`).join('');
        grid = norm(null); refresh();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
