// ============================================================================
// COMBAT-CALC.JS — чистые расчёты боя, общие для сайта игрока (index.html/cloud.js) и панели мастера (gm.js).
// Раньше формула урона по врагу была записана прямо внутри CloudSync.applyDamageToEnemy — предпросмотр
// («сколько реально снимется») пришлось бы дублировать и он мог бы разойтись с настоящим применением.
// Теперь расчёт один: previewDamage() вызывается и для предпросмотра, и при реальном «Применить».
// Файл не зависит от DOM и Firebase и ничего не пишет — только считает.
// ============================================================================
(function (root) {
    'use strict';

    const MAGIC_TYPES = ['fire', 'frost', 'shock', 'magic'];
    const TYPE_LABEL = { physical: 'физический', bleed: 'кровотечение', fire: 'огонь', frost: 'холод', shock: 'электричество', poison: 'яд', magic: 'магия', true: 'сквозь сопротивление' };

    // enemy: объект врага из сессии ({resist:{physical:25,…}, statusEffects:[{res:{…}}]}).
    // dmgType: 'physical'/'fire'/… (без типа резисты не применяются — как и раньше).
    // penetrationPct: пробитие защиты — снижает ПОЛОЖИТЕЛЬНЫЙ резист цели на этот удар (уязвимость пробитием не «лечится»).
    // Возвращает { base, finalDmg, resist (итоговый, %), notes:[…] } — notes годятся для вывода пользователю.
    // bonusesCtx (необязательно, TASK-001): { steps } из StBonuses.computePlayerWeaponAttack — тогда dmgAmount считается
    // СЫРОЙ базой оружия и бонусы применяются до резистов. Без него всё как раньше: dmgAmount — уже итоговый урон.
    function previewDamage(enemy, dmgAmount, dmgType, penetrationPct, bonusesCtx) {
        const e = enemy || {};
        if (bonusesCtx && bonusesCtx.steps && typeof window !== 'undefined' && window.StBonuses) {
            dmgAmount = window.StBonuses.applyBonuses(dmgAmount, bonusesCtx.steps);
        }
        const base = Math.max(0, Number(dmgAmount) || 0);
        const notes = [];
        if (dmgType === 'true') return { base, finalDmg: Math.round(base), resist: 0, notes };
        let resist = dmgType && e.resist ? (e.resist[dmgType] || 0) : 0;
        if (dmgType && resist) notes.push((resist > 0 ? 'резист ' : 'уязвимость ') + (TYPE_LABEL[dmgType] || dmgType) + ' ' + Math.abs(resist) + '%');
        // Общий магический резист врага (Жрец-дракон 50%, автоматоны и Луркеры 25%) действует и на огонь/холод/электричество —
        // раньше прибавлялся только магический резист от статусов, а базовый — лишь к урону типа «магия».
        if (dmgType && dmgType !== 'magic' && MAGIC_TYPES.indexOf(dmgType) !== -1 && e.resist && e.resist.magic) {
            const before = resist; resist = Math.max(resist, Math.min(100, resist + e.resist.magic)); notes.push('резист магии +' + (resist - before) + '%');
        }
        if (dmgType === 'physical' && resist > 0) {
            const armorLost = (e.statusEffects || []).reduce((n,s)=>n+Math.max(0,Number(s?.armorBreak)||0),0);
            if (armorLost) { const loss = Math.min(resist,Math.round(armorLost/10)); resist -= loss; notes.push('разрушенная броня −' + loss + '%'); }
        }
        if (penetrationPct && resist > 0) {
            const before = resist;
            resist = Math.max(0, resist - penetrationPct);
            notes.push('пробитие −' + (before - resist) + '%');
        }
        // Статус-эффекты на враге с резистами/уязвимостями (яды и зелья). Для огня/холода/электричества дополнительно действует общий «магический».
        if (dmgType && Array.isArray(e.statusEffects)) {
            let delta = 0;
            e.statusEffects.forEach(st => {
                if (!st || !st.res) return;
                delta += (st.res[dmgType] || 0);
                if (MAGIC_TYPES.indexOf(dmgType) !== -1 && dmgType !== 'magic') delta += (st.res.magic || 0);
            });
            if (delta) { resist += delta; notes.push('статусы на цели ' + (delta > 0 ? '+' : '') + delta + '%'); }
        }
        const finalDmg = Math.max(0, Math.round(base * (1 - resist / 100)));
        return { base, finalDmg, resist, notes };
    }

    // Все части урона относятся к одному попаданию. Сначала считаем
    // каждую по её защите, затем применяем общий итог одним изменением HP.
    function previewIntrinsicWeaponHit(enemy, dmg, type, penetration, intrinsic) {
        const base = Math.max(0, Number(dmg) || 0);
        // Защита от стрел — только для физической части выстрела,
        // не для добавленной стихии, яда или чистого урона.
        if (intrinsic.arrowAttack && Number(enemy?.resist?.arrow)) {
            enemy={...enemy,resist:{...enemy.resist,physical:(Number(enemy.resist.physical)||0)+Number(enemy.resist.arrow)}};
        }
        const bypass = type === 'physical' ? Math.min(base, intrinsic.armorBypass || 0) : 0;
        const regular = previewDamage(enemy, base - bypass, type, penetration);
        const notes = base > bypass ? regular.notes.slice() : [];
        let finalDmg = regular.finalDmg;
        if (bypass) {
            // Положительный базовый физический резист в данных врага — броня.
            // Уязвимость и защита от текущих статусов остаются в расчёте.
            const armor = Math.max(0, Number(enemy?.resist?.physical) || 0);
            const punch = previewDamage(enemy, bypass, 'physical', armor);
            finalDmg += punch.finalDmg;
            notes.push('сквозь броню: ' + bypass + ' → ' + punch.finalDmg +
                (punch.resist ? ' (остальная защита ' + punch.resist + '%)' : ''));
        }
        const bleed = intrinsic.bleed || 0;
        if (bleed) {
            const wound = previewDamage(enemy, bleed, 'bleed', 0);
            finalDmg += wound.finalDmg;
            notes.push('кровотечение сразу: +' + wound.finalDmg +
                (wound.resist ? ' (до защиты ' + bleed + ')' : ''));
        }
        // Дополнительные типы одного попадания (например, физический урон
        // и яд «Вызова роя») рассчитываются до единственной записи HP.
        let extraBase = 0;
        if (Array.isArray(intrinsic.components) && intrinsic.components.length) {
            if (base > bypass) notes.unshift((TYPE_LABEL[type] || type) + ': ' + (base - bypass) + ' → ' + regular.finalDmg);
            intrinsic.components.forEach(part => {
                const extra = previewDamage(enemy, part.dmg, part.type, part.penetrationPct || 0);
                extraBase += extra.base;
                finalDmg += extra.finalDmg;
                notes.push((TYPE_LABEL[part.type] || part.type) + ': ' + extra.base + ' → ' + extra.finalDmg +
                    (extra.notes.length ? ' (' + extra.notes.join(', ') + ')' : ''));
            });
        }
        const lifeStolen = Math.min(Math.max(0, (Number(enemy?.curHp) || 0) - finalDmg),
            previewDamage(enemy, intrinsic.lifeSteal || 0, 'magic', 0).finalDmg);
        const manaStolen = Number(enemy?.curHp) > 0 ? Math.min(Math.max(0, Number(enemy?.curMp) || 0),
            previewDamage(enemy, intrinsic.manaSteal || 0, 'magic', 0).finalDmg) : 0;
        if (intrinsic.lifeSteal) notes.push('поглощение здоровья: +' + lifeStolen);
        if (intrinsic.manaSteal) notes.push('поглощение магии: +' + manaStolen);
        return { base: base + bleed + extraBase + (intrinsic.lifeSteal || 0), finalDmg: finalDmg + lifeStolen, resist: 0, notes, lifeStolen, manaStolen };
    }

    // Короткая подпись резистов врага для списков: «(резист: физический 25%, огонь −50%)»; пусто, если резистов нет.
    function resistSummary(enemy) {
        const r = (enemy && enemy.resist) || {};
        const parts = Object.keys(r).filter(k => r[k]).map(k => (TYPE_LABEL[k] || k) + ' ' + (r[k] < 0 ? '−' + Math.abs(r[k]) : r[k]) + '%');
        return parts.length ? '(резист: ' + parts.join(', ') + ')' : '';
    }

    // ---- Статусы на врагах: что они реально делают ----
    // noAttack — не может атаковать (мастер не бросит атаку); helpless — любая атака по нему попадает;
    // advantage — следующая атака по нему с преимуществом (снимается после броска); breakOnDamage — спадает от урона;
    // rollPenalty — штраф к его кубам (и атаке, и защите); frenzy — бьёт любую цель; slow — замедлен.
    const STATUS_RULES = {
        'Страх': { noAttack: true }, 'Бегство': { noAttack: true },
        'Успокоение': { noAttack: true }, 'Умиротворение': { noAttack: true },
        'Паралич': { noAttack: true, helpless: true },
        'Полиморф': { noAttack: true, helpless: true, breakOnDamage: true },
        'Оглушение': { noAttack: true },
        'Под контролем': { noAttack: true },
        'Потеря равновесия': { rollPenalty: -2 }, 'Шатается': { advantage: true },
        'Ярость': { frenzy: true }, 'Бешенство': { frenzy: true },
        'Ошеломление': { rollPenalty: -3 }, 'Ослабление': { rollPenalty: -2 },
        'Гравитационная клетка': { immobile: true },
        'Заморожен': { noAttack: true, frozen: true }
    };
    function statusRule(name) {
        const n = String(name || '');
        if (STATUS_RULES[n]) return Object.assign({}, STATUS_RULES[n]);
        if (/^Замедление/.test(n)) return { slow: true };
        return {};
    }
    // Сводка по всем статусам врага: флаги из самих статусов + правила по имени (старые записи без флагов тоже работают).
    function statusFlags(enemy) {
        const out = { noAttack: null, helpless: false, helplessName: '', advantage: false, rollPenalty: 0, frenzy: null, slow: false, slowFt: 0, immobile: false };
        ((enemy && enemy.statusEffects) || []).forEach(function (st) {
            if (!st) return;
            const r = Object.assign(statusRule(st.name), st);
            if (r.noAttack && !out.noAttack) out.noAttack = st;
            if (r.helpless) { out.helpless = true; out.helplessName = st.name; }
            if (r.advantage) out.advantage = true;
            if (typeof r.rollPenalty === 'number') out.rollPenalty += r.rollPenalty;
            if (r.frenzy) out.frenzy = st;
            if (r.slow) { // «−15 фт скорости» из описания; без числа — 10 фт (статус мастера «Замедление»)
                out.slow = true;
                const m = String(st.desc || st.description || '').match(/(\d+)\s*(?:фт|фут)/);
                out.slowFt += typeof st.slowFt === 'number' ? st.slowFt : (m ? parseInt(m[1]) : 10);
            }
            // Не может сдвинуться с места: паралич, оглушение, обездвиживание (клетка), заморозка.
            if ((r.helpless && !r.breakOnDamage) || r.immobile || r.frozen || st.name === 'Оглушение') out.immobile = true;
        });
        return out;
    }

    function weaponSlowAmount(slow) {
        return slow.feet ? '−' + slow.feet + ' фт' : '−' + slow.percent + '%';
    }

    function weaponSlowSummary(enemy) {
        return (enemy.weaponSlows || []).map(slow => {
            const current = enemy.ownTurn?.active && enemy.ownTurn.seq === slow.turn;
            return '«' + slow.source + '» ' + weaponSlowAmount(slow) + ' скорости · ' + (current ? 'этот ход' : 'следующий ход');
        }).join(', ');
    }

    function enemySpeed(enemy, tokenSpeed) {
        const base = parseInt(tokenSpeed) || parseInt(enemy.speed) || 30;
        const flags = statusFlags(enemy);
        const turn = enemy.ownTurn;
        const activeSlows = turn?.active ? (enemy.weaponSlows || []).filter(slow => slow.turn === turn.seq) : [];
        const weaponSlowFt = activeSlows.reduce((sum, slow) =>
            sum + (slow.feet || base * slow.percent / 100), 0);
        return { base, feet: flags.immobile ? 0 : Math.max(0, base - flags.slowFt - weaponSlowFt), flags };
    }

    // Итоговое сопротивление ИГРОКА входящему урону (атака врага, ловушка, руна/зона — везде одинаково).
    // res — computeTotalResistances() листа; extra — разовые прибавки (стрелы, щит). Для огня/холода/электричества
    // прибавляется сопротивление магии. Потолок 85%, но иммунитет (100%, вампир к ядам) остаётся полным;
    // уязвимости (вампир к огню, знак Ученика, зелья слабости) не обрезаются нулём — урон растёт.
    function playerIncomingResist(res, dmgType, extra) {
        if (dmgType==='true') return 0;
        res = res || {};
        const base = Number(res[dmgType]) || 0;
        if (base >= 100) return 100;
        let r = base + (Number(extra) || 0);
        if (dmgType === 'fire' || dmgType === 'frost' || dmgType === 'shock') r += Number(res.magic) || 0;
        return Math.max(-100, Math.min(85, r));
    }

    // Процент возврата берём из уже поглощённого урона, а не всего входящего.
    // 25% усиленного Малого оберега + 50% «Оберега-поглотителя» = 75%.
    function outsideCombatScope(scope,uid) {
        if(!scope||!uid)return false;
        const key='p_'+String(uid).replace(/[^A-Za-z0-9-]/g,'_');
        if(scope.tokens?.includes(key))return false;
        return Array.isArray(scope.roster)?!scope.roster.includes(uid):!!(scope.city?.includes(uid)||scope.road?.includes(uid));
    }
    // Long disconnections use compressed, durable scoped intervals. The
    // previous ten-step history is still read for sessions before migration.
    function excludedCombatSteps(party,uid,from,to,kind=null) {
        if(!party||!uid||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from>to)return 0;
        const runs=Array.isArray(party.combatScopeRuns)?party.combatScopeRuns:[];
        let count=0;
        for(const r of runs)if(Number.isSafeInteger(r?.from)&&Number.isSafeInteger(r?.to)&&(!kind||r.kind===kind)&&outsideCombatScope(r.scope,uid))count+=Math.max(0,Math.min(to,r.to)-Math.max(from,r.from)+1);
        for(const s of party.combatStepHistory||[])if(s?.tick>=from&&s.tick<=to&&(!kind||s.kind===kind)&&outsideCombatScope(s.scope,uid)&&!runs.some(r=>r.from<=s.tick&&s.tick<=r.to))count++;
        return Math.min(to-from+1,count);
    }
    function applicableCombatSteps(party,uid,previous,tick,fallbackOutside=false,limit=10){
        const history=Array.isArray(party?.combatStepHistory)?party.combatStepHistory:[],runs=Array.isArray(party?.combatScopeRuns)?party.combatScopeRuns:[];
        const out=[],firstRun=runs[0]?.from??Infinity;
        for(let i=tick;i>previous&&out.length<limit;i--){
            const run=runs.findLast(r=>r.from<=i&&i<=r.to),step=history.findLast(r=>r?.tick===i);
            if(run&&outsideCombatScope(run.scope,uid)){i=Math.max(previous+1,run.from);continue;}
            if(step&&outsideCombatScope(step.scope,uid))continue;
            if(!run&&!step&&i<firstRun&&fallbackOutside)break;
            out.push({tick:i,kind:step?.kind||run?.kind||null});
        }
        return out.reverse();
    }
    function wardExpired(ward, code, tick, party=null, uid=null) {
        const deadline=ward?.endsAtTick,t=Number(tick)||0;
        if(!ward||!code||ward.sessionCode!==code||!Number.isFinite(deadline)||t<deadline)return false;
        return t-deadline+1>excludedCombatSteps(party,uid,deadline,t);
    }
    // Заново учитываем только броню оберега, остальной расчёт берём из
    // сохранённого листа (полезно мастеру, когда игрок отключился).
    function wardPhysicalResist(sheet, code, tick, party=null, uid=null) {
        const base = sheet?.wardResistBase;
        if (!base || !['armorWithoutWards','nonArmor','afterCap'].every(k => Number.isFinite(base[k])))
            return sheet?.resistances?.physical || 0;
        const armor = (sheet.activeTimedEffects || []).reduce((n,e) => n +
            (e?.ward && e.ward.left > 0 && e.turnsRemaining !== 0 && !wardExpired(e.ward, code, tick,party,uid) ? Number(e.armor) || 0 : 0), 0);
        const raw = base.nonArmor + Math.round((base.armorWithoutWards + armor) / 10);
        return Math.max(0, Math.min(85, raw)) + base.afterCap;
    }
    function wardManaGain(effect, absorbed, absorbPerk) {
        const w = effect?.ward || {};
        let innate = Number(w.manaGainPct);
        if (!Number.isFinite(innate)) {
            // Старый сохранённый усиленный оберег содержит именно текст усиления.
            // Полный текст обычного свитка содержит обе версии — его не повышаем.
            const desc = String(effect?.description || '');
            innate = (effect?.effectName || effect?.name) === 'Малый оберег' &&
                !/Усиленный эффект/i.test(desc) && /поглощая[^.\n]*25\s*%/i.test(desc) ? 25 : 0;
        }
        const pct = Math.max(0, Math.min(75, innate + (absorbPerk ? 50 : 0)));
        return Math.floor(Math.max(0, Number(absorbed) || 0) * pct / 100);
    }

    root.StCombat = { previewDamage, previewIntrinsicWeaponHit, resistSummary, TYPE_LABEL, statusRule, statusFlags, STATUS_RULES, playerIncomingResist, enemySpeed, weaponSlowAmount, weaponSlowSummary, outsideCombatScope,excludedCombatSteps,applicableCombatSteps,wardExpired, wardPhysicalResist, wardManaGain };
})(typeof window !== 'undefined' ? window : globalThis);
