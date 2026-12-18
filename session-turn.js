// Общая для обеих страниц транзакция. sessionTickCounter растёт и на ходе,
// и на круге, даже если мастер сбросил отображаемые номера хода и круга.
window.advanceCombatStep = (() => {
    let busy = false;
    let confirmedCode, confirmedTick = 0;
    return async function (db, code, snapshot, kind, who, master) {
        if (busy) return { skipped: true, pending: true };
        if (!snapshot) throw new Error('Дождись загрузки сессии.');
        // Ответ записи может прийти раньше подписки. При конфликте SDK заново
        // читает документ, но исходный шаг нажатия должен остаться прежним.
        const expected = Math.max(parseInt(snapshot.sessionTickCounter) || 0,
            confirmedCode === code ? confirmedTick : 0);
        const ref = db.collection('sessions').doc(code);
        const isRound = kind === 'round';
        const now = Date.now();
        const buttons = Array.from(document.querySelectorAll('[data-combat-step]'), b => [b, b.textContent, b.disabled]);
        busy = true;
        try {
            for (const [b] of buttons) {
                b.disabled = true;
                if (b.dataset.combatStep === kind) b.textContent = 'Сохраняется…';
            }
            const result = await db.runTransaction(async tx => {
                const doc = await tx.get(ref);
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const d = doc.data();
                if (!master && d.status !== 'active') throw new Error('Сессия закрыта.');
                if ((parseInt(d.sessionTickCounter) || 0) !== expected)
                    return { skipped: true, by: (d.lastAdvance || {}).by };
                const turn = (parseInt(d.sessionTurnCounter) || 0) + (isRound ? 0 : 1);
                const round = (parseInt(d.sessionRoundCounter) || 0) + (isRound ? 1 : 0);
                const text = master
                    ? (isRound ? '🔄 Новый круг (круг ' + round : '⏭️ Новый ход (ход ' + turn) + '). Эффекты у всех прокручиваются сами.'
                    : (isRound ? '🔄 ' + who + ': следующий круг (круг ' + round : '⏭️ ' + who + ': следующий ход (ход ' + turn) + ').';
                tx.update(ref, {
                    sessionTurnCounter: turn, sessionRoundCounter: round, sessionTickCounter: expected + 1,
                    lastAdvance: { at: now, by: who, kind: isRound ? 'round' : 'turn' },
                    combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: now, author: who, text })
                });
                return { skipped: false, turn, round };
            });
            if (!result.skipped) {
                confirmedCode = code;
                confirmedTick = expected + 1;
            }
            return result;
        } finally {
            busy = false;
            for (const [b, label, disabled] of buttons) {
                b.textContent = label;
                b.disabled = disabled;
            }
        }
    };
})();
