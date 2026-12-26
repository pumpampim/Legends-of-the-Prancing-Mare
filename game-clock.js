// Общая шкала партии. Сутки принадлежат gameDayCounter, часы хранят только минуту в сутках.
window.GameClock = (() => {
    const DAY = 1440;
    const day = d => Number(d.gameDayCounter) || 0;
    const months = Object.freeze([
        'Утренней звезды', 'Восхода солнца', 'Первого зерна', 'Руки дождя',
        'Второго зерна', 'Середины года', 'Высокого солнца', 'Последнего зерна',
        'Огня очага', 'Начала морозов', 'Заката солнца', 'Вечерней звезды'
    ]);
    const monthDays = 30;
    const yearDays = months.length * monthDays;

    function validDate(year, month, date) {
        return Number.isSafeInteger(year) && year > 0 && Number.isSafeInteger(year * yearDays)
            && Number.isInteger(month) && month >= 0 && month < months.length
            && Number.isInteger(date) && date >= 1 && date <= monthDays;
    }
    function setDate(session, year, month, date) {
        if (!validDate(year, month, date)) throw Error('Укажите число от 1 до 30, месяц и положительный целый год.');
        return { partyDateAnchor: { counter: day(session), year, month, date } };
    }
    function partyDate(session) {
        const anchor = session?.partyDateAnchor;
        if (!anchor || !Number.isSafeInteger(anchor.counter) || !validDate(anchor.year, anchor.month, anchor.date)) return null;
        const elapsed = day(session) - anchor.counter;
        const offset = anchor.month * monthDays + anchor.date - 1 + elapsed;
        if (!Number.isSafeInteger(offset)) return null;
        const years = Math.floor(offset / yearDays);
        const withinYear = offset - years * yearDays;
        return { year: anchor.year + years, month: Math.floor(withinYear / monthDays), date: withinYear % monthDays + 1 };
    }
    function dateLabel(session) {
        const value = partyDate(session);
        return value ? value.date + ' ' + months[value.month] + ', 4Э ' + value.year : 'Дата не задана';
    }

    function period(minutes) {
        const m = minutes % DAY;
        return m < 360 || m >= 1320 ? 'Ночь' : m < 720 ? 'Утро' : m < 1080 ? 'День' : 'Вечер';
    }
    function format(minutes) {
        return [Math.floor(minutes / 60) % 24, minutes % 60].map(n => String(n).padStart(2, '0')).join(':');
    }
    function now(d) {
        return d && Number.isInteger(d.clockMinute) ? day(d) * DAY + d.clockMinute : null;
    }
    function label(d) {
        const t = now(d);
        return t === null ? d.timePeriod || 'День' : format(t) + ' · ' + period(t);
    }
    function suggest(d) {
        return format(({ Утро: 360, День: 720, Вечер: 1080, Ночь: 1320 })[d.timePeriod] ?? 720);
    }
    function start(d, minute) {
        if (now(d) !== null) throw Error('Часы уже включены.');
        if (!Number.isInteger(minute) || minute < 0 || minute >= DAY) throw Error('Укажите время от 00:00 до 23:59.');
        return { clockMinute: minute, clockStartedAt: day(d) * DAY + minute, timePeriod: period(minute) };
    }
    function advance(d, minutes) {
        const t = now(d);
        if (!Number.isSafeInteger(minutes) || minutes <= 0 || !Number.isSafeInteger((t || 0) + minutes))
            throw Error('Укажите положительный промежуток в минутах.');
        if (t === null && minutes % DAY) throw Error('Сначала включите часы.');
        const days = Math.floor(((d.clockMinute || 0) + minutes) / DAY);
        const patch = t === null ? {} : { clockMinute: (t + minutes) % DAY, timePeriod: period(t + minutes) };
        if (days) {
            patch.gameDayCounter = day(d) + days;
            patch.gameDayPlayerMax = (Number(d.gameDayPlayerMax) || 0) + days;
        }
        return patch;
    }
    // Personal time runs on one absolute world timeline. The world anchor
    // remains GM-owned; per-hero elapsed seconds prevent rounding every footstep.
    const rates=Object.freeze({alchemy:10,cookSimple:15,cookComplex:30,smelt:5,smithSmall:30,smithLarge:60,smithHeavy:90,temper:15,enchant:15,disenchant:10,staff:30,trade:5,dialogue:5,shortRest:60});
    const rateLabels=Object.freeze({alchemy:'Алхимия',cookSimple:'Простое блюдо',cookComplex:'Сложное блюдо',smelt:'Плавка / дубление',smithSmall:'Лёгкое оружие / бижутерия',smithLarge:'Двуручное / лёгкая броня',smithHeavy:'Тяжёлая броня',temper:'Улучшение',enchant:'Зачарование',disenchant:'Распыление',staff:'Посох',trade:'Торговая сделка',dialogue:'Значимый разговор',shortRest:'Короткий отдых'});
    function personalEnabled(d){return d?.personalTimeMode===true&&now(d)!==null&&d.gmUid!=='solo-master';}
    function personalSeconds(d,uid){const anchor=now(d);if(anchor===null)return null;const t=personalEnabled(d)?d.personalClockByUid?.[uid]?.seconds:null;return Math.max(anchor*60,Number.isSafeInteger(t)?t:0);}
    const heroNow=(d,uid)=>{const t=personalSeconds(d,uid);return t===null?null:Math.floor(t/60);};
    const heroMinute=(d,uid)=>{const t=heroNow(d,uid);return t===null?null:t%DAY;};
    function heroData(d,uid){if(!personalEnabled(d)||!uid)return d;const t=heroNow(d,uid);return {...d,clockMinute:t%DAY,gameDayCounter:Math.floor(t/DAY),timePeriod:period(t)};}
    function getRates(d){const out={...rates};for(const k of Object.keys(rates)){const v=d?.personalTimeRates?.[k];if(Number.isSafeInteger(v)&&v>=1&&v<=1440)out[k]=v;}return out;}
    function actionSeconds(d,kind){const v=getRates(d)[kind];if(!Object.hasOwn(rates,kind))throw Error('Неизвестный вид занятия.');return v*60;}
    function personalPatch(d,uid,seconds,receipts=[]){if(!personalEnabled(d))return {};if(!uid||!d.participants?.[uid]||d.kicked?.[uid]||!Number.isSafeInteger(seconds)||seconds<0||!Number.isSafeInteger(personalSeconds(d,uid)+seconds))throw Error('Некорректное личное время.');const old=d.personalClockByUid?.[uid]||{},seen=Array.isArray(old.receipts)?old.receipts:[];return {['personalClockByUid.'+uid]:{seconds:personalSeconds(d,uid)+seconds,receipts:[...seen,...receipts.filter(id=>!seen.includes(id))].slice(-256)}};}
    function craftPatch(d,uid,events){if(!personalEnabled(d))return {};const seen=new Set(d.personalClockByUid?.[uid]?.receipts||[]),fresh=[];let seconds=0;for(const e of events||[]){if(!e||!/^time-[a-zA-Z0-9-]{12,100}$/.test(e.id)||!Object.hasOwn(rates,e.kind)||seen.has(e.id))continue;seen.add(e.id);fresh.push(e.id);seconds+=actionSeconds(d,e.kind);}return fresh.length?personalPatch(d,uid,seconds,fresh):{};}
    function advanceGroupSeconds(d,uids,seconds=0){if(!personalEnabled(d))return {};if(!Number.isSafeInteger(seconds)||seconds<0)throw Error('Неверная длительность.');const ids=[...new Set(uids)],start=Math.max(...ids.map(u=>personalSeconds(d,u)));if(!ids.length)return {};if(!Number.isSafeInteger(start))throw Error('Нет героев.');const personalClockByUid={...(d.personalClockByUid||{})};for(const u of ids)personalClockByUid[u]=personalPatch(d,u,start-personalSeconds(d,u)+seconds)['personalClockByUid.'+u];return {personalClockByUid};}
    function advanceFor(d,uids,minutes){if(!personalEnabled(d))return advance(d,minutes);if(!Number.isSafeInteger(minutes)||minutes<=0)throw Error('Неверная длительность.');return advanceGroupSeconds(d,uids,minutes*60);}
    function groupNow(d,uids){return personalEnabled(d)?Math.floor(Math.max(...uids.map(u=>personalSeconds(d,u)))/60):now(d);}
    function synchronize(d){if(!personalEnabled(d))throw Error('Личные часы не включены.');const active=Object.keys(d.participants||{}).filter(u=>!d.kicked?.[u]),target=Math.ceil(Math.max(now(d)*60,...active.map(u=>personalSeconds(d,u)))/60),delta=target-now(d);return delta?advance(d,delta):{};}
    function together(d,a,b){return !personalEnabled(d)||Math.abs(personalSeconds(d,a)-personalSeconds(d,b))<60;}
    function movementSeconds(cost,speed,action){if(action==='enter')return 0;if(!Number.isFinite(speed)||speed<5)throw Error('Герой не может двигаться.');return Math.max(1,Math.ceil(6*(action==='portal'?5:cost)/speed));}
    function smithKind(recipe){if(/тяж[её]л/i.test(recipe?.armorType||''))return 'smithHeavy';if(recipe?.armorType)return 'smithLarge';if(recipe?.category==='Одноручное')return 'smithSmall';if(recipe?.category==='Двуручное'||/двуруч|секир|лук|арбалет|пик/i.test(recipe?.subcat||''))return 'smithLarge';return 'smithSmall';}
    return { DAY, months, setDate, partyDate, dateLabel, period, format, now, label, suggest, start, advance, rates,rateLabels,personalEnabled,personalSeconds,heroNow,heroMinute,heroData,getRates,actionSeconds,personalPatch,craftPatch,advanceFor,advanceGroupSeconds,groupNow,synchronize,together,movementSeconds,smithKind };
})();
