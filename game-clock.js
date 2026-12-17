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
    return { DAY, months, setDate, partyDate, dateLabel, period, format, now, label, suggest, start, advance };
})();
