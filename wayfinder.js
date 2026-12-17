// Навигация меняет только открытые разделы. Команды остаются в штатных формах.
(() => {
    const byId = id => document.getElementById(id);
    const node = (tag, cls, text) => {
        const e = document.createElement(tag);
        e.className = cls;
        if (text) e.textContent = text;
        return e;
    };
    function put(e, text) { if (e.textContent !== text) e.textContent = text; }
    function focus(e) {
        if (!e) return;
        e.dataset.routeFocus = '';
        if (e.tabIndex < 0) e.tabIndex = -1;
        e.focus({ preventScroll: true });
        e.scrollIntoView({ block: 'center', inline: 'nearest', behavior:'instant' });
    }
    function start() {
        const gm = !!byId('gm-dashboard');
        const host = byId(gm ? 'session-block' : 'st-tab-hint');
        if (!host) return;
        const bar = node('nav', 'route-tools');
        bar.id = 'route-tools';
        bar.setAttribute('aria-label', 'Быстрые переходы');
        if (gm) host.prepend(bar); else host.after(bar);
        const info = node('div', 'route-note');
        info.id = 'route-info';
        const quick = node('div','route-bar');
        bar.append(info, quick);
        const routes = new Map();
        function register(key, label, action) {
            routes.set(key, { label, action });
        }
        function go(key) {
            const route = routes.get(key);
            if (!route) return;
            if (gm && !host.getClientRects().length) {
                focus(byId('gm-create'));
                return;
            }
            route.action();
            history.replaceState(null, '', '#go-' + key);
        }
        function link(key) {
            const b = node('button', '', routes.get(key).label);
            b.type = 'button';
            b.dataset.go = key;
            b.onclick = () => go(key);
            return b;
        }
        let previous = '';
        function shortcuts(keys) {
            if (previous === keys.join()) return;
            previous = keys.join();
            quick.replaceChildren(...keys.map(link));
        }
        let refresh;
        if (gm) {
            const search = node('input','');
            search.type = 'search';
            search.id = 'route-search';
            search.placeholder = 'Найти задачу или раздел';
            search.setAttribute('aria-label', search.placeholder);
            const hits = node('div','route-bar');
            bar.prepend(search);
            search.after(hits);
            const common = {
                combat: ['enemy','attack','round','party'],
                scene: ['weather','position','quest','journal'],
                rewards: ['inventory','quest','dossier'],
                world: ['position','prepare','events'],
                refs: ['create','recipes']
            };
            const list = [
                ['party','Отряд','gm-party-list'], ['enemy','Добавить противника','enemy-db-select'],
                ['attack','Разрешить атаку','gm-attack-attacker-select'], ['round','Сводка круга','gm-round-panel'],
                ['give','Выдать предмет','gm-item-search'], ['clock','Продвинуть время','gm-clock'],
                ['remove','Снять эффект','inv-player-select'], ['inventory','Вещи и деньги','inv-player-select'],
                ['quest','Выдать квест','quest-target-player'], ['position','Положение партии','gm-map-target'],
                ['prepare','Подготовка сессии','prep-search'], ['weather','Погода','weather-region-select'],
                ['journal','Журнал сессии','gm-journal-summary'], ['events','Часы событий','gm-clocks-box'],
                ['create','Создать предмет','ci-desc'], ['recipes','Рецепты','calc-alch-player'],
                ['dossier','Досье','gm-dossier-panel'], ['group','Групповой бросок','group-check-skill-select'],
                ['order','Порядок ходов','turn-order-list'], ['scene-map','Боевая сетка','gg-panel']
            ];
            function open(id) {
                search.value = '';
                hits.replaceChildren();
                window.gmJumpToPanel(id);
                const target = byId(id);
                requestAnimationFrame(() => focus(target.matches('.panel') ? target.querySelector('h2') : target));
            }
            for (const [k,label,id] of list) if (byId(id)) register(k,label,()=>open(id));
            document.querySelectorAll('.panel[data-sec-id] > h2').forEach(h => {
                const panel = h.parentElement;
                const id = panel.dataset.secId + '-body';
                h.tabIndex = 0;
                h.setAttribute('role','button');
                h.setAttribute('aria-controls',id);
                h.onkeydown = e => {
                    if (e.target === h && ['Enter',' '].includes(e.key)) { e.preventDefault(); h.click(); }
                };
                register(panel.dataset.secId,h.textContent.replace(/[▾▸]/g,'').trim(),()=>open(id));
            });
            const norm = s => s.toLowerCase().replace(/ё/g,'е').trim();
            search.oninput = () => {
                const q = norm(search.value);
                hits.replaceChildren();
                if (!q) return;
                for (const [k,r] of routes) if (q.split(/\s+/).every(w=>norm(r.label).includes(w))) hits.append(link(k));
                if (!hits.children.length) hits.textContent = 'Нет совпадений. Попробуйте «предмет» или «время».';
            };
            search.onkeydown = e => {
                if (e.key === 'Enter') { e.preventDefault(); hits.querySelector('button')?.click(); }
                if (e.key === 'Escape') { e.stopPropagation(); search.value = ''; search.oninput(); }
            };
            document.addEventListener('keydown', e => {
                if (e.key === '/' && !e.ctrlKey && !e.altKey && !e.target.closest('input,textarea,select,[contenteditable]')) {
                    e.preventDefault(); focus(search);
                }
            });
            const captions = ['inv-player-select','gm-attack-target-select','quest-target-player','gm-bulk-menu'].map(id=>{
                const target = byId(id);
                const label = node('div','route-note route-target');
                if (id === 'gm-bulk-menu') target.prepend(label); else target.after(label);
                return { target, label, id };
            });
            refresh = () => {
                const tab = document.querySelector('#gm-dashboard [aria-selected=true]')?.dataset.gmTab || 'combat';
                shortcuts([...new Set(['give','clock','remove',...common[tab]])].filter(k=>routes.has(k)));
                const tip = !byId('inv-player-select').options.length ? 'Попросите игроков войти по коду сессии.' : '';
                put(info,tip);
                for (const {target,label,id} of captions) {
                    const group = id === 'gm-bulk-menu';
                    const value = group ? window.gmGroupNames() : target.value && target.selectedOptions[0]?.textContent;
                    const empty = group ? 'Отметьте противников в списке.' : 'Выберите персонажа.';
                    const missing = id === 'gm-attack-target-select' && !byId('gm-attack-attacker-select').value;
                    put(label, missing ? 'Добавьте или выберите противника в разделе «Противники».' : value ? 'Цель · ' + value : empty);
                }
            };
        } else {
            const all = node('details','');
            all.append(node('summary','','Все переходы'));
            const extra = node('div','route-bar');
            all.append(extra); bar.append(all);
            for (const [k,name,t,id] of [
                ['hero','Герой',1,'char-name'],['perks','Перки',2],['checks','Проверки',10],
                ['attack','Атака',6,'attack-target-select'],['effects','Эффекты',3,'active-timed-effects-list'],
                ['magic','Заклинания',4],['items','Вещи',5],['quests','Квесты',15,'quest-summary'],
                ['map','Карта',13],['trade','Торговля',12],['craft','Ремёсла',7],
                ['camp','Лагерь',6,'camp-panel-body'],['rest','Отдых',1,'route-rest'],['session','Сессия',6]
            ]) {
                register(k,name,()=>{
                    all.open = false;
                    document.querySelector('.tab-link[onclick*="\'tab'+t+'\'"]').click();
                    if (k === 'camp' && byId(id).style.display === 'none') toggleCampPanelPlayer();
                    requestAnimationFrame(()=>{
                        const el = byId(id);
                        focus(el?.getClientRects().length ? el : byId('tab'+t));
                        if (el && !el.getClientRects().length) put(info,'Сначала подключитесь к сессии по коду.');
                    });
                });
                extra.append(link(k));
            }
            const actionNote = node('div','route-note');
            document.querySelector('[onclick="rollPlayerAttack()"]')?.after(actionNote);
            refresh = () => {
                const quest = playerQuests?.find(q => q.status === 'active');
                const combat = inCombatNow();
                shortcuts(combat ? ['attack','magic','items','effects'] : ['quests','map','rest','effects']);
                const reason = combat && combatActionReason('attack');
                const cast = combat && combatActionReason('cast');
                put(actionNote, reason || (byId('attack-target-select')?.value ? '' : 'Для атаки по противнику выберите цель выше.'));
                const hint = combat ? 'Круг ' + gameRound + ', ход ' + gameTurn + '. Очередь объявляет мастер. ' +
                    (reason || 'Можно атаковать. ') + (cast && cast !== reason ? ' ' + cast : '') :
                    !quest ? 'Начните с героя. Задания появятся после выдачи мастером.' : 'Активное задание «' + quest.title + '». Откройте «Квесты», чтобы увидеть цели.';
                put(info,hint);
            };
        }
        const update = () => { if (!document.hidden) refresh(); };
        const changes = new MutationObserver(update);
        for (const id of gm ? ['gm-enemies-list','gm-party-list','gm-dashboard','inv-player-select'] : ['active-timed-effects-list','dock-stats','quest-summary']) {
            if (byId(id)) changes.observe(byId(id), { childList:true, subtree:true, attributes:id==='gm-dashboard' });
        }
        refresh();
        document.addEventListener('change', update);
        document.addEventListener('click', () => requestAnimationFrame(update));
        window.addEventListener('pageshow', update);
        const direct = () => { if (location.hash.startsWith('#go-')) go(location.hash.slice(4)); };
        window.addEventListener('hashchange', direct);
        if (gm && !host.getClientRects().length) {
            const observer = new MutationObserver(()=>{ if (host.getClientRects().length) { observer.disconnect(); direct(); } });
            observer.observe(host,{attributes:true});
        } else direct();
    }
    window.addEventListener('load', start);
})();
