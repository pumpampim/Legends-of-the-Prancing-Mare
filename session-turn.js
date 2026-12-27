// Общая для обеих страниц транзакция. sessionTickCounter растёт и на ходе,
// и на круге, даже если мастер сбросил отображаемые номера хода и круга.
window.renderRemoteBattleStep = (data,uid) => {
    const remote=window.MareSceneSession?.outsideBattle(data,uid);
    for(const b of document.querySelectorAll('[data-combat-step]')){
        if(remote){if(!b.dataset.remoteBattle){b.dataset.remoteBattle='1';b.dataset.beforeRemoteTitle=b.title||'';}b.title='Ты не участвуешь в этом бою.';b.disabled=true;}
        else if(b.dataset.remoteBattle){b.title=b.dataset.beforeRemoteTitle||'';delete b.dataset.remoteBattle;delete b.dataset.beforeRemoteTitle;b.disabled=false;}
    }
    window.updateTurnRoundDisplay?.();
};
window.advanceCombatStep = (() => {
    let busy = false;
    let confirmedCode, confirmedTick = 0;
    return async function (db, code, snapshot, kind, who, master, uid) {
        if (busy) return { skipped: true, pending: true };
        if (!snapshot) throw new Error('Дождись загрузки сессии.');
        if(!master&&window.MareSceneSession?.outsideBattle(snapshot,uid))throw Error('Ты не участвуешь в этом бою.');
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
                if(!master&&window.MareSceneSession?.outsideBattle(d,uid))throw Error('Ты не участвуешь в этом бою.');
                if ((parseInt(d.sessionTickCounter) || 0) !== expected)
                    return { skipped: true, by: (d.lastAdvance || {}).by };
                const turn = (parseInt(d.sessionTurnCounter) || 0) + (isRound ? 0 : 1);
                const round = (parseInt(d.sessionRoundCounter) || 0) + (isRound ? 1 : 0);
                const text = master
                    ? (isRound ? '🔄 Новый круг (круг ' + round : '⏭️ Новый ход (ход ' + turn) + (window.MareSceneSession?.combatScope(d)?'). Эффекты участников боя прокручиваются сами.':'). Эффекты у всех прокручиваются сами.')
                    : (isRound ? '🔄 ' + who + ': следующий круг (круг ' + round : '⏭️ ' + who + ': следующий ход (ход ' + turn) + ').';
                // Keep exactly the catch-up window already supported by the
                // sheet. A disconnected hero can distinguish rounds of
                // another scene even when it closes before reconnection.
                const stepKind=isRound?'round':'turn',step={tick:expected+1,kind:stepKind,scope:window.MareSceneSession?.combatScope(d)||null};
                const history=(Array.isArray(d.combatStepHistory)?d.combatStepHistory:[]).slice(-9).concat(step);
                // Compact durable scoped intervals: absolute deadlines can be
                // checked even after more than ten remote turns offline.
                const scopePatch={};
                if(step.scope){
                    const runs=Array.isArray(d.combatScopeRuns)?d.combatScopeRuns.slice():[],last=runs.at(-1),same=last&&last.to===expected&&last.kind===stepKind&&window.MareSceneSession.fingerprint(last.scope)===window.MareSceneSession.fingerprint(step.scope);
                    if(same)runs[runs.length-1]={...last,to:step.tick};
                    else runs.push({from:step.tick,to:step.tick,kind:stepKind,scope:step.scope});
                    scopePatch.combatScopeRuns=runs;
                }
                tx.update(ref, {
                    sessionTurnCounter: turn, sessionRoundCounter: round, sessionTickCounter: expected + 1, combatStepHistory:history,...scopePatch,
                    lastAdvance: { at: now, by: who, kind: stepKind },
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
                b.disabled = disabled||!!b.dataset.remoteBattle;
            }
        }
    };
})();
