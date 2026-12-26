// Личная история вкладки. Не пишем в лист и не читаем документы других участников.
(() => {
    const byId = id => document.getElementById(id);
    const title = e => e.effectName || e.name || 'Эффект';
    function source(e) {
        if (e.fromGm || e.fromGM) return 'Мастер';
        if (e.campRest) return 'Лагерь';
        if (e.fromFood) return 'Еда';
        if (e.fromAlchemy) return 'Алхимия';
        if (e.fromItem) return 'Предмет';
        return 'Источник не сохранён';
    }
    function duration(e) {
        if (e.untilDayEnd) return 'до конца дня';
        if (Number.isFinite(e.turnsRemaining)) return e.turnsRemaining + (e.fromAlchemy ? ' кр.' : ' ход.');
        return 'без счётчика ходов';
    }
    function explainEffect(e, label) {
        const removal = !Number.isFinite(e.turnsRemaining) ? '' :
            e.fromFood ? 'Короткий отдых сокращает остаток вдвое, длительный снимает.' :
            e.fromAlchemy || e.fromItem ? 'Снимается при отдыхе.' :
            e.fromGm ? 'Может снять мастер.' : '';
        return [source(e), e.name !== title(e) ? e.name : '', label || duration(e), removal].filter(Boolean).join(' · ');
    }
    function rest(before, after) {
        return before.map((e,i) => {
            const kept = after.find(a => a === e || (a.id && a.id === e.id));
            return title(e) + ' (' + source(e) + ') — ' + (!kept ? 'снято' :
                kept.turnsRemaining === e.turnsRemaining ? 'осталось, ' + duration(kept) :
                duration(e) + ' → ' + duration(kept));
        }).join('\n');
    }
    let owner = '', history = [], prior, lastFrame;
    function context() {
        const id = window.CloudSync?.getCurrentUid?.() || 'local';
        const scope = 'mare.view.v1.' + id + '.' + (byId('char-name')?.value || '');
        if (scope !== owner) {
            owner = scope; history = []; prior = undefined; lastFrame = undefined;
            try { history = JSON.parse(sessionStorage.getItem(scope) || '[]'); } catch {}
            render();
        }
    }
    function render() {
        if (!byId('reasons')) return;
        byId('sheet-history-count').textContent = '(' + history.length + ')';
        byId('sheet-history-empty').hidden = history.length > 0;
        byId('recent-change').textContent = history[0] || 'Изменений пока нет';
        byId('reasons').replaceChildren(...history.map(text=>{
            const li = document.createElement('li');
            li.textContent = text;
            return li;
        }));
    }
    function record(text) {
        if (!text) return;
        context();
        history = [text,...history].slice(0,30);
        try { sessionStorage.setItem(owner, JSON.stringify(history)); } catch {}
        render();
    }
    byId('sheet-history-clear').addEventListener('click', () => {
        context();
        history = [];
        try { sessionStorage.removeItem(owner); } catch {}
        render();
    });
    function compare(old, next) {
        const rows = [];
        for (const k of new Set([...Object.keys(old),...Object.keys(next)])) {
            const a = old[k] ?? 0, b = next[k] ?? 0;
            if (a !== b) rows.push(k + ' ' + a + ' → ' + b);
        }
        return rows;
    }
    function confirmed(data, uid) {
        if (!data || !Array.isArray(data.vitals) || !Array.isArray(data.inventory)) return;
        if ((window.CloudSync?.getCurrentUid?.() || null) !== uid) return;
        context();
        const stats = Object.create(null);
        stats['Золото'] = Number(data.gold || 0);
        ['ХП','МП','Макс. ХП','Макс. МП'].forEach((name,i)=>stats[name]=Number(data.vitals[i]));
        for (const i of data.inventory) {
            const key = 'Вещь «' + (i.name || i.itemId) + '»';
            stats[key] = (stats[key] || 0) + Number(i.count || 0);
        }
        const effects = new Map((data.activeTimedEffects || []).filter(Boolean).map(e=>[e.id || title(e),e]));
        if (prior) {
            const rows = compare(prior.stats,stats);
            for (const [id,e] of effects) if (!prior.effects.has(id)) rows.push(source(e)+' · добавлено «'+title(e)+'»');
            for (const [id,e] of prior.effects) if (!effects.has(id)) rows.push('Снято «'+title(e)+'» · '+source(e));
            if (rows.length) record((uid && window.MareSoloActive !== true ? 'Сохранено в облаке' : 'Записано на устройстве') + ' · ' + rows.join(' · '));
        }
        prior = { stats,effects };
    }
    const names = {physical:'Физический',magic:'Магия',fire:'Огонь',frost:'Холод',shock:'Молния',poison:'Яд',disease:'Болезнь',arrow:'Стрелы',shout:'Крик'};
    function frame(gear, temp, full, uniform) {
        if (!byId('stat-reasons')) return;
        context();
        const res = computeTotalResistances();
        const now = {'Броня':byId('armor-total').textContent,'Макс. ХП':byId('max-hp').value,'Макс. МП':byId('max-mp').value};
        for (const [k,v] of Object.entries(res)) if (names[k]) now[names[k]+' %'] = v;
        const equip = Object.values(equippedSlots).filter(Boolean).map(id=>playerInventory.find(i=>i.itemId===id)?.name).filter(Boolean);
        const changed = lastFrame && compare(lastFrame.now,now);
        if (changed?.length && !window.__stRecoveryPending && (!window.CloudSync?.getCurrentUid?.() || CloudSync.isDataReady())) {
            const changes = [...equip.filter(n=>!lastFrame.equip.includes(n)).map(n=>'надето '+n),
                ...lastFrame.equip.filter(n=>!equip.includes(n)).map(n=>'снято '+n)];
            const sets = byId('active-gear-sets')?.textContent || '';
            if (lastFrame.sets !== sets) changes.push('Комплекты · '+(lastFrame.sets || 'нет')+' → '+(sets || 'нет'));
            record('На листе · '+[...changes,...changed].join(' · '));
        }
        lastFrame = {now,equip,sets:byId('active-gear-sets')?.textContent || ''};
        byId('stat-reasons').textContent = [
            'ХП '+byId('cur-hp').value+' из '+now['Макс. ХП']+' · МП '+byId('cur-mp').value+' из '+now['Макс. МП'],
            'К максимуму от экипировки · ХП '+gear.hp+', МП '+gear.mp+'. Временно · ХП '+temp.hp+', МП '+temp.mp,
            'Броня '+now['Броня']+' · полный класс '+(full?'да':'нет')+' · единый материал '+(uniform?'да':'нет'),
            'Особые комплекты · '+(lastFrame.sets || 'нет активных бонусов'),
            Object.keys(names).filter(k=>Number.isFinite(res[k])).map(k=>names[k]+' '+res[k]+'%').join(' · ')
        ].join('\n');
    }
    function spell(card, field) {
        const line = card.querySelector('.spell-explain');
        if (!line) return;
        const desc = card.querySelector('.spell-desc').value;
        const target = card.querySelector('.spell-target-select').selectedOptions[0]?.textContent;
        const facts = desc.split(/усиленн|усилённ/i)[0].match(/\d+\s*(?:фт\.?|фут[а-я]*|ход[а-я]*|круг[а-я]*|час[а-я]*)/gi) || [];
        const need = Number(field.value) - Number(byId('cur-mp').value);
        const text = [field.value+' МП',target,...facts,field.title,need>0?'Не хватает '+need+' МП для обычного каста. Восстановите ману.':''].filter(Boolean).join(' · ');
        if (line.textContent !== text) line.textContent = text;
    }
    function search(input) {
        const aliases = {свет:'свет|освещ',скрытность:'скрыт|невидим|бесшум',замки:'замк|замок|взлом|отпер',защита:'защит|сопротив|оберег|брон|щит'};
        const q = input.value.toLowerCase().trim();
        const pattern = Object.hasOwn(aliases,q) ? new RegExp(aliases[q]) : null;
        let count = 0;
        for (const card of document.querySelectorAll('#tab4 .spell-card')) {
            const text = ['.spell-name-select','.spell-name-custom','.spell-desc'].map(sel=>card.querySelector(sel)?.value || '').join(' ').toLowerCase();
            const match = pattern ? pattern.test(text) : text.includes(q);
            card.classList.toggle('purpose-hidden',!match);
            if (!match) continue;
            count++;
            const body = card.closest('.profession-body');
            if (q && body && getComputedStyle(body).display==='none') body.previousElementSibling.click();
        }
        byId('purpose-count').textContent = q ? count ? 'Найдено · '+count : 'Среди изученных нет совпадений. Очистите поиск.' : '';
    }
    window.SheetInsight = {record, confirmed, rest, explainEffect, frame, spell, search};
    window.addEventListener('load',context);
})();

