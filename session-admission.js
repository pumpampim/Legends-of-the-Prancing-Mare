// Указать адрес HTTPS-функции только при согласованном переключении правил и обоих клиентов.
window.SessionAdmission = (() => {
    const endpoint = '';
    async function call(action, fields) {
        const user = firebase.auth().currentUser;
        if (window.MareSoloRequested || !endpoint || !user) throw new Error('Вход недоступен.');
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await user.getIdToken() },
            body: JSON.stringify({ action, ...fields }),
            signal: AbortSignal.timeout(65000)
        });
        if (!response.ok) throw new Error('Не удалось связаться с сервером входа. Попробуй ещё раз.');
        return response.json();
    }
    return { enabled: !window.MareSoloRequested && !!endpoint, call };
})();
