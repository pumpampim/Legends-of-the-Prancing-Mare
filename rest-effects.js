// Метки выставляют activateTimedEffectFromItem и applyAlchemyEffectsToSelf.
// Блюдо с алхимической добавкой остаётся едой. Постоянные эффекты не тикают.
window.effectsAfterRest = function (effects, short) {
    return effects.flatMap(e => {
        if (!Number.isFinite(e.turnsRemaining)) return [e];
        if (e.fromFood) {
            const turnsRemaining = Math.floor(e.turnsRemaining / 2);
            return short && turnsRemaining > 0 ? [{ ...e, turnsRemaining }] : [];
        }
        return e.fromAlchemy || e.fromItem ? [] : [e];
    });
};