// Примерка на копии входа штатного расчёта без переодевания и сохранения.
window.previewKit = function (item) {
    if (!item) return 'Выберите вещь из своего инвентаря.';
    if (['melee','ranged'].includes(item.slot)) {
        const input = collectPlayerAttackInputBase();
        input.mode = item.slot;
        input.isDualWield = false;
        input[item.slot] = { ...input[item.slot], name:item.name, dmg:item.weaponDmg ?? item.damage ?? item.dmg,
            type:weaponTypeToSelectValue(item.weaponType || inferWeaponType(item)), isKastet:isKastetItem(item) };
        input.enchantDmgMelee = input.enchantDmgRanged = 0;
        const calc = perks => {
            const c = StBonuses.computePlayerWeaponAttack({...input,perks});
            return JSON.stringify([c.totalDmg,c.hitModifier,c.trueDmg,c.armorIgnore,c.decapChance,c.sneakMult,c.infoNotes]);
        };
        const before = calc(input.perks), names = [];
        for (const [k,keys] of Object.entries(window.perkSources || {})) {
            const copy = {...input.perks};
            for (const key of keys) delete copy[key];
            if (calc(copy) === before) continue;
            const [school,index] = k.split('-');
            const name = fullPerksManifest[skillNames[school]]?.[index]?.name;
            if (name) names.push(name);
        }
        return 'На расчёт одиночного удара влияют перки · ' + (names.join(', ') || 'нет изменений в расчёте') + '. Без чар оружия.';
    }
    const slot = SLOT_TO_EQUIP_KEY[item.slot];
    const next = {...equippedSlots,[slot]:item.itemId};
    const parts = ['helmet','chest','gloves','boots'];
    function state(slots) {
        const pieces = parts.map(k=>playerInventory.find(i=>i.itemId === slots[k]));
        const type = armorPieceClass(pieces[0]);
        const body = bodySetState(pieces,type);
        const yes = v=>v?'да':'нет';
        const special = Object.keys(GEAR_SETS).filter(k=>gearSetActive(k,slots) && (gearSetLabels[k] || k==='Разорителя'));
        return [body.hasFullBodySet && type ? type === 'heavy' ? 'тяжёлый' : type === 'light' ? 'лёгкий' : 'одежда' : 'нет',
            yes(body.hasUniformBodySet),special.map(k=>gearSetLabels[k] || k).join(', ') || 'нет'];
    }
    const a=state(equippedSlots), b=state(next);
    return ['Полный класс','Один материал','Особый комплект'].map((s,i)=>s+' · '+a[i]+' → '+b[i]).join('\n');
};
window.addEventListener('load',()=>{
    const pick = document.getElementById('preview-gear');
    const render = () => {
        const items = playerInventory.filter(i=>i.count > 0 && SLOT_TO_EQUIP_KEY[i.slot]);
        const old = pick.value;
        pick.replaceChildren(new Option('Примерить без надевания',''),...items.map(i=>new Option(i.name,i.itemId)));
        pick.value = old;
    };
    pick.addEventListener('focus',render);
    pick.addEventListener('change',()=>document.getElementById('preview-report').textContent =
        previewKit(playerInventory.find(i=>i.itemId===pick.value)));
    document.getElementById('preview-kit').addEventListener('toggle',render);
});
