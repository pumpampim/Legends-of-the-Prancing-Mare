// ============================================================================
// COMBAT-BONUSES.JS — расчёт урона оружием в одном месте (TASK-001, вариант А)
//
// Зачем: формула удара игрока жила внутри updateCombat (index.html) вперемешку с чтением DOM, а дух на оружии —
// отдельно, в rollPlayerAttack. Теперь вся арифметика здесь, а index.html только СОБИРАЕТ входные данные
// (поля листа, перки, эффекты, бога) и рисует результат. Модуль без DOM и без Firebase: его можно гонять
// на фиксированных данных (window.__stSelfTestAttack) и одинаково звать с листа игрока и с экрана мастера.
//
// ВАЖНО: математика перенесена ОДИН В ОДИН, включая порядок шагов и места округления. Проценты здесь
// перемножаются по очереди (каждый — Math.round(урон × (1 + %/100))), а не складываются, и общего потолка
// множителя нет — это правила автора. Менять порядок шагов = менять баланс, только по явному решению.
// ============================================================================
(function () {
    'use strict';

    // Двуручное: мечи, секиры, молоты, а также пики и боевые посохи (раньше им некуда было деться, кроме «двуручного меча»).
    const TWO_HANDED = ['twohand_sword', 'twohand_axe', 'twohand_hammer', 'twohand_pike', 'twohand_staff'];
    const abilityMod = v => Math.floor((v - 10) / 2);

    // Урон оружия и стрел в данных уже пересчитан (+35%, решение Никиты 2026-11-02) — в формуле удара берётся как есть.
    // WEAPON_DATA_SCALE нужен только там, где из данных строят врагов: их урон остаётся прежним (см. gm.js).
    const WEAPON_DATA_SCALE = 1.35, HEAVY_DATA_SCALE = 1.5;
    const weaponBase = n => Number(n) || 0;
    const CROSSBOW_SHOT_BONUS = 0.85; // +85% к (урон арбалета + болт) за выстрел: арбалет заряжается ход
    // Какой навык усиливает атаку данным оружием (та же логика, что weaponBoostSkill в index.html).
    function weaponBoostSkill(mode, wepType, isTwoHanded) {
        if (mode !== 'melee') return 'стрельба';
        if (wepType === 'unarmed') return null;
        return isTwoHanded ? 'двуручное оружие' : 'одноручное оружие';
    }

    // Урон оружием игрока. input — уже прочитанные значения листа (см. collectPlayerAttackInput в index.html):
    //   mode 'melee'|'ranged', starve, str, dex, wis, perks,
    //   isPowerAttack, isDualWield, isSprintAttack,
    //   melee: { dmg, type, weaponType, name, offhandDmg, offhandWeaponType }, ranged: { dmg, ammoDmg, type, weaponType, name }  (dmg — parseInt, может быть NaN),
    //   enchantDmgMelee, enchantDmgRanged, offhandEnchantDmg,
    //   weaponDmgPct, skillBoostPct: { 'стрельба', 'одноручное оружие', 'двуручное оружие' },
    //   unarmedBonus, steelFistsArmor (класс брони тяжёлых перчаток, 0 если не тяжёлая броня/нет перчаток),
    //   weaponDmgFlat, god (activeGodBonuses), elementalEnchant: { melee, ranged }, sheogorathMult.
    // steps — журнал шагов {source, op:'add'|'mul', value}; по нему applyBonuses воспроизводит итог.
    function computePlayerWeaponAttack(input) {
        const I = input || {};
        const mode = I.mode;
        const starve = I.starve || 0;
        const str = I.str, dex = I.dex;
        const perks = I.perks || {};
        const gb = k => (I.god && I.god[k]) || 0;
        const steps = [];
        let totalDmg = 2, bleedDmg = 0;
        const add = (source, v) => { if (v) steps.push({ source, op: 'add', value: v }); totalDmg += v; };
        const mul = (source, f) => { steps.push({ source, op: 'mul', value: f }); const withoutBleed = Math.round((totalDmg - bleedDmg) * f); totalDmg = Math.round(totalDmg * f); bleedDmg = totalDmg - withoutBleed; };

        let baseDmg = 2, hitModifier = 0, ammoBase = 0;
        let wepType = 'unarmed';
        const infoNotes = [];
        let enchantDmgMain = 0, offhandDmg = 0, offhandEnchantDmg = 0, statModForFormula = 0, statLabelForFormula = 'Сила';
        let trueDmg = I.foodTrueDmg || 0;      // урон «сквозь сопротивление» (Копейщик/Пикосажатель/Боевые искусства): идёт отдельным ударом без резиста
        let decapChance = 0; // «Безжалостный/Сокрушительный удар»: шанс обезглавить силовой атакой
        let armorIgnore = 0;  // доля брони (физ. резиста) цели, которую удар игнорирует: 0.45 = 45%

        const strMod = Math.floor((str - 10) / 2);
        const dexMod = Math.floor((dex - 10) / 2);
        const isPowerAttack = !!I.isPowerAttack, isDualWield = !!I.isDualWield, isSprintAttack = !!I.isSprintAttack;
        const melee = I.melee || {}, ranged = I.ranged || {};
        const mainKind = melee.weaponType || melee.type;

        if (mode === 'melee') {
            baseDmg = melee.dmg || 2;
            wepType = melee.type;
            if (wepType !== 'unarmed') baseDmg = weaponBase(baseDmg); // базовый урон оружия +35% (решение Никиты 2026-11-02)
            const wepName = String(melee.name || '').toLowerCase();
            // Призванное оружие (имя начинается с «Призван…») бьёт от Мудрости, а не от Силы.
            const isSummonedWeapon = wepName.indexOf('призван') === 0;
            const wisMod = abilityMod(I.wis);
            hitModifier = isSummonedWeapon ? wisMod : strMod;

            if (wepType === 'dagger') hitModifier += 1; // кинжал: +1 к атаке (как обещано в списке типов)
            if (wepType === 'twohand_sword') hitModifier -= 2;    // пика — без штрафа (по правилам)
            if (wepType === 'twohand_staff') hitModifier -= 3;
            if (wepType === 'twohand_axe') hitModifier -= 3;
            if (wepType === 'twohand_hammer') hitModifier -= 4;

            const isTwoHanded = TWO_HANDED.indexOf(wepType) !== -1;
            const isMainGauntlet = wepType === 'unarmed' && (melee.isKastet || mainKind === 'onehand:кастет');
            const offType = melee.offhandType || 'onehand';
            const offKind = melee.offhandWeaponType || offType;
            const isOffhandGauntlet = offType === 'unarmed' || offKind === 'onehand:кастет';
            const offBase = melee.offhandDmg || 0;
            const twoWeapons = isDualWield && !isTwoHanded && (wepType !== 'unarmed' || isMainGauntlet);
            const armedMain = wepType !== 'unarmed' || (isMainGauntlet && perks.canUseGauntlets);
            const armedOffhand = twoWeapons && offBase > 0 && (!isOffhandGauntlet || perks.canUseGauntlets);
            const isOneHandedWeapon = !isTwoHanded && wepType !== 'unarmed'; // перки ветки «Одноручное» — только одноручным оружием
            const isSpear = isOneHandedWeapon && mainKind === 'onehand:копьё';
            const isPike = isTwoHanded && (mainKind === 'twohand:пика' || mainKind === 'twohand_pike');

            // Бонусы от перков к базовому урону (дробные — округление только на множителях ниже, как и раньше)
            let perkBonus = 0;
            // Кастет без перка «Безоружный бой» — просто кулак (урон 2)
            if (isMainGauntlet && !perks.canUseGauntlets) { baseDmg = 2; infoNotes.push('👊 Без перка «Безоружный бой» кастетом бить нельзя — удар кулаком (2)'); }
            // Сильная рука — только одноручным оружием (кулаки и кастеты — безоружный бой), Варвар — двуручным
            perkBonus += baseDmg * (isTwoHanded ? (perks.twoHandedDamage || 0) : (isOneHandedWeapon ? (perks.oneHandedDamage || 0) : 0));
            // Кровопотеря — обычный урон; «через сопротивление» — отдельно (trueDmg), резист цели его не режет.
            if (isSpear) { perkBonus += (perks.spearBleedDamage || 0); bleedDmg += (perks.spearBleedDamage || 0); trueDmg += (perks.spearResistDamage || 0); }          // Копейщик
            if (isPike) { perkBonus += (perks.pikeBleedDamage || 0); bleedDmg += (perks.pikeBleedDamage || 0); trueDmg += (perks.pikeResistDamage || 0); }             // Пикосажатель
            if (isOneHandedWeapon && mainKind === 'onehand:топор') { perkBonus += (perks.axeBleedDamage || 0); bleedDmg += (perks.axeBleedDamage || 0); }
            if (wepType === 'twohand_axe') { perkBonus += (perks.greatAxeBleedDamage || 0); bleedDmg += (perks.greatAxeBleedDamage || 0); }
            if (wepType === 'unarmed') {
                const martialHit = perks.martialArtsHitBonus || 0;
                const martialDamage = perks.martialArtsTrueDmg || 0;
                hitModifier += martialHit;
                trueDmg += martialDamage;
                if (martialDamage) infoNotes.push(`👊 Боевые искусства: +${martialHit} к броску и +${martialDamage} сквозного урона`);
            }

            // Игнор брони (доля резиста цели): Костолом — булавы, Крушитель черепов — молоты, Отшельник — посохи.
            if (isOneHandedWeapon && mainKind === 'onehand:булава' && perks.maceArmorPenetration) {
                armorIgnore = Math.max(armorIgnore, perks.maceArmorPenetration);
                infoNotes.push(`🔨 Костолом: игнорирует ${Math.round(perks.maceArmorPenetration * 100)}% брони цели`);
            }
            if (wepType === 'twohand_hammer' && perks.hammerArmorPenetration) {
                armorIgnore = Math.max(armorIgnore, perks.hammerArmorPenetration);
                infoNotes.push(`🔨 Крушитель черепов: игнорирует ${Math.round(perks.hammerArmorPenetration * 100)}% брони цели`);
            }
            if (wepType === 'twohand_staff' && perks.staffArmorPenetration) {
                armorIgnore = Math.max(armorIgnore, perks.staffArmorPenetration / 100);
                infoNotes.push(`🪄 Отшельник: посох игнорирует ${perks.staffArmorPenetration}% брони цели`);
            }

            enchantDmgMain = I.enchantDmgMelee || 0;
            // Оружие, включая освоенный кастет, получает одну характеристику на общий удар.
            // У обычного оружия это Сила, у призванного — Мудрость. Удар кулаком сам по себе без Силы.
            const hasWeaponStat = armedMain || armedOffhand;
            const dmgStat = hasWeaponStat ? (isSummonedWeapon ? I.wis : str) : 0;
            statModForFormula = dmgStat; statLabelForFormula = hasWeaponStat ? (isSummonedWeapon ? 'Мудрость' : 'Сила') : 'без характеристики';
            totalDmg = baseDmg + perkBonus + dmgStat;
            steps.push({ source: 'оружие', op: 'set', value: baseDmg }, { source: 'перки', op: 'add', value: perkBonus }, { source: statLabelForFormula, op: 'add', value: dmgStat });
            add('зачарование оружия', enchantDmgMain);

            // У двух одноручных предметов общий бросок и раздельные бонусы оружия, включая кастеты.
            if (twoWeapons) {
                if (armedMain && perks.dualWieldHitBonus) hitModifier += perks.dualWieldHitBonus;
                offhandDmg = offBase > 0 && isOffhandGauntlet && !perks.canUseGauntlets ? 2 : weaponBase(offBase);
                offhandEnchantDmg = I.offhandEnchantDmg || 0;
                if (offhandDmg > 0 || offhandEnchantDmg > 0) add('второе оружие', offhandDmg + offhandEnchantDmg);
                // Перки второй руки определяются её типом. Сила уже учтена в общем ударе.
                // Попадание — один бросок, поэтому бонусы к попаданию по-прежнему только от правого оружия.
                if (armedOffhand && isOffhandGauntlet && wepType !== 'unarmed') {
                    const martialDamage = perks.martialArtsTrueDmg || 0;
                    trueDmg += martialDamage;
                    if (martialDamage) infoNotes.push(`👊 Боевые искусства (вторая рука): +${martialDamage} сквозного урона`);
                }
                if (offhandDmg > 0 && !isOffhandGauntlet && TWO_HANDED.indexOf(offType) === -1) {
                    let offPerk = offhandDmg * (perks.oneHandedDamage || 0);                    // Сильная рука
                    if (offKind === 'onehand:копьё') { offPerk += (perks.spearBleedDamage || 0); bleedDmg += (perks.spearBleedDamage || 0); trueDmg += (perks.spearResistDamage || 0); } // Копейщик
                    if (offKind === 'onehand:топор') { offPerk += (perks.axeBleedDamage || 0); bleedDmg += (perks.axeBleedDamage || 0); }           // кровотечение топора
                    if (offKind === 'onehand:булава' && perks.maceArmorPenetration && perks.maceArmorPenetration > armorIgnore) {
                        armorIgnore = perks.maceArmorPenetration;
                        infoNotes.push(`🔨 Костолом (второе оружие): игнорирует ${Math.round(perks.maceArmorPenetration * 100)}% брони цели`);
                    }
                    if (offPerk) add('второе оружие: перки', offPerk);
                }
            }
            if (trueDmg) infoNotes.push(`🩸 Сквозь сопротивление: +${trueDmg} урона (резист цели не режет)`);

            // Силовая атака / Рывок-атака. Перки каждой ветки — только своим оружием: «Боевая стойка», «Безжалостный удар»,
            // «Рывок» — одноручным; «Стойка чемпиона», «Сокрушительный удар», «Великий рывок» — двуручным.
            if (isPowerAttack && wepType !== 'unarmed') {
                hitModifier -= 1; // правила: силовая атака — −1 к кубам
                if (perks.powerAttackHitBonus && isOneHandedWeapon) hitModifier += perks.powerAttackHitBonus;
                if (perks.twoHandedPowerAttackHitBonus && isTwoHanded) hitModifier += perks.twoHandedPowerAttackHitBonus;

                const sprintPerkUnlocked = isTwoHanded ? perks.twoHandSprintDouble : perks.oneHandSprintDouble;
                if (isSprintAttack && sprintPerkUnlocked) {
                    mul('рывок-атака', 2);
                    infoNotes.push(`🏃 Рывок-атака: фиксированный х2 урона — между тобой и целью должно быть не меньше ${isTwoHanded ? 15 : 20} фт (подтверждает мастер)`);
                } else {
                    if (isSprintAttack && !sprintPerkUnlocked) {
                        infoNotes.push(`⚠ Галочка «Рывок-атака» стоит, но перк «${isTwoHanded ? 'Великий рывок' : 'Рывок'}» для этого оружия не открыт — считается как обычная силовая атака.`);
                    }
                    let powerMult = 1.5;
                    const standing = isTwoHanded ? (perks.twoHandStandingPower || 0) : (perks.oneHandStandingPower || 0);
                    if (standing) powerMult += standing;
                    if (isDualWield && !isTwoHanded && perks.dualWieldPowerAttackDamage) powerMult += perks.dualWieldPowerAttackDamage;
                    mul('силовая атака', powerMult);
                    const decap = isTwoHanded ? (perks.twoHandDecapChance || 0) : (perks.oneHandDecapChance || 0);
                    if (decap) { decapChance = decap; infoNotes.push(`💀 Шанс обезглавливания: ${Math.round(decap * 100)}% — бросается автоматически при «Применить»`); }
                }
            } else if (isSprintAttack) {
                infoNotes.push('⚠️ Рывок-атака засчитывается только вместе с «Силовой атакой»');
            }

            if (isOneHandedWeapon && isPowerAttack && mainKind === 'onehand:меч') hitModifier += (perks.swordPowerAttackHitBonus || 0);
            if (wepType === 'twohand_sword' && isPowerAttack) hitModifier += (perks.greatswordPowerAttackHitBonus || 0);

            if (perks.counterAttackBonus) infoNotes.push('🛡️ Контрудар активен: за каждые 2 полученных попадания +1 к кубам до смерти противника');
            if (wepType === 'unarmed' && perks.canUseGauntlets) infoNotes.push('👊 Безоружный бой: можно атаковать кастетами');
            if (isTwoHanded && perks.sweepingSideAttack && isPowerAttack) infoNotes.push('🌀 Веерная атака: силовая атака при шаге вбок задевает всех противников впереди');
        } else {
            // Дальний бой
            baseDmg = ranged.isStaff ? (ranged.dmg || 0) : weaponBase(ranged.dmg || 0); // лук/арбалет +35%, посох в слоте дальнего боя как был
            const ammoDmg = weaponBase(ranged.ammoDmg || 0); // боеприпас — тоже часть «оружия»
            ammoBase = ammoDmg;
            wepType = ranged.type;
            const rangedWepName = String(ranged.name || '').toLowerCase();
            const isSummonedRanged = rangedWepName.indexOf('призван') === 0; // призванный лук бьёт от Мудрости
            const wis = I.wis;
            const rangedWisMod = abilityMod(wis);
            hitModifier = isSummonedRanged ? rangedWisMod : dexMod;
            enchantDmgMain = I.enchantDmgRanged || 0;
            statModForFormula = isSummonedRanged ? wis : dex; statLabelForFormula = isSummonedRanged ? 'Мудрость' : 'Ловкость';
            totalDmg = baseDmg + (isSummonedRanged ? wis : dex) + ammoDmg;
            steps.push({ source: 'оружие', op: 'set', value: baseDmg }, { source: statLabelForFormula, op: 'add', value: statModForFormula }, { source: 'стрела', op: 'add', value: ammoDmg });
            add('зачарование оружия', enchantDmgMain);
            // Арбалет стреляет раз в два хода («1 ход на КД»), поэтому каждый болт бьёт сильнее: +80% от оружия и болта.
            // Без этого выстрел был вровень с луком и арбалет проигрывал вдвое (баланс оружия 2026-11-02).
            if (wepType === 'crossbow' && !isSummonedRanged && !ranged.isStaff) add('арбалет: тяжёлый болт', Math.round((baseDmg + ammoDmg) * CROSSBOW_SHOT_BONUS));

            if (perks.rangedDamagePercent && (wepType === 'bow' || wepType === 'crossbow') && !ranged.isStaff) add('Избыточное натяжение', Math.round(baseDmg * perks.rangedDamagePercent)); // только базовый урон лука
            if (perks.criticalShotStrFraction) {
                const strBonus = Math.round(str * perks.criticalShotStrFraction); // доля значения Силы (¼/½/полная), не модификатора
                if (strBonus) {
                    add('Критический выстрел', strBonus);
                    infoNotes.push(`🎯 Критический выстрел: +${strBonus} от Силы`);
                }
            }
            if (perks.rangedHitBonus) hitModifier += perks.rangedHitBonus;
            if (ranged.isStaff && perks.staffArmorPenetration) { // посох в слоте дальнего боя — «Отшельник» действует и тут
                armorIgnore = Math.max(armorIgnore, perks.staffArmorPenetration / 100);
                infoNotes.push(`🪄 Отшельник: посох игнорирует ${perks.staffArmorPenetration}% брони цели`);
            }
        }

        hitModifier -= starve * 2;

        // Снаряжение «+N% базового урона оружия» (Щит налетчика): от базы самого оружия, без кулаков.
        const gearPct = (I.gearBaseWeaponPct || 0) + (mode === 'ranged' ? I.gearRangedBasePct || 0 : wepType !== 'unarmed' && !TWO_HANDED.includes(wepType) ? I.gearOnehandBasePct || 0 : 0);
        if (gearPct && wepType !== 'unarmed' && baseDmg) add('снаряжение: % базового урона оружия', Math.round(baseDmg * gearPct / 100));
        if (I.gearBaseWeaponFlat && wepType !== 'unarmed') add('снаряжение: базовый урон оружия', I.gearBaseWeaponFlat);
        if (I.gearDeathbrandPct && mode === 'melee' && isDualWield && offhandDmg > 0 && wepType !== 'unarmed') mul('Печать Смерти: оружие в обеих руках', 1+I.gearDeathbrandPct/100);
        // Баффы «урон оружия +N%» (заклинания/зелья)
        const weaponDmgPct = I.weaponDmgPct || 0;
        if (weaponDmgPct) mul('бафф урона оружия', 1 + weaponDmgPct / 100);
        // «Повышение навыка» (зачарование/зелье): Одноручное/Двуручное/Стрельба
        const boostSkillKey = weaponBoostSkill(mode, wepType, TWO_HANDED.indexOf(wepType) !== -1);
        const weaponBoostPct = boostSkillKey ? ((I.skillBoostPct || {})[boostSkillKey] || 0) : 0;
        if (weaponBoostPct && wepType !== 'unarmed') add('повышение навыка (% базы оружия)', Math.round((baseDmg + ammoBase) * weaponBoostPct / 100)); // от базы оружия, не от всей суммы
        else if (weaponBoostPct) mul('повышение навыка', 1 + weaponBoostPct / 100);
        if (mode === 'melee' && wepType === 'unarmed') { const unB = I.unarmedBonus || 0; if (unB) add('Трансмутация мускулы', unB); }
        if (mode === 'melee' && wepType === 'unarmed' && I.unarmedEnchant) add('Усиление рукопашного боя', I.unarmedEnchant); // зачарование перчаток/колец
        let steelFistsNote = 0;
        if (mode === 'melee' && wepType === 'unarmed' && perks.steelFists && I.steelFistsArmor) { // «Стальные кулаки»
            add('Стальные кулаки', I.steelFistsArmor); steelFistsNote = I.steelFistsArmor;
        }
        const weaponDmgFlat = I.weaponDmgFlat || 0;
        if (weaponDmgFlat) { steps.push({ source: weaponDmgFlat < 0 ? 'ослабление' : 'активные эффекты', op: 'add', value: weaponDmgFlat }, { source: 'не ниже 0', op: 'max0' }); totalDmg = Math.max(0, totalDmg + weaponDmgFlat); }

        // Бонусы бога
        const godDmgNotes = [];
        if (steelFistsNote) godDmgNotes.push('«Стальные кулаки» +' + steelFistsNote);
        if (gb('weaponDmg')) { mul('бог: оружие', 1 + gb('weaponDmg') / 100); godDmgNotes.push(`оружие +${gb('weaponDmg')}%`); }
        if (mode === 'melee' && gb('meleeDmg')) { mul('бог: ближний бой', 1 + gb('meleeDmg') / 100); godDmgNotes.push(`ближний бой +${gb('meleeDmg')}%`); }
        if (mode !== 'melee' && gb('rangedDmg')) { mul('бог: дальний бой', 1 + gb('rangedDmg') / 100); godDmgNotes.push(`дальний бой +${gb('rangedDmg')}%`); }
        if (gb('pureDmg')) godDmgNotes.push(`🩸 Намира: +${gb('pureDmg')} чистого урона (отдельным ударом)`);
        if (gb('poisonFlatDmg')) godDmgNotes.push(`☠ Намира: +${gb('poisonFlatDmg')} урона ядом (отдельным ударом)`);
        if (gb('fireWeaponDmg')) godDmgNotes.push(`🔥 Мерунес Дагон: +${gb('fireWeaponDmg')} урона огнём (отдельным ударом)`);
        if (mode === 'melee' && gb('axeDmg') && (wepType === 'twohand_axe' || mainKind === 'onehand:топор')) {
            mul('бог: топор', 1 + gb('axeDmg') / 100); godDmgNotes.push(`топор/секира (Талос) +${gb('axeDmg')}%`);
        }
        if (enchantDmgMain && gb('elementalWeaponDmg')) { // Азура: зачарованное стихийное оружие +10 урона (плоско)
            if ((I.elementalEnchant || {})[mode === 'melee' ? 'melee' : 'ranged']) {
                const bEl = gb('elementalWeaponDmg');
                add('бог: стихийное оружие', bEl); godDmgNotes.push(`стихийное оружие (Азура) +${bEl}`);
            }
        }
        if (enchantDmgMain && gb('enchantDmg')) {
            const bonus = Math.round(enchantDmgMain * gb('enchantDmg') / 100);
            add('бог: зачарование', bonus); godDmgNotes.push(`зачарование (Акатош) +${bonus}`);
        }
        if (isPowerAttack && gb('powerAttackDmg') && mode === 'melee') {
            mul('бог: силовая атака', 1 + gb('powerAttackDmg') / 100); godDmgNotes.push(`силовая атака +${gb('powerAttackDmg')}%`);
        }
        // Шеогорат — случайный множитель на ход. Условие «!== 1» сохранено как было (undefined тоже проходит).
        if (I.sheogorathMult !== 1) {
            mul('Шеогорат', I.sheogorathMult);
            godDmgNotes.push(`Шеогорат: урон ×${I.sheogorathMult} на этот ход`);
        }
        if (isPowerAttack && gb('powerAttackHeal')) {
            godDmgNotes.push(`⚕️ Малакат: убийство силовой атакой вернёт ${gb('powerAttackHeal')}% ХП`);
        }
        if (gb('instantKillChance')) {
            godDmgNotes.push(`💀 Шанс мгновенного убийства (Мерунес Дагон): ${gb('instantKillChance')}% — бросается автоматически при «Применить»`);
        }

        if (I.uniqueDailyDamage) add('именное оружие: убийства сегодня', I.uniqueDailyDamage);
        if (mode === 'melee' && isPowerAttack && I.uniqueSmithPowerDamage) add('Глиняная дробилка: кузнечное дело', I.uniqueSmithPowerDamage);

        // Множитель скрытности считается, но НЕ применяется здесь: его включает галочка/заклинание при броске.
        let sneakMult = 2;
        if (wepType === 'dagger') sneakMult = perks.assassinBladeUnlocked ? 6 : 3;
        else if (mode === 'melee' && wepType === 'onehand' && perks.backstabUnlocked) sneakMult = 3;
        else if (mode !== 'melee' && perks.sneakBowTriple) sneakMult = 4; // «Верный прицел»: скрытный выстрел ×4 (луки и арбалеты; без перка ×2)
        if (mode !== 'melee' && wepType === 'thrown' && ranged.throwKind === 'knife') sneakMult = Math.max(sneakMult, 3); // метательный нож — как кинжал
        sneakMult += gb('sneakMult'); // Боэтия/Ноктюрнал

        return {
            totalDmg, bleedDmg: Math.max(0, Math.min(totalDmg, bleedDmg)), hitModifier, sneakMult, mode, wepType, baseDmg, trueDmg, armorIgnore, decapChance,
            enchantDmgMain, offhandDmg, offhandEnchantDmg, statModForFormula, statLabelForFormula,
            weaponDmgPct, weaponBoostPct, boostSkillKey, weaponDmgFlat,
            infoNotes, godDmgNotes, steps
        };
    }

    // Воспроизводит итог по журналу шагов — для previewDamage(…, bonusesCtx) и проверок.
    // base подменяет первый шаг 'set' (если есть), остальные применяются как записаны.
    function applyBonuses(base, steps) {
        let x = Number(base) || 0, first = true;
        (steps || []).forEach(s => {
            if (s.op === 'set') { x = first ? x : s.value; first = false; return; }
            if (s.op === 'add') x += s.value;
            else if (s.op === 'mul') x = Math.round(x * s.value);
            else if (s.op === 'max0') x = Math.max(0, x);
        });
        return x;
    }

    // Урон духа на оружии (огонь/мороз/шок): база духа × (1 + Разрушение%) × (1 + стихийное оружие бога%).
    function weaponSpiritDamage(spiritDmg, destructionBoostPct, elementalGodPct) {
        return Math.round(spiritDmg * (1 + (destructionBoostPct || 0) / 100) * (1 + (elementalGodPct || 0) / 100));
    }

    // Удар врага оружием: база оружия + ЗНАЧЕНИЕ характеристики (Сила — ближний, Ловкость — лук), как у игрока.
    // Перков, богов и зелий у врагов нет — поля additivePct/mult оставлены для единого формата разбивки.
    function collectEnemyAttackBonuses(enemy) {
        const e = enemy || {};
        const base = e.weaponDmg || 0;
        if (!base) return { base: 0, stat: 0, total: 0, label: '', weaponEnchant: 0, spiritFlat: 0, additivePct: 0, mult: 1, notes: [] };
        const stat = e.isRanged ? (e.dex || 0) : (e.str || 0);
        const label = e.isRanged ? 'ЛОВ' : 'СИЛ';
        // Стрела/болт из экипированного колчана добавляет свой урон к выстрелу — как у героя (лук + стрела + ЛОВ).
        const ammo = e.isRanged ? enemyAmmoDmg(e.ammo) : 0;
        const notes = [{ source: 'оружие', value: base }];
        if (ammo) notes.push({ source: e.ammo.bolt ? 'болт' : 'стрела', value: ammo });
        notes.push({ source: label, value: stat });
        return { base, stat, ammo, ammoName: ammo ? e.ammo.name : '', total: base + ammo + stat, label, weaponEnchant: 0, spiritFlat: 0, additivePct: 0, mult: 1, notes };
    }

    // Совместимое имя из ТЗ: «собрать бонусы атаки игрока» — это и есть полный расчёт.
    const collectPlayerAttackBonuses = computePlayerWeaponAttack;

    // Пять фиксированных сценариев для ручной проверки: window.__stSelfTestAttack() в консоли листа или экрана мастера.
    // Данные одинаковые на обеих страницах, поэтому и числа должны совпасть.
    const SELF_TEST_BASE = {
        mode: 'melee', starve: 0, str: 14, dex: 12, wis: 10, perks: { oneHandedDamage: 0.2 },
        isPowerAttack: false, isDualWield: false, isSprintAttack: false,
        melee: { dmg: 8, type: 'onehand', name: 'Стальной меч', offhandDmg: 0 },
        ranged: { dmg: 0, ammoDmg: 0, type: 'bow', name: '' },
        enchantDmgMelee: 0, enchantDmgRanged: 0, offhandEnchantDmg: 0, weaponDmgPct: 0, skillBoostPct: {},
        unarmedBonus: 0, unarmedEnchant: 0, gearBaseWeaponPct: 0, steelFistsArmor: 0, weaponDmgFlat: 0, god: {}, elementalEnchant: {}, sheogorathMult: 1
    };
    const SELF_TEST_SCENARIOS = [
        ['базовый удар', {}],
        ['силовая атака', { isPowerAttack: true }],
        ['скрытная (кинжал, ×3)', { melee: { dmg: 4, type: 'dagger', name: 'Стальной кинжал', offhandDmg: 0 } }],
        ['дух огня (+5 зачар., Разрушение 20%)', { enchantDmgMelee: 5, spirit: { dmg: 10, destructionPct: 20 } }],
        ['бог Малакат (ближний +25%, оружие +10%)', { god: { meleeDmg: 25, weaponDmg: 10 } }]
    ];
    function selfTest(overrides) {
        const rows = SELF_TEST_SCENARIOS.map(([name, patch]) => {
            const inp = Object.assign({}, SELF_TEST_BASE, overrides || {}, patch);
            const r = computePlayerWeaponAttack(inp);
            const spirit = patch.spirit ? weaponSpiritDamage(patch.spirit.dmg, patch.spirit.destructionPct, (inp.god || {}).elementalWeaponDmg) : 0;
            return { сценарий: name, урон: r.totalDmg, попадание: r.hitModifier, скрытность: '×' + r.sneakMult, сТенью: r.totalDmg * r.sneakMult, дух: spirit, повтор: applyBonuses(r.baseDmg, r.steps) };
        });
        if (typeof console !== 'undefined' && console.table) console.table(rows);
        return rows;
    }

    // ===== Цифры оружия и брони: данные уже содержат действительные значения (оружие +35%, тяжёлая броня +50%) =====
    const HEAVY_ARMOR_DENSITY = 0; // плотность тяжёлой брони теперь внутри данных вещей
    const LIGHT_DODGE_PER = 20;
    function shownWeaponDmg(n) { return Number(n); }
    function isHeavyArmorItem(item) {
        if (!item) return false;
        if (/щит/i.test(String(item.slot || '')) || item.slot === 'shield') return false;
        return /heavy|тяж[её]л/i.test(String(item.armorType || '') + ' ' + String(item.category || ''));
    }
    function isLightArmorItem(item) {
        if (!item || /щит/i.test(String(item.slot || '')) || item.slot === 'shield') return false;
        return /light|л[её]гк/i.test(String(item.armorType || '') + ' ' + String(item.category || ''));
    }
    function shownArmor(n) { return Number(n); }
    function armorNote(n, item) { // подпись для карточек лёгкой брони: уклонение
        n = Number(n); if (!isFinite(n)) return '';
        return isLightArmorItem(item) ? ` (уклонение +${Math.round(n / LIGHT_DODGE_PER * 10) / 10}%)` : '';
    }
    function shownEffect(item) { return String((item && item.effect) || ''); }
    // Враги, собранные из таблиц оружия и брони, бьют и держат броню как раньше: пересчёт данных на них не распространяется.
    function enemyWeaponDmg(n) { return Number(n) / WEAPON_DATA_SCALE; }
    // Урон боеприпаса врага (в шкале врагов): из колчана ammo.dmg (табличный урон стрелы), иначе по названию из таблиц кузницы. Пустой колчан — 0.
    function enemyAmmoDmg(ammo) {
        if (!ammo || !((ammo.qty || 0) > 0)) return 0;
        let raw = typeof ammo.dmg === 'number' ? ammo.dmg : null;
        if (raw == null && typeof window !== 'undefined') {
            const r = (window.weaponRecipes || []).concat(window.weaponsNonCraftable || []).find(w => w && w.name === ammo.name);
            raw = r && typeof r.damage === 'number' ? r.damage : 0;
        }
        return Math.round(enemyWeaponDmg(raw || 0));
    }
    function enemyArmorValue(n, item) { return isHeavyArmorItem(item) ? Number(n) / HEAVY_DATA_SCALE : Number(n); }
    const api = { enemyWeaponDmg, enemyAmmoDmg, enemyArmorValue, shownEffect, shownWeaponDmg, shownArmor, armorNote, isHeavyArmorItem, HEAVY_ARMOR_DENSITY, computePlayerWeaponAttack, collectPlayerAttackBonuses, collectEnemyAttackBonuses, applyBonuses, weaponSpiritDamage, weaponBoostSkill, selfTest };
    if (typeof window !== 'undefined') {
        window.StBonuses = api;
        window.__stSelfTestAttack = selfTest;
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
