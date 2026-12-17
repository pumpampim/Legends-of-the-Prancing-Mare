// Общая шкала партии. Сутки принадлежат gameDayCounter, часы хранят только минуту в сутках.
window.GameClock = (() => {
    const DAY = 1440;
    const day = d => Number(d.gameDayCounter) || 0;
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
    return { DAY, period, format, now, label, suggest, start, advance };
})();
