// Только переключатель. Игровая сцена в sandbox без allow-same-origin,
// отдельный DOM/JS, нет доступа к localStorage, Firebase и данным листа.
(function () {
    const entry = document.getElementById('scene-entry');
    const shell = document.getElementById('scene-shell');
    const frame = document.getElementById('scene-frame');
    const close = document.getElementById('scene-close');
    if (!entry || !shell || !frame || !close) return;
    if (typeof shell.showModal !== 'function') { entry.hidden = true; return; }
    entry.hidden = false;
    function open() {
        if (shell.open) return;
        shell.showModal();
        if (!frame.hasAttribute('src')) frame.src = frame.dataset.src;
        close.focus({ preventScroll: true });
    }
    function exit() { if (shell.open) shell.close(); }
    entry.addEventListener('click', open);
    close.addEventListener('click', exit);
    shell.addEventListener('close', () => entry.focus({ preventScroll: true }));
    shell.addEventListener('cancel', e => { e.preventDefault(); exit(); });
    // Только сообщение от нашего iframe, лишь закрытие; ни одной операции с листом.
    window.addEventListener('message', e => {
        if (shell.open && e.source === frame.contentWindow && e.origin === 'null' && e.data === 'mare-scene-close') exit();
    });
    // Старые глобальные горячие клавиши не должны переключать лист под диалогом.
    // Tab и Enter сохраняют стандартное поведение браузера; Escape закрывает вид.
    window.addEventListener('keydown', e => {
        if (!shell.open) return;
        e.stopImmediatePropagation();
        if (e.key === 'Escape') { e.preventDefault(); exit(); }
    }, true);
})();
