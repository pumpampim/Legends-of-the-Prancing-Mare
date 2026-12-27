// ============================================================================
// CLOUD.JS — облачная синхронизация листа персонажа + участие в сессии мастера.
// Подключается ПОСЛЕ основного inline-скрипта index.html, поэтому может
// свободно использовать window.applyCharacterData, window.saveLocalStorage,
// window.updateAll и весь DOM страницы.
// Если firebase-config.js не настроен (window.FIREBASE_CONFIGURED === false),
// весь блок ниже просто не активируется — сайт работает как раньше, локально.
// ============================================================================

(function () {
    let auth = null;
    let db = null;
    let currentUser = null;
    let currentSessionCode = null;
    let npcTradeContext=null,npcTradeStock=null,npcTradeWatch=null,npcTradeWorld=null,npcTradeWorldWatch=null,npcTradeWorldReady=false;
    function closeNpcTrade(){npcTradeWatch?.();npcTradeWorldWatch?.();npcTradeWatch=null;npcTradeWorldWatch=null;npcTradeStock=null;npcTradeWorld=null;npcTradeWorldReady=false;npcTradeContext=null;}
    function refreshNpcTrade(){window.renderBuyList?.();window.renderSellList?.();}
    let waitingForClock = false;
    window.stGetSessionCode = () => currentSessionCode; // для сборщика ошибок (js/00-error-log.js)
    let lastTurnBumpAt = 0; // троттлинг bumpSessionTurnCounter — см. ниже
    let unsubSession = null;
    let unsubWatchedCharacter = null;
    let saveTimer = null;
    let pendingSave = null; // отложенная запись, ещё не ушедшая в облако (для flushSave)
    let saveRetryTimer = null; // повтор записи, не прошедшей из-за сети
    let sheetWrite = null;
    let saveInFlight = false, saveQueued = false; // запись в облако в пути / за ней ждёт следующая
    // Добыча с трупа и карманов на листе игрока — из той же полной базы, что у мастера
    // (items-data + кузница, блюда, зелья, свитки, книги, уникальное оружие), иначе вместо вещей выпадали заглушки.
    let _lootPool = null;
    function lootPool() {
        if (_lootPool) return _lootPool;
        const extra = (window.EnemyLoot && window.EnemyLoot.extraItems) ? window.EnemyLoot.extraItems() : [];
        const seen = new Set();
        _lootPool = (window.allItems || []).concat(extra, window.skillBooksData || [], window.uniqueWeaponsData || [], window.spellTomesData || [])
            .filter(i => i && i.name && !seen.has(i.name) && seen.add(i.name));
        return _lootPool;
    }
    let cloudDataReady = false; // true только после того, как персонаж загружен из облака хотя бы раз —
                                 // защищает от перезаписи реальных данных дефолтными при входе с нового устройства.
    const SESSION_KEY = 'ttrpg_session_code';
    // Защита от «устаревшей вкладки»: лист открыт на двух устройствах (телефон + ПК) или в двух вкладках.
    // Раньше вкладка, которую давно не обновляли, при первой же правке писала в облако свой старый лист целиком —
    // дата, золото и инвентарь откатывались назад. Теперь каждая запись игрока ставит метку saveSeq/saveBy,
    // и если в облаке появилась чужая метка, эта вкладка больше не пишет, а предлагает загрузить свежий лист.
    const TAB_ID = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    let lastSaveStamp = null;   // метка последней записи, которую эта вкладка загрузила или сделала сама
    let lastSaveSeq = 0;
    let sheetIsStale = false;   // вкладки перекидываются листом по кругу — сохранение отсюда остановлено (showStaleSheetBanner)
    let awaitingOwnDoc = false; // вкладка вернулась из фона — не пишем, пока не сверимся с облаком
    let latestOwnDoc = null,latestOwnDocUid=null;
    let syncedData = null;      // содержимое листа с меткой syncedStamp — база для слияния (mergeSheets)
    let syncedStamp = null;     // метка листа, который точно лежит в облаке и на котором построен наш (загружен, подтянут или записан нами)
    let lastSaveHash = null;    // отпечаток содержимого этого листа (saveHash) — чужая запись того же содержимого не считается устареванием
    function sheetHash(d) { // FNV-1a по JSON без меток записи
        const c = Object.assign({}, d); delete c.saveSeq; delete c.saveBy; delete c.saveHash; delete c.saveBase;
        const str = JSON.stringify(c); let h = 0x811c9dc5;
        for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
        return (h >>> 0).toString(36) + '.' + str.length.toString(36);
    }
    function saveStampOf(d) { return (d && d.saveBy) ? (parseInt(d.saveSeq) || 0) + ':' + d.saveBy : null; }

    let inventoryBase = null;
    // Отдельная копия до обогащения предметов и локальных изменений счётчиков.
    function inventoryOf(sheet) {
        return sheet && Array.isArray(sheet.inventory)
            ? { stamp: saveStampOf(sheet), items: stripUndefinedForCloud(sheet.inventory) } : null;
    }

    // Подтверждённое золото и изменение, уже учтённое в форме до отправки.
    // Мастер меняет баланс без смены saveSeq. Его прибавку/списание учитываем
    // ровно один раз независимо от порядка снимка и ответа транзакции.
    let goldBase = null, goldWrite = null;
    function goldOf(sheet) {
        return sheet && sheet.gold != null && sheet.gold !== '' && Number.isFinite(Number(sheet.gold))
            ? { stamp: saveStampOf(sheet), amount: Number(sheet.gold) } : null;
    }
    function receiveGold(sheet) {
        const next = goldOf(sheet), field = el('char-gold');
        if (!next || !field) return;
        const prev = goldBase;
        const own = goldWrite && goldWrite.stamp === next.stamp;
        const local = parseInt(field.value) || 0;
        if (sheet.saveBy === TAB_ID && !own && prev && prev.stamp !== next.stamp) return local;
        goldBase = next;
        if (!own && (!prev || prev.stamp !== next.stamp)) return;
        // Возвращённая собственная запись уже была применена локально. Более
        // свежие покупки остаются в форме, даже если ответ пришёл после них.
        const expected = own ? goldWrite.amount : prev.amount;
        if (own) goldWrite = null;
        const change = next.amount - expected;
        if (goldWrite && goldWrite.base === next.stamp) goldWrite.amount += change;
        if (own || saveInFlight || pendingSave || window._dirty || !change) {
            const adjusted = Math.max(0, local + change);
            if (window.stSetCloudGold(adjusted)) window.scheduleUpdateAll();
            return adjusted;
        }
    }

    // Только подтверждённые удары мастера по версии листа. Для локальной
    // корректировки берём собственную метку, для транзакции — любую совпавшую
    // базу (в том числе оберег). Обычная установка ХП и лечение не являются уроном.
    let seenDamage = null,seenDamageAnyStamp=null;
    function damageFor(sheet,ownTabOnly=true) {
        const d = sheet && sheet.gmHpDamage;
        return d && (!ownTabOnly||sheet.saveBy === TAB_ID) && d.stamp === saveStampOf(sheet) &&
            Array.isArray(sheet.vitals) && Number(sheet.vitals[0]) === d.hp &&
            Number.isFinite(d.total) && d.total > 0 ? d : null;
    }
    function newDamage(hit, seen) {
        return hit ? Math.max(0, hit.total - (seen && seen.stamp === hit.stamp ? seen.total : 0)) : 0;
    }

    // Код текущей сессии в листе персонажа (characters/{uid}.sessionCode): по нему правила Firestore пускают мастера
    // этой сессии писать в лист (выдать предмет, послать команду). Не часть листа: не попадает в saveHash и слияние.
    let linkedSessionCode;   // что уже записано в облако (undefined — ещё не писали)
    function linkCharacterSession() {
        if (!currentUser || !db) return;
        const want = currentSessionCode || null;
        if (linkedSessionCode === want) return;
        const uid = currentUser.uid;
        db.collection('characters').doc(uid).update({ sessionCode: want })
            .then(() => { if (currentUser && currentUser.uid === uid) linkedSessionCode = want; })
            .catch(() => { /* листа в облаке ещё нет (новый игрок) — повторим после первого сохранения */ });
    }

    function el(id) { return document.getElementById(id); }

    function showOverlay(show) {
        el('auth-overlay').style.display = show ? 'flex' : 'none';
    }

    function showAuthError(msg) {
        const box = el('auth-error');
        box.textContent = msg;
        box.style.display = msg ? 'block' : 'none';
    }

    function updateStatusBar() {
        const info = el('cloud-user-info');
        const btn = el('btn-logout');
        if (window.MareSoloActive === true) {
            info.textContent = cloudDataReady ? 'Локальное приключение · данные на устройстве' : '⏳ Загрузка локального сохранения...';
            btn.style.display = 'none';
            return;
        }
        if (currentUser) {
            // cloudDataReady становится true только ПОСЛЕ первой загрузки персонажа из облака —
            // до этого saveCharacter молча ничего не сохраняет (её собственная защита: if
            // (!currentUser || !db || !cloudDataReady) return;). Раньше статус-бар сразу писал
            // "Вошёл как..." в момент входа, не дожидаясь этого — игрок мог начать править лист
            // в окне, когда правки никуда не улетали бы.
            info.textContent = cloudDataReady ? ('☁ Вошёл как ' + currentUser.email) : '⏳ Синхронизация...';
            btn.style.display = 'inline-block';
        } else {
            info.textContent = '⚠ Офлайн-режим (данные только в этом браузере)';
            btn.style.display = 'none';
        }
    }

    function translateAuthError(e) {
        const map = {
            'auth/email-already-in-use': 'Этот email уже зарегистрирован — попробуй войти.',
            'auth/invalid-email': 'Некорректный email.',
            'auth/weak-password': 'Пароль слишком короткий (минимум 6 символов).',
            'auth/wrong-password': 'Неверный пароль.',
            'auth/user-not-found': 'Аккаунт с таким email не найден.',
            'auth/invalid-credential': 'Неверный email или пароль.',
            'auth/too-many-requests': 'Слишком много попыток. Подожди немного.',
            'auth/popup-blocked': 'Браузер заблокировал всплывающее окно — разреши всплывающие окна для этого сайта.',
            'auth/account-exists-with-different-credential': 'Этот email уже привязан к аккаунту с другим способом входа.',
            'auth/network-request-failed': 'Нет связи с сервером входа. Проверь интернет (или включи/выключи VPN) и попробуй ещё раз.',
            'st/timeout': 'Сервер входа не ответил за 20 секунд. Проверь интернет (или включи/выключи VPN), обнови страницу и попробуй ещё раз — или продолжи офлайн.'
        };
        return map[e.code] || ('Ошибка: ' + e.message);
    }

    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    // ---------- Авторизация ----------

    // "Запомнить меня" — раньше нигде не задавалось явно, персистентность входа зависела от
    // дефолтного поведения Firebase (обычно и так LOCAL, но чекбокс даёт явный контроль и чинит
    // редкие случаи, когда дефолт не срабатывает — некоторые мобильные браузеры/приватные вкладки).
    function applyAuthPersistence() {
        const remember = el('auth-remember-me') ? el('auth-remember-me').checked : true;
        const mode = remember ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION;
        return auth.setPersistence(mode);
    }

    // На iPhone вход иногда «висит» без ответа и без ошибки — игрок жмёт «Войти» и ничего не происходит.
    // Через 20 с показываем понятную ошибку, чтобы было видно, что дело в связи, а не в пароле.
    function withAuthTimeout(p) {
        return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej({ code: 'st/timeout' }), 20000))]);
    }

    window.cloudRegister = function () {
        if (!window.FIREBASE_CONFIGURED) { showAuthError('Firebase ещё не настроен — см. README-FIREBASE.md'); return; }
        const email = el('auth-email').value.trim();
        const pass = el('auth-password').value;
        showAuthError('');
        withAuthTimeout(applyAuthPersistence().then(() => auth.createUserWithEmailAndPassword(email, pass))).catch(e => showAuthError(translateAuthError(e)));
    };

    window.cloudLogin = function () {
        if (!window.FIREBASE_CONFIGURED) { showAuthError('Firebase ещё не настроен — см. README-FIREBASE.md'); return; }
        const email = el('auth-email').value.trim();
        const pass = el('auth-password').value;
        showAuthError('');
        withAuthTimeout(applyAuthPersistence().then(() => auth.signInWithEmailAndPassword(email, pass))).catch(e => showAuthError(translateAuthError(e)));
    };

    window.cloudLoginGoogle = function () {
        if (!window.FIREBASE_CONFIGURED) { showAuthError('Firebase ещё не настроен — см. README-FIREBASE.md'); return; }
        showAuthError('');
        const provider = new firebase.auth.GoogleAuthProvider();
        // Эпик 3.11: доступ к файлам, созданным самим сайтом (scope drive.file — не видит остальной Drive). Токен держим ТОЛЬКО в памяти страницы.
        if (typeof provider.addScope === 'function') provider.addScope('https://www.googleapis.com/auth/drive.file');
        applyAuthPersistence().then(() => auth.signInWithPopup(provider)).then(res => {
            window.__driveToken = (res && res.credential && res.credential.accessToken) || null;
        }).catch(e => {
            if (e.code === 'auth/popup-closed-by-user') return;
            showAuthError(translateAuthError(e));
        });
    };

    window.cloudContinueOffline = function () {
        showOverlay(false);
    };

    window.cloudLogout = function () {
        // Сначала дописываем правки, которые ещё ждут таймера: после signOut currentUser = null и saveCharacter молча ничего не сохранит.
        try { if (typeof window.saveLocalStorage === 'function') window.saveLocalStorage(true); } catch (e) { console.warn('Сохранение перед выходом:', e); }
        if (window.CloudSync && typeof window.CloudSync.flushSave === 'function') window.CloudSync.flushSave();
        const finish = () => {
            if (currentSessionCode) window.leaveSession();
            if (auth) auth.signOut();
        };
        // Ждём, пока Firestore подтвердит отправленные записи (но не дольше 3 с, чтобы выход не зависал без сети).
        if (db && typeof db.waitForPendingWrites === 'function') {
            let done = false;
            const once = () => { if (!done) { done = true; finish(); } };
            db.waitForPendingWrites().then(once, once);
            setTimeout(once, 3000);
        } else finish();
    };

    function initAuth() {
        auth = firebase.auth();
        db = firebase.firestore();

        // Пока Firebase не сказал, входил ли игрок раньше, под формой висит «Проверяем…»; если долго — подсказка про связь.
        let authKnown = false;
        setTimeout(() => {
            const c = el('auth-checking');
            if (!authKnown && c) c.textContent = '⚠ Сервер входа долго не отвечает. Проверь интернет (или включи/выключи VPN) и обнови страницу — или продолжи офлайн.';
        }, 12000);
        auth.onAuthStateChanged(user => {
            if (user?.uid !== currentUser?.uid) window.setTaughtCookRecipes?.([]);
            authKnown = true;
            if (currentUser?.uid !== user?.uid) el('party-date').hidden = true;
            if (el('auth-checking')) el('auth-checking').style.display = 'none';
            if (SessionAdmission.enabled) {
                resetAdmission();
                joinMessage('');
                if (unsubSession) unsubSession();
                unsubSession = null;
                closeNpcTrade();currentSessionCode = lastSessionData = null;window.renderRemoteBattleStep?.(null,null);
                el('session-active-block').style.display = 'none';
                el('session-join-block').style.display = 'block';
                el('session-code-input').placeholder = 'Например 012345';
            }
            inventoryBase = null;
            goldBase = goldWrite = null;
            currentUser = user;
            cloudDataReady = false;
            updateStatusBar();
            window.dispatchEvent(new Event('mare-scene-state-changed'));
            if (user) {
                showOverlay(false);
                const savedCode = localStorage.getItem(SESSION_KEY);
                const ticket = SessionAdmission.enabled && localStorage.getItem(ticketKey());
                waitingForClock = !!savedCode && !ticket;
                loadCharacterFromCloud(user.uid);
                if (ticket) {
                    try { watchAdmission(JSON.parse(ticket)); }
                    catch { localStorage.removeItem(ticketKey()); }
                } else if (savedCode) joinSessionInternal(savedCode, true).finally(() => {
                    if (user === currentUser && !currentSessionCode && !localStorage.getItem(SESSION_KEY)) {
                        waitingForClock = false;
                        window.dispatchEvent(new Event('party-clock-ready'));
                    }
                });
            } else {
                if (unsubSession) { unsubSession(); unsubSession = null; }
                closeNpcTrade();currentSessionCode = lastSessionData = null;window.renderRemoteBattleStep?.(null,null);
                waitingForClock = false;
                linkedSessionCode = undefined;
            }
        });
    }

    let unsubSelfGmFields = null;

    // Живой листенер ТОЛЬКО на поля, которые правит мастер (гильдии/сверхъестественное/
    // репутация) — не на весь документ, чтобы не перезаписывать активные локальные правки
    // игрока (хп/инвентарь/статы и т.д.) чужим снапшотом. Игрок должен увидеть, что мастер
    // включил ему ликантропию или поднял прогресс гильдии, СРАЗУ, без перезагрузки страницы.
    // Вынесено отдельно от loadCharacterFromCloud — та делает ещё и ПОЛНЫЙ restore (applyCharacterData)
    // при первой загрузке, а для переподписки после сворачивания вкладки (задача 15, см. ниже)
    // нужна ТОЛЬКО сама подписка, без повторного restore — иначе затёрло бы несохранённые
    // локальные правки игрока тем, что было в облаке на момент сворачивания вкладки.
    function subscribeToOwnGmFields(uid) {
        if (unsubSelfGmFields) { unsubSelfGmFields(); unsubSelfGmFields = null; }
        unsubSelfGmFields = db.collection('characters').doc(uid).onSnapshot(doc => {
            if (currentUser?.uid !== uid) return;
            window.setTaughtCookRecipes?.(doc.data()?.taughtCookRecipes);
            if (!doc.exists) { awaitingOwnDoc = false; return; }
            const data = doc.data();latestOwnDoc=data;latestOwnDocUid=uid;
            const priorSynced=syncedData,localPendingBefore=!!(saveInFlight||saveQueued||pendingSave||window._dirty);
            // Снимок уже содержит этот урон; новый save на его основе не должен
            // списать его ещё раз. Метка может принадлежать оберегу/эффекту.
            seenDamageAnyStamp=damageFor(data,false);
            inventoryBase = inventoryOf(data);
            const resumed = awaitingOwnDoc;
            awaitingOwnDoc = false;
            if (cloudDataReady) checkStaleSheet(data, resumed);
            if (resumed && !sheetIsStale) window.CloudSync.flushSave();
            const hit = damageFor(data);
            const delta = newDamage(hit, seenDamage);
            seenDamage = hit;
            let fields = data;
            const hp = el('cur-hp');
            // При задержке подтверждения предыдущей записи в форме уже может быть
            // следующая правка. Удар относится к ней, а не к прежнему полному запасу.
            if (hit && hp && (saveQueued || pendingSave || window._dirty)) {
                const vitals = data.vitals.slice();
                vitals[0] = Math.max(0, Number(hp.value) - delta);
                fields = Object.assign({}, data, { vitals });
            }
            const adjustedHp = fields !== data;
            // Пока правка листа в пути, внешний снимок мог изменить только
            // соседнюю величину (например, ХП). Не перезаписываем несохранённую
            // МП старым облачным значением, иначе ответ транзакции примет этот
            // откат за новое локальное редактирование.
            if(localPendingBefore&&Array.isArray(fields.vitals)&&Array.isArray(priorSynced?.vitals)){
                const v=fields.vitals.slice(),base=priorSynced.vitals;
                for(const [i,id] of [[0,'cur-hp'],[1,'cur-mp']]){
                    const local=el(id)?.value;
                    if(local!=null&&Number.isFinite(Number(local))&&Number(local)!==Number(base[i])&&Number(v[i])===Number(base[i]))v[i]=local;
                }
                if(stableJson(v)!==stableJson(fields.vitals))fields={...fields,vitals:v};
            }
            const gold = receiveGold(data);
            if (gold !== undefined) fields = Object.assign({}, fields, { gold });
            if (window.applyGmControlledFields) window.applyGmControlledFields(fields);
            if (cloudDataReady && !sheetIsStale && !doc.metadata?.hasPendingWrites && !doc.metadata?.fromCache)
                window.SheetInsight?.confirmed(data, uid);
            if (adjustedHp && delta && pendingSave) window.stForceSave();
        }, e => console.error('Ошибка подписки на поля мастера:', e));
    }

    // Чужая метка записи в облаке = лист записала другая вкладка/устройство. Мастер метку не трогает (пишет только свои поля).
    // Наша вкладка писать поверх чужой записи не может (saveCharacter сверяет метку в транзакции), значит чужой лист новее — берём его.
    let staleActs = [];
    function checkStaleSheet(data, resumed) {
        const st = saveStampOf(data);
        // После перезагрузки TAB_ID новый. Правка мастера у подтверждённой версии
        // не означает, что другая вкладка сохранила весь лист поверх нашей записи.
        if (!st || st === lastSaveStamp || st === syncedStamp || data.saveBy === TAB_ID || sheetIsStale) return;
        // Между чтением и фиксацией транзакции чужой снимок ещё не содержит
        // наших правок. Транзакция сама объединит их. Если другая вкладка успела
        // записать следующую версию уже после фиксации, применим её после ответа.
        if (saveInFlight) {
            const user = currentUser, before = syncedStamp;
            sheetWrite.then(() => {
                if (user === currentUser && syncedStamp !== before && Number(data.saveSeq) > (Number(syncedData?.saveSeq) || 0))
                    checkStaleSheet(data, resumed);
            });
            return;
        }
        // тот же самый лист (другая вкладка просто пересохранила его) — только запоминаем метку
        if (data.saveHash && data.saveHash === lastSaveHash && !(!resumed && (pendingSave || window._dirty))) { lastSaveStamp = syncedStamp = st; syncedData = data; lastSaveSeq = Math.max(lastSaveSeq, parseInt(data.saveSeq) || 0); return; }
        // Предохранитель: если вкладки почему-то перекидываются листом без конца — останавливаемся и просим закрыть лишние.
        const now = Date.now();
        staleActs = staleActs.filter(t => now - t < 60000);
        // Входящие транзакции лечения и оберега не являются конфликтом вкладок.
        if (!/^(heal|ward|effect|death):/.test(String(data.saveBy))) staleActs.push(now);
        if (staleActs.length > 8) {
            sheetIsStale = true; clearTimeout(saveTimer); pendingSave = null;
            showStaleSheetBanner();
            return;
        }
        // Раньше здесь была ветка «облако затёрла отставшая вкладка — пишем свой лист обратно»: вкладка, чья последняя запись
        // была своей, считала чужой лист устаревшим, если тот не помнил её метку. Но проснувшийся ноутбук видит только ПОСЛЕДНЮЮ
        // запись телефона (её saveBase — предыдущая запись того же телефона) и по этому правилу затирал всю игру с телефона
        // своим старым листом. Теперь вслепую поверх чужой записи не пишет никто (сверка в saveCharacter), поэтому чужая
        // запись в облаке всегда новее нашего листа — берём её, а свои неотправленные правки дописываем к ней слиянием.
        lastSaveSeq = Math.max(lastSaveSeq, parseInt(data.saveSeq) || 0);
        // Есть свои ещё не отправленные правки — отправляем их сейчас: saveCharacter увидит чужую метку и сольёт листы по полям.
        if (pendingSave || window._dirty) {
            clearTimeout(saveTimer); pendingSave = null;
            if (typeof window.stForceSave === 'function') { window.stForceSave(); return; }
        }
        lastSaveStamp = syncedStamp = st; syncedData = data;
        clearTimeout(saveTimer); pendingSave = null; clearTimeout(saveRetryTimer);
        takeCloudSheet(data, false);
    }
    // Взять лист из облака вместо своего (его изменили на другом устройстве) — без записи обратно в облако.
    function takeCloudSheet(data, lostEdits, merged, submitted) {
        seenDamageAnyStamp=damageFor(data,false);
        inventoryBase = inventoryOf(data);
        goldBase = goldOf(data);
        lastSaveHash = data.saveHash || null;
        console.warn('Лист персонажа изменён на другом устройстве — подтягиваем свежую версию.');
        if (!window.applyCharacterData) return;
        // Сравниваем ответ с отправленным снимком, а не с базой до редактирования.
        // Подтверждение нашей даты не должно отменять следующий отдых, сделанный
        // пока шла транзакция. Отличающиеся поля из облака по-прежнему приоритетны.
        let apply = data, more = false;
        if (submitted && typeof window.stBuildSheet === 'function') {
            const local = window.stBuildSheet();
            apply = Object.assign({}, local);
            Object.keys(data).forEach(k => {
                if(k==='vitals'){
                    // Ответ на предыдущую запись может принести новый максимум,
                    // пока игрок уже исправил текущие ХП/МП следующим действием.
                    const v=mergeVitalValues(submitted[k],local[k],data[k]);
                    if(v){apply[k]=v.values;if(v.conflict){lostEdits=Array.isArray(lostEdits)?lostEdits.slice():[];if(!lostEdits.includes(k))lostEdits.push(k);}return;}
                }
                if (SAVE_META.includes(k) || stableJson(data[k]) !== stableJson(submitted[k])) apply[k] = data[k];
            });
            more = Object.keys(apply).some(k => !SAVE_META.includes(k) && stableJson(apply[k]) !== stableJson(data[k]));
        }
        window.applyCharacterData(apply);
        if (lastSessionData && window.syncCounterLives?.(lastSessionData)) more = true;
        if (window.updateAll) window.updateAll();
        // Входящий оберег меняет класс брони. После принятия атомарного
        // статуса пересчитываем производные поля мастера из нового листа.
        if (/^(ward|effect):/.test(String(data.saveBy)) && typeof window.stBuildSheet === 'function') {
            const derived = window.stBuildSheet();
            if (['resistances','speed','wardResistBase','effectiveSkills','vitals'].some(k => stableJson(derived[k]) !== stableJson(data[k]))) more = true;
        }
        if (more && typeof window.stForceSave === 'function') window.stForceSave();
        else if (typeof window.stMarkSynced === 'function') window.stMarkSynced();
        if (lostEdits && lostEdits.length || !merged) showSyncNotice('Лист изменили на другом устройстве — загружена свежая версия.'
            + (lostEdits && lostEdits.length ? ' Не сохранилось (поменяно и там, и тут): ' + lostEdits.map(sheetFieldName).filter((x, i, a) => a.indexOf(x) === i).join(', ') + '.' : ''));
    }
    // Трёхстороннее слияние листа по полям верхнего уровня: base — лист, на котором построены наши правки (последний
    // загруженный/записанный), mine — наш текущий лист, cloud — то, что сейчас в облаке. Возвращает поля, которые надо дописать.
    const SAVE_META = ['saveSeq', 'saveBy', 'saveBase', 'saveHash'];
    const QUIET_FIELDS = ['restState', 'resistances', 'wardResistBase', 'godGM', 'turnSync']; // служебное/пересчитываемое — о расхождении не сообщаем
    function stableJson(v) {
        if (v === undefined) return 'u';
        if (v === null || typeof v !== 'object') return JSON.stringify(v);
        if (Array.isArray(v)) return '[' + v.map(stableJson).join(',') + ']';
        return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stableJson(v[k])).join(',') + '}';
    }
    // Для разных стопок сохраняем обе правки. При одновременном изменении
    // количества одной стопки прибавляем разницу к новому остатку в облаке.
    function mergeInventory(before, local, remote) {
        const index = items => new Map(items.map(item => [item.itemId, item]));
        const base = index(before), mine = index(local), cloud = index(remote);
        // Старые листы с повторными идентификаторами нельзя сворачивать в Map.
        if ([before, local, remote].some(items => items.some(i => !i.itemId)) ||
            base.size !== before.length || mine.size !== local.length || cloud.size !== remote.length) {
            return stableJson(before) === stableJson(local) ? remote : local;
        }
        const result = [];
        for (const id of new Set([...mine.keys(), ...cloud.keys()])) {
            const a = base.get(id), b = mine.get(id), c = cloud.get(id);
            if (stableJson(a) === stableJson(c)) {
                if (b) result.push(b);
            } else if (stableJson(a) === stableJson(b)) {
                if (c) result.push(c);
            } else {
                const count = Number(b?.count || 0) + Number(c?.count || 0) - Number(a?.count || 0);
                if (count > 0) result.push({ ...(b || c), count });
            }
        }
        return result;
    }

    // ХП, МП и их максимумы — независимые величины. Облачное значение
    // выигрывает только при настоящем конфликте одной и той же величины.
    function mergeVitalValues(base,mine,cloud){
        if(![base,mine,cloud].every(v=>Array.isArray(v)&&v.length===4&&v.every(n=>n!==null&&n!==''&&Number.isFinite(Number(n)))))return null;
        const values=cloud.slice();let conflict=false;
        for(let i=0;i<4;i++){
            const bv=Number(base[i]),mv=Number(mine[i]),cv=Number(cloud[i]);
            if(mv===bv||mv===cv)continue;
            if(cv===bv)values[i]=mine[i];else conflict=true;
        }
        return {values,conflict};
    }

    function mergeSheets(base, mine, cloud) {
        const patch = {}, lost = []; let changed = false;
        if (!base) return { patch, lost: ['весь лист'], changed: false }; // не знаем, на чём построен наш лист — верим облаку
        Object.keys(mine).forEach(k => {
            if (SAVE_META.includes(k)) return;
            const m = stableJson(mine[k]), b = stableJson(base[k]), c = stableJson(cloud[k]);
            if (m === b || m === c) return;            // здесь не меняли или уже то же самое
            if(k==='vitals'){
                const v=mergeVitalValues(base[k],mine[k],cloud[k]);
                if(v){
                    if(stableJson(v.values)!==c){patch[k]=v.values;changed=true;}
                    if(v.conflict)lost.push(k);
                    return;
                }
            }
            if (c === b) { patch[k] = mine[k]; changed = true; } // меняли только здесь
            else if (!QUIET_FIELDS.includes(k)) lost.push(k); // меняли и там, и тут — остаётся облачное
        });
        return { patch, lost, changed };
    }
    const SHEET_FIELD_NAMES = { gold: 'золото', inventory: 'инвентарь', notes: 'заметки', vitals: 'здоровье/магия', gameDayNum: 'дата', gameMonth: 'дата', gameYear: 'дата', characterLevel: 'уровень', skillProgress: 'опыт навыков', activeTimedEffects: 'эффекты' };
    function sheetFieldName(k) { return SHEET_FIELD_NAMES[k] || k; }
    function showSyncNotice(text) {
        let b = el('sync-notice');
        if (!b) {
            b = document.createElement('div'); b.id = 'sync-notice';
            b.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:100000;max-width:520px;width:calc(100% - 32px);padding:10px 14px;border-radius:6px;background:#1f2f3a;color:#fff;border:2px solid #3498db;box-shadow:0 4px 18px rgba(0,0,0,.5);font-size:14px;cursor:pointer;';
            b.onclick = () => b.remove();
            document.body.appendChild(b);
        }
        b.textContent = text;
        clearTimeout(b._t); b._t = setTimeout(() => b.remove(), 8000);
    }
    function showStaleSheetBanner() {
        if (el('stale-sheet-banner')) return;
        const b = document.createElement('div');
        b.id = 'stale-sheet-banner';
        b.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:100000;max-width:520px;width:calc(100% - 32px);padding:12px 14px;border-radius:6px;background:#3a1f1f;color:#fff;border:2px solid #e67e22;box-shadow:0 4px 18px rgba(0,0,0,.5);font-size:14px;';
        b.innerHTML = '<div style="margin-bottom:8px;"><strong>Лист открыт и меняется сразу в нескольких вкладках или на нескольких устройствах.</strong> Чтобы они не затирали друг друга, сохранение отсюда остановлено. Закрой лишние вкладки и обнови страницу.</div>'
            + '<button type="button" id="stale-sheet-reload" class="btn-success" style="width:100%;margin:0;">🔄 Обновить страницу</button>';
        document.body.appendChild(b);
        el('stale-sheet-reload').onclick = () => { try { localStorage.removeItem('skyrim_dirty'); localStorage.removeItem('skyrim_recovery'); } catch (e) { } location.reload(); };
    }

    function loadCharacterFromCloud(uid) {
        db.collection('characters').doc(uid).get().then(doc => {
            if (doc.exists) { lastSaveStamp = syncedStamp = saveStampOf(doc.data()); syncedData = doc.data(); lastSaveSeq = parseInt(doc.data().saveSeq) || 0; lastSaveHash = doc.data().saveHash || null; }
            seenDamageAnyStamp=doc.exists?damageFor(doc.data(),false):null;
            if (doc.exists && window.applyCharacterData) {
                inventoryBase = inventoryOf(doc.data());
                goldBase = goldOf(doc.data());
                window.applyCharacterData(doc.data());
                if (window.updateAll) window.updateAll();
            }
            cloudDataReady = true;
            if (lastSessionData && window.syncCounterLives?.(lastSessionData)) window.stForceSave?.();
            if (doc.exists && !doc.metadata?.fromCache && !doc.metadata?.hasPendingWrites) window.SheetInsight?.confirmed(doc.data(), uid);
            updateStatusBar();
            if (lastSessionData?.status === 'active' && window.processTrades) window.processTrades(lastSessionData.trades || {});
            if (lastSessionData) processMyPendingEffects(lastSessionData); // эффекты, пришедшие до загрузки персонажа
            if (lastSessionData && typeof window.syncSessionTurns === 'function') window.syncSessionTurns(lastSessionData, currentSessionCode);
            window.dispatchEvent(new Event('mare-scene-state-changed'));
        }).catch(e => {
            console.error('Ошибка загрузки персонажа из облака:', e);
            // Даже при ошибке загрузки разрешаем сохранение — иначе персонаж
            // навсегда останется нередактируемым при сбое сети.
            cloudDataReady = true;
            updateStatusBar();
        });
        subscribeToOwnGmFields(uid);
    }

    // ---------- Сохранение персонажа (вызывается из saveLocalStorage) ----------

    let lastSessionData = null;
    let lastSceneDataCode = null;

    // Эпик 5.3. Пересёк ли счёт порог ранга? Только напоминание мастеру в журнал — никаких автоначислений.
    function announceGuildRank(guildName, before, after) {
        try {
            if (typeof GUILD_RANK_TIERS === 'undefined' || !currentSessionCode) return;
            const tiers = GUILD_RANK_TIERS[guildName]; if (!tiers) return;
            const crossed = tiers.filter(t => t.at > 0 && t.at > before && t.at <= after).pop();
            if (!crossed) return;
            const nm = (el('char-name') || {}).value || 'Игрок';
            window.CloudSync.postCombatLog('🏅 ' + nm + ' достиг ранга «' + crossed.name + '» в гильдии «' + guildName + '» — мастеру нужно выдать награду/броню', nm);
        } catch (e) { console.error(e); }
    }

    function stripUndefinedForCloud(v) {
        if (v === undefined) return undefined;
        if (v === null || typeof v !== 'object') return v;
        if (Array.isArray(v)) return v.map(x => { const c = stripUndefinedForCloud(x); return c === undefined ? null : c; });
        if (typeof v.toDate === 'function' || v instanceof Date) return v; // Timestamp/Date не трогаем
        const out = {};
        Object.keys(v).forEach(k => { const c = stripUndefinedForCloud(v[k]); if (c !== undefined) out[k] = c; });
        return out;
    }

    // Статусы «спадают от урона» (Полиморф, Поцелуй любовника, Благословенное Слово…): флаг на статусе или правило по имени.
    function stBreaksOnDamage(st) {
        if (!st) return false;
        if (st.breakOnDamage) return true;
        return !!(window.StCombat && window.StCombat.statusRule && window.StCombat.statusRule(st.name).breakOnDamage);
    }
    window.stBreaksOnDamage = stBreaksOnDamage;

    // Значок сохранения рядом с именем аккаунта: «сохранено / сохраняю / нет сети / ошибка».
    function stSaveState(st) {
        const b = document.getElementById('st-save-badge');
        if (!b) return;
        const map = { pending: ['…', 'Изменения ждут записи', 'pending'], saving: ['⟳ Сохраняю', 'Записываю лист в облако', 'saving'],
            saved: ['✓ Сохранено', 'Лист записан в облако', 'saved'], offline: ['⚠ Нет сети', 'Нет связи с облаком: лист хранится в этом браузере и запишется, когда сеть вернётся', 'offline'],
            error: ['⚠ Не сохранилось', 'Облако не приняло запись, повторю через 5 секунд', 'error'] };
        const m = map[st] || map.saved;
        b.textContent = m[0]; b.title = m[1]; b.className = 'st-save-badge st-save-' + m[2]; b.hidden = false;
    }
    window.addEventListener('offline', () => stSaveState('offline'));
    window.addEventListener('online', () => { stSaveState('pending'); if (typeof window.stForceSave === 'function') window.stForceSave(); });

    // Новый черновик на каждую попытку Firestore. Никаких изменений формы
    // или сохранений вне транзакции при повторном чтении после конфликта.
    function resourceDraft(sheet, cost) {
        const patch = {};
        const inventory = sheet.inventory || [];
        function check(qty) {
            if (!Number.isSafeInteger(qty) || qty < 1) throw new Error('Некорректное количество.');
        }
        return {
            cost, patch, stolen: 0,
            take(id, qty) {
                check(qty);
                const i = inventory.findIndex(it => it.itemId === id);
                if (i < 0 || !(inventory[i].count >= qty)) throw new Error('В сумке уже нет такого количества.');
                const item = inventory[i], taken = { ...item, count: qty };
                item.count -= qty;
                if (!item.count) inventory.splice(i, 1);
                patch.inventory = inventory;
                return taken;
            },
            add(item, qty) {
                check(qty);
                if (!item.itemId) throw new Error('У предмета нет идентификатора.');
                if (item.stolen) this.stolen += qty;
                const existing = window.findSameStack(inventory, item);
                const stack = existing || { ...item, count: 0 };
                if (!existing) inventory.push(stack);
                stack.count += qty;
                patch.inventory = inventory;
                return stack;
            }
        };
    }

    // Выдача добычи в черновик серверного инвентаря без изменений DOM.
    function mergeLootInventory(inventory,loot,corpseKey='',doubleArrows=false){
        const names=[];
        for(const [idx,it] of (loot.items||[]).entries()){
            const name=window.GearLegacy?.renameName(it.name)||it.name;
            const enchanted=!!(corpseKey&&it.enchantment);
            const id=enchanted?name+'#'+corpseKey+'-'+idx:name;
            const qty=enchanted?1:Math.max(1,Math.min(999,(parseInt(it.qty)||1)*(doubleArrows&&/стрел|болт/i.test(name)?2:1)));
            const category=corpseKey&&/^Яд/i.test(it.category||'')?'Яд':/^Зель/i.test(it.category||'')?'Зелье':it.category||'';
            const extra=stripUndefinedForCloud({slot:it.slot,armorValue:it.armor,weaponDmg:it.dmg,price:it.price,alchemyEffects:it.alchemyEffects,enchantment:it.enchantment,chargeDaysLeft:typeof it.chargeDaysLeft==='number'?it.chargeDaysLeft:undefined});
            const existing=inventory.find(i=>i.itemId===id)||(extra.alchemyEffects&&window.findSameStack(inventory,{itemId:id,name,category,...extra}));
            if(existing){
                existing.count=(Number(existing.count)||0)+qty;if(it.effect)existing.effect=it.effect;Object.assign(existing,extra);
                window.GearLegacy?.fixItem(existing);fixFailedDish(existing);normalizeWeaponFields(existing);
            }else inventory.push(enrichItemFromDb({itemId:id,name,count:qty,weight:it.weight||0,category,effect:it.effect||'',...extra}));
            names.push(name+(qty>1?' ×'+qty:''));
        }
        return names;
    }
    function awardLoot(draft,sheet,loot,corpseKey='',doubleArrows=false){
        const inventory=(sheet.inventory||[]).map(i=>({...i}));
        const names=mergeLootInventory(inventory,loot,corpseKey,doubleArrows);
        if(loot.items?.length)draft.patch.inventory=inventory;
        draft.cost=-(parseInt(loot.gold)||0);
        return names;
    }

    // Apply the same daily practice cap and skill progression as the
    // ordinary sheet, in the same transaction as a spatial lock attempt.
    function practiceRewardPatch(sheet,party,name){
        const idx=skillNames.indexOf(name),skills=(sheet.skills||[]).slice(),raw=Number(skills[idx]);
        if(idx<0||!Number.isFinite(raw))return {};
        const progress={...(sheet.skillProgress||{})},key=[sheet.gameYear,sheet.gameMonth,sheet.gameDayNum].join('-');
        const prior=progress._practice,counts=prior?.key===key?{...(prior.c||{})}:{};
        const cap=typeof party.playerLimits?.practice==='number'&&party.playerLimits.practice>=0?party.playerLimits.practice:5;
        if(cap>0&&(Number(counts[name])||0)>=cap)return {};
        counts[name]=(Number(counts[name])||0)+1;progress._practice={key,c:counts};
        const bonus=(raceSkillBonuses[sheet.race]?.[name]||0),needed=getSuccessesNeededForSkill(Math.min(100,raw+bonus));
        const amount=(sheet.activeTimedEffects||[]).some(e=>e?.id==='eff-wellrested')?1.1:1;
        progress[idx]=Math.round(((Number(progress[idx])||0)+amount)*100)/100;
        let level=Number(sheet.levelUpProgress)||0;
        if(progress[idx]>=needed){progress[idx]=Math.round((progress[idx]-needed)*100)/100;if(raw<100){skills[idx]=Math.min(100,raw+1);level++;}}
        return {skillProgress:progress,skills,levelUpProgress:level};
    }

    // Цена и результат операции фиксируются вместе. Поле золота в форме
    // обновляет обычная подписка листа, в том числе при закрытии до ответа.
    async function sessionPayment(cost, patchFor, withItems = false, npcTrade = null, cartReceipt = null, serviceBooking = null, sceneTradeReceipt = null) {
        const code = currentSessionCode, uid = currentUser && currentUser.uid;
        if (!db || !uid || !code || !cloudDataReady || sheetIsStale || awaitingOwnDoc)
            throw new Error('Сначала дождись синхронизации листа.');
        if (!Number.isSafeInteger(cost)) throw new Error('Некорректная сумма.');
        const balance = () => Number(el('char-gold').value);
        // Локальную правку до покупки сохраняем отдельно, без списания цены.
        if (saveInFlight) await sheetWrite;
        if (currentSessionCode !== code || currentUser?.uid !== uid || sheetIsStale || awaitingOwnDoc)
            throw new Error('Сессия или лист изменились.');
        if (!goldBase || goldBase.amount !== balance() || (withItems && (pendingSave || window._dirty))) {
            window.stForceSave();
            await sheetWrite;
        }
        if (currentSessionCode !== code || currentUser?.uid !== uid || sheetIsStale || awaitingOwnDoc ||
            !goldBase || goldBase.amount !== balance()) throw new Error('Дождись сохранения золота.');
        const session = db.collection('sessions').doc(code);
        const character = db.collection('characters').doc(uid);
        const committed = await db.runTransaction(async tx => {
            const party = (await tx.get(session)).data();
            const sheet = (await tx.get(character)).data();
            if (party?.status !== 'active' || !party.participants?.[uid]) throw new Error('Нет активной сессии.');
            if (!sheet) throw new Error('Лист недоступен.');
            if(cartReceipt&&sheet.merchantCartReceipts?.includes(cartReceipt))return {already:true};
            if(sceneTradeReceipt&&sheet.sceneTradeReceipts?.includes(sceneTradeReceipt))return {already:true};
            let individualStockRef=null,individualStock=null;
            if(npcTrade){
                if(npcTrade.sessionKey!==code||currentSessionCode!==code||currentUser?.uid!==uid||npcTrade.uid!==uid||npcTrade.contextKey!==npcTrade.key||waitingForClock||navigator.onLine===false)throw Error('Посещение лавки завершилось. Вернись к торговцу.');
                const npcDoc=await tx.get(session.collection('npcState').doc('world'));
                window.MareNpcServices.verify(party,uid,npcTrade,npcDoc.exists?npcDoc.data():null);
                const npcId=window.MareNpcServices.stockKey(npcTrade.key);
                if(npcId){
                    individualStockRef=session.collection('npcMerchantStocks').doc(npcId);
                    individualStock=(await tx.get(individualStockRef)).data();
                    if(!individualStock||individualStock.key!==npcTrade.key||individualStock.npcId!==npcTrade.npcId||individualStock.disposition<=-2)throw Error('Ассортимент торговца недоступен.');
                }
            }
            let bookingRef=null,bookingData=null,tripRef=null,newTrip=null;
            if(serviceBooking){
                if(serviceBooking.sessionKey!==code||currentSessionCode!==code||currentUser?.uid!==uid||waitingForClock||navigator.onLine===false)throw Error('Сессия или позиция изменилась.');
                bookingRef=session.collection('npcBookings').doc(uid).collection('orders').doc(serviceBooking.bookingId);
                const existing=await tx.get(bookingRef);
                if(existing.exists){if(existing.data().uid!==uid||existing.data().npcId!==serviceBooking.npcId||existing.data().offerId!==serviceBooking.offerId)throw Error('Другая бронь с этим идентификатором.');return {already:true};}
                const world=await tx.get(session.collection('npcState').doc('world')),offers=await tx.get(session.collection('npcServiceOffers').doc(serviceBooking.npcId));
                const npc=world.exists?world.data():null,B=window.MareNpcBooking;
                const offer=B.verify(party,uid,serviceBooking,npc,offers.exists?offers.data():null),tripId=serviceBooking.tripId;
                const group=window.MareCitySession.individual(party)&&B.destination(serviceBooking.npcId,serviceBooking.offerId,offer);
                if(group){
                    if(!/^trip-[a-zA-Z0-9-]{12,96}$/.test(tripId||'')||serviceBooking.bookingId!=='book-'+tripId)throw Error('Сначала выбери пассажиров поездки.');
                    tripRef=session.collection('npcTrips').doc(tripId);
                    const trip=await tx.get(tripRef),visit=window.MareNpcDialogue.visit(party,uid,serviceBooking,npc);
                    if(trip.exists){B.validAcceptance(party,uid,serviceBooking,offer,trip.data(),visit.v);}
                    else{newTrip=B.tripData(party,uid,serviceBooking,offer,visit.n,visit.v);}
                }else if(tripId)throw Error('Эта услуга не является групповой поездкой.');
                bookingData=window.MareNpcBooking.data(serviceBooking,offer,uid,party);
            }
            const draft = resourceDraft(sheet, cost);
            const patch = patchFor(individualStock?{...party,merchantStocks:{[npcTrade.key]:individualStock}}:party, draft, sheet, uid);
            if (!patch) return;
            if (!Object.keys(patch).length) throw new Error('Операция отменена.');
            const amount = goldOf(sheet)?.amount;
            if (!Number.isSafeInteger(draft.cost) || !Number.isSafeInteger(amount) ||
                !Number.isSafeInteger(amount - draft.cost)) throw new Error('Не удалось проверить баланс.');
            if (amount < draft.cost) throw new Error('Не хватает золота: нужно ' + draft.cost + '.');
            if (draft.cost) draft.patch.gold = amount - draft.cost;
            if(individualStock&&patch.merchantStocks?.[npcTrade.key]){
                const questPatch=window.MareNpcDialogue.worldProgress(sheet,individualStock,code,patch.merchantStocks[npcTrade.key]);
                if(questPatch)Object.assign(draft.patch,questPatch);
            }
            if(draft.patch.craftOrders||draft.patch.merchantCartReceipts||draft.patch.sceneTradeReceipts||draft.patch.playerQuests||draft.patch.skillProgress){
                Object.assign(draft.patch,{saveBy:'effect:'+TAB_ID,saveSeq:(parseInt(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)});
                draft.patch.saveHash=sheetHash({...sheet,...draft.patch});
            }
            if(individualStockRef){
                const updated=patch.merchantStocks?.[npcTrade.key];
                if(!updated||!Array.isArray(updated.items)||updated.items.length>300||!Number.isSafeInteger(updated.gold)||updated.gold<0||updated.gold-individualStock.gold!==draft.cost)throw Error('Некорректное состояние индивидуальной витрины.');
                const lastTrade={uid,delta:draft.cost,sceneId:npcTrade.sceneId,positionRev:npcTrade.positionRev,...(individualStock.dungeonSceneId?{controlId:npcTrade.id,controlRev:npcTrade.rev}:{}),receipt:cartReceipt||'trade-'+(crypto.randomUUID?.()||Date.now().toString(36))};
                tx.update(individualStockRef,stripUndefinedForCloud({...updated,lastTrade}));delete patch.merchantStocks;
            }
            if (Object.keys(draft.patch).length) tx.update(character, stripUndefinedForCloud(draft.patch));
            if(newTrip)tx.set(tripRef,newTrip);
            if(bookingRef)tx.set(bookingRef,bookingData);
            if((npcTrade||cartReceipt)&&GameClock.personalEnabled(party))Object.assign(patch,GameClock.personalPatch(party,uid,GameClock.actionSeconds(party,'trade')));
            if(Object.keys(patch).length)tx.update(session, patch);
            return { stolen: draft.stolen };
        });
        if (committed?.stolen && currentUser?.uid === uid && window.plCountTheft) {
            try { window.plCountTheft(committed.stolen); } catch (e) { console.error(e); }
        }
        return !!committed;
    }

    // Crafting retains the original recipe code. A durable per-session receipt
    // is queued only after an attempt actually consumed/created resources;
    // the next existing sheet transaction commits inventory and elapsed time together.
    const clockQueuePrefix=(code,uid)=>'mare_personal_craft:'+code+':'+uid+':';
    const readClockQueue=(code,uid)=>{try{const prefix=clockQueuePrefix(code,uid),out=[];for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(prefix))continue;const kind=localStorage.getItem(key),id=key.slice(prefix.length);if(Object.hasOwn(GameClock.rates,kind))out.push({id,kind});}return out.sort((a,b)=>a.id.localeCompare(b.id));}catch(e){return [];}};
    const ackClockQueue=(code,uid,events)=>{try{for(const e of events)localStorage.removeItem(clockQueuePrefix(code,uid)+e.id);}catch(e){console.error('Не удалось подтвердить очередь личного времени',e);}};
    const workClaimInFlight=new Map();
    window.CloudSync = {
        notePersonalCraft:function(kind){const code=currentSessionCode,uid=currentUser?.uid;if(!code||!uid||!GameClock.personalEnabled(lastSessionData)||!Object.hasOwn(GameClock.rates,kind))return;const id='time-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));try{localStorage.setItem(clockQueuePrefix(code,uid)+id,kind);}catch(e){console.error('Не удалось сохранить время занятия',e);}},
        // immediate:true — обходит обычную задержку 800мс и пишет сразу. Нужно для действий,
        // после которых мастер может СРАЗУ ЖЕ что-то записать поверх (обыск трупа игроком,
        // например) — раньше стандартная задержка давала окно гонки: мастер успевал прочитать
        // ещё-старые данные из Firestore и своей записью (или наоборот, задержанной записью
        // игрока чуть позже) стирал только что залутанное золото/предметы.
        saveCharacter: function (data, immediate) {
            const damageAtEdit = seenDamageAnyStamp;
            const inventoryAtEdit = inventoryBase;
            const goldAtEdit = goldBase;
            if (!currentUser || !db || !cloudDataReady || sheetIsStale) return;
            const doSave = () => {
                if (sheetIsStale) return;
                if (awaitingOwnDoc) { pendingSave = doSave; return; } // запишем, когда сверимся с облаком
                data.saveHash = lastSaveHash = sheetHash(data);
                data.saveBase = lastSaveStamp || null;
                data.saveSeq = ++lastSaveSeq; data.saveBy = TAB_ID; lastSaveStamp = saveStampOf(data);
                // Страховка: Firestore целиком отвергает запись, если где-то внутри есть undefined
                // («Unsupported field value: undefined»). Убираем такие поля (в массивах — null).
                data = stripUndefinedForCloud(data);
                // Пишем только поверх того листа, который видели (syncedStamp). Если в облаке уже чужая метка — лист с тех пор
                // менялся на другом устройстве (ноутбук проспал всю игру с телефона, вкладка без сети, второе устройство
                // пересохранило лист). Тогда не затираем облако целиком, а сливаем по полям листа (mergeSheets): что поменяли
                // только здесь — дописываем, что поменяли там — берём оттуда, что поменяли и там и тут — берём из облака.
                // Сверка и запись — в одной транзакции, иначе чужая запись могла бы проскочить между ними.
                // Записи этой вкладки идут строго по одной: следующая ждёт ответа предыдущей (иначе вторая не увидела бы слияния первой).
                if (saveInFlight) { saveQueued = true; return; }
                saveInFlight = true; stSaveState('saving');
                const base = syncedStamp, baseData = syncedData, myStamp = lastSaveStamp;
                const start = goldAtEdit && goldAtEdit.stamp === base ? goldAtEdit : null;
                const offset = start && goldBase && goldBase.stamp === base ? goldBase.amount - start.amount : 0;
                goldWrite = { stamp: myStamp, base, amount: data.gold + offset };
                const ref = db.collection('characters').doc(currentUser.uid),clockCode=currentSessionCode,clockUid=currentUser.uid,events=clockCode?readClockQueue(clockCode,clockUid).slice(0,7):[],clockRef=events.length?db.collection('sessions').doc(clockCode):null;
                clearTimeout(saveRetryTimer);
                sheetWrite = db.runTransaction(async tx => {
                    const doc=await tx.get(ref),clockDoc=clockRef?await tx.get(clockRef):null;
                    const cur = doc.exists ? doc.data() : null;
                    const clockData=clockDoc?.data(),clockAck=!!clockData&&clockData.status==='active'&&GameClock.personalEnabled(clockData)&&MareSceneSession.isMember(clockData,clockUid);
                    if(clockAck){const clockPatch=GameClock.craftPatch(clockData,clockUid,events);if(Object.keys(clockPatch).length)tx.update(clockRef,clockPatch);}
                    if (!(cur && cur.saveBy && cur.saveBy !== TAB_ID && saveStampOf(cur) !== base && cur.saveHash !== data.saveHash)) {
                        // Транзакция может увидеть удар до подписки. При конфликте
                        // пересчитываем из исходного листа, не меняя его между попытками.
                        const delta = saveStampOf(cur) === base ? newDamage(damageFor(cur,false), damageAtEdit) : 0;
                        let write = data;
                        if (delta && Array.isArray(data.vitals)) {
                            write = Object.assign({}, data, { vitals: data.vitals.slice() });
                            write.vitals[0] = Math.max(0, Number(data.vitals[0]) - delta);
                            write.saveHash = sheetHash(write);
                        }
                        // Мастер меняет стопки без смены saveSeq. Сравниваем с состоянием
                        // на момент правки, а не с подпиской, которая уже могла получить выдачу.
                        if (inventoryAtEdit && inventoryAtEdit.stamp === base && saveStampOf(cur) === base &&
                            Array.isArray(cur?.inventory) && Array.isArray(data.inventory)) {
                            const before = inventoryAtEdit.items;
                            const remote = cur.inventory;
                            if (stableJson(before) !== stableJson(remote)) {
                                const inventory = mergeInventory(before, data.inventory, remote);
                                write = Object.assign({}, write, { inventory });
                                write.saveHash = sheetHash(write);
                            }
                        }
                        const balance = goldOf(cur);
                        if (start && balance && balance.stamp === base && balance.amount !== start.amount) {
                            write = Object.assign({}, write, { gold: Math.max(0, data.gold + balance.amount - start.amount) });
                            write.saveHash = sheetHash(write);
                        }
                        tx.set(ref, write, { merge: true });
                        return { wrote: write, clockAck };
                    }
                    const m = mergeSheets(baseData, data, cur);
                    if (!m.changed) return { took: cur, lost: m.lost, clockAck };
                    const full = Object.assign({}, cur, m.patch);
                    m.patch.saveHash = full.saveHash = sheetHash(full);
                    m.patch.saveBase = full.saveBase = saveStampOf(cur);
                    m.patch.saveSeq = full.saveSeq = Math.max(parseInt(cur.saveSeq) || 0, data.saveSeq) + 1;
                    m.patch.saveBy = full.saveBy = TAB_ID;
                    tx.set(ref, m.patch, { merge: true });
                    return { wrote: full, merged: true, lost: m.lost, clockAck };
                }).then(r => {
                    if(r.clockAck){ackClockQueue(clockCode,clockUid,events);if(readClockQueue(clockCode,clockUid).length&&currentSessionCode===clockCode&&currentUser?.uid===clockUid)saveQueued=true;}
                    saveInFlight = false;
                    linkCharacterSession();
                    if (!saveQueued && !pendingSave) stSaveState('saved');
                    if (r.wrote && !r.merged) {
                        // Ответ может опередить подписку. Повторный снимок даст нулевую разницу.
                        if (inventoryBase?.stamp === base || !inventoryBase) inventoryBase = inventoryOf(r.wrote);
                        if (goldWrite && goldWrite.stamp === myStamp) receiveGold(r.wrote);
                        if (syncedStamp === base) { syncedStamp = myStamp; syncedData = r.wrote; }
                        if (!saveQueued) syncSessionVitals(r.wrote);
                        if (saveQueued || pendingSave) { saveQueued = false; if (typeof window.stForceSave === 'function') window.stForceSave(); }
                        return;
                    }
                    goldWrite = null;
                    const doc = r.wrote || r.took;
                    lastSaveSeq = Math.max(lastSaveSeq, parseInt(doc.saveSeq) || 0);
                    lastSaveStamp = syncedStamp = saveStampOf(doc); syncedData = doc;
                    clearTimeout(saveTimer); pendingSave = null; saveQueued = false;
                    takeCloudSheet(doc, r.lost, !!r.merged, baseData && data);
                    if (r.merged) syncSessionVitals(doc);
                }).catch(e => {
                    // Нет сети — транзакция не проходит. Повторим чуть позже последней версией листа (новая правка отменит повтор).
                    saveInFlight = false; saveQueued = false; goldWrite = null;
                    stSaveState(navigator.onLine === false || /offline|unavailable/i.test(String(e && (e.code || e.message))) ? 'offline' : 'error');
                    console.error('Ошибка сохранения в облако:', e);
                    if (!sheetIsStale) saveRetryTimer = setTimeout(() => { if (typeof window.stForceSave === 'function') window.stForceSave(); }, 5000);
                });
            };
            const syncSessionVitals = (data) => {
                if (currentSessionCode && currentUser) {
                    const code = currentSessionCode, uid = currentUser.uid;
                    const vitals = data.vitals || [0, 0, 0, 0];
                    const patch = {};
                    patch['participants.' + currentUser.uid + '.name'] = data.name || 'Без имени';
                    // Свободные жизни и состояние «пал» — для панели «Отряд» у мастера
                    patch['participants.' + currentUser.uid + '.lives'] = Number(data.lives) || 0;
                    patch['participants.' + currentUser.uid + '.portraitThumb'] = (typeof data.portraitThumb === 'string' ? data.portraitThumb : '');
                    patch['participants.' + currentUser.uid + '.fallen'] = !!(data.deathState && data.deathState.fallen);
                    // Задача "порядок ходов": лёгкий список имён призванных/поднятых существ игрока,
                    // чтобы мастер видел их и мог включить в порядок ходов, не зная деталей.
                    const summons = Array.isArray(data.activeSummons) ? data.activeSummons.filter(s => s.category !== 'weapon') : [];
                    patch['participants.' + currentUser.uid + '.summonNames'] = summons.map(s => s.name).filter(Boolean);
                    // Задача "существа должны попадать в отряд" — раньше синхронизировались только
                    // имена (для порядка ходов), без ХП, поэтому мастер не видел их в панели "Отряд"
                    // с полосками жизни как у самих игроков. Оружие (category:'weapon') не входит —
                    // это экипируемый предмет, не боевой юнит сам по себе.
                    // armor/res — защита существа (ауры призыва): по ней мастер считает урон, когда враг бьёт существо.
                    patch['participants.' + currentUser.uid + '.summons'] = summons.map(s => {
                        const sDef = typeof window.getSummonDefense === 'function' ? window.getSummonDefense(s, data.activeTimedEffects || []) : { armor: 0, res: {} };
                        return {
                        id: s.id, name: s.name, curHp: s.curHp || 0, maxHp: s.maxHp || 1, dmgType: s.dmgType || '',
                        curMp: s.curMp || 0, maxMp: s.maxMp || 0, dmg: s.dmg || 0, speed: s.speed || 30, // для подписей и лимита хода на боевой сетке мастера
                        armor: sDef.armor || 0, res: sDef.res || {},
                        rangeFt: typeof window.getSummonRangeFt === 'function' ? window.getSummonRangeFt(s.category) : 15 // как далеко от хозяина можно поставить на сетке
                    }; });
                    // Живые животные игрока — тоже цель для атаки врага (у мастера в «Атаке противника» и на сетке).
                    patch['participants.' + currentUser.uid + '.pets'] = (Array.isArray(data.pets) ? data.pets : []).filter(pt => pt && !pt.dead)
                        .map(pt => ({ id: pt.id, name: pt.name || 'Животное', icon: pt.icon || '🐾', hp: parseInt(pt.hp) || 0, maxHp: parseInt(pt.maxHp) || 1, rideable: !!pt.rideable }));
                    // Урон игрока (итоговый урон оружия) — подпись над фигурой на боевой сетке мастера
                    { const dEl = el('main-panel-dmg'); patch['participants.' + currentUser.uid + '.dmg'] = dEl ? (parseInt(dEl.value) || 0) : 0; }
                    { const sEl = el('val-speed'); patch['participants.' + currentUser.uid + '.speed'] = sEl ? (parseInt(sEl.value) || 0) : 30; } // скорость — лимит перемещения на сетке
                    { const aEl = el('armor-total'); const ar = aEl ? (parseInt(aEl.innerText) || 0) : 0; patch['participants.' + currentUser.uid + '.armor'] = ar; patch['participants.' + currentUser.uid + '.physRes'] = Math.max(0, Math.min(85, Math.round(ar / 10))); } // броня и физ. сопротивление — для оценки сложности боя у мастера
                    { const lEl = el('char-level'); patch['participants.' + currentUser.uid + '.level'] = lEl ? (parseInt(lEl.value) || 1) : 1; } // уровень — мастеру для рангов врагов и сложности боя
                    { // розыск по владениям — мастер видит, когда отряд входит туда, где кого-то ищут
                        const cs = typeof window.stGetCrimeState === 'function' ? window.stGetCrimeState() : null;
                        patch['participants.' + currentUser.uid + '.wanted'] = (cs && window.StCrime) ? window.StCrime.list(cs).map(b => ({ hold: b.hold, amount: b.amount })) : [];
                    }
                    // какие длительные зоны игрока ещё держатся (мастер убирает с сетки зоны, чьих эффектов больше нет)
                    patch['participants.' + currentUser.uid + '.zoneEffs'] = (Array.isArray(data.activeTimedEffects) ? data.activeTimedEffects : [])
                        .filter(e => e && e.gridZoneId && (e.turnsRemaining === null || e.turnsRemaining > 0 || e.turnsRemaining === Infinity)).map(e => e.gridZoneId);
                    const character = db.collection('characters').doc(uid);
                    const session = db.collection('sessions').doc(code);
                    const prefix = 'participants.' + uid + '.';
                    // Лечение или входящий урон могли сохраниться после записи листа.
                    // Читаем ХП/МП в транзакции, чтобы поздняя сводка не затёрла их у мастера.
                    db.runTransaction(async tx => {
                        const sheet = (await tx.get(character)).data();
                        if (!sheet || currentSessionCode !== code || currentUser?.uid !== uid) return;
                        const latest = sheet.vitals || vitals;
                        const actorProfile=window.MareSharedActor?.fromSheet(sheet);
                        const lightProfile=window.MareSceneSession?.lightProfile(sheet);
                        const lightPatch=lightProfile?{[prefix+'sceneLightProfile']:lightProfile}:{};
                        // Extra session read only when a light-relevant character value changes
                        // in an active fog scene. Record newly revealed cells before effects expire.
                        const oldLight=lastSessionData?.participants?.[uid]?.sceneLightProfile;
                        if(lightProfile&&lastSessionData?.sceneControl?.fog&&window.MareSceneSession.fingerprint(oldLight)!==window.MareSceneSession.fingerprint(lightProfile)){
                            const fresh=(await tx.get(session)).data();
                            if(fresh?.sceneControl?.enabled&&fresh.sceneControl.fog&&window.MareSceneSession.isMember(fresh,uid)){
                                const participant={...fresh.participants[uid],sceneLightProfile:lightProfile};
                                if(!lightProfile.torchPresent){participant.sceneTorch=false;lightPatch[prefix+'sceneTorch']=false;}
                                const explored=window.MareSceneSession.recordFog({...fresh,participants:{...fresh.participants,[uid]:participant}},fresh.grid);
                                if(explored)lightPatch['grid.explored']=explored;
                            }
                        }
                        tx.update(session, {
                            ...patch,...lightPatch,...(actorProfile?{[prefix+'sceneActorProfile']:actorProfile}:{}),
                            [prefix + 'curHp']: Number(latest[0]) || 0,
                            [prefix + 'curMp']: Number(latest[1]) || 0,
                            [prefix + 'maxHp']: Number(latest[2]) || 0,
                            [prefix + 'maxMp']: Number(latest[3]) || 0
                        });
                    }).catch(e => console.error('Ошибка синхронизации с сессией:', e));
                }
            };
            clearTimeout(saveTimer);
            stSaveState('pending');
            if (immediate) { pendingSave = null; doSave(); }
            else { pendingSave = doSave; saveTimer = setTimeout(() => { pendingSave = null; doSave(); }, 800); }
        },

        // Немедленно отправить отложенную запись (закрытие вкладки, выход из аккаунта).
        flushSave: function () {
            if (!pendingSave) return;
            clearTimeout(saveTimer);
            const f = pendingSave; pendingSave = null;
            f();
        },

        // "Сброс персонажа" раньше чистил только localStorage — Firebase-авторизация переживает
        // перезагрузку страницы, и старые данные из облака сразу подтягивались обратно поверх
        // очищенного localStorage, отсюда "персонажа по сути нельзя удалить". set() БЕЗ merge —
        // полная перезапись документа, а не долив полей поверх старых.
        resetCloudCharacter: function () {
            if (!currentUser || !db) return Promise.reject(new Error('Не авторизован.'));
            clearTimeout(saveTimer); // отменяем любое отложенное автосохранение старых данных
            return db.collection('characters').doc(currentUser.uid).set({ resetAt: Date.now() });
        },

        // Текущие данные активной сессии (враги/группа/инициатива/журнал), как последний раз
        // пришли из Firestore. null, если игрок не в сессии.
        clockPending: () => waitingForClock,
        // Only identity/labels, not hidden stock contents, feed map shop selection.
        npcShopBindings: function(){return window.MareNpcServices.bindings(window.MareNpcServices.stockIndex(lastSessionData));},
        getSessionData: function () {
            if(lastSessionData?.worldMode==='individual'){
                const stocks=Object.fromEntries(Object.entries(lastSessionData.merchantStocks||{}).filter(([k,s])=>s.pets||k.startsWith('khajiitCaravan@')||npcTradeContext?.key===k));
                if(npcTradeContext&&npcTradeStock)stocks[npcTradeContext.key]=npcTradeStock;
                return {...lastSessionData,merchantStocks:stocks};
            }
            return lastSessionData;
        },
        // Игрок сейчас в сессии (код есть). lastSessionData после выхода НЕ обнуляется, поэтому «в сессии?» надёжнее проверять по коду.
        isInSession: function () { return !!currentSessionCode; },
        npcServiceOffers: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||waitingForClock||navigator.onLine===false||command.sessionKey!==code||!window.MareNpcCatalog.get(command.npcId))throw Error('Нет активного разговора.');
            const ref=db.collection('sessions').doc(code);
            const result=await db.runTransaction(async tx=>{
                const party=await tx.get(ref),world=await tx.get(ref.collection('npcState').doc('world')),offers=await tx.get(ref.collection('npcServiceOffers').doc(command.npcId));
                if(!party.exists||currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
                const visit=window.MareNpcDialogue.visit(party.data(),uid,command,world.exists?world.data():null);
                if(visit.v.mode!=='city')throw Error('Бронирование в подземной локации ещё не подключено.');
                const authored=window.MareNpcBooking.read(offers.exists?offers.data():null);
                const enabled=!!authored&&visit.n.available!==false&&!(visit.n.schedule&&visit.n.available===null);
                const reason=!authored?'Мастер ещё не опубликовал тарифы.':visit.n.available===false?'Житель сейчас не принимает заказы.':visit.n.schedule&&visit.n.available===null?'Дождись общих часов сессии.':'';
                const individual=window.MareCitySession.individual(party.data()),B=window.MareNpcBooking;
                const destinations=Object.entries((authored||B.baseline(command.npcId))?.offers||{}).filter(([id,o])=>B.destination(command.npcId,id,o)).map(([id])=>id);
                return {offers:authored||B.baseline(command.npcId),enabled,reason,individual,roomAvailable:!individual||B.roomAvailable(visit.v),destinations,destinationNames:Object.fromEntries(destinations.map(id=>[id,B.destination(command.npcId,id,(authored||B.baseline(command.npcId)).offers[id]).name])),passengers:individual?B.nearby(party.data(),visit.n,uid):[],ownUid:uid};
            });
            const history=await ref.collection('npcBookings').doc(uid).collection('orders').where('npcId','==',command.npcId).get({source:'server'});
            if(currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
            const bookings=history.docs.map(s=>s.data());
            let invites=[];
            if(result.individual){
                const trips=await ref.collection('npcTrips').where('npcId','==',command.npcId).get({source:'server'});
                invites=trips.docs.map(t=>({id:t.id,...t.data()})).filter(t=>t.status==='open'&&t.passengers.includes(uid)&&!bookings.some(b=>b.tripId===t.id)).map(t=>({id:t.id,label:t.label,price:t.price,offerId:t.offerId,offerRev:t.offerRev,creator:t.creator}));
            }
            if(currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
            return {...result,invites,bookings:bookings.map(b=>({label:b.label,price:b.price,status:b.status,tripId:b.tripId||null})).slice(-20)};
        },
        watchNpcTrips: function(callback){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady)return ()=>{};
            return db.collection('sessions').doc(code).collection('npcTrips').where('status','==','open').onSnapshot(snap=>{
                if(currentSessionCode!==code||currentUser?.uid!==uid)return;
                callback(snap.docs.map(d=>({id:d.id,...d.data()})).filter(t=>t.passengers.includes(uid)).map(t=>({id:t.id,npcId:t.npcId,label:t.label,price:t.price,creator:t.creator,originScene:t.originScene})));
            },()=>callback([]));
        },
        bookNpcService: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||command.sessionKey!==code||!window.MareNpcCatalog.get(command.npcId)||!/^book-[a-zA-Z0-9-]{12,100}$/.test(command.bookingId)||!Number.isSafeInteger(command.price)||command.price<0)throw Error('Некорректная бронь.');
            return sessionPayment(command.price,(party,draft,sheet)=>({
                combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:sheet.name||'Игрок',text:'🛎 '+(sheet.name||'Игрок')+' оформил(а) бронь у '+window.MareNpcCatalog.get(command.npcId).name+'. Подробности в услугах мастера.'})
            }),false,null,null,command);
        },
        roomBookings: async function(){
            const code=currentSessionCode,uid=currentUser?.uid;if(!code||!uid||lastSessionData?.worldMode!=='individual')return [];
            const snap=await db.collection('sessions').doc(code).collection('npcBookings').doc(uid).collection('orders').where('kind','==','room').get({source:'server'});
            if(currentSessionCode!==code||currentUser?.uid!==uid)return [];
            return snap.docs.map(x=>({id:x.id,...x.data()})).filter(x=>x.status==='reserved'&&x.lodging);
        },
        watchRoomBookings: function(callback){
            const code=currentSessionCode,uid=currentUser?.uid;if(!code||!uid||lastSessionData?.worldMode!=='individual')return ()=>{};
            return db.collection('sessions').doc(code).collection('npcBookings').doc(uid).collection('orders').where('kind','==','room').onSnapshot(snap=>{
                if(currentSessionCode===code&&currentUser?.uid===uid)callback(snap.docs.map(x=>({id:x.id,...x.data()})).filter(x=>x.status==='reserved'&&x.lodging));
            },()=>callback([]));
        },
        requestRoomRest: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||waitingForClock||navigator.onLine===false||command.sessionKey!==code||!/^book-[a-zA-Z0-9-]{12,100}$/.test(command.bookingId))throw Error('Нет подтверждённого соединения или брони.');
            if(saveInFlight)await sheetWrite;
            if(pendingSave||window._dirty){window.stForceSave();await sheetWrite;}
            const session=db.collection('sessions').doc(code),ref=session.collection('npcBookings').doc(uid).collection('orders').doc(command.bookingId);
            return db.runTransaction(async tx=>{
                const party=(await tx.get(session)).data(),booking=(await tx.get(ref)).data();
                if(currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
                const req=MareNpcBooking.restRequest(party,uid,booking,command);
                if(booking.restRequest&&JSON.stringify(booking.restRequest)===JSON.stringify(req))return true;
                tx.update(ref,{restRequest:req});return true;
            });
        },
        requestNpcTheft: async function(command,check){
            const code=currentSessionCode,uid=currentUser?.uid,id=String(command?.attemptId||''),T=window.MareNpcTheft;
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||waitingForClock||navigator.onLine===false||command.sessionKey!==code||!/^pocket-[a-zA-Z0-9-]{12,96}$/.test(id)||!Number.isInteger(check?.roll)||check.roll<1||check.roll>20||!Number.isInteger(check.precision)||Math.abs(check.precision)>2||![check.mod,check.boost].every(Number.isFinite))throw Error('Некорректная попытка кражи.');
            if(saveInFlight)await sheetWrite;
            if(pendingSave||window._dirty){window.stForceSave();await sheetWrite;}
            const ref=db.collection('sessions').doc(code);
            return db.runTransaction(async tx=>{
                const pd=await tx.get(ref),wd=await tx.get(ref.collection('npcState').doc('world')),sd=await tx.get(db.collection('characters').doc(uid)),party=pd.data(),sheet=sd.data();
                if(!party||!sheet||currentSessionCode!==code||currentUser?.uid!==uid||!party.participants?.[uid]||party.kicked?.[uid]||party.status!=='active')throw Error('Сессия изменилась.');
                const all=(party.npcTheftRequests||[]),old=all.find(r=>r.id===id);
                if(old){if(old.uid!==uid||old.npcId!==command.npcId||(old.kind||'purse')!==(command.kind||'purse'))throw Error('Другая попытка.');return old;}
                const {n,v,s,witnesses,profile,asleep}=T.visit(party,uid,command,wd.data());
                const inspire=party.inspire?.[uid]||null;if(JSON.stringify(inspire)!==JSON.stringify(command.inspire||null))throw Error('Бонус к броску изменился.');
                if(all.filter(r=>r.status==='pending').length>=60)throw Error('Мастеру нужно обработать ожидающие кражи.');
                const kind=command.kind||'purse',tier=T.TIERS[kind];if(!tier)throw Error('Неизвестный вид кражи.');
                const total=check.roll+check.mod+check.boost+profile.mod-2*s.wins-(witnesses.length?5:0),success=check.roll!==1&&(check.roll===20||total>=tier.dc),caught=!success&&(check.roll===1||total<=tier.dc-5);
                const outcome=success?'success':caught?'caught':'failed',gold=kind==='purse'?T.purse(n,check.rolls):0,hold=MareNpcDialogue.region(v);
                if(!hold)throw Error('Владение не определено.');
                const r={id,uid,npcId:n.id,victim:n.name,name:sheet.name||'Игрок',hold,day:s.day,sceneId:v.sceneId,kind,dc:tier.dc,roll:check.roll,total,precision:check.precision,outcome,status:success?'pending':outcome,witnesses,requestedGold:gold,sleeperKeeps:asleep&&check.sleeperKeeps===true};
                const requests=[...all.filter(x=>x.status==='pending'),...all.filter(x=>x.status!=='pending').slice(-100),r],patch={npcTheftRequests:requests};
                if(!success)patch.npcTheftState=T.updateDaily(party,r,outcome);
                if(caught)patch.theftCases=[...(party.theftCases||[]),{id,uid,name:r.name,victim:n.name,what:tier.name+' (на карте)',fine:T.fine(profile,kind),hold}];
                if(inspire)patch['inspire.'+uid]=firebase.firestore.FieldValue.delete();
                tx.update(ref,patch);return r;
            });
        },
        npcDialogue: async function(command,select=false){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||waitingForClock||navigator.onLine===false||command.sessionKey!==code||!window.MareNpcCatalog.get(command.npcId))throw Error('Нет активного разговора.');
            const ref=db.collection('sessions').doc(code),npc=ref.collection('npcState').doc('world'),character=db.collection('characters').doc(uid),C=window.MareNpcCatalog;
            const canonical=C.canonicalId(command.npcId),dialogueIds=[command.npcId,canonical,...C.aliasesFor(canonical)].filter((id,i,all)=>all.indexOf(id)===i);
            const result=await db.runTransaction(async tx=>{
                const party=await tx.get(ref),world=await tx.get(npc),publications=await Promise.all(dialogueIds.map(id=>tx.get(ref.collection('npcDialogues').doc(id))));
                const found=publications.findIndex(s=>s.exists),dialogueId=found>=0?dialogueIds[found]:canonical,published=found>=0?publications[found]:null;
                if(!party.exists||currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
                const visit=window.MareNpcDialogue.visit(party.data(),uid,command,world.exists?world.data():null);
                const D=window.MareNpcDialogue,S=window.MareNpcServices,data=party.data();
                const content=D.read(published?.exists?published.data():null)||D.baseline(dialogueId);
                // Only a published individual shop in this hero's current
                // city is readable. Never read private economy ledgers.
                const profile=S.profile(visit.n),directory=profile&&data.merchantDirectory?.[profile.key];
                let stock=null;
                if(window.MareCitySession.individual(data)&&directory?.npcId===visit.n.id&&directory.cityId===visit.v.cityId&&(visit.v.mode==='dungeon'?directory.dungeonSceneId===visit.v.sceneId:!directory.dungeonSceneId)){
                    const sd=await tx.get(ref.collection('npcMerchantStocks').doc(visit.n.id));
                    if(sd.exists&&sd.data().npcId===visit.n.id&&sd.data().cityId===visit.v.cityId&&(visit.v.mode==='dungeon'?sd.data().dungeonSceneId===visit.v.sceneId:!sd.data().dungeonSceneId))stock=sd.data();
                }
                const enabled=!!stock&&S.visit(visit.v,visit.n,S.bindings(S.stockIndex(data))[visit.n.id],'ready').ok;
                if(!select&&!stock&&!D.hasConditions(content)&&!D.bardEligible(visit.n)&&!window.MareNpcWorkOffers?.eligible(visit.n,{party:data,uid}))return {dialogue:D.projection(content)};
                const characterDoc=await tx.get(character);if(!characterDoc.exists)throw Error('Лист недоступен.');
                const sheet=characterDoc.data(),progress=stock?D.worldProgress(sheet,stock,code):null,updated={...sheet,...progress};
                let result,patch=progress,worldContext={party:data,uid,npc:visit.n,stock,stockEnabled:enabled};
                if(!select)result={dialogue:D.worldProjection(content,stock,updated,code,enabled,dialogueId,visit.v,GameClock.heroNow(data,uid),worldContext)};
                else if(String(command.choiceId).startsWith(D.bardPrefix)){
                    const chosen=D.bardChoose(content,visit.n,worldContext,visit.v,GameClock.heroNow(data,uid),command.choiceId,command.dialogueRev,command.choicePath??[]);
                    if(chosen.record){
                        const next={...(data.npcPerformances||{}),[visit.n.id]:chosen.record};
                        tx.update(ref,{npcPerformances:next,npcLastPerformanceId:visit.n.id});
                        worldContext={...worldContext,party:{...data,npcPerformances:next}};
                    }
                    result=chosen.result;
                    if(chosen.record)result.worldRefresh=D.worldProjection(content,stock,updated,code,enabled,dialogueId,visit.v,GameClock.heroNow(data,uid),worldContext);
                }
                else if(String(command.choiceId).startsWith(window.MareNpcWorkOffers.PREFIX)){
                    const chosen=window.MareNpcWorkOffers.choose(content,visit.n,updated,code,worldContext,GameClock.heroNow(data,uid),command.choiceId,command.dialogueRev,command.choicePath??[]);
                    if(chosen.patch)patch={...patch,...chosen.patch};
                    if(chosen.partyRequests){tx.update(ref,{npcJobRequests:chosen.partyRequests});worldContext={...worldContext,party:{...worldContext.party,npcJobRequests:chosen.partyRequests}};}
                    result={...chosen.result,worldRefresh:D.worldProjection(content,stock,{...sheet,...patch},code,enabled,dialogueId,visit.v,GameClock.heroNow(data,uid),worldContext)};
                }
                else if(String(command.choiceId).startsWith(D.worldPrefix)){
                    const chosen=D.worldChoice(content,stock,updated,code,visit.n,command.choiceId,command.dialogueRev,command.choicePath??[],enabled,GameClock.heroNow(data,uid));
                    if(chosen.patch)patch={...patch,...chosen.patch};
                    result={...chosen.result,worldRefresh:D.worldProjection(content,stock,{...sheet,...patch},code,enabled,dialogueId,visit.v,GameClock.heroNow(data,uid),worldContext)};
                }else{
                    const chosen=D.choice(content,command.choiceId,command.dialogueRev,updated,dialogueId,visit.v,code,command.choicePath??[],GameClock.heroNow(data,uid),worldContext);
                    result=chosen.result;if(chosen.patch)patch={...patch,...chosen.patch};
                    if(chosen.reservation){const {key,record}=chosen.reservation,next={...(data.npcStoryState||{}),[key]:record};tx.update(ref,{npcStoryState:next,npcStoryMutationKey:key});worldContext={...worldContext,party:{...worldContext.party,npcStoryState:next}};}
                    if(result.refreshChoices)result.worldRefresh=D.worldProjection(content,stock,{...sheet,...patch},code,enabled,dialogueId,visit.v,GameClock.heroNow(data,uid),worldContext);
                }
                if(select&&patch&&GameClock.personalEnabled(data)&&(result.questTitle||result.reputationChange||result.recipeKnowledge?.added))tx.update(ref,GameClock.personalPatch(data,uid,GameClock.actionSeconds(data,'dialogue')));
                if(patch){
                    const write={...patch,saveBy:'effect:'+TAB_ID,saveSeq:(parseInt(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)};
                    write.saveHash=sheetHash({...sheet,...write});
                    tx.update(character,write);
                }
                return result;
            });
            if(currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
            return result;
        },
        refreshWorldQuests: async function(){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||navigator.onLine===false)throw Error('Для проверки поставок нужна связь с сессией.');
            if(saveInFlight)await sheetWrite;
            if(pendingSave||window._dirty){window.stForceSave();await sheetWrite;}
            if(currentSessionCode!==code||currentUser?.uid!==uid||sheetIsStale||awaitingOwnDoc)throw Error('Лист или сессия изменились.');
            const session=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid),D=window.MareNpcDialogue,S=window.MareNpcServices;
            const result=await db.runTransaction(async tx=>{
                const party=(await tx.get(session)).data(),sheet=(await tx.get(character)).data();
                if(currentSessionCode!==code||currentUser?.uid!==uid||!sheet||party?.status!=='active'||!window.MareCitySession.individual(party)||!party.participants?.[uid]||party.kicked?.[uid])return {checked:0,remote:0};
                const city=party.cityAssignments?.[uid]?.cityId;
                const active=(sheet.playerQuests||[]).filter(q=>q.status==='active'&&q.worldOrder?.sessionKey===code);
                const ids=[...new Set(active.map(q=>q.worldOrder.npcId))],stocks=[];
                for(const id of ids){
                    const profile=S.profile(window.MareNpcCatalog.get(id));if(!city||profile?.cityId!==city||profile?.dungeonSceneId)continue;
                    const directory=party.merchantDirectory?.[profile.key];
                    // A removed merchant is a known cancellation. Never
                    // read an unlisted/remote shop or private NPC ledger.
                    if(!directory){stocks.push({npcId:id,items:[],worldOrders:[]});continue;}
                    if(directory.npcId!==id||directory.cityId!==city)continue;
                    const sd=await tx.get(session.collection('npcMerchantStocks').doc(id));
                    if(sd.exists&&sd.data().npcId===id&&sd.data().cityId===city)stocks.push(sd.data());
                }
                let update=null;for(const stock of stocks){const patch=D.worldProgress({...sheet,...update},stock,code);if(patch)update=patch;}
                if(update){const write={...update,saveBy:'effect:'+TAB_ID,saveSeq:(parseInt(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)};write.saveHash=sheetHash({...sheet,...write});tx.update(character,write);}
                const local=new Set(stocks.map(s=>s.npcId)),checked=active.filter(q=>local.has(q.worldOrder.npcId)).length;
                return {checked,remote:active.length-checked};
            });
            return {...result,text:'Проверено поставок здесь: '+result.checked+(result.remote?'. Запросы других городов ('+result.remote+') проверишь при возвращении.':'')};
        },
        checkStation: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||waitingForClock||navigator.onLine===false||command.sessionKey!==code)throw Error('Нет активного города.');
            const ref=db.collection('sessions').doc(code);
            const station=await db.runTransaction(async tx=>{
                const doc=await tx.get(ref);
                if(!doc.exists||currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
                return window.MareStations.verify(doc.data(),uid,command);
            });
            if(currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
            return station;
        },
        cartQuoteState: function(){
            if(!cloudDataReady||sheetIsStale||awaitingOwnDoc||!latestOwnDoc||!currentUser||latestOwnDocUid!==currentUser.uid)return null;
            const local=window.stBuildSheet();
            return window.MareMerchantCart.priceState({...latestOwnDoc,...local});
        },
        commitMerchantCart: async function(quote){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||quote.sessionKey!==code||quote.uid!==uid||!/^cart-[a-zA-Z0-9-]{12,100}$/.test(quote.id)||!Number.isSafeInteger(quote.total)||quote.total<0)throw Error('Корзина относится к другой сессии.');
            if(window.MareNpcServices.stockKey(quote.key)&&!npcTradeContext)throw Error('Подойди к торговцу заново.');
            const guarded=npcTradeContext||quote.visit;
            const visit=guarded?{...guarded,contextKey:quote.key}:null;
            return sessionPayment(quote.mode==='buy'?quote.total:-quote.total,(data,draft,sheet)=>window.MareMerchantCart.plan(data,draft,sheet,uid,quote),true,visit,quote.id);
        },
        getNpcTradeContext: function(){return npcTradeContext?{...npcTradeContext}:null;},
        npcTradeVisitStatus: function(){
            const visit=npcTradeContext,uid=currentUser?.uid,d=lastSessionData;
            if(!visit)return {ok:true};
            if(!npcTradeWorldReady||waitingForClock||navigator.onLine===false)return {ok:false,reason:'Дождись подтверждённой связи с лавкой.'};
            try{
                if(visit.sessionKey!==currentSessionCode||visit.uid!==uid||!d)throw Error('Посещение лавки завершилось. Вернись к торговцу.');
                const npc=window.MareNpcSchedule.effective(window.MareNpcCatalog.get(visit.npcId),GameClock.heroMinute(d,uid),window.MareNpcSchedule.read(npcTradeWorld));
                if(npc.available===false)return {ok:false,reason:'Лавка закрыта · '+GameClock.label(GameClock.heroData(d,uid))};
                window.MareNpcServices.verify(d,uid,visit,npcTradeWorld);
                if(window.MareNpcServices.stockKey(visit.key)&&(!npcTradeStock||npcTradeStock.disposition<=-2))throw Error('Витрина недоступна.');
                return {ok:true};
            }catch(e){return {ok:false,reason:String(e.message||e)};}
        },
        endNpcTrade: function(){closeNpcTrade();},
        openNpcTrade: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||waitingForClock||navigator.onLine===false||command.sessionKey!==code)throw Error('Нет активного города.');
            const ref=db.collection('sessions').doc(code);
            const result=await db.runTransaction(async tx=>{
                const party=await tx.get(ref),npc=await tx.get(ref.collection('npcState').doc('world'));
                if(!party.exists||currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
                const result=window.MareNpcServices.verify(party.data(),uid,command,npc.exists?npc.data():null),id=window.MareNpcServices.stockKey(result.key);
                const stock=id?(await tx.get(ref.collection('npcMerchantStocks').doc(id))).data():null;
                if(id&&(!stock||stock.key!==result.key||stock.npcId!==id||stock.disposition<=-2))throw Error('Витрина недоступна.');
                return {...result,stock,world:npc.exists?npc.data():null};
            });
            if(currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
            closeNpcTrade();npcTradeStock=result.stock;npcTradeWorld=result.world;npcTradeWorldReady=true;npcTradeContext={sessionKey:code,uid,npcId:command.npcId,id:command.id,rev:command.rev,sceneId:command.sceneId,positionRev:command.positionRev,key:result.key};
            const id=window.MareNpcServices.stockKey(result.key),activeVisit=npcTradeContext;
            const still=()=>currentSessionCode===code&&currentUser?.uid===uid&&npcTradeContext===activeVisit;
            npcTradeWorldWatch=ref.collection('npcState').doc('world').onSnapshot(doc=>{
                if(!still())return;npcTradeWorld=doc.exists?doc.data():null;npcTradeWorldReady=true;refreshNpcTrade();
            },()=>{if(still()){npcTradeWorldReady=false;refreshNpcTrade();}});
            if(id)npcTradeWatch=ref.collection('npcMerchantStocks').doc(id).onSnapshot(doc=>{
                if(!still())return;npcTradeStock=doc.exists?doc.data():null;refreshNpcTrade();
            },()=>{if(still()){npcTradeStock=null;refreshNpcTrade();}});
            return {ok:true,key:result.key};
        },
        watchNpcState: function(callback) {
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady)return ()=>{};
            return db.collection('sessions').doc(code).collection('npcState').doc('world').onSnapshot(doc=>{
                if(currentSessionCode===code&&currentUser?.uid===uid)callback(doc.exists?doc.data():null,'ready');
            },()=>{if(currentSessionCode===code&&currentUser?.uid===uid)callback(null,'unavailable');});
        },
        heroLocation: function(){return window.MareCitySession?window.MareCitySession.location(lastSessionData,currentUser?.uid):lastSessionData?.partyPos||null;},
        sceneSnapshot: function () {
            if (!currentSessionCode || lastSceneDataCode !== currentSessionCode || !currentUser || !cloudDataReady || !window.MareSceneSession) return null;
            let view = window.MareCitySession?.view(lastSessionData,currentUser.uid) || window.MareSceneSession.status(lastSessionData,currentUser.uid);
            if (!view) return null;
            if(view.mode!=='city')view=window.MareNpcDialogue?.dungeonView(lastSessionData,currentUser.uid,view)||view;
            const clock=GameClock.heroData(lastSessionData||{},currentUser.uid);
            return { ...view, sessionKey: currentSessionCode, personalTime:GameClock.personalEnabled(lastSessionData), clockMinute:Number.isInteger(clock.clockMinute)?clock.clockMinute:null, lightPeriod: Number.isInteger(clock.clockMinute)?window.GameClock.period(clock.clockMinute):clock.timePeriod||'День', clockLabel:window.GameClock.label(clock), clockDate:window.GameClock.dateLabel(clock), weather:lastSessionData?.currentWeather||'clear', ...(waitingForClock || navigator.onLine===false ? {canMove:false,summonTurn:null,canEnter:false,portals:[],lightActions:null,reason:'Нет подтверждённого соединения с сессией.'}: {}) };
        },
        watchFootRequest: function(callback){
            const code=currentSessionCode,uid=currentUser?.uid;if(!code||!uid||!db)return ()=>{};
            return db.collection('sessions').doc(code).collection('roadFootRequests').doc(uid).onSnapshot(s=>{if(code===currentSessionCode&&uid===currentUser?.uid)callback(s.exists?s.data():null);},()=>callback(null));
        },
        requestDungeonEntrance: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid;if(!code||!uid||!db||!cloudDataReady||waitingForClock||navigator.onLine===false||command.sessionKey!==code)throw Error('Нет подтверждённого соединения.');
            const ref=db.collection('sessions').doc(code);return db.runTransaction(async tx=>{const d=(await tx.get(ref)).data();if(currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');const entry=window.MareCitySession.entranceRequest(d,uid,command);if((d.whispers||[]).some(w=>w.id===entry.id))return {duplicate:true};tx.update(ref,{whispers:firebase.firestore.FieldValue.arrayUnion({id:entry.id,ts:Date.now(),fromUid:uid,author:String(d.participants[uid].name||'Игрок').slice(0,100),text:'Прошу открыть вход: «'+entry.label+'».',dungeonEntrance:entry})});return {duplicate:false};});
        },
        requestFootTravel: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid;if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||waitingForClock||navigator.onLine===false||command.sessionKey!==code)throw Error('Нет подтверждённого соединения.');
            const session=db.collection('sessions').doc(code),ref=session.collection('roadFootRequests').doc(uid);
            return db.runTransaction(async tx=>{const party=(await tx.get(session)).data(),old=await tx.get(ref);if(currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');if(old.exists&&old.data().journeyId===command.attemptId)return old.data();if(old.exists&&old.data().status==='pending')throw Error('Уже есть запрос на путь. Дождись мастера.');const req=window.MareFootTravel.request(party,uid,command);tx.set(ref,req);return req;});
        },
        rollWildernessDie: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid,id=String(command?.attemptId||'');
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||waitingForClock||navigator.onLine===false||command.sessionKey!==code||!/^forage-[a-zA-Z0-9-]{12,100}$/.test(id))throw Error('Нет подтверждённого соединения.');
            if(window._dirty)window.stForceSave();window.CloudSync.flushSave();if(saveInFlight)await sheetWrite;
            const ref=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid),W=window.MareWildernessRules,roll=1+Math.floor(Math.random()*12);
            return db.runTransaction(async tx=>{
                const party=(await tx.get(ref)).data(),sheet=(await tx.get(character)).data();
                if(!party||!sheet||currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия или лист изменились.');
                W.verify(party,uid,command);const date=GameClock.partyDate(GameClock.heroData(party,uid));if(date&&(Number(sheet.gameYear)!==date.year||Number(sheet.gameMonth)!==date.month||Number(sheet.gameDayNum)!==date.date))throw Error('Дождись синхронизации даты.');
                const b=W.budget(sheet,party),old=(b.state.forage.receipts||[]).find(r=>r.id===id);
                if(old)return old;
                if(b.max>0&&b.rolls>=b.max)throw Error('На сегодня все броски добычи сделаны.');
                const r={id,roll,pool:b.pool+roll};b.state.forage={...b.state.forage,rolls:b.rolls+1,pool:r.pool,receipts:[...(b.state.forage.receipts||[]).slice(-35),r]};
                const write={restState:b.state,saveBy:'effect:'+TAB_ID,saveSeq:(Number(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)};write.saveHash=sheetHash({...sheet,...write});tx.update(character,write);return r;
            });
        },
        requestWilderness: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid,id=String(command?.attemptId||'');
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||waitingForClock||navigator.onLine===false||command.sessionKey!==code||!/^outing-[a-zA-Z0-9-]{12,100}$/.test(id))throw Error('Нет подтверждённого соединения.');
            if(window._dirty)window.stForceSave();window.CloudSync.flushSave();if(saveInFlight)await sheetWrite;
            const ref=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid),W=window.MareWildernessRules;
            return db.runTransaction(async tx=>{
                const party=(await tx.get(ref)).data(),sheet=(await tx.get(character)).data();
                if(!party||!sheet||currentSessionCode!==code||currentUser?.uid!==uid||!MareSceneSession.isMember(party,uid))throw Error('Сессия или лист изменились.');
                const all=party.wildernessRequests||[],old=all.find(r=>r.id===id);
                if(old){if(old.uid!==uid||old.kind!==command.kind||old.count!==command.count)throw Error('Другая вылазка.');return old;}
                const g=W.verify(party,uid,command),date=GameClock.partyDate(GameClock.heroData(party,uid));if(date&&(Number(sheet.gameYear)!==date.year||Number(sheet.gameMonth)!==date.month||Number(sheet.gameDayNum)!==date.date))throw Error('Дождись синхронизации даты.');W.spend(sheet,party,command.kind,command.count);
                if(all.some(r=>r.status==='pending'&&r.uid===uid))throw Error('Предыдущая вылазка ещё ждёт мастера.');
                if(all.filter(r=>r.status==='pending').length>=60)throw Error('Мастеру нужно обработать ожидающие вылазки.');
                const r={id,uid,name:sheet.name||'Игрок',kind:command.kind,count:command.count,cityId:g.cityId,sceneId:g.sceneId,controlId:g.sessionId,rev:g.rev,positionRev:g.positionRev,hold:g.hold,region:g.region,status:'pending'};
                tx.update(ref,{wildernessRequests:[...all.filter(x=>x.status==='pending'),...all.filter(x=>x.status!=='pending').slice(-20),r]});return r;
            });
        },
        actCityScene: async function(command) {
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||waitingForClock||navigator.onLine===false||lastSceneDataCode!==code||command?.sessionKey!==code)throw Error('Нет активного города.');
            const ref=db.collection('sessions').doc(code);
            return db.runTransaction(async tx=>{
                const doc=await tx.get(ref);
                if(!doc.exists||currentSessionCode!==code||currentUser?.uid!==uid||!cloudDataReady||waitingForClock||navigator.onLine===false)throw Error('Сессия изменилась.');
                const d=doc.data(),m=window.MareCitySession.plan(d,uid,command),speed=MareSceneSession.playerSpeed(d.participants[uid]);
                const time=GameClock.personalEnabled(d)&&command.action!=='enter'?GameClock.personalPatch(d,uid,GameClock.movementSeconds(m.cost,speed,command.action)):{};
                tx.update(ref,{['cityScenes.'+m.cityId+'.positions.'+uid]:m.position,...time});
                return {cost:m.cost};
            });
        },
        actSceneLight: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||waitingForClock||navigator.onLine===false||lastSceneDataCode!==code||command?.sessionKey!==code)throw Error('Нет активной сцены.');
            const ref=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid);
            return db.runTransaction(async tx=>{
                const doc=await tx.get(ref),sheet=await tx.get(character);
                if(!doc.exists||!sheet.exists||currentSessionCode!==code||currentUser?.uid!==uid||waitingForClock||navigator.onLine===false)throw Error('Сессия изменилась.');
                tx.update(ref,window.MareSceneSession.planLight(doc.data(),uid,sheet.data(),command));return {ok:true};
            });
        },
        reserveSceneSummonAttack: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||waitingForClock||navigator.onLine===false||lastSceneDataCode!==code||command?.sessionKey!==code)throw Error('Нет активной сцены.');
            const ref=db.collection('sessions').doc(code);return db.runTransaction(async tx=>{const doc=await tx.get(ref);if(!doc.exists||currentSessionCode!==code||currentUser?.uid!==uid||waitingForClock||navigator.onLine===false)throw Error('Сессия изменилась.');const plan=window.MareSceneSession.planSummonAttack(doc.data(),uid,command);tx.update(ref,{['grid.tokens.'+plan.key+'.attackReceipt']:plan.receipt});return {key:plan.key,id:plan.receipt.id,tick:plan.receipt.tick,rev:command.rev,sceneId:command.id,x:command.x,y:command.y};});
        },
        moveSceneSummon: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||waitingForClock||navigator.onLine===false||lastSceneDataCode!==code||command?.sessionKey!==code)throw Error('Нет активной сцены.');
            const ref=db.collection('sessions').doc(code);
            return db.runTransaction(async tx=>{const doc=await tx.get(ref);if(!doc.exists||currentSessionCode!==code||currentUser?.uid!==uid||!cloudDataReady||waitingForClock||navigator.onLine===false)throw Error('Сессия изменилась.');const move=window.MareSceneSession.planSummonMove(doc.data(),uid,command);tx.update(ref,{['grid.tokens.'+move.key]:move.token});return {cost:move.cost};});
        },
        moveSceneHero: async function (command) {
            const code = currentSessionCode, uid = currentUser?.uid;
            if (!code || !uid || !db || !cloudDataReady || waitingForClock || navigator.onLine===false || lastSceneDataCode !== code || command?.sessionKey !== code) throw new Error('Нет активной сцены.');
            const ref = db.collection('sessions').doc(code);
            return db.runTransaction(async tx => {
                const doc = await tx.get(ref);
                if (!doc.exists || currentSessionCode !== code || currentUser?.uid !== uid || !cloudDataReady || waitingForClock || navigator.onLine===false) throw new Error('Сессия изменилась.');
                const d = doc.data(), move = window.MareSceneSession.planMove(d, uid, command);
                tx.update(ref, { ['grid.tokens.' + move.key]: move.token, ...(move.explored?{'grid.explored':move.explored}:{}) });
                return { cost: move.cost };
            });
        },


        // Списывает урон с конкретного противника в сессии и пишет запись в общий боевой журнал.
        // Возвращает Promise. isPlayerAction=true подписывает запись именем игрока, а не "Мастер".
        // dmgType (необязательно): 'physical'/'fire'/'frost'/'shock'/'poison'/'magic' — если у врага
        // есть resist[dmgType], урон уменьшается (или увеличивается, если там отрицательное число —
        // это уязвимость, как у тролля к огню).
        applyDamageToEnemy: function (enemyId, dmgAmount, authorName, logText, dmgType, penetrationPct, intrinsicHit, { weaponSlows, novaPenalty, weaponWave, fxWeapon, summonReceipt } = {}) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            const novaStatusId = novaPenalty ? 'nova-' + Date.now() + Math.random().toString(36).slice(2, 8) : null;
            const attackPenaltyId = intrinsicHit?.nextAttackPenalty ? 'weapon-penalty-' + Date.now() + Math.random().toString(36).slice(2, 8) : null;
            const inquisitorId = intrinsicHit?.inquisitorArmorBreak ? 'inquisitor-' + Date.now() + Math.random().toString(36).slice(2,8) : null;
            let __txRes; // транзакция: два игрока бьют одного врага одновременно — ни один удар не теряется
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const data = doc.data(),summonPlan=summonReceipt?window.MareSceneSession.verifySummonAttack(data,currentUser?.uid,summonReceipt,enemyId):null;
                const enemies = Array.isArray(data.enemies) ? data.enemies.slice() : [];
                const idx = enemies.findIndex(e => e.id === enemyId);
                if (idx === -1) throw new Error('Противник не найден (возможно, уже убран).');
                const wasAlive = (enemies[idx].curHp || 0) > 0;
                // Раньше формула была записана здесь; теперь — единый StCombat.previewDamage (combat-calc.js), тот же расчёт использует «🎯 Предпросмотр».
                let resist, finalDmg, hitNotes = [], lifeStolen = 0, manaStolen = 0;
                if (window.StCombat) {
                    const pv = intrinsicHit
                        ? window.StCombat.previewIntrinsicWeaponHit(enemies[idx], dmgAmount, dmgType, penetrationPct, intrinsicHit)
                        : window.StCombat.previewDamage(enemies[idx], dmgAmount, dmgType, penetrationPct);
                    if (intrinsicHit) { hitNotes = pv.notes; lifeStolen = pv.lifeStolen || 0; manaStolen = pv.manaStolen || 0; }
                    resist = pv.resist; finalDmg = pv.finalDmg;
                } else { // запасной расчёт без combat-calc.js (раньше let/const внутри затеняли внешние resist/finalDmg — урон выходил undefined)
                    resist = dmgType && enemies[idx].resist ? (enemies[idx].resist[dmgType] || 0) : 0;
                    // Пробитие брони/магической защиты (Боевые искусства/богиня Малакат/Азура) —
                    // снижает эффективный резист цели именно для этого удара, не трогает сам объект врага.
                    // Уязвимость (отрицательный резист) пробитием не «лечится».
                    if (penetrationPct && resist > 0) resist = Math.max(0, resist - penetrationPct);
                    // Статус-эффекты на враге с резистами/уязвимостями (яды и зелья: «Уязвимость к огню», «Увеличение получаемого физ.урона»...).
                    // Для огня/холода/электричества/магии дополнительно действует общий «магический» резист.
                    if (dmgType && Array.isArray(enemies[idx].statusEffects)) {
                        const magicTypes = ['fire', 'frost', 'shock', 'magic'];
                        enemies[idx].statusEffects.forEach(st => {
                            if (!st || !st.res) return;
                            resist += (st.res[dmgType] || 0);
                            if (magicTypes.indexOf(dmgType) !== -1 && dmgType !== 'magic') resist += (st.res.magic || 0);
                        });
                    }
                    finalDmg = Math.max(0, Math.round(dmgAmount * (1 - resist / 100)));
                }
                const newHp = Math.max(0, (enemies[idx].curHp || 0) - finalDmg);
                const patch = { curHp: newHp };
                if (manaStolen) patch.curMp = Math.max(0, (Number(enemies[idx].curMp) || 0) - manaStolen);
                // Штампуем момент смерти (номер общего счётчика ходов сессии) — труп поднимаемый
                // заклинанием только первые 5 ходов после этого.
                if (wasAlive && newHp <= 0) { patch.diedAtTurn = data.sessionTurnCounter || 0; patch.deathSeq = (Number(enemies[idx].deathSeq) || 0) + 1; }
                markEnemyHitBy(patch, finalDmg > 0, wasAlive && newHp <= 0);
                if (finalDmg > 0 && Array.isArray(enemies[idx].statusEffects) && enemies[idx].statusEffects.some(stBreaksOnDamage)) {
                    patch.statusEffects = enemies[idx].statusEffects.filter(st => !stBreaksOnDamage(st)); // Полиморф и т.п. спадают от урона
                }
                // Удар и замедление записываются вместе. Если ход цели уже начался, этот удар ждёт её следующего хода.
                const slows = new Map((weaponSlows || []).map(slow => [slow.source, slow]));
                if (newHp > 0 && slows.size) {
                    const turn = (enemies[idx].ownTurn?.seq || 0) + 1;
                    patch.weaponSlows = (enemies[idx].weaponSlows || []).filter(slow => slow.turn !== turn || !slows.has(slow.source))
                        .concat(Array.from(slows.values(), slow => ({ ...slow, turn })));
                }
                if (novaStatusId && wasAlive && newHp > 0) {
                    const statuses = patch.statusEffects || enemies[idx].statusEffects || [];
                    patch.statusEffects = statuses.filter(x => x.name !== 'Телекинетическая нова').concat([{
                        id: novaStatusId, name: 'Телекинетическая нова', desc: '−1 к кубам на следующее собственное действие; не тикает по общим ходам',
                        turns: null, nextOwnActionPenalty: -1
                    }]);
                }
                if (attackPenaltyId && wasAlive && newHp > 0) {
                    const source = intrinsicHit.nextAttackPenaltySource || 'Оружие';
                    const statuses = patch.statusEffects || enemies[idx].statusEffects || [];
                    patch.statusEffects = statuses.filter(x => x.name !== source || !Number.isFinite(x.nextOwnAttackPenalty)).concat([{
                        id: attackPenaltyId, name: source, desc: intrinsicHit.nextAttackPenalty + ' к кубам следующей атаки цели',
                        turns: null, nextOwnAttackPenalty: intrinsicHit.nextAttackPenalty
                    }]);
                }
                if (inquisitorId && wasAlive && newHp > 0) {
                    const statuses = patch.statusEffects || enemies[idx].statusEffects || [];
                    patch.statusEffects = statuses.filter(x => x.name !== 'Щит инквизитора').concat([{
                        id: inquisitorId, name: 'Щит инквизитора', desc: '−50 брони, два собственных хода цели',
                        turns: null, ownTurnsRemaining: 2, armorBreak: 50
                    }]);
                }
                enemies[idx] = Object.assign({}, enemies[idx], patch);
                const waveHits=[];
                if (weaponWave && wasAlive) {
                    const G=window.GridCore, origin=G.tokenOf(data.grid,'p',currentUser?.uid), center=G.tokenOf(data.grid,'e',enemyId);
                    if(origin&&center&&G.feet(origin,center)<=weaponWave.rangeFt) {
                        for(const t of G.tokensInRadius(data.grid,center,weaponWave.radiusFt)){
                            if(t.kind!=='e'||t.ref===enemyId)continue;
                            const j=enemies.findIndex(e=>e.id===t.ref), e=enemies[j];
                            if(!e||!(e.curHp>0)||e.raised||e.friendly||e.hostile===false||Object.keys(data.participants||{}).some(uid=>[e.owner,e.ownerUid,e.summonOwner,e.summonedBy].includes(uid)))continue;
                            const hp=Math.max(0,Number(e.curHp)-weaponWave.dmg),change={curHp:hp};
                            if(hp<=0){change.diedAtTurn=data.sessionTurnCounter||0;change.deathSeq=(Number(e.deathSeq)||0)+1;}
                            markEnemyHitBy(change,true,hp<=0);
                            if(Array.isArray(e.statusEffects))change.statusEffects=e.statusEffects.filter(st=>!stBreaksOnDamage(st));
                            enemies[j]={...e,...change};waveHits.push(e.name+' −'+weaponWave.dmg+' ХП');
                        }
                    }
                }
                const update = { enemies: enemies };if(summonPlan)update['grid.tokens.'+summonPlan.key+'.attackReceipt']=summonPlan.receipt;
                let finalLogText = logText;
                if(weaponWave && finalLogText) finalLogText+=' · Бладскал: '+(waveHits.length?waveHits.join('; '):'дополнительных целей в радиусе нет или сетка не задана')+'.';
                if (logText && intrinsicHit) {
                    finalLogText = logText.replace(/(ПОПАДАНИЕ, )урон \d+(?:\.\d+)?/, `$1урон ${finalDmg} (${hitNotes.join(', ')})`);
                } else if (logText && resist) {
                    finalLogText = logText.replace(/урон (\d+)/, `урон ${finalDmg} (резист ${resist}%, было бы $1)`);
                }
                if (finalLogText && patch.weaponSlows) {
                    finalLogText += ' · следующий ход цели: ' + Array.from(slows.values(), slow =>
                        '«' + slow.source + '» ' + window.StCombat.weaponSlowAmount(slow)).join(', ') + ' скорости.';
                }
                if (inquisitorId && wasAlive && newHp > 0 && finalLogText) finalLogText += ' · Щит инквизитора: −50 брони, два собственных хода цели.';
                if (novaStatusId && wasAlive && newHp > 0 && finalLogText) finalLogText += ' · −1 к кубам на следующее собственное действие цели.';
                if (finalLogText) {
                    const F=window.MareCombatFX,G=window.GridCore;
                    update.combatLog = firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: finalLogText,
                        ...(wasAlive&&F&&G?F.log(data,fxWeapon==='area'?'':summonPlan?.key||G.tokenKey('p',currentUser?.uid),G.tokenKey('e',enemyId),F.kind(dmgType,fxWeapon),Math.max(0,Math.min(finalDmg,Number(data.enemies[idx].curHp)||0)),fxWeapon):{}) });
                }
                tx.update(ref, update); __txRes = ({ newHp, enemyName: enemies[idx].name, finalDmg, resist, lifeStolen, manaStolen, killed: wasAlive && newHp <= 0, enemy: enemies[idx] });
            })).then(() => __txRes);
        },

        // Накопление конкретного экземпляра: квитанция привязана к смерти
        // противника, новая жизнь той же цели имеет новый deathSeq.
        recordDailyWeaponKill: async function(info,enemyId,deathSeq){
            if(!db||!currentUser||!currentSessionCode)return null;
            if(saveInFlight)await sheetWrite;
            const uid=currentUser.uid,code=currentSessionCode,session=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid);
            return db.runTransaction(async tx=>{
                const d=(await tx.get(session)).data(),sheet=(await tx.get(character)).data();
                const e=(d?.enemies||[]).find(e=>e.id===enemyId);
                if(!sheet||!e||e.curHp>0||e.killedBy!==uid||Number(e.deathSeq)!==Number(deathSeq))return null;
                if([sheet.gameYear,sheet.gameMonth,sheet.gameDayNum].map(Number).join('-')!==info.day)return null;
                const inv=(sheet.inventory||[]).slice(),i=inv.findIndex(it=>it.itemId===info.itemId),it=inv[i];
                if(i<0||!window.uniqueWeaponsData.some(p=>p.dailyKillDamage===2&&(it.name===p.name||it.name.startsWith(p.name+' [')||it.name.startsWith(p.name+' ('))))return null;
                const receipt=code+':'+enemyId+':'+deathSeq,same=it.killDamageDay===info.day;
                const receipts=same?(it.killDamageReceipts||[]):[];
                if(receipts.includes(receipt))return {killDamageDay:info.day,killDamageBonus:it.killDamageBonus,killDamageReceipts:receipts};
                const fields={killDamageDay:info.day,killDamageBonus:(same?Number(it.killDamageBonus)||0:0)+2,killDamageReceipts:receipts.concat(receipt)};
                inv[i]={...it,...fields};
                const write={inventory:inv,saveBy:'effect:'+TAB_ID,saveSeq:(Number(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)};
                write.saveHash=sheetHash({...sheet,...write});tx.update(character,write);
                return fields;
            });
        },

        // Нестабильное напряжение: один атомарный удар по всей цепи.
        // Сетка и ХП/МП взяты из свежей транзакции, а не из старого снимка игрока.
        applyChainLightning: function (targetId, dmg, drain, authorName, logText, penetrationPct) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            return db.runTransaction(async tx => {
                const doc = await tx.get(ref);
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const data = doc.data(), enemies = (data.enemies || []).slice();
                const ids = window.GridCore.chainEnemyIds(data.grid, enemies, targetId, 15);
                if (!ids.length) throw new Error('Цель уже не в бою.');
                const results = [];
                const fxEvents=[];let fxFrom=window.GridCore.tokenKey('p',currentUser?.uid);
                for (const id of ids) {
                    const i = enemies.findIndex(e => e.id === id), e = enemies[i];
                    const pv = window.StCombat.previewDamage(e, dmg, 'shock', penetrationPct);
                    const newHp = Math.max(0, Number(e.curHp) - pv.finalDmg);
                    const oldMp = Number(e.curMp) || 0, newMp = Math.max(0, oldMp - drain);
                    const killed = newHp <= 0, patch = { curHp:newHp, curMp:newMp };
                    if (killed) { patch.diedAtTurn = data.sessionTurnCounter || 0; patch.deathSeq = (Number(e.deathSeq) || 0) + 1; }
                    markEnemyHitBy(patch, pv.finalDmg > 0, killed);
                    if (pv.finalDmg > 0 && Array.isArray(e.statusEffects)) patch.statusEffects = e.statusEffects.filter(st => !stBreaksOnDamage(st));
                    enemies[i] = Object.assign({}, e, patch);
                    fxEvents.push({from:fxFrom,to:window.GridCore.tokenKey('e',id),kind:'shock',amount:Number(e.curHp)-newHp});fxFrom=window.GridCore.tokenKey('e',id);
                    results.push({ newHp, enemyName:e.name, finalDmg:pv.finalDmg, resist:pv.resist, killed, enemy:enemies[i], mpLost:oldMp-newMp });
                }
                const first = results[0], detail = results.map(r => `«${r.enemyName}»: ${r.finalDmg} ХП, ${r.mpLost} МП`).join(' → ');
                const primaryLog = (logText || '⚡ Нестабильное напряжение').replace(/(ПОПАДАНИЕ, )урон \d+(?:\.\d+)?/, `$1урон ${first.finalDmg}`);
                const text = `${primaryLog} · Цепь: ${detail}.` +
                    (!window.GridCore.tokenOf(data.grid,'e',targetId) ? ' Без сетки: дополнительные цели определяет мастер.' : '');
                tx.update(ref, { enemies, combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:authorName||'Игрок',text,...(window.MareCombatFX?.list(data,fxEvents)||{})}) });
                return Object.assign({}, first, { chainHits:results.length, chainDetail:detail });
            });
        },

        // Кольцо Сильда: один тик на участника, независимо от количества
        // открытых вкладок. Третий подряд ход с надетым кольцом — один импульс.
        applySildRingTick: async function(tick) {
            if(!db||!currentUser||!currentSessionCode)return;
            const uid=currentUser.uid,code=currentSessionCode;
            if(saveInFlight)await sheetWrite;
            const session=db.collection('sessions').doc(code), character=db.collection('characters').doc(uid);
            return db.runTransaction(async tx=>{
                const data=(await tx.get(session)).data(),sheet=(await tx.get(character)).data();
                const p=data?.participants?.[uid];
                if(!p||!sheet||Number(data.sessionTickCounter)!==tick)return;
                const prev=p.sildRingTick||{},C=window.StCombat,step=(data.combatStepHistory||[]).findLast(s=>s.tick===tick);
                if(prev.tick===tick||C.excludedCombatSteps(data,uid,tick,tick)>0||(step?C.outsideCombatScope(step.scope,uid):window.MareSceneSession.outsideBattle(data,uid)))return;
                const ring=(sheet.inventory||[]).find(i=>i.itemId===sheet.equippedSlots?.ring);
                if(ring?.name!=='Вампирическое кольцо Сильда')return;
                const distance=Number.isSafeInteger(prev.tick)?tick-prev.tick-C.excludedCombatSteps(data,uid,prev.tick+1,tick):0;
                const n=distance===1?(Number(prev.count)||0)+1:1;
                const prefix='participants.'+uid+'.';
                const patch={[prefix+'sildRingTick']:{tick,count:n%3}};
                if(n%3===0 && Number(sheet.vitals?.[0])>0){
                    const origin=window.GridCore.tokenOf(data.grid,'p',uid);
                    const enemies=(data.enemies||[]).slice();
                    let drained=0;const hits=[];
                    if(origin)for(let i=0;i<enemies.length;i++){
                        const e=enemies[i],t=window.GridCore.tokenOf(data.grid,'e',e.id);
                        if(!(Number(e.curHp)>0)||e.raised||e.friendly||e.hostile===false||!t||window.GridCore.feet(origin,t)>5 ||
                           Object.keys(data.participants||{}).some(id=>[e.owner,e.ownerUid,e.summonOwner,e.summonedBy].includes(id)))continue;
                        const dmg=Math.min(Number(e.curHp),window.StCombat.previewDamage(e,5,'magic',0).finalDmg);
                        const hp=Number(e.curHp)-dmg,killed=hp<=0,change={curHp:hp};
                        if(killed){change.diedAtTurn=data.sessionTurnCounter||0;change.deathSeq=(Number(e.deathSeq)||0)+1;}
                        markEnemyHitBy(change,dmg>0,killed);
                        if(dmg>0&&Array.isArray(e.statusEffects))change.statusEffects=e.statusEffects.filter(st=>!stBreaksOnDamage(st));
                        enemies[i]={...e,...change};drained+=dmg;hits.push(e.name+' −'+dmg+' ХП');
                    }
                    if(hits.length){
                        patch.enemies=enemies;
                        const vitals=sheet.vitals.slice(),hp=Number(vitals[0])||0,max=Number(vitals[2])||0;
                        vitals[0]=String(Math.max(hp,Math.min(max,hp+drained)));
                        const write={vitals,saveBy:'heal:'+TAB_ID,saveSeq:(Number(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)};
                        write.saveHash=sheetHash({...sheet,...write});tx.update(character,write);
                        patch[prefix+'curHp']=Number(vitals[0]);
                        patch.combatLog=firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:p.name||'Игрок',text:'🩸 Кольцо Сильда: '+hits.join('; ')+'; восстановлено '+(Number(vitals[0])-hp)+' ХП.'});
                    }
                }
                tx.update(session,patch);
            });
        },

        // Костяной дух выбирает ближайшего живого вражеского мертвеца из
        // свежего снимка сессии. Два духа разрешаются одной транзакцией.
        applyBoneSpirit: function (dmg, count, authorName) {
            if (!currentSessionCode || !db || !currentUser) return Promise.reject(Error('Нет сессии.'));
            const ref=db.collection('sessions').doc(currentSessionCode), uid=currentUser.uid;
            return db.runTransaction(async tx=>{
                const doc=await tx.get(ref); if(!doc.exists) throw Error('Сессия не найдена.');
                const data=doc.data(), enemies=(data.enemies||[]).slice();
                const plan=window.boneSpiritTargetPlan(data,uid);
                if (plan.reason) throw Error(plan.reason);
                const hits=[],fxEvents=[];
                for(let n=0;n<count;n++){
                    const id=plan.ids.find(id=>enemies.some(e=>e.id===id&&Number(e.curHp)>0));
                    if(!id)break;
                    const i=enemies.findIndex(e=>e.id===id), e=enemies[i];
                    const pv=window.StCombat.previewDamage(e,dmg,'magic',0);
                    const newHp=Math.max(0,Number(e.curHp)-pv.finalDmg), killed=newHp<=0;
                    const patch={curHp:newHp};
                    if(killed){patch.diedAtTurn=data.sessionTurnCounter||0;patch.deathSeq=(Number(e.deathSeq)||0)+1;}
                    markEnemyHitBy(patch,pv.finalDmg>0,killed);
                    if(pv.finalDmg>0&&Array.isArray(e.statusEffects))patch.statusEffects=e.statusEffects.filter(st=>!stBreaksOnDamage(st));
                    enemies[i]=Object.assign({},e,patch);
                    fxEvents.push({from:window.GridCore.tokenKey('p',uid),to:window.GridCore.tokenKey('e',id),kind:'magic',amount:Number(e.curHp)-newHp});
                    hits.push({name:e.name,damage:pv.finalDmg,newHp});
                }
                if(!hits.length)throw Error('Нет враждебной нежити.');
                const detail=hits.map(h=>`«${h.name}»: ${h.damage} урона`).join('; ');
                tx.update(ref,{enemies,combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:authorName||'Игрок',text:`☀ Костяной дух: ${detail}. Автоматический поиск нежити.`,...(window.MareCombatFX?.list(data,fxEvents)||{})})});
                return {hits,detail};
            });
        },

        // Хватка теней: прямой урон, перемещение и разрушение брони одной записью.
        applyShadowGrasp: function (targetId, dmg, dmgType, armor, authorName, logText, penetrationPct) {
            if (!currentSessionCode || !db || !currentUser) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode), uid=currentUser.uid;
            const statusId='shadow-'+Date.now()+Math.random().toString(36).slice(2,8);
            return db.runTransaction(async tx => {
                const doc=await tx.get(ref); if(!doc.exists) throw Error('Сессия не найдена.');
                const data=doc.data(),enemies=(data.enemies||[]).slice(),i=enemies.findIndex(e=>e.id===targetId);
                if(i<0||!(enemies[i].curHp>0))throw Error('Цель уже не в бою.');
                const e=enemies[i],pv=window.StCombat.previewDamage(e,dmg,dmgType,penetrationPct),newHp=Math.max(0,e.curHp-pv.finalDmg),killed=newHp<=0;
                const patch={curHp:newHp};
                if(killed){patch.diedAtTurn=data.sessionTurnCounter||0;patch.deathSeq=(Number(e.deathSeq)||0)+1;}
                markEnemyHitBy(patch,pv.finalDmg>0,killed);
                let statuses=(e.statusEffects||[]).filter(s=>!pv.finalDmg||!stBreaksOnDamage(s));
                let pulled=null;
                if(!killed){
                    statuses=statuses.filter(s=>s.name!=='Хватка теней').concat([{id:statusId,name:'Хватка теней',desc:`Броня −${armor}; два собственных хода цели`,turns:null,ownTurnsRemaining:2,armorBreak:armor}]);
                    pulled=window.GridCore.pullEnemyTowardCaster(data.grid,targetId,uid);
                }
                patch.statusEffects=statuses;enemies[i]=Object.assign({},e,patch);
                const update={enemies};
                if(pulled?.moved)update.grid=Object.assign({},data.grid,{tokens:Object.assign({},data.grid.tokens,{[window.GridCore.tokenKey('e',targetId)]:pulled.token})});
                const detail=killed?'цель погибла':`броня −${armor} на два собственных хода; ${pulled?`притянута на ${pulled.moved} фт${pulled.adjacent?'':' (препятствие)'}`:'без сетки — перемещение решает мастер'}`;
                update.combatLog=firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:authorName||'Игрок',text:`${(logText||'Хватка теней').replace(/(ПОПАДАНИЕ, )урон \d+(?:\.\d+)?/,`$1урон ${pv.finalDmg}`)} · ${detail}.`,...(window.MareCombatFX?.log(data,window.GridCore.tokenKey('p',uid),window.GridCore.tokenKey('e',targetId),'magic',Number(e.curHp)-newHp)||{})});
                tx.update(ref,update);return{newHp,enemyName:e.name,finalDmg:pv.finalDmg,resist:pv.resist,killed,enemy:enemies[i],shadowDetail:detail};
            });
        },

        // Проклятие ужаса: направленный от заклинателя конус 15×15 фт.
        // Враги и очередь лечения призывов публикуются одной транзакцией;
        // каждый хозяин получает свою команду, не записываем чужие листы.
        applyCurseOfHorror: function(targetId,dmg,dmgType,enhanced,authorName,logText,penetrationPct){
            if(!currentSessionCode||!db||!currentUser)return Promise.reject(Error('Не в сессии.'));
            const ref=db.collection('sessions').doc(currentSessionCode), uid=currentUser.uid, castId='curse-'+Date.now()+Math.random().toString(36).slice(2,8);
            return db.runTransaction(async tx=>{
                const doc=await tx.get(ref);if(!doc.exists)throw Error('Сессия не найдена.');
                const data=doc.data(),enemies=(data.enemies||[]).slice(),primary=enemies.find(e=>e.id===targetId&&e.curHp>0);
                if(!primary)throw Error('Цель уже не в бою.');
                const G=window.GridCore,grid=data.grid,origin=G.tokenOf(grid,'p',uid),aim=G.tokenOf(grid,'e',targetId);
                const cone=origin&&aim?G.coneTokens(grid,origin,aim,15,15):null;
                if(cone&&!cone.some(t=>t.kind==='e'&&t.ref===targetId))throw Error('Первичная цель вне конуса 15 футов.');
                const ids=new Set(cone?cone.filter(t=>t.kind==='e').map(t=>t.ref):[targetId]), bonus=enhanced?70:50;
                const hits=[],allies=new Map(),fxEvents=[];
                for(let i=0;i<enemies.length;i++){
                    const e=enemies[i];if(!ids.has(e.id)||!(e.curHp>0))continue;
                    const pv=window.StCombat.previewDamage(e,dmg,dmgType,penetrationPct),newHp=Math.max(0,e.curHp-pv.finalDmg),killed=newHp<=0;
                    const patch={curHp:newHp};
                    if(killed){patch.diedAtTurn=data.sessionTurnCounter||0;patch.deathSeq=(Number(e.deathSeq)||0)+1;}
                    markEnemyHitBy(patch,pv.finalDmg>0,killed);
                    let statuses=(e.statusEffects||[]).filter(s=>!pv.finalDmg||!stBreaksOnDamage(s));
                    if(!killed)statuses=statuses.filter(s=>s.name!=='Проклятие ужаса').concat([{id:castId+'-'+e.id,name:'Проклятие ужаса',desc:`Броня −${bonus}; четыре собственных хода цели`,turns:null,ownTurnsRemaining:4,armorBreak:bonus}]);
                    patch.statusEffects=statuses;enemies[i]=Object.assign({},e,patch);
                    fxEvents.push({from:G.tokenKey('p',uid),to:G.tokenKey('e',e.id),kind:window.MareCombatFX?.kind(dmgType,'area')||'magic',amount:Number(e.curHp)-newHp});
                    hits.push({id:e.id,newHp,enemyName:e.name,finalDmg:pv.finalDmg,resist:pv.resist,killed,enemy:enemies[i]});
                }
                (cone||[]).filter(t=>t.kind==='s').forEach(t=>{
                    const participant=data.participants?.[t.owner];
                    const s=participant?.summons?.find(x=>x.id===t.ref&&x.curHp>0);
                    if(!s||data.kicked?.[t.owner])return;
                    if(!allies.has(t.owner))allies.set(t.owner,new Set());allies.get(t.owner).add(t.ref);
                });
                const update={enemies};
                for(const [owner,ids] of allies)update['participants.'+owner+'.pendingStatusEffects']=firebase.firestore.FieldValue.arrayUnion({id:castId+'-'+owner,cmd:'curseSummon',summonIds:[...ids],enhanced:!!enhanced});
                const first=hits.find(x=>x.id===targetId),detail=hits.map(r=>`«${r.enemyName}»: ${r.finalDmg} ХП${r.killed?'':`, броня −${bonus} на 4 собств. хода`}`).join('; ');
                const allyCount=[...allies.values()].reduce((n,s)=>n+s.size,0);
                const text=`${(logText||'Проклятие ужаса').replace(/(ПОПАДАНИЕ, )урон \d+(?:\.\d+)?/,`$1урон ${first.finalDmg}`)} · Конус: ${detail}; призывов союзников: ${allyCount}.`+(!cone?' Без сетки: дополнительные цели определяет мастер.':'');
                update.combatLog=firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:authorName||'Игрок',text,...(window.MareCombatFX?.list(data,fxEvents)||{})});
                tx.update(ref,update);return Object.assign({},first,{curseDetail:detail+'; призывов союзников: '+allyCount});
            });
        },

        // Статус-эффекты на врагах (Страх/Успокоение/Ярость/Полиморф и т.п.) — раньше у объекта
        // врага вообще не было такого поля, эти заклинания были чистым текстом без последствий.
        // Тикаются вручную мастером (кнопка "Убрать" на статусе в списке боя) — не завязано на
        // автоматический тик ходов, чтобы не требовать точной синхронизации между игроком и мастером.
        applyStatusToEnemy: function (enemyId, statusName, statusDesc, turns, authorName, extra) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            let __txRes; // транзакция: два игрока бьют одного врага одновременно — ни один удар не теряется
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const data = doc.data();
                const enemies = Array.isArray(data.enemies) ? data.enemies.slice() : [];
                const idx = enemies.findIndex(e => e.id === enemyId);
                if (idx === -1) throw new Error('Противник не найден (возможно, уже убран).');
                let statuses = Array.isArray(enemies[idx].statusEffects) ? enemies[idx].statusEffects.slice() : [];
                // blockedBy: статус не ложится, пока на цели есть другой (заморозка после оттаивания); immunity: вместе со статусом вешается защита от повтора
                const blockedBy = extra && extra.blockedBy, immunity = extra && extra.immunity;
                if (extra) { extra = Object.assign({}, extra); delete extra.blockedBy; delete extra.immunity; }
                if (blockedBy && statuses.some(x => x && x.name === blockedBy)) { __txRes = ({ enemyName: enemies[idx].name, blocked: true }); return; }
                if (immunity && immunity.name) statuses = statuses.filter(x => x.name !== immunity.name).concat([{ id: 'st' + Date.now() + 'i' + Math.random().toString(36).slice(2, 6), name: immunity.name, desc: immunity.desc || '', turns: immunity.turns || null }]);
                if (extra && (typeof extra.dmgPct === 'number' || extra.unique || extra.res)) statuses = statuses.filter(x => x.name !== statusName); // не складывается само с собой (Хрупкость: повторный каст только обновляет срок)
                statuses.push(Object.assign({ id: 'st' + Date.now() + Math.random().toString(36).slice(2, 8), name: statusName, desc: statusDesc, turns: turns || null }, (window.StCombat && window.StCombat.statusRule) ? window.StCombat.statusRule(statusName) : {}, extra || {}));
                enemies[idx] = Object.assign({}, enemies[idx], { statusEffects: statuses });
                const logText = `✨ ${authorName || 'Игрок'} накладывает на «${enemies[idx].name}»: ${statusName}${turns ? ` (${turns} х.)` : ''} — ${statusDesc}`;
                tx.update(ref, {
                    enemies: enemies,
                    combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: logText, ...(window.MareCombatFX?.log(data,window.GridCore.tokenKey('p',currentUser?.uid),window.GridCore.tokenKey('e',enemyId),'control')||{}) })
                }); __txRes = ({ enemyName: enemies[idx].name });
            })).then(() => __txRes);
        },

        // Снимает со статусов врага одноразовый флаг (напр. 'advantage' после атаки с преимуществом): статус целиком убирается, если у него нет других эффектов.
        clearEnemyStatusFlag: function (enemyId, flag, observedIds) {
            if (!currentSessionCode || !db) return Promise.resolve();
            const ref = db.collection('sessions').doc(currentSessionCode);
            let __txRes; // транзакция: два игрока бьют одного врага одновременно — ни один удар не теряется
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) return;
                const data = doc.data();
                const enemies = Array.isArray(data.enemies) ? data.enemies.slice() : [];
                const idx = enemies.findIndex(e => e.id === enemyId);
                if (idx === -1) return;
                const before = Array.isArray(enemies[idx].statusEffects) ? enemies[idx].statusEffects : [];
                const after = before.filter(st => !(st && (!observedIds || observedIds.includes(st.id)) && ((window.StCombat ? Object.assign(window.StCombat.statusRule(st.name), st) : st)[flag])));
                if (after.length === before.length) return;
                enemies[idx] = Object.assign({}, enemies[idx], { statusEffects: after });
                tx.update(ref, { enemies: enemies }); __txRes = (undefined);
            })).then(() => __txRes);
        },

        // Изгнание в Обливион («Изгнание/Высылка даэдра»): враг исчезает из боя целиком, без трупа и души.
        banishEnemy: function (enemyId, authorName, logText) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            let __txRes; // транзакция: два игрока бьют одного врага одновременно — ни один удар не теряется
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const data = doc.data();
                const enemies = Array.isArray(data.enemies) ? data.enemies.slice() : [];
                const idx = enemies.findIndex(e => e.id === enemyId);
                if (idx === -1) throw new Error('Противник не найден (возможно, уже убран).');
                const name = enemies[idx].name;
                enemies.splice(idx, 1);
                tx.update(ref, {
                    enemies: enemies,
                    combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: logText || `🌀 ${authorName || 'Игрок'} изгоняет «${name}» в Обливион.` })
                }); __txRes = ({ enemyName: name });
            })).then(() => __txRes);
        },

        // Статус на всех живых врагов, подходящих под предикат (Круг защиты: нежить до N уровня). predicate(enemy) → bool.
        applyStatusToEnemiesWhere: function (predicate, statusName, statusDesc, turns, authorName, extra) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            let __txRes; // транзакция: два игрока бьют одного врага одновременно — ни один удар не теряется
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const data = doc.data();
                const names = [],fxEvents=[];
                const enemies = (Array.isArray(data.enemies) ? data.enemies : []).map(e => {
                    if ((e.curHp || 0) <= 0 || !predicate(e)) return e;
                    names.push(e.name);fxEvents.push({from:window.GridCore.tokenKey('p',currentUser?.uid),to:window.GridCore.tokenKey('e',e.id),kind:'control'});
                    const statuses = (Array.isArray(e.statusEffects) ? e.statusEffects : []).filter(x => x.name !== statusName);
                    statuses.push(Object.assign({ id: 'st' + Date.now() + Math.random().toString(36).slice(2, 8), name: statusName, desc: statusDesc, turns: turns || null }, (window.StCombat && window.StCombat.statusRule) ? window.StCombat.statusRule(statusName) : {}, extra || {}));
                    return Object.assign({}, e, { statusEffects: statuses });
                });
                if (!names.length) { __txRes = { count: 0, names: [] }; return; }
                tx.update(ref, {
                    enemies: enemies,
                    combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: `✨ ${authorName || 'Игрок'}: «${statusName}» накладывается на: ${names.join(', ')}${turns ? ` (${turns} х.)` : ''} — ${statusDesc}`,...(window.MareCombatFX?.list(data,fxEvents)||{}) })
                }); __txRes = ({ count: names.length, names });
            })).then(() => __txRes);
        },

        // Статус сразу на нескольких врагов: nameRegexSource — регулярное выражение по имени (напр. нежить); только живые.
        applyStatusToEnemies: function (nameRegexSource, statusName, statusDesc, turns, authorName, extra) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            const re = new RegExp(nameRegexSource, 'i');
            let __txRes; // транзакция: два игрока бьют одного врага одновременно — ни один удар не теряется
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const data = doc.data();
                const names = [],fxEvents=[];
                const enemies = (Array.isArray(data.enemies) ? data.enemies : []).map(e => {
                    if (!re.test(e.name || '') || (e.curHp || 0) <= 0) return e;
                    names.push(e.name);fxEvents.push({from:window.GridCore.tokenKey('p',currentUser?.uid),to:window.GridCore.tokenKey('e',e.id),kind:'control'});
                    const statuses = (Array.isArray(e.statusEffects) ? e.statusEffects : []).filter(x => x.name !== statusName);
                    statuses.push(Object.assign({ id: 'st' + Date.now() + Math.random().toString(36).slice(2, 8), name: statusName, desc: statusDesc, turns: turns || null }, (window.StCombat && window.StCombat.statusRule) ? window.StCombat.statusRule(statusName) : {}, extra || {}));
                    return Object.assign({}, e, { statusEffects: statuses });
                });
                if (!names.length) { __txRes = { count: 0, names: [] }; return; }
                tx.update(ref, {
                    enemies: enemies,
                    combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: `✨ ${authorName || 'Игрок'}: «${statusName}» накладывается на: ${names.join(', ')} (${statusDesc}${turns ? ', ' + turns + ' х.' : ''})`,...(window.MareCombatFX?.list(data,fxEvents)||{}) })
                }); __txRes = ({ count: names.length, names });
            })).then(() => __txRes);
        },

        // Прямое изменение ХП/маны врага (лечение/урон от зелий и ядов, ручные правки). dHp/dMp — со знаком.
        // Drain and credit the caster in one transaction. The attack's
        // receipt survives an uncertain response or a closed character sheet.
        absorbEnemyMana: async function(enemyId,amount,receipt,authorName){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc)throw Error('Дождись синхронизации листа.');
            if(!Number.isSafeInteger(amount)||amount<=0||amount>100000||!/^absorb-[a-zA-Z0-9-]{12,100}$/.test(receipt))throw Error('Некорректное поглощение маны.');
            // The cast already spent mana in the legacy sheet; persist that
            // cost before reading the authoritative balance and applying gain.
            if(window._dirty)window.stForceSave();
            window.CloudSync.flushSave();
            if(saveInFlight)await sheetWrite;
            if(currentSessionCode!==code||currentUser?.uid!==uid||sheetIsStale||awaitingOwnDoc||saveInFlight||pendingSave||window._dirty)throw Error('Дождись сохранения стоимости каста.');
            const ref=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid),prefix='participants.'+uid+'.';
            return db.runTransaction(async tx=>{
                const party=(await tx.get(ref)).data(),sheet=(await tx.get(character)).data();
                if(!party||party.status!=='active'||!party.participants?.[uid]||party.kicked?.[uid]||!sheet||!Array.isArray(sheet.vitals)||sheet.vitals.length!==4)throw Error('Лист или сессия недоступны.');
                const receipts=Array.isArray(sheet.enemyManaReceipts)?sheet.enemyManaReceipts:[];
                const old=receipts.find(x=>x.id===receipt);
                if(old){if(old.enemyId!==enemyId)throw Error('Квитанция относится к другой цели.');return old;}
                const enemies=(party.enemies||[]).slice(),i=enemies.findIndex(e=>e.id===enemyId);
                if(i<0||Number(enemies[i].curHp)<=0)throw Error('Цель больше недоступна.');
                const enemy=enemies[i],before=Math.max(0,Number(enemy.curMp)||0),drained=Math.min(amount,before),vitals=sheet.vitals.slice(),own=Number(vitals[1])||0,max=Number(vitals[3])||0,gained=Math.max(0,Math.min(drained,max-own));
                enemies[i]={...enemy,curMp:before-drained};vitals[1]=String(own+gained);
                const result={id:receipt,enemyId,enemyName:enemy.name||'противник',drained,gained};
                const write={vitals,enemyManaReceipts:[...receipts.slice(-99),result],saveBy:'effect:'+TAB_ID,saveSeq:(Number(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)};
                write.saveHash=sheetHash({...sheet,...write});tx.update(character,write);
                tx.update(ref,{enemies,[prefix+'curMp']:own+gained,combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:authorName||'Игрок',text:'🌀 '+(authorName||'Игрок')+' поглощает '+drained+' маны у «'+result.enemyName+'»; получено '+gained+'.'})});
                return result;
            });
        },

        modifyEnemyVitals: function (enemyId, dHp, dMp, authorName, logText) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            let __txRes; // транзакция: два игрока бьют одного врага одновременно — ни один удар не теряется
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const data = doc.data();
                const enemies = Array.isArray(data.enemies) ? data.enemies.slice() : [];
                const idx = enemies.findIndex(e => e.id === enemyId);
                if (idx === -1) throw new Error('Противник не найден (возможно, уже убран).');
                const en = enemies[idx];
                const wasAlive = (en.curHp || 0) > 0;
                const newHp = Math.max(0, Math.min(en.maxHp || en.curHp || 0, (en.curHp || 0) + (dHp || 0)));
                const newMp = Math.max(0, Math.min(en.maxMp || en.curMp || 0, (en.curMp || 0) + (dMp || 0)));
                const patch = { curHp: newHp, curMp: newMp };
                if (wasAlive && newHp <= 0) { patch.diedAtTurn = data.sessionTurnCounter || 0; patch.deathSeq = (Number(enemies[idx].deathSeq) || 0) + 1; }
                markEnemyHitBy(patch, newHp < (en.curHp || 0), wasAlive && newHp <= 0);
                if (newHp < (en.curHp || 0) && Array.isArray(en.statusEffects) && en.statusEffects.some(stBreaksOnDamage)) patch.statusEffects = en.statusEffects.filter(st => !stBreaksOnDamage(st));
                enemies[idx] = Object.assign({}, en, patch);
                const update = { enemies: enemies };
                if (logText) update.combatLog = firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: logText });
                tx.update(ref, update); __txRes = ({ enemyName: en.name, newHp, newMp, appliedHp: newHp - (en.curHp || 0), appliedMp: newMp - (en.curMp || 0) });
            })).then(() => __txRes);
        },

        // Яд (или любое варево) на враге: мгновенные эффекты применяются сразу, длящиеся — статус-эффектами на враге
        // (регенерация/затяжной урон тикают у мастера по кнопке «следующий ход», резисты/уязвимости учитываются при уроне).
        // effects: [{ name, magnitude, duration, unit, kind? }]. Возвращает { enemyName, notes }.
        applyAlchemyToEnemy: function (enemyId, effects, sourceName, authorName) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            let __txRes; // транзакция: два игрока бьют одного врага одновременно — ни один удар не теряется
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const data = doc.data();
                const enemies = Array.isArray(data.enemies) ? data.enemies.slice() : [];
                const idx = enemies.findIndex(e => e.id === enemyId);
                if (idx === -1) throw new Error('Противник не найден (возможно, уже убран).');
                const en = Object.assign({}, enemies[idx]);
                const wasAlive = (en.curHp || 0) > 0;
                const baseFx = window.alchemyBaseEffects || {};
                const poisonResist = (en.resist && en.resist.poison) || 0;
                const statuses = Array.isArray(en.statusEffects) ? en.statusEffects.slice() : [];
                const notes = [];
                const pendingHpDmg = [];
                (effects || []).forEach(e => {
                    if (!e || !e.name) return;
                    const info = baseFx[e.name] || {};
                    const kind = e.kind || info.kind || null;
                    const mag = (typeof e.magnitude === 'number') ? e.magnitude : null;
                    const dur = e.duration || info.dur || 1;
                    const text = (typeof window.describeAlchemyEffect === 'function')
                        ? window.describeAlchemyEffect({ name: e.name, magnitude: mag, duration: dur, unit: e.unit !== undefined ? e.unit : (info.unit || '') }) : e.name;
                    const add = function (extra) {
                        // Тот же эффект повторно — обновляем, а не складываем (как на игроке).
                        const i = statuses.findIndex(s => s.alchemyName === e.name);
                        const st = Object.assign({ id: 'al' + Date.now() + Math.random().toString(36).slice(2, 7), name: e.name, desc: text, turns: dur, alchemyName: e.name, source: sourceName || null }, extra || {});
                        if (i !== -1) statuses[i] = Object.assign({}, st, { id: statuses[i].id }); else statuses.push(st);
                        notes.push(text);
                    };
                    switch (kind) {
                        case 'dmg_hp': pendingHpDmg.push(mag || 0); break; // после статусов: уязвимость/сопротивление ядам из этого же яда тоже считаются
                        case 'dmg_mp': en.curMp = Math.max(0, (en.curMp || 0) - (mag || 0)); notes.push(`−${mag || 0} маны`); break;
                        case 'heal_hp': en.curHp = Math.min(en.maxHp || en.curHp || 0, (en.curHp || 0) + (mag || 0)); notes.push(`+${mag || 0} хп`); break;
                        case 'heal_mp': en.curMp = Math.min(en.maxMp || en.curMp || 0, (en.curMp || 0) + (mag || 0)); notes.push(`+${mag || 0} маны`); break;
                        case 'dot_hp': add({ dotHp: mag || 0 }); break;
                        case 'dot_mp': add({ dotMp: mag || 0 }); break;
                        case 'regen_hp': add({ regenHp: mag || 0 }); break;
                        case 'regen_mp': add({ regenMp: mag || 0 }); break;
                        case 'dmg_dealt_down': add({ dmgFlat: -(mag || 0) }); break;
                        case 'dmg_pct': add({ dmgPct: mag || 0 }); break;
                        case 'dmg_taken_up': add({ res: { physical: -(mag || 0) } }); break;
                        case 'res_phys': add({ res: { physical: mag || 0 } }); break;
                        case 'res_magic': add({ res: { magic: mag || 0 } }); break;
                        case 'res_fire': add({ res: { fire: mag || 0 } }); break;
                        case 'res_frost': add({ res: { frost: mag || 0 } }); break;
                        case 'res_shock': add({ res: { shock: mag || 0 } }); break;
                        case 'res_poison': add({ res: { poison: mag || 0 } }); break;
                        case 'vuln_fire': add({ res: { fire: -(mag || 0) } }); break;
                        case 'vuln_frost': add({ res: { frost: -(mag || 0) } }); break;
                        case 'vuln_shock': add({ res: { shock: -(mag || 0) } }); break;
                        case 'vuln_poison': add({ res: { poison: -(mag || 0) } }); break;
                        case 'vuln_magic': add({ res: { magic: -(mag || 0) } }); break;
                        case 'slow': add({ speedMod: -(mag || 0) }); break;
                        case 'speed': add({ speedMod: mag || 0 }); break;
                        case 'cure_poison': {
                            const before = statuses.length;
                            for (let k = statuses.length - 1; k >= 0; k--) if (statuses[k].dotHp || statuses[k].dotMp) statuses.splice(k, 1);
                            notes.push(before !== statuses.length ? 'яды выведены' : 'ядов не было'); break;
                        }
                        default:
                            // Паралич, страх, бешенство, немота, обезоруживание, голод, болезнь, невидимость, усиления навыков и т.п. —
                            // статус-метка на враге; суть описана в тексте, остальное разыгрывает мастер.
                            add({});
                    }
                });
                if (pendingHpDmg.length) {
                    const stRes = statuses.reduce((t, st) => t + ((st && st.res && st.res.poison) || 0), 0);
                    const totRes = Math.min(100, poisonResist + stRes);
                    let dealt = 0;
                    pendingHpDmg.forEach(m => {
                        const d = Math.max(0, Math.round(m * (1 - totRes / 100)));
                        en.curHp = Math.max(0, (en.curHp || 0) - d); dealt += d;
                        notes.push(`−${d} хп${totRes ? ` (сопротивление яду ${totRes}%)` : ''}`);
                    });
                    if (dealt > 0) for (let k = statuses.length - 1; k >= 0; k--) if (stBreaksOnDamage(statuses[k])) statuses.splice(k, 1);
                }
                if (wasAlive && (en.curHp || 0) <= 0) { en.diedAtTurn = data.sessionTurnCounter || 0; en.deathSeq = (Number(en.deathSeq) || 0) + 1; }
                markEnemyHitBy(en, true, wasAlive && (en.curHp || 0) <= 0); // яд тикает и дальше у мастера — убийцей считается отравитель
                en.statusEffects = statuses;
                enemies[idx] = en;
                const logText = `☠ ${authorName || 'Игрок'} отравляет «${en.name}» («${sourceName || 'яд'}»): ${notes.join('; ') || '—'}`;
                tx.update(ref, {
                    enemies: enemies,
                    combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: logText })
                }); __txRes = ({ enemyName: en.name, notes });
            })).then(() => __txRes);
        },

        // И ход, и круг продвигают общий счётчик эффектов.
        advanceSessionTurn: function (kind, authorName) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            return window.advanceCombatStep(db, currentSessionCode, lastSessionData, kind, authorName || 'Игрок', false, currentUser?.uid);
        },
        // Поместье: запись по точечным путям в документ сессии (estates.<id>.tokens.<uid> и т. п.), без перезаписи чужих полей.
        estateWrite: function (patch) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            return db.collection('sessions').doc(currentSessionCode).update(patch);
        },
        // Транзакция над документом сессии для поместья: fn(данные сессии) возвращает patch с точечными путями или бросает Error.
        estateTx: function (fn, cost = 0, withItems = false) {
            if (cost < 0) return Promise.reject(new Error('Некорректная цена.'));
            if (cost !== 0 || withItems) return sessionPayment(cost, fn, withItems);
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            return db.runTransaction(tx => tx.get(ref).then(doc => { const patch = fn(doc.data() || {}); if (patch && Object.keys(patch).length) tx.update(ref, patch); }));
        },
        // Длительная зона (плащ/аура/круг/стена/камень) от игрока — в очередь мастера
        addPendingZone: function (zone, authorName) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            return db.collection('sessions').doc(currentSessionCode).update({
                pendingZones: firebase.firestore.FieldValue.arrayUnion(zone),
                combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: (zone.icon || '✴') + ' ' + (authorName || 'Игрок') + ': «' + zone.spell + '»' + (zone.place === 'gm' ? ' — мастер ставит её на сетку.' : ' действует вокруг заклинателя.') })
            });
        },
        // Руна от игрока — в очередь мастера (он ставит её на боевую сетку)
        addPendingRune: function (rune, authorName) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            return db.collection('sessions').doc(currentSessionCode).update({
                pendingRunes: firebase.firestore.FieldValue.arrayUnion(rune),
                combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: '✴ ' + (authorName || 'Игрок') + ' накладывает «' + rune.spell + '» — мастер ставит её на сетку.' })
            });
        },
        // Заклинание «Управление погодой»: игрок меняет общую погоду сессии (видят все, запись в журнал).
        setSessionWeather: function (key, authorName) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const allowed = ['clear', 'cloudy', 'rain', 'storm', 'snow', 'blizzard', 'fog'];
            if (allowed.indexOf(key) === -1) return Promise.reject(new Error('Неизвестная погода.'));
            const who = authorName || 'Игрок';
            return db.collection('sessions').doc(currentSessionCode).update({
                currentWeather: key,
                combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: who, text: '🌦 ' + who + ' меняет погоду заклинанием «Управление погодой».' })
            });
        },
        bumpSessionTurnCounter: function () {
            if (!currentSessionCode || !db) return Promise.resolve();
            const now = Date.now();
            if (now - lastTurnBumpAt < 2000) return Promise.resolve();
            lastTurnBumpAt = now;
            return db.collection('sessions').doc(currentSessionCode).update({
                sessionTurnCounter: firebase.firestore.FieldValue.increment(1)
            }).catch(e => console.error('Ошибка счётчика ходов сессии:', e));
        },

        // Задача C: игровой день, синхронизированный в сессию (календарь живёт только у игрока,
        // но мастеру нужно знать, сколько игровых дней прошло с последнего обновления
        // ассортимента торговца — "раз в неделю" не бывает без общего счётчика дней).
        // «Следующий день» жмёт каждый игрок, а день у партии один: считаем, сколько дней прошёл каждый
        // (gameDayByUid), и двигаем общий счётчик, только когда кто-то ушёл дальше всех (gameDayPlayerMax).
        // Отметка игрока ставится при входе в сессию (текущий максимум). Кнопка мастера по-прежнему прибавляет день напрямую.
        bumpGameDayCounter: function () {
            if (!currentSessionCode || !db || !currentUser) return Promise.resolve();
            const ref = db.collection('sessions').doc(currentSessionCode);
            const uid = currentUser.uid;
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) return;
                const d = doc.data() || {};
                if(d.worldMode==='individual')return; // GM owns the shared clock in this mode.
                const byUid = Object.assign({}, d.gameDayByUid || {});
                const max = parseInt(d.gameDayPlayerMax) || 0;
                // нет отметки (вошёл до этой версии) — считаем, что он на том же дне, что и лидер, и делает тот же переход
                const mine = (byUid[uid] != null ? parseInt(byUid[uid]) || 0 : Math.max(0, max - 1)) + 1;
                byUid[uid] = mine;
                const upd = { gameDayByUid: byUid };
                if (mine > max) Object.assign(upd, GameClock.advance(d, GameClock.DAY));
                tx.update(ref, upd);
            })).catch(e => console.error('Ошибка счётчика игровых дней:', e));
        },

        // Обыскивает труп самим игроком (раньше это умел делать только мастер) — забирает
        // добычу себе и помечает труп обысканным в сессии, чтобы никто не забрал её дважды.
        // Каннибализм (Намира): помечает труп съеденным (транзакция — один труп едят один раз).
        eatCorpseForSelf: async function(enemyId,command){
            const code=currentSessionCode,uid=currentUser?.uid;
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||waitingForClock||navigator.onLine===false)throw Error('Дождись подтверждённого соединения.');
            if(window._dirty)window.stForceSave();window.CloudSync.flushSave();if(saveInFlight)await sheetWrite;
            if(currentSessionCode!==code||currentUser?.uid!==uid||sheetIsStale||awaitingOwnDoc||saveInFlight||pendingSave||window._dirty)throw Error('Дождись сохранения листа.');
            const ref=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid),stamp=syncedStamp;
            return db.runTransaction(async tx=>{const party=(await tx.get(ref)).data(),sheet=(await tx.get(character)).data();
                if(!party||party.status!=='active'||!Object.hasOwn(party.participants||{},uid)||Object.hasOwn(party.kicked||{},uid)||!sheet||currentSessionCode!==code||currentUser?.uid!==uid||saveStampOf(sheet)!==stamp)throw Error('Лист или сессия изменились.');
                const e=(party.enemies||[]).find(x=>x.id===enemyId);if(!e||e.curHp==null||!Number.isFinite(Number(e.curHp))||Number(e.curHp)>0||e.eaten||e.raised)throw Error('Труп недоступен или уже съеден.');
                const ctl=party.sceneControl||{},mapped=ctl.enabled&&ctl.mode!=='city'&&window.MareSceneSession?.validGrid(party.grid);
                if(command&&(!mapped||command.sessionKey!==code||command.id!==ctl.id||command.rev!==ctl.rev))throw Error('Сцена изменилась.');
                if((mapped||party.worldMode==='individual')&&(!mapped||!window.MareSceneSession.corpseReach(party,uid,enemyId)))throw Error('Подойди к трупу на 5 фт. в прямой видимости.');
                if(sheet.crimeState?.inJail)throw Error('Герой находится в тюрьме.');
                const meal=window.planCorpseMeal(sheet,GameClock.heroData(party,uid),e),write={...meal.patch,saveBy:'effect:'+TAB_ID,saveSeq:(Number(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)};write.saveHash=sheetHash({...sheet,...write});
                const update={enemies:party.enemies.map(x=>x.id===enemyId?{...x,eaten:true,eatenBy:uid}:x),combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:sheet.name||'Игрок',text:'🍖 '+(sheet.name||'Игрок')+' пожирает труп «'+(e.name||'существо')+'»: '+meal.messages.join('; ')+'.'})};
                for(const [i,name] of ['curHp','curMp','maxHp','maxMp'].entries())update['participants.'+uid+'.'+name]=Number(meal.patch.vitals[i]);
                tx.update(character,stripUndefinedForCloud(write));tx.update(ref,update);return {messages:meal.messages,wolfHeal:meal.wolfHeal};
            });
        },

        // Ловушку обезвредил сам игрок (бросок на его листе) — отмечаем в сессии, чтобы мастер видел.
        // Обезвредить не вышло — ловушка сработала на игроке: состояние как после «Сработала» у мастера (failState считает мастер).
        requestMapTrapDisarm: async function(c){const code=currentSessionCode,uid=currentUser?.uid;if(!code||!uid||!db||!cloudDataReady||waitingForClock||navigator.onLine===false||c?.sessionKey!==code||!/^trapreq-[a-zA-Z0-9-]{12,100}$/.test(c.requestId||''))throw Error('Нет подтверждённой сцены.');const ref=db.collection('sessions').doc(code);return db.runTransaction(async tx=>{const d=(await tx.get(ref)).data(),ctl=d?.sceneControl;if(!d||ctl.id!==c.id||ctl.rev!==c.rev||!window.MareSceneSession.mapTrapReach(d,uid,c.trapId))throw Error('Подойди к обнаруженной ловушке на 5 фт. в свой ход.');const old=d.trapRequests?.[uid];if(old?.id===c.requestId)return old;if(old?.status==='approved'||old?.status==='pending'&&old.sceneId===ctl.id&&old.rev===ctl.rev)throw Error('У тебя уже есть ожидающая попытка.');const tr=d.placedTraps.find(t=>t.id===c.trapId),loc=tr.sceneMap,r={id:c.requestId,trapId:c.trapId,sceneId:ctl.id,rev:ctl.rev,x:loc.x,y:loc.y,status:'pending'};tx.update(ref,{['trapRequests.'+uid]:r});return r;});},
        cancelMapTrapAttempt: async function(trapId,requestId){const code=currentSessionCode,uid=currentUser?.uid;if(!code||!uid||!db||!requestId)return false;const ref=db.collection('sessions').doc(code);return db.runTransaction(async tx=>{const d=(await tx.get(ref)).data(),r=d?.trapRequests?.[uid];if(!r||r.id!==requestId||r.status!=='approved')return false;tx.update(ref,{placedTraps:(d.placedTraps||[]).map(t=>t.id===trapId&&t.sceneMap?.pending?.id===requestId?{...t,sceneMap:{...t.sceneMap,pending:null}}:t),['trapRequests.'+uid]:{...r,status:'rejected',reason:'Ход или положение героя изменились.'}});return true;});},
        setTrapTriggered: function (trapId, failState, mapRequestId) {
            if (!currentSessionCode || !db || !currentUser || !failState) return Promise.resolve();
            const ref = db.collection('sessions').doc(currentSessionCode);
            const uid = currentUser.uid;
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                const d=doc.data()||{},tr=(d.placedTraps||[]).find(t=>t.id===trapId);if(mapRequestId&&(tr?.sceneMap?.pending?.id!==mapRequestId||tr.sceneMap.pending.uid!==uid||d.trapRequests?.[uid]?.id!==mapRequestId||d.trapRequests[uid].status!=='approved'))throw Error('Попытка ловушки изменилась.');
                const list=(d.placedTraps||[]).map(t=>t&&t.id===trapId&&(mapRequestId||t.state==='ready')?{...t,state:failState.state||'off',left:failState.left||0,victims:failState.state==='active'?[uid]:[],...(mapRequestId?{sceneMap:{...t.sceneMap,pending:null}}:{})}:t);const patch={placedTraps:list};if(mapRequestId)patch['trapRequests.'+uid]={...d.trapRequests[uid],status:'resolved',result:'failure'};tx.update(ref,patch);
            }));
        },
        setTrapDisarmed: function (trapId,mapRequestId) {
            if (!currentSessionCode || !db || !currentUser) return Promise.resolve();
            const ref=db.collection('sessions').doc(currentSessionCode),uid=currentUser.uid;
            return db.runTransaction(tx=>tx.get(ref).then(doc=>{const d=doc.data()||{},tr=(d.placedTraps||[]).find(t=>t.id===trapId);if(mapRequestId&&(tr?.sceneMap?.pending?.id!==mapRequestId||tr.sceneMap.pending.uid!==uid||d.trapRequests?.[uid]?.id!==mapRequestId||d.trapRequests[uid].status!=='approved'))throw Error('Попытка ловушки изменилась.');const list=(d.placedTraps||[]).map(t=>t&&t.id===trapId?{...t,state:'disarmed',victims:[],...(mapRequestId?{sceneMap:{...t.sceneMap,pending:null}}:{})}:t),patch={placedTraps:list};if(mapRequestId)patch['trapRequests.'+uid]={...d.trapRequests[uid],status:'resolved',result:'success'};tx.update(ref,patch); }));
        },
        // Подтверждение после фиксации листа, а не после изменения DOM.
        // Закрытие страницы между изменением игрока и сохранением не должно
        // удалять команду, квитанция которой ещё не дошла до сервера.
        ackGmCmds: function (cmds) {
            if (!currentUser || !db || !Array.isArray(cmds) || !cmds.length) return Promise.resolve();
            const ref=db.collection('characters').doc(currentUser.uid);
            return db.runTransaction(async tx=>{
                const doc=await tx.get(ref);if(!doc.exists)return;
                const d=doc.data(),confirmed=new Set(Array.isArray(d.gmCmdsApplied)?d.gmCmdsApplied:[]);
                const removable=(d.gmCmds||[]).filter(c=>!c?.id||confirmed.has(c.id));
                if(removable.length)tx.update(ref,{gmCmds:firebase.firestore.FieldValue.arrayRemove(...removable)});
            });
        },

        actMapDoor: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid,id=String(command?.containerId||'');
            if(!code||!uid||!db||!cloudDataReady||waitingForClock||navigator.onLine===false||command.sessionKey!==code||typeof command.open!=='boolean')throw Error('Нет подтверждённой сцены.');
            const ref=db.collection('sessions').doc(code);return db.runTransaction(async tx=>{
                const party=(await tx.get(ref)).data(),M=window.MareMapContainers,d=party&&M.door(party,id),ctl=party?.sceneControl;
                if(currentSessionCode!==code||currentUser?.uid!==uid||!d||ctl.id!==command.id||ctl.rev!==command.rev||!window.MareSceneSession.isMember(party,uid))throw Error('Дверь или сцена изменилась.');
                M.assertApproach(party,uid,id);
                if(M.lock(party,id)?.locked)throw Error('Дверь заперта.');
                if(d.opened===command.open)return {opened:d.opened};
                if((party.enemies||[]).some(e=>Number(e.curHp)>0)&&ctl.activeUid!==uid)throw Error('Открывать дверь можно в свой ход.');
                tx.update(ref,M.doorChange(party,id,command.open));return {opened:command.open};
            });
        },

        // The spell charge, shared unlock, turn mark and receipt are one
        // transaction. Failed rank still pays; a missing target never pays.
        castMapKnock: async function(command){
            const code=currentSessionCode,uid=currentUser?.uid,id=String(command?.containerId||''),attempt=String(command?.attemptId||'');
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||waitingForClock||navigator.onLine===false||command.sessionKey!==code||!/^knock-[a-zA-Z0-9-]{12,100}$/.test(attempt))throw Error('Нет подтверждённой сцены.');
            if(window._dirty)window.stForceSave();window.CloudSync.flushSave();if(saveInFlight)await sheetWrite;
            if(currentSessionCode!==code||currentUser?.uid!==uid||sheetIsStale||awaitingOwnDoc||pendingSave||window._dirty||saveInFlight)throw Error('Дождись сохранения листа.');
            const ref=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid),stamp=syncedStamp;
            return db.runTransaction(async tx=>{
                const party=(await tx.get(ref)).data(),sheet=(await tx.get(character)).data(),dg=party?.currentDungeon;
                if(!party||party.status!=='active'||!party.participants?.[uid]||party.kicked?.[uid]||!sheet||currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия или лист изменились.');
                const receipts=dg?.lockAttempts||[],old=receipts.find(r=>r.id===attempt);
                if(old){if(old.uid!==uid||old.containerId!==id||old.dungeonKey!==command.dungeonKey||old.method!=='knock')throw Error('Другая попытка.');return old;}
                const M=window.MareMapContainers,ctl=party.sceneControl||{},l=M.lock(party,id);
                if(!M.mapActive(party)||ctl.id!==command.id||ctl.rev!==command.rev||M.identity(dg)!==command.dungeonKey||!l?.locked||l.tier!==command.tier)throw Error('Замок или сцена изменились.');
                M.assertApproach(party,uid,id);
                if(saveStampOf(sheet)!==stamp)throw Error('Лист обновился. Выбери действие снова.');
                const quote=window.MareMapLockUi.knockQuote(),block=castBlockReason()||combatActionReason('cast');
                if(block)throw Error(block);
                if(!quote||quote.spellId!==command.spellId||quote.cost!==command.cost||quote.rank!==command.rank||quote.freeReason!==command.freeReason||!sheet.customSpells?.some(s=>s.id===quote.spellId&&s.name===quote.name&&s.school==='alter'&&!s.isCustom))throw Error('Заклинание или стоимость изменились.');
                const combat=(party.enemies||[]).some(e=>Number(e.curHp)>0),turn=(Number(party.sessionRoundCounter)||0)+':'+(Number(party.sessionTurnCounter)||0);
                if(combat&&(command.turnKey!==turn||sheet.combatMarks?.attack===turn||sheet.combatMarks?.swap===turn))throw Error('Ход изменился или действие уже потрачено.');
                const effects=(sheet.activeTimedEffects||[]).slice(),live=e=>e&&(e.turnsRemaining>0||e.turnsRemaining===Infinity);
                if(effects.some(e=>live(e)&&(e.statusFlag==='mute'||e.effectName==='Немота'||combat&&(['paralysis','fear'].includes(e.statusFlag)||['Паралич','Страх','Успокоение'].includes(e.effectName)))))throw Error('Активный эффект не позволяет колдовать.');
                const vitals=Array.isArray(sheet.vitals)?sheet.vitals.slice():null,current=Number(vitals?.[1]);if(!vitals||!Number.isFinite(current)||current<quote.cost)throw Error('Не хватает маны.');
                const nextSpell=effects.findIndex(e=>live(e)&&e.cuEff&&e.cuNextSpell&&!e.cuSpent),write={};
                if(quote.freeReason==='mage'){if(sheet.sign!=='mage'||sheet.mageSignFreeUsed||quote.rank!==1||quote.cost!==0)throw Error('Бесплатный каст уже недоступен.');write.mageSignFreeUsed=true;}
                if(nextSpell>=0){effects.splice(nextSpell,1);write.activeTimedEffects=effects;}
                vitals[1]=String(current-quote.cost);write.vitals=vitals;
                if(combat)write.combatMarks={...(sheet.combatMarks||{}),attack:turn};
                Object.assign(write,{saveBy:'effect:'+TAB_ID,saveSeq:(Number(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)});write.saveHash=sheetHash({...sheet,...write});
                const success=quote.rank>=l.tier+1,result={id:attempt,uid,containerId:id,dungeonKey:command.dungeonKey,tier:l.tier,method:'knock',spell:quote.name,cost:quote.cost,success};
                const patch={'currentDungeon.lockAttempts':receipts.concat(result).slice(-200),['participants.'+uid+'.curMp']:current-quote.cost,
                    combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:sheet.name||'Игрок',text:(sheet.name||'Игрок')+' · '+quote.name+' на «'+M.lockLabel(party,id)+'» · −'+quote.cost+' маны'+(success?' · открыт':' · недостаточный ранг')})};
                if(success)Object.assign(patch,M.unlockPatch(party,id));
                tx.update(character,stripUndefinedForCloud(write));tx.update(ref,patch);return result;
            });
        },

        // Map locks are a real shared state, not an extra source of loot.
        // The d20 is rolled once in the sheet, before Firestore retries.
        attemptMapLock: async function(command,check){
            const code=currentSessionCode,uid=currentUser?.uid,id=String(command?.containerId||''),attempt=String(command?.attemptId||'');
            if(!code||!uid||command.sessionKey!==code||!/^[a-zA-Z0-9-]{12,100}$/.test(attempt)||!Number.isInteger(check?.roll)||check.roll<1||check.roll>20||!Number.isInteger(check.precision)||Math.abs(check.precision)>2||![check.total,check.lockBoost,check.dexMod,check.penalty,check.lockMods].every(Number.isFinite)||check.total!==check.roll+check.lockBoost+check.dexMod+check.penalty+check.lockMods)throw Error('Некорректная попытка взлома.');
            let result;
            await sessionPayment(0,(party,draft,sheet,who)=>{
                const dungeon=party.currentDungeon,receipt=(dungeon?.lockAttempts||[]).find(r=>r.id===attempt);
                if(receipt){if(receipt.uid!==who||receipt.containerId!==id||receipt.dungeonKey!==command.dungeonKey)throw Error('Другая попытка с этим идентификатором.');result=receipt;return;}
                const M=window.MareMapContainers,ctl=party.sceneControl||{},l=M.lock(party,id);
                if(currentSessionCode!==code||who!==uid||!M.mapActive(party)||ctl.id!==command.id||ctl.rev!==command.rev||M.identity(dungeon)!==command.dungeonKey||!l?.locked||l.tier!==command.tier||l.dc!==check.dc)throw Error('Замок или сцена изменились.');
                M.assertApproach(party,who,id);
                const pick=(sheet.inventory||[]).find(i=>i.name==='Отмычка'&&Number(i.count)>0);if(!pick)throw Error('Нет отмычек в инвентаре.');
                const inspire=party.inspire?.[who]||null;if(JSON.stringify(inspire)!==JSON.stringify(command.inspire||null))throw Error('Бонус к броску изменился. Повтори попытку.');
                const success=check.total>=l.dc;
                let xp=false;
                if(success){const award=practiceRewardPatch(sheet,party,'Взлом');xp=!!Object.keys(award).length;Object.assign(draft.patch,award);}
                else draft.take(pick.itemId,1);
                result={id:attempt,uid:who,containerId:id,dungeonKey:command.dungeonKey,tier:l.tier,roll:check.roll,total:check.total,dc:l.dc,precision:check.precision,success,xp};
                const patch={'currentDungeon.lockAttempts':(dungeon.lockAttempts||[]).concat(result).slice(-200)};
                if(success)Object.assign(patch,M.unlockPatch(party,id));
                if(inspire)patch['inspire.'+who]=firebase.firestore.FieldValue.delete();
                const author=sheet.name||'Игрок';
                patch.combatLog=firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author,text:author+' · Взлом «'+M.lockLabel(party,id)+'»: к20 '+check.roll+' → '+check.total+'/'+l.dc+(success?' · открыт':' · отмычка сломалась')});
                return patch;
            },true);
            return result;
        },

        // Обыск контейнера и выдачу его вещей/золота фиксируем вместе.
        takeFromDungeon: async function (containerId) {
            let got;
            await sessionPayment(0,(party,draft,sheet,uid)=>{
                window.MareMapContainers?.assertSearch(party,uid,containerId);
                const dungeon=party.currentDungeon;
                if(!dungeon)throw new Error('Нет активного данжа.');
                const taken=Array.isArray(dungeon.lootTaken)?dungeon.lootTaken:[];
                if(taken.map(String).includes(String(containerId)))throw new Error('Этот контейнер уже обыскан.');
                const container=(dungeon.items||[]).find(c=>String(c.id)===String(containerId));
                if(!container)throw new Error('Контейнер не найден.');
                got={container,gold:parseInt(container.gold)||0,items:container.items||[],dungeon:dungeon.name||''};
                awardLoot(draft,sheet,got);
                return {'currentDungeon.lootTaken':taken.concat(container.id)};
            },true);
            return got;
        },

        lootCorpseForSelf: async function(enemyId,expected=null){
            let got;
            const lootKey='loot-'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
            const doubleArrows=!!window.perkBonuses?.arrowRecoverDouble;
            await sessionPayment(0,(data,draft,sheet,uid)=>{
                const enemies=Array.isArray(data.enemies)?data.enemies.slice():[];
                const idx=enemies.findIndex(e=>e.id===enemyId);
                if(idx===-1)throw new Error('Противник не найден.');
                const me=data.participants?.[uid]||{};
                if(me.fallen||(me.curHp!==undefined&&(parseInt(me.curHp)||0)<=0))throw new Error('Павший персонаж не может обыскивать трупы.');
                const enemy=enemies[idx];
                if(Number(enemy.curHp)>0)throw new Error('Противник ещё жив.');
                if(enemy.looted)throw new Error('Труп уже обыскан или добычи нет.');
                if(window.MareSoloActive&&data.soloAdventure&&!['combat','victory','recovered','enemy'].includes(data.soloAdventure.phase))throw new Error('Встреча уже завершена.');
                if(expected&&(expected.sessionKey!==currentSessionCode||expected.id!==data.sceneControl?.id||expected.rev!==(Number(data.sceneControl?.rev)||0)))throw Error('Сцена изменилась.');
                if(data.worldMode==='individual'||data.sceneControl?.enabled){if(!window.MareSceneSession?.corpseReach(data,uid,enemyId))throw new Error('Подойди к трупу на расстояние до 5 фт в прямой видимости.');}
                let corpseLoot=enemy.corpseLoot;
                if(!corpseLoot&&enemy.loot&&window.EnemyLoot)corpseLoot=JSON.parse(JSON.stringify(window.EnemyLoot.rollFromText(enemies[idx].loot, { pool: lootPool(), level: enemies[idx].level || 1, enemy: enemies[idx] })||{gold:0,items:[]}));
                if(corpseLoot&&enemy.ammo&&window.EnemyLoot?.withQuiver)corpseLoot=JSON.parse(JSON.stringify(window.EnemyLoot.withQuiver(corpseLoot,enemy,lootPool())));
                if(!corpseLoot)throw new Error('Труп уже обыскан или добычи нет.');
                awardLoot(draft,sheet,corpseLoot,lootKey,doubleArrows);
                enemies[idx]={...enemy,corpseLoot:null,looted:true};got=corpseLoot;
                return {enemies};
            },true);
            return got;
        },

        // Карманная кража у противника в сцене: золото или одна вещь из его заранее брошенной добычи (corpseLoot),
        // чтобы украденное потом не выпало ещё раз с трупа. Транзакция — как у обыска трупа.
        // want: null — кошелёк; строка — конкретная вещь; { min, max } — случайная вещь этой цены (добыча ещё не брошена).
        pickpocketEnemy: async function (enemyId,want){
            let got;
            await sessionPayment(0,(party,draft,sheet,uid)=>{
                got={gold:0,item:null}; // свежий черновик при повторе транзакции
                const enemies=(party.enemies||[]).slice(),idx=enemies.findIndex(e=>e.id===enemyId);
                if(idx===-1)throw new Error('Противник не найден.');
                const enemy=enemies[idx];
                if(Number(enemy.curHp)<=0||enemy.looted)throw new Error('Противник уже мёртв.');
                if(party.worldMode==='individual'&&party.gmUid!=='solo-master'&&!window.MareSceneSession.enemyTheftReach(party,uid,enemyId))throw Error('Карманная кража возможна в свой ход на расстоянии 5 футов в прямой видимости.');
                let loot=enemy.corpseLoot;
                if(!loot&&enemy.loot&&window.EnemyLoot)loot=window.EnemyLoot.rollFromText(enemies[idx].loot, { pool: lootPool(), level: enemies[idx].level || 1, enemy: enemies[idx] });
                if(!loot)throw new Error('Карманы оказались пусты.');
                const nl=JSON.parse(JSON.stringify({gold:loot.gold||0,items:loot.items||[]}));
                if(!want){got.gold=parseInt(nl.gold)||0;nl.gold=0;draft.cost=-got.gold;}
                else{
                    const fit=it=>it&&!it.slot&&(typeof want==='string'?String(it.name).trim().toLowerCase()===want.trim().toLowerCase():want.kind==='key'?(/ключ/i.test(String(it.category||''))||/^ключ/i.test(String(it.name||''))):((it.price||0)>=want.min&&(it.price||0)<=want.max));
                    const cand=nl.items.map((it,k)=>fit(it)?k:-1).filter(k=>k>=0);
                    const i=cand.length?cand[Math.floor(Math.random()*cand.length)]:-1;
                    if(i===-1&&typeof want==='string')throw new Error('Этой вещи в карманах уже нет.');
                    if(i>=0){
                        const it={...nl.items[i]},q=parseInt(it.qty)||1;
                        if(q>1)nl.items[i]={...it,qty:q-1};else nl.items.splice(i,1);
                        delete it.qty;got.item=it;
                        const entry=stripUndefinedForCloud({itemId:it.name+'#stolen',name:it.name,weight:it.weight||0,category:it.category||'',effect:it.effect||'',price:it.price||0,alchemyEffects:it.alchemyEffects,stolen:true});
                        const stack=draft.add(entry,1);if(it.effect)stack.effect=it.effect;stack.price=entry.price;stack.stolen=true;if(entry.alchemyEffects)stack.alchemyEffects=entry.alchemyEffects;
                    }
                }
                enemies[idx]={...enemy,corpseLoot:nl};
                return {enemies};
            },true);
            return got;
        },

        // Пойман на карманной краже: заявка мастеру (gm.js renderTheftCases) с предложенным штрафом.
        reportTheftCaught: function (c) {
            if (!currentUser || !db || !currentSessionCode) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            const uid = currentUser.uid;
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const list = Array.isArray((doc.data() || {}).theftCases) ? doc.data().theftCases.slice() : [];
                const p = ((doc.data() || {}).participants || {})[uid] || {};
                list.push({ id: 't' + Date.now() + Math.random().toString(36).slice(2, 5), uid: uid, name: p.name || 'Игрок', ts: Date.now(),
                    victim: String(c.victim || ''), what: String(c.what || ''), fine: Math.max(0, parseInt(c.fine) || 0), hold: String(c.hold || '') });
                tx.update(ref, { theftCases: list });
            }));
        },

        // Задача K: +1 к прогрессу гильдии на СВОЁМ ЖЕ документе персонажа при выполнении квеста
        // этой гильдии. Атомарный инкремент (не read-then-write) — на своём документе игрок
        // может писать и без сессии.
        // Задача C: покупка у живого торговца — убирает купленный товар из ассортимента (он
        // штучный, не бесконечный) и добавляет цену к золоту торговца в сессии.
        // expect = { name, sig, price } выбранного товара: если другой игрок успел купить вещь выше по списку,
        // номера сдвинулись — тогда ищем товар по имени, а не списываем соседний.
        buyFromMerchantStock: function (key, itemIdx, price, qty, expect, pet, halfPrice = false) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            if(window.MareNpcServices.stockKey(key)&&npcTradeContext?.key!==key)return Promise.reject(Error('Подойди к торговцу заново.'));
            return sessionPayment(price, (data, draft, sheet) => {
                const stocks = Object.assign({}, data.merchantStocks || {});
                const stock = stocks[key];
                if (!stock || !Array.isArray(stock.items)) throw new Error('Товар уже не в наличии.');
                const same = i => i && i.name === expect.name && (i.sig || '') === (expect.sig || '') && i.price === expect.price;
                const index = expect && !same(stock.items[itemIdx]) ? stock.items.findIndex(same) : itemIdx;
                if (!stock.items[index]) throw new Error('Товар уже не в наличии — обнови список.');
                if (halfPrice) {
                    if (!sheet.supernaturalState?.cult?.halfBuy) throw new Error('Скидка уже использована.');
                    draft.patch['supernaturalState.cult.halfBuy'] = false;
                }
                const source = stock.items[index];
                const items = stock.items.slice();
                const want = Math.max(1, parseInt(qty) || 1);
                const have = items[index].qty || 1;
                if (have < want) throw new Error('У торговца осталось только ' + have + ' шт.');
                if (have > want) items[index] = Object.assign({}, items[index], { qty: have - want });
                else items.splice(index, 1);
                stocks[key] = Object.assign({}, stock, { items: items, gold: (stock.gold || 0) + (price || 0) });
                if (source.pet) {
                    if (!pet) throw new Error('Не выбрано животное.');
                    draft.patch.pets = [...(sheet.pets || []), pet];
                } else {
                    const staff = source.type === 'staff' || source.category === 'Посохи';
                    const entry = source.playerItem || {
                        itemId: source.name, name: source.name, weight: source.weight || 0,
                        category: source.category || '', effect: source.effect || '', price: source.price,
                        slot: staff ? 'ranged' : source.slot, armorValue: source.armor,
                        weaponDmg: source.dmg, capacity: source.capacity, thrown: source.thrown,
                        throwKind: source.throwKind, isStaff: staff || undefined
                    };
                    const bought = draft.add(enrichItemFromDb({...entry}), want);
                    const prevN = bought.count - want, prevU = Number(bought.boughtUnit) || 0;
                    bought.boughtUnit = prevU && prevN ? (prevU * prevN + price) / bought.count : price / want;
                    bought.boughtQty = Math.min(bought.count, (Number(bought.boughtQty) || 0) + want);
                }
                return { merchantStocks: stocks };
            }, true, npcTradeContext?{...npcTradeContext,contextKey:key}:null);
        },

        // Продажа ЖИВОМУ торговцу: вещь попадает в его общий ассортимент (её можно сразу выкупить),
        // золото торговца уменьшается на сумму сделки; не хватает золота — сделка отклоняется.
        sellToMerchantStock: function (key, entry, qty, total) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            if(window.MareNpcServices.stockKey(key)&&npcTradeContext?.key!==key)return Promise.reject(Error('Подойди к торговцу заново.'));
            return sessionPayment(-total, (data, draft) => {
                const stocks = Object.assign({}, data.merchantStocks || {});
                const stock = stocks[key];
                if (!stock) throw new Error('Торговец уже уехал — обнови список.');
                if ((stock.gold || 0) < total) throw new Error('У торговца только ' + (stock.gold || 0) + ' золота — он не может столько заплатить.');
                const items = (stock.items || []).slice();
                const sig = entry.sig || '';
                const idx = items.findIndex(i => i.name === entry.name && (i.sig || '') === sig && i.price === entry.price);
                if (idx >= 0) items[idx] = Object.assign({}, items[idx], { qty: (items[idx].qty || 1) + qty });
                else items.push(Object.assign({}, entry, { qty: qty }));
                stocks[key] = Object.assign({}, stock, { items: items, gold: (stock.gold || 0) - total });
                const id = entry.playerItem.itemId;
                draft.take(id, qty);
                const rest = draft.patch.inventory.find(i => i.itemId === id);
                if (rest && rest.boughtQty) {
                    rest.boughtQty = Math.max(0, rest.boughtQty - qty);
                    if (!rest.boughtQty) { delete rest.boughtQty; delete rest.boughtUnit; }
                }
                return { merchantStocks: stripUndefinedForCloud(stocks) };
            }, true, npcTradeContext?{...npcTradeContext,contextKey:key}:null);
        },

        // Перк «Вкладчик»: игрок вкладывает золото в лавку — запас золота торговца растёт навсегда,
        // а сам игрок записывается в investors (для «Скупщика»: такой торговец берёт у него краденое).
        investInMerchantStock: function (key, amount, uid, name) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            if(window.MareNpcServices.stockKey(key)&&npcTradeContext?.key!==key)return Promise.reject(Error('Подойди к торговцу заново.'));
            return sessionPayment(amount, data => {
                const stocks = Object.assign({}, data.merchantStocks || {});
                const stock = stocks[key];
                if (!stock) throw new Error('Торговец уже уехал — обнови список.');
                const investors = Array.isArray(stock.investors) ? stock.investors.slice() : [];
                if (investors.indexOf(uid) !== -1) throw new Error('Ты уже вложился в эту лавку.');
                investors.push(uid);
                stocks[key] = Object.assign({}, stock, { gold: (stock.gold || 0) + amount, investors: investors });
                return {
                    merchantStocks: stripUndefinedForCloud(stocks),
                    combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: name || 'Игрок', text: `💰 ${name || 'Игрок'} вкладывает ${amount} золота в лавку «${stock.label || 'Торговец'}» (перк «Вкладчик»)` })
                };
            }, true, npcTradeContext?{...npcTradeContext,contextKey:key}:null);
        },

        // Задача I.1: игрок пишет свой результат группового броска — прямо в сессию, чтобы
        // мастер видел в реальном времени. Атомарный set через dot-notation поля.
        // Задача I: текущий uid игрока — нужен, чтобы понять "это мой результат/бафф" в
        // групповых проверках и помощи союзнику.
        getCurrentUid: function () {
            return currentUser ? currentUser.uid : null;
        },

        // Живой листенер на документ персонажа — используется мастером в панелях "Инвентарь",
        // "Гильдии", "Сверхъестественное" и т.п., чтобы изменения игрока (свои же правки на его
        // листе) отражались у мастера СРАЗУ, без повторного выбора игрока из списка или
        // перезагрузки страницы мастера. Раньше эти панели читали документ один раз через .get().
        // Подписка всего одна одновременно — переключение на другого игрока автоматически снимает
        // предыдущую подписку.
        watchCharacter: function (uid, callback) {
            if (unsubWatchedCharacter) { unsubWatchedCharacter(); unsubWatchedCharacter = null; }
            if (!uid || !db) return;
            unsubWatchedCharacter = db.collection('characters').doc(uid).onSnapshot(doc => {
                callback(doc.exists ? doc.data() : {});
            }, e => {
                console.error('Ошибка подписки на персонажа:', e);
                callback(null); // сигнал колбэку показать ошибку на экране, а не молчать
            });
        },

        unwatchCharacter: function () {
            if (unsubWatchedCharacter) { unsubWatchedCharacter(); unsubWatchedCharacter = null; }
        },

        submitGroupCheckResult: function (uid, roll, mod, total, requestedAt, expectedBonuses) {
            const code=currentSessionCode;
            if (!code || !db || currentUser?.uid!==uid || !Number.isInteger(roll) || roll<1 || roll>20 || !Number.isFinite(mod) || total!==roll+mod) return Promise.reject(new Error('Нет действительного броска.'));
            const ref=db.collection('sessions').doc(code);
            return db.runTransaction(async tx=>{
                const d=(await tx.get(ref)).data(),gc=d?.groupCheck;
                if(currentSessionCode!==code||currentUser?.uid!==uid||d?.status!=='active'||!Object.hasOwn(d.participants||{},uid)||Object.hasOwn(d.kicked||{},uid)||!gc||gc.requestedAt!==requestedAt||Array.isArray(gc.targets)&&!gc.targets.includes(uid)||gc.results?.[uid])throw Error('Проверка не назначена вам, уже выполнена или изменилась.');
                const patch={['groupCheck.results.'+uid]:{roll,mod,total}};
                if(expectedBonuses){const fp=window.MareSceneSession?.fingerprint||JSON.stringify,help=d.buffs?.[uid]||null,insp=d.inspire?.[uid]||null;if(fp(help)!==fp(expectedBonuses.help||null)||fp(insp)!==fp(expectedBonuses.insp||null))throw Error('Бонусы к броску изменились. Повтори проверку.');if(help?.value)patch['buffs.'+uid]=firebase.firestore.FieldValue.delete();if(insp?.value)patch['inspire.'+uid]=firebase.firestore.FieldValue.delete();}
                tx.update(ref,patch);
            });
        },

        // Задача I.3: "Помочь союзнику" — пишет +1 бафф на следующий бросок цели в общий пул
        // sessions/{code}.buffs. Цель сама снимает и обнуляет бафф при следующем своём броске.
        helpAlly: function (targetUid, fromName, requestedScene = null) {
            if (!currentSessionCode || !db || !currentUser || navigator.onLine===false) return Promise.reject(new Error('Нет соединения с сессией.'));
            const code=currentSessionCode,ref=db.collection('sessions').doc(code),uid=currentUser.uid;
            return db.runTransaction(async tx=>{
                const d=(await tx.get(ref)).data(), member=window.MareSceneSession?.isMember;
                if(currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
                if(!member?.(d,uid)||!member(d,targetUid)||uid===targetUid)throw Error('Союзник недоступен.');
                // The old classic table retains non-spatial cooperation. An
                // individual mapped party cannot bypass position via the sheet.
                if(requestedScene||d.worldMode==='individual'){
                    const pos=window.MareScenePlayerTrade.helpProximity(d,uid,targetUid);
                    if(!pos.ok)throw Error(pos.reason);
                    if(requestedScene&&(pos.controlId!==requestedScene.controlId||pos.rev!==requestedScene.rev||pos.sceneId!==requestedScene.sceneId))throw Error('Сцена изменилась. Выбери союзника заново.');
                    if(d.buffs?.[targetUid]?.value)throw Error('У союзника уже есть помощь к следующему броску.');
                }
                tx.update(ref,{['buffs.'+targetUid]:{value:1,fromName:String(d.participants[uid].name||fromName||'Игрок').slice(0,40),grantedAt:Date.now()}});
            });
        },

        // Снимает (обнуляет) бафф помощи после того, как игрок его использовал в своём броске.
        clearHelpBuff: function (uid) {
            if (!currentSessionCode || !db) return Promise.resolve();
            const patch = {};
            patch['buffs.' + uid] = firebase.firestore.FieldValue.delete();
            return db.collection('sessions').doc(currentSessionCode).update(patch).catch(() => {});
        },

        // Коллегия бардов. «Бардовская баллада»: пока бард играет, в sessions/{code}.bardSong лежит его uid —
        // остальные игроки получают +1 к кубам (атака, проверки; защиту считает мастер), сам бард атаковать не может.
        setBardSong: function (on, name) {
            if (!currentSessionCode || !db || !currentUser) return Promise.reject(new Error('Не в сессии.'));
            const patch = {};
            patch['bardSong'] = on ? { uid: currentUser.uid, name: String(name || 'Бард').slice(0, 40), since: Date.now() } : firebase.firestore.FieldValue.delete();
            return db.collection('sessions').doc(currentSessionCode).update(patch);
        },
        // «Воодушевление»: один заряд +4 на ближайший бросок цели. Нельзя поверх уже висящего заряда.
        giveInspire: function (targetUid, fromName) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            return db.runTransaction(function (tx) {
                return tx.get(ref).then(function (doc) {
                    const d = doc.data() || {};
                    if (!d.participants || !d.participants[targetUid]) throw new Error('Цели нет в сессии.');
                    if (d.inspire && d.inspire[targetUid]) throw new Error('Эта цель уже воодушевлена.');
                    const patch = {};
                    patch['inspire.' + targetUid] = { value: 3, fromName: String(fromName || 'Бард').slice(0, 40), grantedAt: Date.now() };
                    tx.update(ref, patch);
                });
            });
        },
        clearInspire: function (uid) {
            if (!currentSessionCode || !db) return Promise.resolve();
            const patch = {};
            patch['inspire.' + uid] = firebase.firestore.FieldValue.delete();
            return db.collection('sessions').doc(currentSessionCode).update(patch).catch(() => {});
        },

        incrementGuildProgress: function (guildName) {
            if (!currentUser || !db) return Promise.reject(new Error('Не авторизован.'));
            const ref = db.collection('characters').doc(currentUser.uid);
            // Транзакция: set(patch, {merge}) с ключом 'guildsData.X.orders' не разбирает точки — создавалось отдельное поле
            // с точками в имени, а guildsData.X.orders не рос. update() разбирает путь; старый формат (число) приводим к объекту.
            let before = 0;
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                const gd = ((doc.exists ? doc.data() : {}).guildsData || {})[guildName];
                before = typeof gd === 'number' ? gd : (gd && parseInt(gd.orders)) || 0;
                const next = Object.assign(typeof gd === 'number' ? { member: gd > 0 } : {}, (gd && typeof gd === 'object') ? gd : {}, { orders: before + 1 });
                const patch = {}; patch['guildsData.' + guildName] = next;
                if (doc.exists) tx.update(ref, patch); else tx.set(ref, { guildsData: { [guildName]: next } }, { merge: true });
            })).then(() => { announceGuildRank(guildName, before, before + 1); return { before, after: before + 1 }; }); // счёт из облака — для наград за порог
        },

        // Сдача артефакта в музей коллегии бардов — +1 легендарная песня (orders), +1 к
        // отдельному счётчику артефактов, +800 золота. Всё через FieldValue.increment (та же
        // защита от гонки с debounced-автосохранением, что и у обычного золота/заказов — не
        // читает "старое" значение вообще, что бы игрок ни делал параллельно на своём листе).
        donateBardArtifact: function () {
            // Больше не начисляет награду само: раньше кнопку можно было жать бесконечно (+800 золота и +1 песня каждый раз).
            // Теперь это ЗАЯВКА мастеру; награду начисляет мастер, приняв заявку (gm.js: approveMuseumRequest).
            if (!currentUser || !db) return Promise.reject(new Error('Не авторизован.'));
            if (!currentSessionCode) return Promise.reject(new Error('Сдать предмет можно только в активной сессии — мастер должен увидеть заявку.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            const uid = currentUser.uid;
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const list = Array.isArray((doc.data() || {}).museumRequests) ? doc.data().museumRequests.slice() : [];
                if (list.some(r => r.uid === uid)) throw new Error('Твоя заявка уже ждёт мастера.');
                const p = ((doc.data() || {}).participants || {})[uid] || {};
                list.push({ id: 'm' + Date.now() + Math.random().toString(36).slice(2, 5), uid: uid, name: p.name || 'Игрок', ts: Date.now() });
                tx.update(ref, { museumRequests: list });
            }));
        },

        // Предметы, награда, статус и право сдачи общего заказа — один коммит.
        claimCraftOrder: async function(orderId,name){
            let completed;
            await sessionPayment(0,(party,draft,sheet,uid)=>{
                const orders=(sheet.craftOrders||[]).map(o=>({...o})),order=orders.find(o=>o.id===orderId);
                if(!order||order.status!=='active')throw new Error('Заказ уже закрыт или не найден.');
                const claim=party.craftOrderClaims?.[orderId];
                if(order.shared&&claim&&claim.uid!==uid)throw new Error('Этот заказ уже сдал(а) '+(claim.name||'другой игрок')+'.');
                const rank=i=>i.itemId===order.itemName?0:/#stolen$/.test(i.itemId)?2:1;
                const stacks=(sheet.inventory||[]).filter(i=>i.name===order.itemName&&(i.count||0)>0).sort((a,b)=>rank(a)-rank(b));
                let left=parseInt(order.qty)||1;
                if(stacks.reduce((n,i)=>n+(Number(i.count)||0),0)<left)throw new Error('Не хватает предметов для заказа.');
                for(const it of stacks){
                    if(left<=0)break;
                    const count=Math.min(left,Number(it.count)||0);draft.take(it.itemId,count);left-=count;
                }
                order.status='done';if(order.shared)order.claimed=true;
                draft.patch.craftOrders=orders;draft.cost=-(parseInt(order.reward)||0);completed={...order};
                const patch={combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:name||'Игрок',text:'📋 '+(name||'Игрок')+' сдал заказ «'+order.npc+'»: '+order.qty+'× '+order.itemName+' (+'+order.reward+' зол.)'})};
                if(order.shared)patch['craftOrderClaims.'+orderId]={uid,name:name||'Игрок',ts:Date.now()};
                return patch;
            },true);
            return completed;
        },

        abandonSharedStory: async function(questId){
            const code=currentSessionCode,uid=currentUser?.uid,D=window.MareNpcDialogue;
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||navigator.onLine===false)throw Error('Для отказа нужна синхронизированная сессия.');
            if(window._dirty)window.stForceSave();window.CloudSync.flushSave();if(saveInFlight)await sheetWrite;
            const ref=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid);
            return db.runTransaction(async tx=>{
                const party=(await tx.get(ref)).data(),sheet=(await tx.get(character)).data();
                if(!party||!sheet||currentSessionCode!==code||currentUser?.uid!==uid||!MareSceneSession.isMember(party,uid))throw Error('Сессия изменилась.');
                const quests=sheet.playerQuests||[],q=quests.find(x=>x.id===questId);
                if(!q||q.sharedStory?.sessionKey!==code||q.status!=='active'||!D.sharedOwner(party,uid,q))throw Error('Поручение уже изменилось.');
                const w=q.sharedStory,old=party.npcStoryState[w.key],state={...party.npcStoryState,[w.key]:{state:'available',npcId:w.npcId,optionId:w.optionId,...(Number.isSafeInteger(old?.openedMinute)?{openedMinute:old.openedMinute}:{})}};
                const write={playerQuests:quests.map(x=>x.id===questId?{...x,status:'abandoned',resolution:'Ты отказался от общего поручения. Оно снова доступно другим героям.'}:x),saveBy:'effect:'+TAB_ID,saveSeq:(Number(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)};write.saveHash=sheetHash({...sheet,...write});
                tx.update(character,write);tx.update(ref,{npcStoryState:state,npcStoryMutationKey:w.key});return true;
            });
        },
        abandonResidentWork: async function(questId){
            const code=currentSessionCode,uid=currentUser?.uid,W=window.MareNpcWorkOffers;
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||navigator.onLine===false)throw Error('Для отказа нужна синхронизированная сессия.');
            if(saveInFlight)await sheetWrite;
            if(pendingSave||window._dirty){window.stForceSave();await sheetWrite;}
            if(currentSessionCode!==code||currentUser?.uid!==uid||sheetIsStale||awaitingOwnDoc)throw Error('Лист или сессия изменились.');
            const ref=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid);
            return db.runTransaction(async tx=>{
                const party=(await tx.get(ref)).data(),sheet=(await tx.get(character)).data();
                if(!party||!sheet||sheet.sessionCode!==code||party.worldMode!=='individual'||party.status!=='active'||currentSessionCode!==code||currentUser?.uid!==uid)throw Error('Сессия изменилась.');
                const result=W.abandon(party,uid,sheet,code,questId);if(!result)return true;
                const write={...result.patch,saveBy:'effect:'+TAB_ID,saveSeq:(Number(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)};
                write.saveHash=sheetHash({...sheet,...write});
                tx.update(character,write);if(result.partyRequests)tx.update(ref,{npcJobRequests:result.partyRequests});
                return true;
            });
        },
        requestWorkQuestClaim: async function(questId){
            const code=currentSessionCode,uid=currentUser?.uid;
            const key=code+'|'+uid+'|'+questId;if(workClaimInFlight.has(key))return workClaimInFlight.get(key);
            const task=(async()=>{
            if(!code||!uid||!db||!cloudDataReady||sheetIsStale||awaitingOwnDoc||navigator.onLine===false)throw Error('Для заявки нужна активная синхронизированная сессия.');
            if(saveInFlight)await sheetWrite;
            if(pendingSave||window._dirty){window.stForceSave();await sheetWrite;}
            if(code!==currentSessionCode||uid!==currentUser?.uid||sheetIsStale||awaitingOwnDoc)throw Error('Сессия или лист изменились.');
            const ref=db.collection('sessions').doc(code),character=db.collection('characters').doc(uid);
            return db.runTransaction(async tx=>{
                const party=(await tx.get(ref)).data(),sheet=(await tx.get(character)).data();
                if(currentSessionCode!==code||currentUser?.uid!==uid||sheet?.sessionCode!==code||party?.status!=='active'||!Object.hasOwn(party.participants||{},uid)||Object.hasOwn(party.kicked||{},uid))throw Error('Герой больше не подключён к этой сессии.');
                const quests=sheet.playerQuests||[],q=quests.find(x=>x.id===questId),claims=party.questClaims||[];
                if(!q||!window.MareNpcDialogue.reviewKind(q.kind)||window.MareNpcDialogue.reviewSession(q)!==code)throw Error('Нет такого поручения в этой сессии.');
                if(q.sharedStory&&!window.MareNpcDialogue.sharedOwner(party,uid,q))throw Error('Общее поручение больше не принадлежит герою.');
                if(q.status==='review'&&claims.some(c=>c.uid===uid&&c.questId===questId))return true;
                if(q.status!=='active')throw Error('Это поручение уже обработано.');
                const minutes=Number(q.workMinutes)||0,now=GameClock.heroNow(party,uid);
                if(minutes>0&&(!Number.isSafeInteger(now)||!Number.isSafeInteger(q.workStartedMinute)||now-q.workStartedMinute<minutes))throw Error('Смена ещё не закончилась по общим игровым часам.');
                const write={playerQuests:quests.map(x=>x.id===questId?{...x,status:'review'}:x),saveBy:'effect:'+TAB_ID,saveSeq:(parseInt(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)};write.saveHash=sheetHash({...sheet,...write});
                const claim={id:'qc-work-'+(crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)),uid,name:party.participants[uid].name||'Игрок',questId,title:q.title,...(q.sharedStory?{sharedStoryKey:q.sharedStory.key}:{}),guild:q.kind==='story'?'Сюжетное поручение':q.kind==='paidWork'?'Подработка · '+q.workWage+' зол. (сюжетная выплата)':'Ученичество',ts:Date.now()};
                tx.update(character,write);tx.update(ref,{questClaims:[...claims,claim]});return true;
            });
            })();workClaimInFlight.set(key,task);try{return await task;}finally{if(workClaimInFlight.get(key)===task)workClaimInFlight.delete(key);}
        },
        // Квесты гильдий: игрок подаёт ЗАЯВКУ, +1 заказ и награды начисляются только после решения мастера (gm.js: resolveQuestClaim).
        requestQuestClaim: function (q) {
            if (!currentUser || !db || !currentSessionCode) return Promise.reject(new Error('Это задание подтверждает мастер — нужна активная сессия.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            const uid = currentUser.uid;
            return db.runTransaction(async tx => {
                const doc=await tx.get(ref),sheet=await tx.get(db.collection('characters').doc(uid));
                if (!doc.exists) throw new Error('Сессия не найдена.');
                if(sheet.data()?.playerQuests?.some(x=>x.id===q.questId&&window.MareNpcDialogue.reviewKind(x.kind)))throw Error('Поручение подтверждается через специальную заявку.');
                const d = doc.data() || {};
                const list = Array.isArray(d.questClaims) ? d.questClaims.slice() : [];
                if (list.some(c => c.uid === uid && c.questId === q.questId)) return;
                const p = (d.participants || {})[uid] || {};
                list.push({ id: 'qc' + Date.now() + Math.random().toString(36).slice(2, 5), uid: uid, name: p.name || 'Игрок', questId: q.questId, title: q.title || '', guild: q.guild || '', ts: Date.now() });
                tx.update(ref, { questClaims: list });
            });
        },
        // Решение мастера обрабатывается только по серверной очереди.
        processQuestDecisions: function(){
            if(currentUser&&currentSessionCode&&cloudDataReady)processInstantEffects(currentUser.uid,currentSessionCode);
        },

        // Задача K: читает одно поле СВОЕГО ЖЕ документа персонажа (например guildsData) —
        // нужно игроку, чтобы видеть свой прогресс гильдий, который правит мастер.
        getOwnCharacterField: function (fieldName) {
            if (!currentUser || !db) return Promise.reject(new Error('Не авторизован.'));
            return db.collection('characters').doc(currentUser.uid).get().then(doc => {
                const data = doc.exists ? doc.data() : {};
                return data[fieldName];
            });
        },

        // Обе вкладки снимают локальные эффекты, но только первая завершает
        // именно эту форму в облаке. Чужие изменения листа не перезаписываем.
        commitWolfClock: function ({ oldEnd, oldCode, end, expired }) {
            const code = currentSessionCode;
            const ref = db.collection('characters').doc(currentUser.uid);
            return db.runTransaction(async tx => {
                const data = (await tx.get(ref)).data();
                const w = data?.supernaturalState?.werewolf;
                if (code !== currentSessionCode || !w?.isTransformed) return;
                const same = (w.endsAtMinute ?? null) === oldEnd && (w.clockSession ?? null) === oldCode;
                if (!same && !(expired && w.endsAtMinute === end && w.clockSession === code)) return;
                const patch = {
                    'supernaturalState.werewolf.endsAtMinute': expired ? null : end,
                    'supernaturalState.werewolf.clockSession': expired ? null : code
                };
                if (expired) {
                    patch['supernaturalState.werewolf.isTransformed'] = false;
                    patch['supernaturalState.werewolf.hoursLeft'] = 0;
                    if (data.activeSummons?.some(s => s.boundToForm === 'werewolf'))
                        patch.activeSummons = data.activeSummons.filter(s => s.boundToForm !== 'werewolf');
                }
                tx.update(ref, patch);
            });
        },

        // Задача L: игрок сам пишет своё же supernaturalState (превращение, подкормка,
        // дневной тик) — тот же документ, что правит и мастер, merge не затирает остальное.
        saveOwnSupernaturalState: function (state) {
            if (!currentUser || !db) return Promise.reject(new Error('Не авторизован.'));
            return db.collection('characters').doc(currentUser.uid).set({ supernaturalState: state }, { merge: true });
        },

        // ---------- Сундук отряда (sessions/{code}.partyStash / partyGold) ----------
        // Всё меняется ТРАНЗАКЦИЕЙ над документом сессии: если двое берут одно и то же одновременно, успевает один (второй получит «уже забрали»).
        // Предмет/золото убираются у отправителя ТОЛЬКО после успеха (вызывающий код), а у получателя добавляются по результату транзакции.
        // Одинаковые сваренные зелья лежат одной стопкой, даже если у них разные itemId (см. alchemyStackKey в alchemy-data.js).
        // Разрозненные стопки, положенные до исправления, сливаются при следующем изменении сундука.
        _mergeStash: function (stash) {
            if (window.GearLegacy) window.GearLegacy.fixList(stash);
            const keyOf = typeof window.alchemyStackKey === 'function' ? window.alchemyStackKey : () => null;
            const seen = {}, out = [];
            stash.forEach(s => {
                const k = keyOf(s);
                if (k && seen[k]) { seen[k].count = (seen[k].count || 0) + (s.count || 0); return; }
                const c = Object.assign({}, s); out.push(c); if (k) seen[k] = c;
            });
            return out;
        },
        stashItem: function (item, qty, authorName) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            qty = Math.max(1, parseInt(qty) || 1);
            return sessionPayment(0, (party, draft) => {
                const stored = draft.take(item.itemId, qty);
                const stash = window.CloudSync._mergeStash(Array.isArray(party.partyStash) ? party.partyStash : []);
                const ex = typeof window.findSameStack === 'function' ? window.findSameStack(stash, stored) : stash.find(s => s.itemId === item.itemId);
                if (ex) ex.count = (ex.count || 0) + qty;
                else stash.push(Object.assign({}, stripUndefinedForCloud(stored), { count: qty }));
                return {
                    partyStash: stash,
                    combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: '🎒 ' + (authorName || 'Игрок') + ' кладёт в сундук отряда: ' + item.name + (qty > 1 ? ' ×' + qty : '') + '.' })
                };
            }, true);
        },
        takeFromStash: function (itemId, qty, authorName) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            qty = Math.max(1, parseInt(qty) || 1);
            let taken;
            return sessionPayment(0, (party, draft) => {
                const raw = Array.isArray(party.partyStash) ? party.partyStash : [];
                const want = raw.find(s => s.itemId === itemId);
                const key = want && typeof window.alchemyStackKey === 'function' ? window.alchemyStackKey(want) : null;
                const stash = window.CloudSync._mergeStash(raw);
                const idx = stash.findIndex(s => s.itemId === itemId || (key && window.alchemyStackKey(s) === key));
                if (idx === -1 || (stash[idx].count || 0) < qty) throw new Error('Этого уже нет в сундуке (кто-то успел раньше).');
                taken = Object.assign({}, stash[idx], { count: qty });
                if (stash[idx].count - qty <= 0) stash.splice(idx, 1); else stash[idx] = Object.assign({}, stash[idx], { count: stash[idx].count - qty });
                draft.add(taken, qty);
                return {
                    partyStash: stash,
                    combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: '🎒 ' + (authorName || 'Игрок') + ' берёт из сундука: ' + taken.name + (qty > 1 ? ' ×' + qty : '') + '.' })
                };
            }, true).then(() => taken);
        },
        // delta > 0 — положить золото, delta < 0 — взять (нельзя взять больше, чем есть)
        changeStashGold: function (delta, authorName) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            delta = parseInt(delta) || 0;
            if (!delta) return Promise.resolve(0);
            return sessionPayment(delta, party => {
                const cur = parseInt(party.partyGold) || 0;
                if (cur + delta < 0) throw new Error('В сундуке только ' + cur + ' золота.');
                return {
                    partyGold: cur + delta,
                    combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: '💰 ' + (authorName || 'Игрок') + (delta > 0 ? ' кладёт в сундук ' : ' берёт из сундука ') + Math.abs(delta) + ' зол.' })
                };
            }).then(() => delta);
        },

        // ---------- OOC-чат (эпик 3.3): отдельное поле oocChat, с боевым журналом не смешивается ----------
        postOOC: function (text, author) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            text = String(text || '').trim().slice(0, 500);
            if (!text) return Promise.resolve();
            return db.collection('sessions').doc(currentSessionCode).update({
                oocChat: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: author || 'Игрок', text: text })
            });
        },
        // ---------- Опросы (эпик 3.4): polls.{id}.votes.{uid} = индекс варианта ----------
        votePoll: function (pollId, optionIndex) {
            if (!currentSessionCode || !db || !currentUser) return Promise.reject(new Error('Не в сессии.'));
            const code=currentSessionCode,uid=currentUser.uid,ref=db.collection('sessions').doc(code);
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                const party=doc.data()||{},poll=(party.polls||{})[pollId];
                if(currentSessionCode!==code||currentUser?.uid!==uid||party.status!=='active'||!party.participants?.[uid]||party.kicked?.[uid])throw Error('Сессия изменилась.');
                if (!poll) throw new Error('Опрос не найден.');
                if (poll.closed) throw new Error('Опрос уже закрыт.');
                if (Object.hasOwn(poll.votes||{},uid)) throw Error('Ты уже проголосовал.');
                if (!(Number.isInteger(optionIndex)&&optionIndex >= 0 && optionIndex < (poll.options || []).length)) throw new Error('Нет такого варианта.');
                tx.update(ref, { ['polls.' + pollId + '.votes.' + uid]: optionIndex });
            }));
        },

        // Пишет произвольную запись в общий боевой журнал сессии от имени игрока.
        postCombatLog: function (text, authorName, missTargetId, fxWeapon, summonKey) {
            if (!currentSessionCode || !db || !text) return Promise.resolve();
            return db.collection('sessions').doc(currentSessionCode).update({
                combatLog: firebase.firestore.FieldValue.arrayUnion({ ts: Date.now(), author: authorName || 'Игрок', text: text, ...(missTargetId&&window.MareCombatFX&&window.GridCore?window.MareCombatFX.log(lastSessionData,summonKey&&window.MareSceneSession?.selectedSummon(lastSessionData,currentUser?.uid)?.key===summonKey?summonKey:window.GridCore.tokenKey('p',currentUser?.uid),window.GridCore.tokenKey('e',missTargetId),'miss',undefined,fxWeapon): {}) })
            });
        },

        // Шёпот мастеру — отдельное поле whispers в сессии, НЕ смешивается с общим боевым
        // журналом (combatLog, который рендерится у ВСЕХ игроков). Важная оговорка: это
        // интерфейсное разделение, не криптографическая приватность — весь документ сессии
        // технически читаем любым участником (как и остальные данные сессии, см. firestore.rules
        // "allow read: if request.auth != null" для закрытой группы друзей), просто обычный
        // интерфейс игрока эти записи не показывает вообще, только интерфейс мастера.
        // Состояние похода/лагеря — общее на сессию (не per-player), т.к. отряд разбивает один
        // лагерь на всех, не каждый себе отдельно.
        deployRoadCamp: async function(command,quote=null){
            const code=currentSessionCode,uid=currentUser?.uid;if(!code||!uid||!command?.roadJourneyId||!command.nightId)throw Error('Нет подтверждённой остановки.');
            return sessionPayment(0,(party,draft,sheet,who)=>{
                const road=party.roadByUid?.[who];if(currentSessionCode!==code||who!==uid||!road||road.id!==command.roadJourneyId||road.waiting||party.campState?.active||party.participants?.[who]?.fallen)throw Error('Сначала заверши встречу и дождись свободной остановки.');
                if(party.sceneControl?.mode==='battle'&&(party.enemies||[]).some(e=>Number(e.curHp)>0)&&GridCore.tokenOf(party.grid,'p',who))throw Error('Нельзя разбивать лагерь в бою.');
                const camp={roadJourneyId:road.id,nightId:command.nightId,active:true,hasTent:!quote,isMagicallySafe:!!quote?.enhanced,deployedBy:party.participants[who].name||'Игрок',deployedByUid:who,ambushResolved:false};
                if(!quote){const find=name=>(sheet.inventory||[]).find(i=>i.name===name&&i.count>0);if(!find('Палатка (15x15 футов)'))throw Error('Нужна палатка.');for(const name of ['Набор для костра','Полено']){const item=find(name);if(!item)throw Error('Не хватает: '+name);draft.take(item.itemId,1);}}
                else{
                    const spell=(sheet.customSpells||[]).find(s=>s.id===quote.spellId&&s.name==='Создание предмета'),v=(sheet.vitals||[]).slice(),mp=Number(v[1]);
                    if(!spell||v.length!==4||!Number.isSafeInteger(quote.cost)||quote.cost<0||mp!==quote.expectedMana||mp<quote.cost)throw Error('Мана или заклинание изменились.');
                    const effects=(sheet.activeTimedEffects||[]).slice(),next=effects.findIndex(e=>e.cuEff&&e.cuNextSpell&&!e.cuSpent&&(e.turnsRemaining==null||e.turnsRemaining>0));if(next>=0){effects.splice(next,1);draft.patch.activeTimedEffects=effects;}
                    if(quote.freeReason==='mage'&&!quote.enhanced){if(sheet.sign!=='mage'||sheet.mageSignFreeUsed||quote.cost!==0)throw Error('Бесплатный каст уже недоступен.');draft.patch.mageSignFreeUsed=true;}
                    v[1]=String(mp-quote.cost);draft.patch.vitals=v;Object.assign(draft.patch,{saveBy:'effect:'+TAB_ID,saveSeq:(Number(sheet.saveSeq)||0)+1,saveBase:saveStampOf(sheet)});draft.patch.saveHash=sheetHash({...sheet,...draft.patch});
                }
                return {campState:camp,...(quote?{['participants.'+who+'.curMp']:Number(draft.patch.vitals[1])}:{}),combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:camp.deployedBy,text:'⛺ '+camp.deployedBy+' разбил(а) лагерь в дороге'+(quote?' магией':'')+'.'})};
            },true);
        },
        setCampState: function (state) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref=db.collection('sessions').doc(currentSessionCode),uid=currentUser?.uid;
            return db.runTransaction(async tx=>{const d=(await tx.get(ref)).data(),camp=d?.campState,road=d?.roadByUid?.[uid];if(camp?.roadJourneyId&&camp.active){if(state.active||road?.id!==camp.roadJourneyId)throw Error('Лагерь другой группы.');tx.update(ref,{'campState.active':false});return;}if(road&&state.active)throw Error('В дороге используй кнопку разбивки лагеря.');tx.update(ref,{campState:state});});
        },

        // Шёпот другому игроку: sessions/{code}.playerWhispers {id, ts, fromUid, fromName, toUid, toName, text}.
        // Отправитель и адресат видят запись у себя; панель мастера её не показывает. Это интерфейсное разделение —
        // документ сессии технически читаем всеми участниками (как и шёпот мастеру).
        sendWhisperToPlayer: function (toUid, toName, text, fromName) {
            if (!currentSessionCode || !db || !text || !toUid || !currentUser) return Promise.resolve();
            return db.collection('sessions').doc(currentSessionCode).update({
                playerWhispers: firebase.firestore.FieldValue.arrayUnion({
                    id: 'pw-' + Date.now() + Math.random().toString(36).slice(2, 8),
                    ts: Date.now(), fromUid: currentUser.uid, fromName: fromName || 'Игрок',
                    toUid: toUid, toName: toName || 'Игрок', text: String(text).slice(0, 500)
                })
            });
        },

        sendWhisperToGm: function (text, authorName) {
            if (!currentSessionCode || !db || !text) return Promise.resolve();
            return db.collection('sessions').doc(currentSessionCode).update({
                whispers: firebase.firestore.FieldValue.arrayUnion({
                    id: 'wh-' + Date.now() + Math.random().toString(36).slice(2, 8),
                    ts: Date.now(), author: authorName || 'Игрок', text: text,
                    fromUid: currentUser ? currentUser.uid : null // для ответа мастера; null, а не undefined — Firestore отвергает undefined
                })
            });
        },

        // Помечает труп в сессии как уже поднятый заклинанием — чтобы его нельзя было
        // поднять второй раз, и чтобы у мастера это тоже было видно.
        markCorpseRaised: function (enemyId) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const ref = db.collection('sessions').doc(currentSessionCode);
            let __txRes; // транзакция — параллельные правки списка врагов не теряются
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) throw new Error('Сессия не найдена.');
                const data = doc.data();
                const enemies = Array.isArray(data.enemies) ? data.enemies.slice() : [];
                const idx = enemies.findIndex(e => e.id === enemyId);
                if (idx === -1) return;
                enemies[idx] = Object.assign({}, enemies[idx], { raised: true });
                tx.update(ref, { enemies: enemies }); __txRes = (undefined);
            })).then(() => __txRes);
        },

        // «Трансмутация смерти»: труп превращается в пепел — обыскать и поднять нельзя. Резолвится true, если превратили мы.
        turnCorpseToAsh: function (enemyId) {
            if (!currentSessionCode || !db) return Promise.resolve(true);
            const ref = db.collection('sessions').doc(currentSessionCode);
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) return true;
                const data = doc.data();
                const enemies = Array.isArray(data.enemies) ? data.enemies.slice() : [];
                const idx = enemies.findIndex(e => e.id === enemyId);
                if (idx === -1) return true;
                if (enemies[idx].ashes) return false;
                enemies[idx] = Object.assign({}, enemies[idx], { ashes: true, corpseLoot: null, looted: true, isRaisable: false });
                tx.update(ref, { enemies: enemies });
                return true;
            })).then(r => r !== false); // false — кто-то успел раньше (душа/пепел уже есть)
        },

        // Помечает труп как «душа уже захвачена» (захват души — один раз на существо). Резолвится
        // true, если метку поставили мы, и false, если душу уже забрал кто-то другой.
        markSoulTaken: function (enemyId) {
            if (!currentSessionCode || !db) return Promise.resolve(true);
            const ref = db.collection('sessions').doc(currentSessionCode);
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) return true;
                const data = doc.data();
                const enemies = Array.isArray(data.enemies) ? data.enemies.slice() : [];
                const idx = enemies.findIndex(e => e.id === enemyId);
                if (idx === -1) return true;
                if (enemies[idx].soulTaken) return false;
                enemies[idx] = Object.assign({}, enemies[idx], { soulTaken: true });
                tx.update(ref, { enemies: enemies });
                return true;
            })).then(r => r !== false); // false — кто-то успел раньше (душа/пепел уже есть)
        },

        // Метка «Захват душ» на живом существе: {uid, name, size, until}. false — существо уже мертво или без души.
        markSoulTrapTarget: function (enemyId, trap) {
            if (!currentSessionCode || !db) return Promise.resolve(true);
            const ref = db.collection('sessions').doc(currentSessionCode);
            return db.runTransaction(tx => tx.get(ref).then(doc => {
                if (!doc.exists) return false;
                const enemies = Array.isArray(doc.data().enemies) ? doc.data().enemies.slice() : [];
                const idx = enemies.findIndex(e => e.id === enemyId);
                if (idx === -1 || (enemies[idx].curHp || 0) <= 0 || enemies[idx].soulTaken) return false;
                enemies[idx] = Object.assign({}, enemies[idx], { soulTrap: trap });
                tx.update(ref, { enemies: enemies });
                return true;
            })).then(r => r !== false);
        },

        // Флаг «игрок в городе»: хранится в участнике сессии, чтобы его могли менять и сам игрок, и мастер.
        setMyInTown: function (flag) {
            if (!currentSessionCode || !db || !currentUser) return Promise.resolve();
            return db.collection('sessions').doc(currentSessionCode).update({ ['participants.' + currentUser.uid + '.inTown']: !!flag });
        },

        // Отправляет баф/лечение/статус-эффект другому игроку той же сессии (например, союзнику
        // при касте баф-заклинания). Идёт через ту же очередь pendingStatusEffects, что и
        // статус-эффекты от НПС-атак мастера — цель подхватывает её сама через уже существующий
        // листенер сессии (applyIncomingStatusEffects в index.html), без перезагрузки страницы.
        // Проверяем только пригодность выбранной цели, не публикуем тип
        // или состояние союзника в отряде. Нужен свежий серверный лист.
        canReceiveHealingSpell: async function (targetUid, mode) {
            const code = currentSessionCode, uid = currentUser?.uid;
            if (!code || !uid || targetUid === uid || lastSessionData?.status !== 'active' || !lastSessionData.participants?.[targetUid]) return false;
            const doc = await db.collection('characters').doc(targetUid).get({source:'server'});
            if (currentSessionCode !== code || currentUser?.uid !== uid || lastSessionData?.status !== 'active' || !lastSessionData.participants?.[targetUid] || !doc.exists) return false;
            const state = doc.data()?.supernaturalState;
            const lich = Number(state?.lich?.stage) >= 1;
            return mode === 'undead' ? lich || !!state?.vampirism : mode === 'restoration' && !lich;
        },
        pushEffectToPlayer: function (targetUid, effectPayload) {
            if (!currentSessionCode || !db) return Promise.reject(new Error('Не в сессии.'));
            const patch = {};
            patch['participants.' + targetUid + '.pendingStatusEffects'] = firebase.firestore.FieldValue.arrayUnion(effectPayload);
            return db.collection('sessions').doc(currentSessionCode).update(patch);
        },

        // ===== Обмен между игроками (через сессию, с подтверждением получателя) =====
        // Раньше передача писала прямо в документ персонажа получателя, но его лист не слушает собственный
        // документ и при ближайшем автосохранении перезаписывал инвентарь — переданное исчезало. Теперь предложение
        // хранится в sessions/{код}.trades.{id}; предметы отправителя лежат в нём (залог), пока получатель не ответит.
        isDataReady: function () { return !!cloudDataReady; },
        createTrade: function (id, trade) {
            return sessionPayment(trade.give.gold, (party, draft, sheet, uid) => {
                if (trade.from !== uid || !party.participants[trade.to] || party.trades?.[id])
                    throw new Error('Проверь получателя и предложение.');
                if(trade.sceneTrade===true)window.MareScenePlayerTrade.validateOffer(party,uid,trade,sheet);
                else if(party.sceneControl?.enabled){
                    // The old sheet and the map use the same physical exchange rules.
                    const pos=window.MareScenePlayerTrade.proximity(party,uid,trade.to);if(!pos.ok)throw Error(pos.reason);
                    window.MareScenePlayerTrade.validateOffer(party,uid,{...trade,sceneControlId:pos.controlId,sceneControlRev:pos.rev,sceneId:pos.sceneId},sheet);
                }
                const items = trade.give.items.map(it => draft.take(it.itemId, it.count));
                const offer = { ...trade, give: { ...trade.give, items } };
                const patch={ ['trades.' + id]: stripUndefinedForCloud(offer) };
                if(trade.sceneTrade===true){
                    const receipts=Array.isArray(sheet.sceneTradeReceipts)?sheet.sceneTradeReceipts:[];
                    draft.patch.sceneTradeReceipts=[...receipts.slice(-99),id];
                    const text='🤝 '+trade.fromName+' предлагает '+trade.toName+' обмен: '+items.map(i=>i.name+' × '+i.count).concat(trade.give.gold?[trade.give.gold+' зол.']:[]).join(', ')+(trade.want.gold?' за '+trade.want.gold+' зол.':'')+'.';
                    patch.combatLog=firebase.firestore.FieldValue.arrayUnion({id:'scene-trade-'+id,ts:trade.ts,author:trade.fromName,text});
                }
                return patch;
            }, true, null, null, null, trade.sceneTrade===true?id:null);
        },
        respondTrade: function (id, fromStatuses, newStatus) {
            return sessionPayment(0, (party, draft, sheet, uid) => {
                const t = party.trades?.[id];
                if (!t || !fromStatuses.includes(t.status)) throw new Error('Предложение уже закрыто.');
                if (uid !== (newStatus === 'cancelled' ? t.from : t.to)) throw new Error('Предложение недоступно.');
                const patch = { ['trades.' + id + '.status']: newStatus };
                if (newStatus === 'accepted') {
                    if(t.sceneTrade===true||party.sceneControl?.enabled){const proximity=window.MareScenePlayerTrade.proximity(party,t.from,t.to);if(!proximity.ok)throw Error(proximity.reason);}
                    if (Number(sheet.gold) < t.want.gold) throw new Error('Не хватает золота.');
                    draft.cost = t.want.gold - t.give.gold;
                    for (const it of t.give.items || []) draft.add(it, it.count);
                    patch['trades.' + id + '.toApplied'] = true;
                }
                return patch;
            }, true);
        },
        // Отправитель может быть вне сети. До зачисления или возврата залог
        // остаётся в предложении. Старые принятые предложения также дочитываем.
        settleTrade: function (id) {
            return sessionPayment(0, (party, draft, sheet, uid) => {
                const t = party.trades?.[id];
                if (!t || t.status === 'pending') return;
                const from = uid === t.from;
                if (!from && (uid !== t.to || t.status !== 'accepted')) return;
                const field = from ? 'fromApplied' : 'toApplied';
                if (t[field]) return;
                if (!sheet.tradesDone?.[id + (from ? ':from' : ':to')]) {
                    if (from && t.status === 'accepted') draft.cost = -t.want.gold;
                    else {
                        draft.cost = (from ? 0 : t.want.gold) - t.give.gold;
                        for (const it of t.give.items || []) draft.add(it, it.count);
                    }
                }
                return { ['trades.' + id + '.' + field]: true };
            }, true);
        },
        deleteTrade: function (id) {
            if (!db || !currentSessionCode) return Promise.resolve();
            return db.collection('sessions').doc(currentSessionCode).update({ ['trades.' + id]: firebase.firestore.FieldValue.delete() });
        }
    };

    // ---------- Сессии ----------

    const admissionMessages = {
        pending: 'Заявка отправлена. Ждём решения мастера.',
        rejected: 'Мастер отклонил заявку.',
        reset: 'Мастер разрешил подать новую заявку.',
        kicked: 'Мастер исключил тебя из сессии. Вернуться можно с его разрешения.',
        closed: 'Мастер закрыл сессию.',
        unavailable: 'Сессия недоступна. Проверь код или обратись к мастеру.',
        limited: 'Слишком много попыток. Попробуй позже.',
        full: 'Очередь заявок заполнена. Обратись к мастеру.'
    };
    let stopAdmission = null;
    let admissionVersion = 0;
    function resetAdmission() {
        admissionVersion++;
        if (stopAdmission) stopAdmission();
        stopAdmission = null;
        el('join-session-btn').disabled = false;
    }
    function joinMessage(text) {
        const node = el('session-join-error');
        node.style.color = '';
        node.textContent = text;
        node.style.display = text ? 'block' : 'none';
    }
    function ticketKey() { return 'mare.join.' + currentUser.uid; }
    function watchAdmission(ticket) {
        const version = admissionVersion;
        const { code, requestId } = ticket;
        el('session-code-input').value = code;
        stopAdmission = db.collection('joinResults').doc(currentUser.uid).collection('codes').doc(code)
            .onSnapshot({ includeMetadataChanges: true }, doc => {
                if (version !== admissionVersion || doc.metadata.fromCache) return;
                const result = doc.data();
                if (!result || result.requestId !== requestId) {
                    joinMessage(admissionMessages.unavailable);
                    return;
                }
                if (result.status === 'accepted') {
                    resetAdmission();
                    joinMessage('Заявка принята. Подключаемся…');
                    joinSessionInternal(code, false);
                } else joinMessage(admissionMessages[result.status]);
            }, () => joinMessage('Не удалось получить решение. Обнови страницу.'));
    }
    async function requestAdmission(code) {
        if (!/^(?:[0-9]{6}|[A-HJ-NP-Z2-9]{6})$/.test(code)) {
            joinMessage('Введи шесть цифр или прежний шестизначный код с буквами.');
            return;
        }
        resetAdmission();
        const version = admissionVersion;
        el('join-session-btn').disabled = true;
        joinMessage('Проверяем код…');
        try {
            const result = await SessionAdmission.call('join', { code, name: el('char-name').value });
            if (version !== admissionVersion) return;
            if (result.status === 'accepted') {
                await joinSessionInternal(code, false);
                return;
            }
            joinMessage(admissionMessages[result.status]);
            if (result.requestId) {
                const ticket = { code, requestId: result.requestId };
                localStorage.setItem(ticketKey(), JSON.stringify(ticket));
                watchAdmission(ticket);
            }
        } catch {
            if (version === admissionVersion) joinMessage('Не удалось подключиться. Проверь сеть и повтори вход.');
        } finally {
            if (version === admissionVersion) el('join-session-btn').disabled = false;
        }
    }

    window.joinSession = function () {
        const code = (el('session-code-input').value || '').trim().toUpperCase();
        const errEl = el('session-join-error');
        errEl.style.display = 'none';
        if (!code) return;
        if (!currentUser) {
            errEl.textContent = 'Нужно войти в аккаунт, чтобы присоединиться к сессии.';
            errEl.style.display = 'block';
            return;
        }
        if (SessionAdmission.enabled) return requestAdmission(code);
        joinSessionInternal(code, false);
    };

    function joinSessionInternal(code, silent) {
        const user = currentUser;
        const version = admissionVersion;
        const session = db.collection('sessions').doc(code);
        return (SessionAdmission.enabled ? session.get({ source: 'server' }) : session.get()).then(doc => {
            if (user !== currentUser || version !== admissionVersion) return;
            if (!doc.exists || doc.data().status !== 'active') {
                if (!silent) {
                    const errEl = el('session-join-error');
                    errEl.textContent = 'Сессия с таким кодом не найдена или закрыта.';
                    errEl.style.display = 'block';
                }
                localStorage.removeItem(SESSION_KEY);
                return;
            }
            if ((doc.data().kicked || {}).hasOwnProperty(currentUser.uid)) {
                localStorage.removeItem(SESSION_KEY);
                const errEl = el('session-join-error');
                errEl.textContent = '🚪 Мастер исключил тебя из этой сессии. Войти снова можно, только если мастер тебя вернёт.';
                errEl.style.color = '';
                errEl.style.display = 'block';
                return;
            }
            function rememberMembership() {
                waitingForClock = true;
                if(currentSessionCode!==code)closeNpcTrade();
                currentSessionCode = code;
                localStorage.setItem(SESSION_KEY, code);
                linkCharacterSession();
            }
            if (SessionAdmission.enabled) {
                if (!Object.hasOwn(doc.data().participants || {}, currentUser.uid)) {
                    localStorage.removeItem(SESSION_KEY);
                    joinMessage(admissionMessages.unavailable);
                    return;
                }
                joinMessage('');
            } else rememberMembership();

            // Берём текущие показатели прямо из листа персонажа, чтобы не мигать нулями
            const curHp = Number((el('cur-hp') || {}).value) || 0;
            const curMp = Number((el('cur-mp') || {}).value) || 0;
            const maxHp = Number((el('max-hp') || {}).value) || 0;
            const maxMp = Number((el('max-mp') || {}).value) || 0;
            const name = (el('char-name') || {}).value || 'Без имени';

            // Предупреждение (не блокировка) о совпадении имени с ДРУГИМ игроком — иначе в
            // боевом журнале не разобрать, кто есть кто ("два Довакина"). Не блокируем вход, т.к.
            // это может быть просто переподключение того же игрока после сбоя — сверяем по uid,
            // не по факту самого имени у себя же.
            const existingParticipants = doc.data().participants || {};
            const nameTaken = Object.keys(existingParticipants).some(uid =>
                uid !== currentUser.uid && (existingParticipants[uid].name || '') === name);
            if (nameTaken && !silent) {
                const errEl = el('session-join-error');
                errEl.textContent = `⚠ Внимание: в сессии уже есть другой игрок с именем «${name}» — в журнале будет трудно их различить. Рекомендуем изменить имя на вкладке "Главная".`;
                errEl.style.color = '#e67e22';
                errEl.style.display = 'block';
            }

            // Пишем поля по отдельности: раньше запись игрока заменялась целиком, и при каждом входе/перезагрузке
            // стиралась очередь от мастера (pendingStatusEffects: болезни, статусы, заказы, команды) и прочие поля.
            const patch = {};
            const pref = 'participants.' + currentUser.uid + '.';
            Object.assign(patch, { [pref + 'name']: name, [pref + 'curHp']: curHp, [pref + 'curMp']: curMp, [pref + 'maxHp']: maxHp, [pref + 'maxMp']: maxMp, [pref + 'updatedAt']: firebase.firestore.FieldValue.serverTimestamp() });
            // Аватар сразу при входе — иначе он появлялся в отряде только после следующего сохранения листа.
            if (typeof window.getPortraitThumb === 'function') patch[pref + 'portraitThumb'] = window.getPortraitThumb();
            const visual=window.MareSharedActor?.fromSheet(window.stBuildSheet?.());if(visual)patch[pref+'sceneActorProfile']=visual;
            // Новый в сессии игрок стоит на текущем дне партии — от этой точки считаются его «Следующий день» (bumpGameDayCounter).
            if (!(doc.data().gameDayByUid || {}).hasOwnProperty(currentUser.uid)) patch['gameDayByUid.' + currentUser.uid] = parseInt(doc.data().worldMode==='individual'?doc.data().gameDayCounter:doc.data().gameDayPlayerMax) || 0;

            return session.update(patch).then(() => {
                if (user !== currentUser || version !== admissionVersion) return;
                if (SessionAdmission.enabled) {
                    rememberMembership();
                    localStorage.removeItem(ticketKey());
                }
                el('session-join-block').style.display = 'none';
                el('session-active-block').style.display = 'block';
                el('session-code-display').textContent = code;
                subscribeToSession(code);
            });
        }).catch(e => {
            if (user !== currentUser || version !== admissionVersion) return;
            if (SessionAdmission.enabled && e.code === 'permission-denied') {
                localStorage.removeItem(SESSION_KEY);
                localStorage.removeItem(ticketKey());
            }
            joinMessage(admissionMessages.unavailable);
        });
    }

    function showKickedNotice() {
        const n = el('session-join-error');
        if (n) { n.textContent = '🚪 Мастер исключил тебя из этой сессии. Персонаж и вещи остались при тебе.'; n.style.color = ''; n.style.display = 'block'; }
        if (typeof window.stNotify === 'function') window.stNotify('🚪 Тебя исключили из сессии', 'Мастер исключил тебя из сессии.');
        alert('Мастер исключил тебя из сессии. Персонаж и вещи остались при тебе.');
    }

    window.leaveSession = function () {
        if (!currentSessionCode || !currentUser) return;
        db.collection('sessions').doc(currentSessionCode).update({
            ['participants.' + currentUser.uid]: firebase.firestore.FieldValue.delete()
        }).catch(() => {});
        if (unsubSession) { unsubSession(); unsubSession = null; }
        closeNpcTrade();currentSessionCode = null;
        linkCharacterSession();
        waitingForClock = false;
        window.renderRemoteBattleStep?.(null,null);
        lastSessionData = null;   // раньше после выхода «старая» сессия оставалась в getSessionData()
        localStorage.removeItem(SESSION_KEY);
        el('party-clock').hidden = true;
        el('party-date').hidden = true;
        window.updateWeatherDisplay?.();
        if (typeof window.updateCombatDock === 'function') window.updateCombatDock();
        if (typeof window.renderPartyStash === 'function') window.renderPartyStash();
        el('session-active-block').style.display = 'none';
        el('session-join-block').style.display = 'block';
        el('session-code-input').value = '';
        window.dispatchEvent(new Event('mare-scene-state-changed'));
    };

    // Когда вкладка браузера свёрнута/неактивна, живые слушатели Firestore продолжают получать
    // snapshot-ы, обновлять DOM и жрать батарею — хотя игрок в этот момент физически не смотрит
    // на страницу. Отписываемся на visibilitychange, переподписываемся обратно при возврате.
    // CloudSync.saveCharacter() от этого НЕ зависит (пишет напрямую через db.collection(...).set(),
    // не через listener) — автосохранение продолжает работать даже со свёрнутой вкладкой.
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
            if (currentSessionCode) waitingForClock = true;
            if (unsubSession) { unsubSession(); unsubSession = null; }
            if (unsubSelfGmFields) { unsubSelfGmFields(); unsubSelfGmFields = null; }
            if (cloudDataReady && currentUser) awaitingOwnDoc = true; // пока вкладка в фоне, лист могли поменять с другого устройства
        } else {
            if (currentUser && !unsubSelfGmFields) subscribeToOwnGmFields(currentUser.uid);
            if (currentSessionCode && !unsubSession) subscribeToSession(currentSessionCode);
        }
    });

    function subscribeToSession(code) {
        if (unsubSession) unsubSession();
        waitingForClock = true;
        unsubSession = db.collection('sessions').doc(code).onSnapshot({ includeMetadataChanges: true }, doc => {
            if (code !== currentSessionCode) return;
            if (doc.metadata?.fromCache) {
                waitingForClock = true;
                if (playerSupernaturalState?.werewolf?.isTransformed) renderSupernaturalStatusPlayer();
                return;
            }
            if (!doc.exists || (doc.data() || {}).status === 'closed') {
                // Сессию закрыл/удалил мастер. Раньше при status:'closed' игрок оставался «в сессии» и мог брать из сундука,
                // который мастер уже перенёс в новую сессию (дубль вещей и золота).
                const wasClosed = doc.exists;
                window.leaveSession();
                if (wasClosed) { const n = el('session-join-error'); if (n) { n.textContent = 'Мастер закрыл сессию.'; n.style.display = 'block'; } }
                return;
            }
            if (currentUser && ((doc.data() || {}).kicked || {}).hasOwnProperty(currentUser.uid)) {
                // Мастер выгнал игрока из сессии: выходим у себя. Лист персонажа остаётся как был.
                window.leaveSession();
                showKickedNotice();
                return;
            }
            const resumed = waitingForClock;
            waitingForClock = false;
            renderSession(doc.data(), resumed);
            if (resumed) window.dispatchEvent(new Event('party-clock-ready'));
        }, error => {
            if (!SessionAdmission.enabled || error.code !== 'permission-denied') return console.error(error);
            if (currentSessionCode === code) {
                window.leaveSession();
                joinMessage('Доступ прекращён. Сессия закрыта или мастер исключил тебя.');
            }
        });
    }

    // Индикатор "мастер онлайн/отошёл" — по heartbeat, который gm.js пишет раз в 20 сек, пока
    // открыта вкладка с активной сессией (см. enterSessionView/sendHeartbeat в gm.js).
    function renderGmOnlineIndicator(gmLastSeen) {
        const el2 = el('gm-online-indicator');
        if (!el2) return;
        if (!gmLastSeen || !gmLastSeen.toMillis) { el2.textContent = ''; return; }
        const secAgo = (Date.now() - gmLastSeen.toMillis()) / 1000;
        el2.textContent = secAgo < 60 ? '🟢 мастер онлайн' : '⚪ мастер отошёл';
    }

    // Отображение статуса похода/лагеря — переключает видимость "разбить"/"уже разбит" блоков.
    function renderCampStatus(campState) {
        const statusEl = el('camp-status-display');
        const deployEl = el('camp-deploy-controls');
        const activeEl = el('camp-active-controls');
        if (!statusEl || !deployEl || !activeEl) return;
        const active = campState && campState.active;
        deployEl.style.display = active ? 'none' : 'block';
        activeEl.style.display = active ? 'block' : 'none';
        if (!active) { statusEl.textContent = ''; return; }
        statusEl.innerHTML = `Лагерь разбит (${campState.deployedBy || '?'})${campState.isMagicallySafe ? ' · 🔮 магически безопасен' : (campState.hasTent ? ' · палатка и костёр' : '')}`;
    }

    // ---------- Шёпот от мастера (ответ на шёпот игрока) ----------
    // Мастер пишет в sessions/{code}.gmWhispers записи {id, ts, toUid, toName, text}. Игрок видит
    // только адресованные ему (toUid === его uid). Как и шёпот игрока мастеру, это интерфейсное
    // разделение, а не криптографическая приватность — документ сессии читаем любым участником.
    let _lastGmWhisperToastTs = 0;
    function gmWhisperSeenKey() { return 'skyrim_gm_whisper_seen_' + (currentSessionCode || ''); }

    window.markGmWhispersSeen = function () {
        const mine = ((lastSessionData && lastSessionData.gmWhispers) || []).filter(w => currentUser && w.toUid === currentUser.uid);
        const maxTs = mine.reduce((m, w) => Math.max(m, w.ts || 0), 0);
        try { localStorage.setItem(gmWhisperSeenKey(), String(maxTs)); } catch (e) {}
        const toast = document.getElementById('gm-whisper-toast');
        if (toast) toast.style.display = 'none';
        renderGmWhispersInbox((lastSessionData && lastSessionData.gmWhispers) || []);
    };

    function renderGmWhispersInbox(all) {
        if (!currentUser) return;
        const mine = all.filter(w => w.toUid === currentUser.uid).sort((a, b) => (a.ts || 0) - (b.ts || 0));
        let seen = 0;
        try { seen = parseInt(localStorage.getItem(gmWhisperSeenKey())) || 0; } catch (e) {}
        const unread = mine.filter(w => (w.ts || 0) > seen);
        if (window._gmWhisperUnreadPrev !== undefined && unread.length > window._gmWhisperUnreadPrev) window.stNotify('Шёпот от мастера', unread[unread.length - 1].text || '');
        window._gmWhisperUnreadPrev = unread.length;

        const box = el('gm-whispers-inbox');
        if (box) {
            if (!mine.length) { box.innerHTML = ''; }
            else {
                box.innerHTML = '<div style="font-size:13px; opacity:.8; margin-bottom:2px;">🤫 Шёпот от мастера' +
                    (unread.length ? ` — <strong style="color:var(--accent-color);">новых: ${unread.length}</strong> <button style="width:auto; padding:1px 8px; font-size:12px;" onclick="markGmWhispersSeen()">Прочитано</button>` : '') + '</div>' +
                    mine.slice(-8).map(w => {
                        const isNew = (w.ts || 0) > seen;
                        const time = w.ts ? new Date(w.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
                        return `<div class="log-entry" style="${isNew ? 'border-left:3px solid var(--accent-color); padding-left:6px;' : ''}"><span class="log-time">${time}</span><span class="log-author">Мастер:</span> ${escapeHtml(w.text || '')}</div>`;
                    }).join('');
            }
        }

        // Неблокирующее уведомление — игрок может сидеть на другой вкладке и не видеть панель сессии.
        const newest = unread.length ? unread[unread.length - 1] : null;
        if (newest && (newest.ts || 0) > _lastGmWhisperToastTs) {
            _lastGmWhisperToastTs = newest.ts || 0;
            let toast = document.getElementById('gm-whisper-toast');
            if (!toast) {
                toast = document.createElement('div');
                toast.id = 'gm-whisper-toast';
                toast.style.cssText = 'position:fixed; top:12px; right:12px; max-width:320px; z-index:9500; background:#241c10; border:1px solid #765d35; border-radius:6px; padding:10px 12px; color:#f0e6d2; font-size:14px; box-shadow:0 8px 24px rgba(0,0,0,.5); cursor:pointer;';
                toast.onclick = window.markGmWhispersSeen;
                document.body.appendChild(toast);
            }
            toast.innerHTML = '🤫 <strong>Шёпот от мастера</strong>' + (unread.length > 1 ? ` (новых: ${unread.length})` : '') + '<br>' + escapeHtml(newest.text || '') + '<div style="opacity:.6; font-size:11px; margin-top:4px;">нажми, чтобы отметить прочитанным</div>';
            toast.style.display = 'block';
        }
    }

    // ---------- Шёпот между игроками ----------
    let _lastPlayerWhisperToastTs = 0;
    function playerWhisperSeenKey() { return 'skyrim_pl_whisper_seen_' + (currentSessionCode || ''); }
    function myPlayerWhispers(all) {
        return (all || []).filter(w => currentUser && (w.toUid === currentUser.uid || w.fromUid === currentUser.uid)).sort((a, b) => (a.ts || 0) - (b.ts || 0));
    }
    window.markPlayerWhispersSeen = function () {
        const incoming = myPlayerWhispers(lastSessionData && lastSessionData.playerWhispers).filter(w => w.toUid === currentUser.uid);
        try { localStorage.setItem(playerWhisperSeenKey(), String(incoming.reduce((m, w) => Math.max(m, w.ts || 0), 0))); } catch (e) {}
        const toast = document.getElementById('pl-whisper-toast'); if (toast) toast.style.display = 'none';
        renderPlayerWhispers((lastSessionData && lastSessionData.playerWhispers) || [], (lastSessionData && lastSessionData.participants) || {});
    };
    function renderPlayerWhispers(all, participants) {
        if (!currentUser) return;
        // список адресатов — остальные участники сессии (выбор сохраняется между обновлениями)
        const sel = el('pwhisper-target');
        if (sel) {
            const others = Object.keys(participants || {}).filter(uid => uid !== currentUser.uid);
            const sig = others.map(u => u + ':' + ((participants[u] || {}).name || '')).join('|');
            if (sel.getAttribute('data-sig') !== sig) {
                const prev = sel.value;
                sel.innerHTML = '<option value="">Кому…</option>' + others.map(u => `<option value="${escapeHtml(u)}">${escapeHtml((participants[u] || {}).name || 'Игрок')}</option>`).join('');
                if (others.includes(prev)) sel.value = prev;
                sel.setAttribute('data-sig', sig);
            }
        }
        const mine = myPlayerWhispers(all);
        let seen = 0;
        try { seen = parseInt(localStorage.getItem(playerWhisperSeenKey())) || 0; } catch (e) {}
        const unread = mine.filter(w => w.toUid === currentUser.uid && (w.ts || 0) > seen);
        const box = el('player-whispers-inbox');
        if (box) {
            box.innerHTML = !mine.length ? '' :
                '<div style="font-size:13px; opacity:.8; margin-bottom:2px;">🤫 Шёпот между игроками' +
                (unread.length ? ` — <strong style="color:var(--accent-color);">новых: ${unread.length}</strong> <button style="width:auto; padding:1px 8px; font-size:12px;" onclick="markPlayerWhispersSeen()">Прочитано</button>` : '') + '</div>' +
                mine.slice(-10).map(w => {
                    const incoming = w.toUid === currentUser.uid;
                    const isNew = incoming && (w.ts || 0) > seen;
                    const time = w.ts ? new Date(w.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
                    const who = incoming ? escapeHtml(w.fromName || 'Игрок') + ' → вам' : 'вы → ' + escapeHtml(w.toName || 'Игрок');
                    return `<div class="log-entry" style="${isNew ? 'border-left:3px solid var(--accent-color); padding-left:6px;' : ''}"><span class="log-time">${time}</span><span class="log-author">${who}:</span> ${escapeHtml(w.text || '')}</div>`;
                }).join('');
        }
        const newest = unread.length ? unread[unread.length - 1] : null;
        if (newest && (newest.ts || 0) > _lastPlayerWhisperToastTs) {
            _lastPlayerWhisperToastTs = newest.ts || 0;
            let toast = document.getElementById('pl-whisper-toast');
            if (!toast) {
                toast = document.createElement('div');
                toast.id = 'pl-whisper-toast';
                toast.style.cssText = 'position:fixed; top:70px; right:12px; max-width:320px; z-index:9500; background:#241c10; border:1px solid #765d35; border-radius:6px; padding:10px 12px; color:#f0e6d2; font-size:14px; box-shadow:0 4px 16px rgba(0,0,0,.5); cursor:pointer;';
                toast.onclick = window.markPlayerWhispersSeen;
                document.body.appendChild(toast);
            }
            toast.innerHTML = '🤫 <strong>' + escapeHtml(newest.fromName || 'Игрок') + ' шепчет вам</strong>' + (unread.length > 1 ? ` (новых: ${unread.length})` : '') + '<br>' + escapeHtml(newest.text || '');
            toast.style.display = 'block';
        }
    }

    // 6.2: «мастер что-то сделал». Раньше новая запись журнала проходила незаметно, если смотришь в другую вкладку.
    // Сравниваем длину combatLog с прошлой отрисовкой ТОЙ ЖЕ сессии: выросла — короткий звук + вибро. Первая
    // отрисовка после входа и перерисовка без изменений молчат. Свои же записи не пикают (иначе бы пикало на каждое действие).
    const ST_BEEP = 'data:audio/wav;base64,UklGRtQEAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YbAEAACAudjOoGQ0J0N6tNXPpWo5KEB1rtLQqW89KT1vqc/RrXVCKztqo8zRsXpGLTlmnsjRtH9LLzhhmcTQt4VQMTZdk8DPuopVNDZZjrzOvI5aNzVWibjNvpNfOjVThLTLwJdkPTZQgK/JwZtpQTZNe6vHwp9tRTdLdqbEwqJySDhJcqLBw6V3TDpHbp2+wqh7UDtGapm7wquAVT1FZ5S4wa2EWUBEZJC0wK+IXUJEYYyxv7GLYUVEXoetvrKPZUhEW4OpvLOSaUtEWYCmurSVbU5FV3yiuLSYcVFGVnietrSbdVRHVHWas7SdeVdJU3KXsbSffFtKUm+TrrOhf15MUmyPq7Ojg2JOUmqMqLKkhmVQUmiJpbCliWhTUmaFoq+mi2xVUmSCn62mjm9YU2N/nKunkHJaVGJ9mamnknVdVWF6lqemlHhgVmB4k6WmlXpiWF92kKOlln1lWV90jqGll4BoW19yi56kmIJqXV9wiJyjmYRtX2BvhpqhmYZvYWBuhJegmodyY2FtgZWemol0ZWJsgJOdmYp2Z2NsfpCbmYt5aWRrfI6ZmIx7a2Vre4yXmI18bWdreYqVl45+b2hseIiUlo5/cWpsd4aSlY6Bc2ttd4WQlI6CdW1udoOOko6Dd29udoKMkY2EeHBvdoGLj42EenJwdoCJjoyFe3Rydn+HjIuFfHVzdn6Gi4uFfXd0d32FiYmFfnh2eH2EiIiFf3p3eH2ChoeEf3t4eX2ChYaEgHx6en2BhIWDgH17e32Ag4OCgH59fX6AgYKBgH9+fn+AgIGAgH9/f3+/2atcKTuDyNSdTidGks/NjUMpU6HUxH46LWKu1bhvMzRxudSsYS48gMLQnlQtR47JypBJLlOczsKBQDFhqNC3czk3brPPrGY0P3y8zJ9ZMkiKw8eSTjJUl8i/hEY1YKPKtnc/Om2uyqtqOkF6t8igXjhKh73Dk1Q4VJPCvIZLOl+exbR6RT5rqMWqbkBEd7HDoGM9TIO4v5RZPVWPvLmJUT5fmr+yfUpCaqPAqXJFR3arvp9nQ06BsruVXkJXi7e2ilZDYJa6r4BQRmqfuqh1S0t0prqfa0hRfqy3lWNHWIixsotbSGGStK2CVUpqmrWmeFFOc6G1nm9OVHynspVnTVqGrK+MYE1ijq+qg1pPapawo3tWUnKdsJxzU1d7oq6Va1Jdg6arjWVSY4uppoVfVGuSqqF9W1dymKqbdllbep2plG9XYIGhpo1pV2WIpKOGZFhsjqWef2BbcpSlmXheXnmZpJNyXWN/nKKMbVxohp+fhmldbYugm4BlX3OQoJZ6Y2J5lJ+RdWJmfpedjHFiaoSZm4ZtYm+Im5eBamR0jZuTfGhneZCaj3hnan2TmYt0Z22ClJaGcWhxhpWTgm9pdYmWkH5ta3mMlY16bG59jpSJd2xwgZCShXVtdISQj4JzbneHkI1/cnB6iZCKfHFyfYqPh3pxdICLjYR4cnaCjIuCd3N5hIuJgHZ0e4WLh352dn2GioV8dnh/h4iDe3d6gYeHgXp4e4KGhYB6eX2DhoR/e3p+g4WCfnt8f4ODgX58fYCCgoB+fX6AgYGAfn5/gIGAf39/f4A=';
    let stLogSession = null, stLogLen = null;
    function stSoundOn() { try { return localStorage.getItem('skyrim_session_sound') === '1'; } catch (e) { return false; } }
    window.stToggleSound = function () {
        try { localStorage.setItem('skyrim_session_sound', stSoundOn() ? '0' : '1'); } catch (e) { }
        stUpdateSoundBtn();
        if (stSoundOn()) stPlayBeep(); // клик — это жест пользователя: заодно «разблокируем» автовоспроизведение звука
    };
    function stUpdateSoundBtn() { const b = el('btn-sound'); if (b) b.textContent = stSoundOn() ? '🔔 Звук при изменении в сессии: вкл' : '🔕 Звук при изменении в сессии'; }
    function stPlayBeep() {
        try { const a = new Audio(ST_BEEP); const p = a.play(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
        try { if (navigator.vibrate) navigator.vibrate([80]); } catch (e) { }
    }
    window.stPlayBeep = stPlayBeep;
    function stCheckLogGrowth(log) {
        if (stLogSession !== currentSessionCode) { stLogSession = currentSessionCode; stLogLen = null; }
        const len = log.length;
        const prev = stLogLen;
        stLogLen = len;
        if (prev === null || len <= prev || !stSoundOn()) return;
        const me = ((el('char-name') || {}).value || '').trim();
        const fresh = log.slice(prev);
        if (me && fresh.every(e => (e.author || '') === me)) return;
        stPlayBeep();
    }
    document.addEventListener('DOMContentLoaded', stUpdateSoundBtn);
    setTimeout(stUpdateSoundBtn, 0);

    let calendarSyncBusy=false,calendarSyncKey='',calendarActiveKey='',calendarPendingKey='',calendarRetryKey='',calendarRetryCount=0,calendarRetryTimer=null;
    const calendarKey=(data,uid,code)=>uid+'|'+code+'|'+(Number(GameClock.heroData(data,uid).gameDayCounter)||0)+'|'+JSON.stringify(data.partyDateAnchor||null);
    async function syncWorldCalendar(data){
        const code=currentSessionCode,uid=currentUser?.uid;
        if(!code||!uid||!cloudDataReady||awaitingOwnDoc||sheetIsStale||waitingForClock||data?.worldMode!=='individual')return;
        const key=calendarKey(data,uid,code);
        // A newer date may arrive while the previous write's acknowledgement
        // is pending. Remember it instead of relying on an unrelated snapshot.
        if(calendarSyncBusy){if(key!==calendarActiveKey)calendarPendingKey=key;return;}
        if(calendarSyncKey===key)return;
        if(calendarRetryKey!==key){calendarRetryKey=key;calendarRetryCount=0;clearTimeout(calendarRetryTimer);calendarRetryTimer=null;}
        calendarSyncBusy=true;calendarActiveKey=key;
        try{
            if(saveInFlight)await sheetWrite;
            if(pendingSave||window._dirty){window.stForceSave();await sheetWrite;}
            const session=db.collection('sessions').doc(code),ref=db.collection('characters').doc(uid);
            const done=await db.runTransaction(async tx=>{
                const party=(await tx.get(session)).data(),sheet=(await tx.get(ref)).data();
                if(currentSessionCode!==code||currentUser?.uid!==uid||!MareSceneSession.isMember(party,uid)||party.worldMode!=='individual'||!sheet?.creationState?.done)return false;
                const patch=MareCalendar.plan(sheet,GameClock.heroData(party,uid),code,uid);if(patch)tx.update(ref,Object.keys(patch).length===1?patch:MareRest.stamped(sheet,patch,'calendar-'+code+'-'+(party.gameDayCounter||0)));
                return calendarKey(party,uid,code);
            });
            if(done&&currentSessionCode===code&&currentUser?.uid===uid){calendarSyncKey=done;calendarRetryCount=0;clearTimeout(calendarRetryTimer);calendarRetryTimer=null;}
        }catch(e){
            // The SDK can exhaust all its optimistic transaction retries while
            // several tabs are saving. A fresh read can safely catch up the
            // calendar (MareCalendar.plan is idempotent for a day counter).
            const contention=e?.code==='aborted'||e?.code==='firestore/aborted'||e?.message==='transaction contention';
            if(contention&&currentSessionCode===code&&currentUser?.uid===uid&&calendarRetryCount<3){
                clearTimeout(calendarRetryTimer);
                const delay=250*2**calendarRetryCount++;
                calendarRetryTimer=setTimeout(()=>{calendarRetryTimer=null;if(currentSessionCode===code&&currentUser?.uid===uid&&lastSessionData?.worldMode==='individual')syncWorldCalendar(lastSessionData);},delay);
            }else console.error('Не удалось синхронизировать общий календарь:',e);
        }
        finally{
            calendarSyncBusy=false;calendarActiveKey='';
            const pending=calendarPendingKey;calendarPendingKey='';
            const latest=lastSessionData,latestCode=currentSessionCode,latestUid=currentUser?.uid;
            if(pending&&latest?.worldMode==='individual'&&latestCode&&latestUid&&lastSceneDataCode===latestCode){
                const nextKey=calendarKey(latest,latestUid,latestCode);
                if(nextKey!==calendarSyncKey&&!(calendarRetryTimer&&calendarRetryKey===nextKey))queueMicrotask(()=>syncWorldCalendar(lastSessionData));
            }
        }
    }
    function renderSession(data, resumed) {
        // Выгнанных мастером не показываем в отряде, даже если запоздавшая запись снова создала их строку.
        Object.keys(data.kicked || {}).forEach(uid => { if (data.participants) delete data.participants[uid]; });
        const heroClock=GameClock.heroData(data,currentUser?.uid);
        const dateLabel = GameClock.dateLabel(heroClock);
        if (el('party-date-label').textContent !== dateLabel) el('party-date-label').textContent = dateLabel;
        el('party-date').hidden = false;
        const clockChanged = resumed || GameClock.heroNow(lastSessionData,currentUser?.uid) !== GameClock.heroNow(data,currentUser?.uid);
        lastSessionData = data;
        lastSceneDataCode = currentSessionCode;
        if(data.worldMode==='individual')syncWorldCalendar(data);
        if (cloudDataReady && window.syncCounterLives?.(data)) window.stForceSave?.();
        if (clockChanged) {
            el('party-clock').hidden = GameClock.now(heroClock) === null;
            el('party-clock').textContent = '🕐 ' + (GameClock.personalEnabled(data)?'Личное: ':'') + GameClock.label(heroClock);
            if (playerSupernaturalState?.vampirism) renderSupernaturalStatusPlayer();
        }
        if (clockChanged && playerSupernaturalState?.werewolf?.isTransformed) {
            if (!syncWolfClock()) {
                renderSupernaturalStatusPlayer();
                if (resumed) { updateAll(); renderAttackActionSelect(); renderPowersPanel(); }
            }
        }
        try { if (window.Estate) window.Estate.onSession(data); } catch (e) { console.error(e); }
        stCheckLogGrowth(data.combatLog || []);
        if (typeof window.updateCombatDock === 'function') window.updateCombatDock();
        renderPlayerWhispers(data.playerWhispers || [], data.participants || {});
        if (typeof window.renderPartyStash === 'function') window.renderPartyStash(data);
        renderOoc(data.oocChat || []);
        updateNotifyButton();
        const heroLocation=window.MareCitySession?window.MareCitySession.location(data,currentUser?.uid):data.partyPos;
        if (typeof window.onPartyPosChanged === 'function') window.onPartyPosChanged(heroLocation, currentSessionCode);
        renderPollModal(data.polls || {});
        renderGmOnlineIndicator(data.gmLastSeen);
        renderCampStatus(data.campState);
        renderGmWhispersInbox(data.gmWhispers || []);
        renderParty(data.participants || {});
        renderJournal(data.journal || {}, { hold: heroLocation?.hold || data.currentHold || '' });
        if (typeof window.processTrades === 'function') window.processTrades(data.trades || {});
        if (typeof window.processCraftOrderClaims === 'function') { try { window.processCraftOrderClaims(data.craftOrderClaims || {}); } catch (e) { console.error(e); } }
        const unrelated=window.MareSceneSession.unrelatedDungeon(data,currentUser?.uid);
        renderPlayerDungeon(unrelated?null:data.currentDungeon || null,data);
        renderEnemies(unrelated?[]:data.enemies || []);
        renderInitiative(unrelated?[]:data.initiative || []);
        window.renderRemoteBattleStep?.(data,currentUser?.uid);
        renderLog(data.combatLog || []);
        if (typeof window.renderAttackTargetSelect === 'function') window.renderAttackTargetSelect();
        if (typeof window.updateWeatherDisplay === 'function') window.updateWeatherDisplay();
        if (typeof window.renderCorpseRaiseSelect === 'function') window.renderCorpseRaiseSelect();
        if (typeof window.processSoulTraps === 'function') { try { window.processSoulTraps(data); } catch (e) { console.error(e); } }
        if (typeof window.plOnSession === 'function') { try { window.plOnSession(); } catch (e) { console.error(e); } }
        if (typeof window.cuOnSession === 'function') { try { window.cuOnSession(); } catch (e) { console.error(e); } }
        if (typeof window.renderBuyList === 'function') window.renderBuyList();
        if (typeof window.renderSellList === 'function') window.renderSellList();
        if (typeof window.renderGroupCheckPlayerPanel === 'function') window.renderGroupCheckPlayerPanel();
        if (typeof window.renderHelpAllySelect === 'function') window.renderHelpAllySelect();
        { // Коллегия бардов: панель «Особые способности» зависит от того, кто играет / кто воодушевлён / кто в сессии
            const sig = JSON.stringify([data.bardSong && data.bardSong.uid, Object.keys(data.inspire || {}), Object.keys(data.participants || {}), (data.enemies || []).map(e => e.id + ':' + ((e.curHp || 0) > 0 ? 1 : 0) + (e.raised ? 'r' : '')), data.sessionTurnCounter || 0]);
            if (sig !== window._bardSig) { window._bardSig = sig; if (typeof window.renderPowersPanel === 'function') window.renderPowersPanel(); }
        }
        if (typeof window.renderTradeSelects === 'function') window.renderTradeSelects();

        // Мастер мог наложить статус-эффект (паралич/страх и т.п.) атакой — он приходит через
        // сессию (у игрока нет живого листенера на свой собственный документ персонажа).
        // Применяем один раз и сразу же чистим очередь в сессии, чтобы не наложить повторно.
        processMyPendingEffects(data);
        if (cloudDataReady && typeof window.syncSessionTurns === 'function') window.syncSessionTurns(data, currentSessionCode);
        window.dispatchEvent(new Event('mare-scene-state-changed'));
    }
    // ТЗ-2, эпик 2.4: «Вы в: [Данж]» и кнопки обыска оставшихся контейнеров.
    let _lastDungeonOpenedAt = null;
    function renderPlayerDungeon(dungeon,data) {
        const status = el('player-dungeon-status');
        if (!status) return;
        if (!dungeon) { status.style.display = 'none'; _lastDungeonOpenedAt = null; return; }
        status.style.display = 'block';
        el('player-dungeon-name').textContent = dungeon.name || '—';
        // Новый данж — один раз сказать игроку (и в фоне, если вкладка свёрнута). При первом снимке после входа не шумим.
        if (_lastDungeonOpenedAt !== null && dungeon.openedAt !== _lastDungeonOpenedAt) {
            if (typeof window.alchToast === 'function') window.alchToast('🏰 Вы в: ' + escHtmlC(dungeon.name || 'данж'));
            if (typeof window.stNotify === 'function') window.stNotify('🏰 Мастер открыл данж', dungeon.name || '');
        }
        _lastDungeonOpenedAt = dungeon.openedAt || 0;
        const lootBox = el('player-dungeon-loot');
        const taken = dungeon.lootTaken || [];
        const remaining = (dungeon.items || []).filter(c => taken.indexOf(c.id) === -1);
        if (!remaining.length) { lootBox.innerHTML = '<div style="font-size:13px; opacity:.75;">Всё здесь обыскано.</div>'; return; }
        lootBox.innerHTML = remaining.map(c =>{
            const access=window.MareMapContainers?.canSearch(data,currentUser?.uid,c.id)||{ok:true};
            return '<button type="button" class="st-dungeon-search" '+(access.ok?'':'disabled title="'+escHtmlC(access.reason)+'" ')+'onclick="playerSearchContainer(\'' + jsqC(c.id) + '\')">🔍 ' + escHtmlC(c.label || 'Контейнер') + '</button>';
        }).join('');
    }
    function escHtmlC(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function jsqC(s) { return escHtmlC(String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); }

    // Очередь эффектов от мастера/союзников. Пока персонаж не загружен из облака, НЕ применяем и НЕ чистим —
    // иначе загрузка персонажа затирала эффект (болезнь, полученная, пока игрок был офлайн, терялась).
    // Кто последним ранил врага и кто его добил: добыча с трупа по умолчанию уходит убийце (gm.js, lootCorpse).
    // Если врага добил мастер (яд по ходу, массовый урон), убийцей считается последний ранивший игрок.
    function markEnemyHitBy(target, hurt, died) {
        if (!currentUser || !target) return;
        if (hurt || died) target.lastHitBy = currentUser.uid;
        if (died) target.killedBy = currentUser.uid;
    }

    // Мгновенные эффекты меняют ресурс листа. Нельзя сначала менять DOM, а
    // потом отдельно очищать очередь: два снимка/две вкладки лечат дважды, а
    // закрытие страницы между очисткой и сохранением теряет лечение.
    const instantInFlight = new Set(),instantRerun=new Set();
    // SDK может исчерпать свои попытки при одновременных изменениях сессии.
    // Держим очередь на сервере и даём конкурирующим записям завершиться.
    const instantContention = new Map();
    function isInstantEffect(e) { return !!(e && e.instant && !e.cmd && !e.remove); }
    // Страх/паралич от мастера требуют ровно одного спасброска. Простые статусы
    // без отдельных побочных действий можно зафиксировать вместе с очередью.
    function isSavingStatus(e) {
        return !!(e && !e.cmd && !e.instant && !e.remove && Number(e.save?.dc) > 0 &&
            !e.hp && !e.mp && !e.armor && !e.tempHp && !e.clearPositive && !e.ward &&
            !e.barrier && !e.sustainKey && !e.permanent && !e.undeadOnly &&
            !e.percentEffects?.length && !e.weight && !e.unarmedDmg && !e.fearImmune);
    }
    function isIncomingWard(e) {
        return !!(e && !e.cmd && !e.instant && !e.remove && Number(e.ward?.absorb) > 0 &&
            !e.hp && !e.mp && !e.tempHp && !e.clearPositive && !e.barrier && !e.sustainKey &&
            !e.undeadOnly && !e.save && !e.percentEffects?.length && !e.weight && !e.unarmedDmg && !e.fearImmune);
    }
    function isCurseSummonEffect(e) { return !!(e && e.cmd === 'curseSummon' && Array.isArray(e.summonIds)); }
    function isDamageNotice(e) { return !!(e && e.cmd==='damaged'); }
    function isAoeNotice(e) { return !!(e && e.cmd==='aoeHit'); }
    function isRewardCommand(e) { return !!(e && ['dungeonLoot','craftOrder'].includes(e.cmd)); }
    function isTimedIncoming(e) { return !!(e && !e.cmd && !e.instant); }
    function isDeathCommand(e) { return !!(e && e.cmd==='death' && ['addLives','loseItems','revive','allyRevive','fall'].includes(e.action)); }
    function isAtomicIncomingEffect(e) { return isInstantEffect(e) || isSavingStatus(e) || isIncomingWard(e) || isCurseSummonEffect(e) || isDamageNotice(e) || isAoeNotice(e) || isDeathCommand(e) || isTimedIncoming(e) || isRewardCommand(e); }

    async function processInstantEffects(uid, code) {
        const key = uid + ':' + code;
        if ((instantContention.get(key)?.until || 0) > Date.now()) return;
        if (instantInFlight.has(key)) { instantRerun.add(key); return; }
        instantInFlight.add(key);
        let retry = false,questProgress=false,retryDelay=2000;
        const stillHere = () => currentUser?.uid === uid && currentSessionCode === code && cloudDataReady;
        try {
            // Отправить уже начатые локальные правки до чтения сохранённых ХП/МП.
            if (window._dirty) window.stForceSave();
            window.CloudSync.flushSave();
            if (saveInFlight) await sheetWrite;
            if (!stillHere()) return;
            if (awaitingOwnDoc || sheetIsStale || saveInFlight || pendingSave || window._dirty) { retry = true; return; }
            const session = db.collection('sessions').doc(code);
            const character = db.collection('characters').doc(uid);
            const result = await db.runTransaction(async tx => {
                const party = (await tx.get(session)).data();
                const participant = party?.participants?.[uid];
                if (!participant || party.kicked?.[uid]) return null;
                // Берём только очередь на сервере внутри транзакции. Старый снимок
                // после её фиксации больше не может повторить лечение.
                const pending = (participant.pendingStatusEffects || []).filter(isAtomicIncomingEffect);
                const decisions=(party.questDecisions||[]).filter(d=>d?.uid===uid);
                if (!pending.length&&!decisions.length) return null;
                const sheet = (await tx.get(character)).data();
                if (!sheet || !Array.isArray(sheet.vitals) || sheet.vitals.length !== 4)
                    throw new Error('Лист недоступен для лечения.');
                const vitals = sheet.vitals.slice();
                const effects = Array.isArray(sheet.activeTimedEffects) ? sheet.activeTimedEffects.map(e => ({...e})) : [];
                const summons = (sheet.activeSummons || []).map(s=>({...s}));
                const pets=(sheet.pets||[]).map(p=>({...p})), inventory=(sheet.inventory||[]).map(it=>({...it}));
                let riding=!!sheet.riding, keeperLeft=typeof sheet.keeperBarrierLeft==='number'? sheet.keeperBarrierLeft : KEEPER_BARRIER_MAX;
                let gold=Number(sheet.gold)||0;
                const craftOrders=(sheet.craftOrders||[]).map(o=>({...o}));
                const quests=(sheet.playerQuests||[]).map(q=>({...q})),guilds={...(sheet.guildsData||{})};
                const questReceipts=new Set(participant.questDecisionReceipts||[]),questDone=[],guildRanks=[];
                let residentJobs=party.npcJobRequests||[],residentJobsChanged=false;
                let lives=sheet.lives==null||sheet.lives===''?50:Number(sheet.lives)||0;
                const death={...(sheet.deathState||{})};
                const skills=(sheet.skills||[]).slice(), progress={...(sheet.skillProgress||{})};
                let levelProgress=Number(sheet.levelUpProgress)||0;
                const applied = new Set(Array.isArray(participant.instantEffectReceipts) ? participant.instantEffectReceipts : []);
                const names = [], ignored = [], saves = [], wards = [], curseSummons = [], damageNotes = [], armorNotes = [], timedNames = [], removedNames = [], rewardNotes = [], saveLogs = [];
                const hurtPet=(pet,dmg)=>{pet.hp=Math.max(0,Math.min(pet.maxHp,(Number(pet.hp)||0)-dmg));if(pet.hp<=0){pet.dead=true;if(!pets.some(p=>p.rideable&&!p.dead))riding=false;}};
                for (const e of pending) {
                    if (e.id && applied.has(e.id)) continue;
                    if (e.id) applied.add(e.id);
                    if (isDeathCommand(e)) {
                        const who=sheet.name||'Игрок';
                        if(e.action==='addLives'){
                            lives=Math.max(0,lives+(parseInt(e.n)||0));damageNotes.push('Мастер изменил свободные жизни: '+lives+'.');
                        }else if(e.action==='loseItems'){
                            const worn=new Set(Object.values(sheet.equippedSlots||{}).filter(Boolean));
                            const pool=inventory.filter(it=>it?.count>0&&!worn.has(it.itemId)), lost=[];
                            const n=Math.max(1,parseInt(e.n)||(1+Math.floor(Math.random()*4)));
                            for(let k=0;k<n&&pool.length;k++){
                                const it=pool.splice(Math.floor(Math.random()*pool.length),1)[0],qty=it.count>1?Math.ceil(it.count/2):1;
                                lost.push(it.name+(qty>1?' ×'+qty:''));it.count-=qty;if(it.count<=0)inventory.splice(inventory.indexOf(it),1);
                            }
                            const text=' потеря вещей: '+(lost.join(', ')||'терять нечего');
                            saveLogs.push({...(e.id?{id:e.id}:{}),ts:Date.now(),author:who,text:'🎒 '+who+':'+text+'.'});damageNotes.push(text);
                        }else if(e.action==='revive'||e.action==='allyRevive'){
                            if(e.action==='revive'||death.fallen){
                                const wasFallen=!!death.fallen;
                                death.fallen=false;death.minimized=false;
                                if(e.action==='revive'&&wasFallen)death.deaths=(Number(death.deaths)||0)+1;
                                const mx=Number(vitals[2])||1,pct=e.action==='allyRevive'?(parseInt(e.hpPct)||50)/100:WAKE_HP_FRACTION;
                                vitals[0]=String(e.action==='allyRevive'?Math.max(1,Math.ceil(mx*pct)):Math.max(Number(vitals[0])||0,1,Math.ceil(mx*pct)));
                                saveLogs.push({...(e.id?{id:e.id}:{}),ts:Date.now(),author:who,text:`✨ ${who} возвращён(а) к жизни (ХП ${vitals[0]}/${mx}).`});
                                damageNotes.push('Ты возвращён(а) к жизни. ХП: '+vitals[0]);
                            }
                        }else if(e.action==='fall'){vitals[0]='0';damageNotes.push('Вся партия пала.');}
                        continue;
                    }
                    let noticeDmg=Number(e.dmg)||0;
                    if (isAoeNotice(e)) {
                        const source=e.from||'Площадное заклинание',who=sheet.name||'Игрок';
                        if(e.summonId){
                            const sm=summons.find(x=>x.id===e.summonId&&x.category!=='weapon'&&x.category!=='armor');
                            const pet=pets.find(x=>x.id===e.summonId&&!x.dead);
                            if(e.knock){damageNotes.push(source+': существо подброшено');continue;}
                            if(sm&&sm.curHp>0){
                                const res=e.final?0:(window.getSummonDefense(sm,effects).res[e.dmgType||'physical']||0);
                                const dmg=Math.max(0,Math.round(noticeDmg*(1-res/100)));
                                sm.curHp=Math.max(0,(Number(sm.curHp)||0)-dmg);damageNotes.push(`${source}: «${sm.name}» −${dmg} ХП.`);
                                if(sm.curHp<=0){
                                    const ret=sm.returnItem!==undefined?sm.returnItem:sm.permanent?'Кучка костей':null;
                                    if(ret){
                                        const it=inventory.find(x=>x.itemId===ret),base=(window.allItems||[]).find(x=>x.name===ret);
                                        if(it)it.count=(Number(it.count)||0)+1;
                                        else inventory.push({itemId:ret,name:ret,count:1,weight:base?.weight||1,category:base?.category||'Бытовые предметы',effect:base?.effect||'',price:base?.price||0});
                                    }
                                    summons.splice(summons.indexOf(sm),1);
                                    damageNotes.push(`«${sm.name}» погиб(ла).`);
                                }
                            }else if(pet&&noticeDmg>0){hurtPet(pet,noticeDmg);damageNotes.push(`${source}: «${pet.name}» −${noticeDmg} ХП.`);}
                            continue;
                        }
                        if(e.knock){
                            const entry={id:'eff-knock',name:source,effectName:'Подброшен',description:'Подброшен потоком воды: −2 к кубам',turnsRemaining:1,rollPenalty:-2};
                            const old=effects.find(s=>(s.effectName||s.name)===entry.effectName);
                            if(old)Object.assign(old,entry,{id:old.id});else effects.push(entry);
                            damageNotes.push(source+': −2 к кубам на ход');continue;
                        }
                        const res=Object.assign({},sheet.resistances||{});
                        if(e.dmgType==='physical')res.physical=window.StCombat.wardPhysicalResist({...sheet,activeTimedEffects:effects},code,party.sessionTickCounter,party,uid);
                        let dmg=Math.max(0,Math.round(noticeDmg*(1-window.StCombat.playerIncomingResist(res,e.dmgType||'physical')/100)));
                        if(dmg>0&&e.dmgType==='fire'&&sheet.sign==='lord')dmg+=2+Math.floor(Math.random()*6)+Math.floor(Math.random()*6);
                        let aoeWardAbsorbed=0;
                        const wi=effects.findIndex(s=>s?.ward&&(s.ward.left||0)>0&&s.turnsRemaining!==0&&!window.StCombat.wardExpired(s.ward,code,party.sessionTickCounter,party,uid));
                        if(dmg>0&&wi>=0){
                            const s=effects[wi],w=s.ward,absorbed=Math.min(dmg,Number(w.left)||0),left=w.left-absorbed;
                            dmg-=absorbed;aoeWardAbsorbed=absorbed;const before=Number(vitals[1])||0,max=Number(vitals[3])||0;
                            const gain=Math.max(0,Math.min(max-before,window.StCombat.wardManaGain(s,absorbed,!!sheet.perkStates?.['skill11-perk7-step1'])));
                            vitals[1]=String(before+gain);
                            if(left>0)effects[wi]={...s,ward:{...w,left}};else effects.splice(wi,1);
                            damageNotes.push(`Оберег: поглощено ${absorbed}${gain?', +'+gain+' МП':''}.`);
                        }
                        const wearsKeeper=Object.values(sheet.equippedSlots||{}).some(id=>id&&inventory.some(it=>it.itemId===id&&it.count>0&&String(it.name).replace(/\s*\[[^\]]+\]$/,'')==='Перчатки Хранителя'));
                        if(dmg>0&&keeperLeft>0&&sheet.chkDefensiveStance&&wearsKeeper){const ab=Math.min(dmg,keeperLeft);dmg-=ab;keeperLeft-=ab;damageNotes.push(`Барьер Хранителя: поглощено ${ab}.`);}
                        const horse=riding&&pets.find(p=>p.rideable&&!p.dead);
                        if(dmg>0&&horse){const toHorse=Math.min(Math.round(dmg*((window.PET_RIDING||{}).horseShare||.7)),Number(horse.hp)||0);dmg-=toHorse;hurtPet(horse,toHorse);damageNotes.push(`Лошадь «${horse.name}» приняла ${toHorse} ХП.`);}
                        const previousHp=Number(vitals[0])||0;vitals[0]=String(Math.max(0,previousHp-dmg));
                        damageNotes.push(`${source}: −${dmg} ХП.`);
                        const f=window.MareCombatFX,to=window.GridCore.tokenKey('p',uid),visual=[];
                        if(aoeWardAbsorbed>0)visual.push({from:'',to,kind:'ward'});
                        if(dmg>0||!aoeWardAbsorbed)visual.push({from:'',to,kind:f?.kind(e.dmgType,'area')||'magic',amount:previousHp-Number(vitals[0])});
                        saveLogs.push({...(e.id?{id:'aoe:'+e.id}:{}),ts:Date.now(),author:who,text:`💥 ${who}: ${source} — ${dmg} ХП после защиты.`,...(f?.list(party,visual)||{})});
                        noticeDmg=dmg;
                        if(!dmg)continue;
                    }
                    if (isDamageNotice(e) || isAoeNotice(e)) {
                        // ХП уже списаны мастером. Это сообщение лишь о проверке
                        // концентрации и опыте брони; они тоже должны быть одноразовыми.
                        if (noticeDmg>0 && (isAoeNotice(e)||!e.ts || Date.now()-e.ts<120000)) {
                            const i=effects.findIndex(s=>s?.concentration&&(s.turnsRemaining>0||s.turnsRemaining==null||s.turnsRemaining===Infinity));
                            if(i>=0){
                                const s=effects[i], stat=s.concSchool==='illus'?'wis':'con', mod=Math.floor(((Number(sheet.effectiveStats?.[stat])||10)-10)/2), dc=10+(Number(s.concTier)||1);
                                const adv=sheet.sign==='mage', r1=1+Math.floor(Math.random()*20),r2=adv?1+Math.floor(Math.random()*20):0,roll=Math.max(r1,r2),ok=roll+mod>=dc;
                                const who=sheet.name||'Игрок';
                                const text=`🧠 ${who}: концентрация на «${s.concSpell||s.effectName}» — д20 ${adv?`${r1}/${r2} (преимущество «Мага») → ${roll}`:roll}${mod>=0?'+':''}${mod} = ${roll+mod} против ${dc}: ${ok?'удержал(а)':'сорвалось, эффект снят'}.`;
                                saveLogs.push({...(e.id?{id:e.id}:{}),ts:Date.now(),author:who,text});
                                damageNotes.push(text);if(!ok)effects.splice(i,1);
                            }
                        }
                        if (!e.dmgType || e.dmgType==='physical') {
                            for (const cls of wornArmorClasses(sheet.inventory||[],sheet.equippedSlots||{},sheet.armorClass)) {
                                const name=cls==='heavy'?'Тяжелая броня':'Легкая броня',i=skillNames.indexOf(name);
                                if(i<0||!skills.length)continue;
                                const raw=Number(skills[i])||10,own=Math.min(SKILL_MAX,raw+((raceSkillBonuses[sheet.race]||{})[name]||0));
                                const needed=getSuccessesNeededForSkill(own);
                                const gain=effects.some(s=>s?.id==='eff-wellrested')?Math.round(ARMOR_HIT_PROGRESS*1.1*100)/100:ARMOR_HIT_PROGRESS;
                                progress[i]=Math.round(((Number(progress[i])||0)+gain)*100)/100;
                                armorNotes.push('На листе · '+name+' · попадание +'+gain);
                                if(progress[i]>=needed){
                                    progress[i]=Math.round((progress[i]-needed)*100)/100;
                                    if(raw<100){skills[i]=String(Math.min(100,raw+1));levelProgress++;damageNotes.push(`Навык «${name}» вырос.`);}
                                }
                            }
                        }
                        continue;
                    }
                    if (isCurseSummonEffect(e)) {
                        const allowed = new Set(e.summonIds), heal = e.enhanced ? 90 : 60, bonus = e.enhanced ? 70 : 50;
                        for (const s of summons) {
                            if (!allowed.has(s.id) || s.category==='weapon'||s.category==='armor'||!(Number(s.curHp)>0)||!(Number(s.maxHp)>0)) continue;
                            const before=Number(s.curHp);
                            s.curHp=Math.min(Number(s.maxHp),before+heal);
                            s.curseArmor={bonus,ownTurnsRemaining:4};
                            curseSummons.push(`${s.name}: +${s.curHp-before} ХП, +${bonus} брони на 4 собственных хода`);
                        }
                        continue;
                    }
                    if (isIncomingWard(e)) {
                        if (window.StCombat.wardExpired(e.ward, code, party.sessionTickCounter,party,uid)) { ignored.push(e.effectName + ' (срок истёк)'); continue; }
                        const entry = { id: 'eff-' + (e.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
                            name: e.name || 'Союзник', effectName: e.effectName, description: e.description || '',
                            turnsRemaining: e.effectName === 'Малый оберег' ? 1 : e.turnsRemaining || 1,
                            hp: 0, mp: 0, armor: e.armor || 0, speed: e.speed || 0, value: e.value || 0, percentEffects: [],
                            ward: { ...e.ward, left: e.ward.left ?? e.ward.absorb, ...(e.effectName === 'Малый оберег' && !Number.isFinite(e.ward.endsAtTick) ? {sessionCode:code, endsAtTick:(Number(party.sessionTickCounter)||0)+1} : {}) } };
                        const existing = effects.find(x => (x.effectName || x.name) === (entry.effectName || entry.name));
                        if (existing) Object.assign(existing, entry, { id: existing.id }); else effects.push(entry);
                        wards.push(e.effectName);
                        const fx=window.MareCombatFX?.log(party,'',window.GridCore.tokenKey('p',uid),'ward');
                        if(fx?.fx)saveLogs.push({...(e.id?{id:e.id}:{}),ts:Date.now(),author:sheet.name||'Игрок',text:'🔰 '+(sheet.name||'Игрок')+': оберег применён.',...fx});
                        continue;
                    }
                    if (isSavingStatus(e)) {
                        const labels = { con: 'Телосложения', wis: 'Мудрости', dex: 'Ловкости', str: 'Силы' };
                        const stat = labels[e.save.stat] ? e.save.stat : 'con';
                        const value = Number(sheet.effectiveStats?.[stat]) || Number(el('stat-' + stat)?.value) || 10;
                        const mod = Math.floor((value - 10) / 2), roll = 1 + Math.floor(Math.random() * 20);
                        const ok = roll + mod >= Number(e.save.dc);
                        const txt = `спасбросок ${labels[stat]} ${roll}${mod >= 0 ? '+' : ''}${mod}=${roll + mod} против СЛ ${e.save.dc}`;
                        const outcome = ok ? 'устоял(а)' : 'не устоял(а)';
                        const who = sheet.name || 'Игрок';
                        saveLogs.push({ ...(e.id ? { id: e.id } : {}), ts: Date.now(), author: who, text: `🛡 ${who}: «${e.effectName}» — ${txt} — ${outcome}.` });
                        saves.push(`${e.effectName} — ${txt}, ${outcome}`);
                        if (!ok) {
                            const entry = { id: 'eff-' + (e.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
                                name: e.name || 'Противник', effectName: e.effectName, description: e.description || '',
                                turnsRemaining: e.turnsRemaining || 1, hp: 0, mp: 0, armor: 0, speed: e.speed || 0,
                                value: e.value || 0, percentEffects: [] };
                            if (e.rollPenalty) entry.rollPenalty = e.rollPenalty;
                            if (e.fromGm) entry.fromGm = true;
                            const existing = effects.find(x => (x.effectName || x.name) === (entry.effectName || entry.name));
                            if (existing) Object.assign(existing, entry, { id: existing.id }); else effects.push(entry);
                        }
                        continue;
                    }
                    // Выданный мастером контейнер/заказ должен пережить закрытие листа.
                    if(isRewardCommand(e)){
                        if(e.cmd==='dungeonLoot'){
                            const names=mergeLootInventory(inventory,e);
                            gold+=parseInt(e.gold)||0;
                            rewardNotes.push('Мастер отдал «'+(e.label||'контейнер')+'»: '+[e.gold?e.gold+' зол.':'',...names].filter(Boolean).join(', '));
                        }else if(!craftOrders.some(o=>o.id===e.orderId)){
                            craftOrders.push({id:e.orderId,npc:e.npc,hold:e.hold||'',itemName:e.itemName,qty:parseInt(e.qty)||1,reward:parseInt(e.reward)||0,status:'active',shared:!!e.shared});
                            rewardNotes.push('Новый заказ от '+e.npc);
                        }
                        continue;
                    }
                    // Обычные длящиеся статусы, баффы и снятие поддержания.
                    // Они также фиксируются с квитанцией, иначе повтор ID
                    // после нового хода восстанавливает прежнюю длительность.
                    if(isTimedIncoming(e)){
                        if(e.undeadOnly&&!sheet.supernaturalState?.vampirism){ignored.push(e.effectName);continue;}
                        if(e.save?.dc){
                            const labels={con:'Телосложения',wis:'Мудрости',dex:'Ловкости',str:'Силы'};
                            const stat=labels[e.save.stat]?e.save.stat:'con',mod=Math.floor(((Number(sheet.effectiveStats?.[stat])||10)-10)/2),roll=1+Math.floor(Math.random()*20),ok=roll+mod>=e.save.dc;
                            const who=sheet.name||'Игрок',txt=`спасбросок ${labels[stat]} ${roll}${mod>=0?'+':''}${mod}=${roll+mod} против СЛ ${e.save.dc}`,outcome=ok?'устоял(а)':'не устоял(а)';
                            saveLogs.push({...(e.id?{id:e.id}:{}),ts:Date.now(),author:who,text:`🛡 ${who}: «${e.effectName}» — ${txt} — ${outcome}.`});
                            saves.push(`${e.effectName} — ${txt}, ${outcome}`);if(ok)continue;
                        }
                        if(e.ward&&window.StCombat.wardExpired(e.ward,code,party.sessionTickCounter,party,uid)){ignored.push(e.effectName+' (срок истёк)');continue;}
                        const sum=key=>effects.reduce((n,s)=>n+(!s?.plCircle||typeof plInCircle!=='function'||plInCircle(s)?Number(s?.[key])||0:0),0);
                        const oldHp=sum('hp'),oldMp=sum('mp');
                        let giveHp=0,tempGrant=0;
                        if(e.remove){
                            const before=effects.length;
                            for(let i=effects.length-1;i>=0;i--)if(e.sustainKey&&effects[i].sustainKey===e.sustainKey)effects.splice(i,1);
                            if(effects.length!==before)removedNames.push(e.effectName);
                        }else{
                            if(e.clearPositive){
                                const before=effects.length;
                                for(let i=effects.length-1;i>=0;i--)if(!isNegativeTimedEffect(effects[i]))effects.splice(i,1);
                                timedNames.push('снято положительных эффектов: '+(before-effects.length));
                            }
                            const entry={id:'eff-'+(e.id||Date.now().toString(36)+Math.random().toString(36).slice(2,6)),name:e.name||'Противник',
                                effectName:e.effectName,description:e.description||'',
                                turnsRemaining:(e.permanent||/^Болезнь:/.test(e.effectName||'')||e.turnsRemaining===Infinity)?null:(e.effectName==='Малый оберег'?1:e.turnsRemaining||1),
                                hp:Number(e.hp)||0,mp:Number(e.mp)||0,armor:Number(e.armor)||0,speed:Number(e.speed)||0,value:e.value||0,percentEffects:e.percentEffects||[]};
                            for(const k of ['rollPenalty','weight','unarmedDmg','fearImmune','tempHp','fromGm','barrier','sustainKey'])if(e[k])entry[k]=e[k];
                            if(e.ward?.absorb)entry.ward={...e.ward,left:e.ward.left??e.ward.absorb};
                            const existing=effects.find(s=>(s.effectName||s.name)===(entry.effectName||entry.name));
                            const hadTempSame=!!e.tempHp&&effects.some(s=>s.effectName===e.effectName&&s.tempHp&&(s.turnsRemaining>0||s.turnsRemaining==null));
                            giveHp=Math.max(0,entry.hp-(Number(existing?.hp)||0));
                            // Свежая команда создаёт новую версию эффекта даже при том же сроке.
                            // Иначе отложенный лист может принять её за прежнюю и перезаписать срок.
                            if (existing) {
                                Object.assign(existing, entry, { id: e.id ? entry.id : existing.id });
                            } else {
                                effects.push(entry);
                            }
                            if(e.tempHp&&!hadTempSame)tempGrant=Number(e.tempHp)||0;
                            timedNames.push(e.effectName);
                        }
                        const maxHp=Math.max(1,(Number(vitals[2])||1)+(sheet.locks?.[0]?0:sum('hp')-oldHp)),maxMp=Math.max(0,(Number(vitals[3])||0)+(sheet.locks?.[1]?0:sum('mp')-oldMp));
                        const curHp=Number(vitals[0])||0,curMp=Number(vitals[1])||0;
                        const temp=effects.reduce((n,s)=>n+((s?.tempHp&&(s.turnsRemaining>0||s.turnsRemaining==null))?Number(s.tempHp)||0:0),0);
                        const restored=Math.max(curHp,Math.min(maxHp,curHp+giveHp));
                        vitals[0]=String(Math.min(maxHp+temp,restored+tempGrant));vitals[1]=String(Math.min(maxMp,curMp));vitals[2]=String(maxHp);vitals[3]=String(maxMp);
                        continue;
                    }
                    // Проверяем и старые очереди без нового флага, и состояние
                    // цели в момент фиксации, если оно изменилось после каста.
                    const undeadHeal = e.undeadHealOnly || /^(Некромантское лечение|Лечение нежити)$/i.test(String(e.effectName || '').trim());
                    const lich = Number(sheet.supernaturalState?.lich?.stage) >= 1;
                    const vampire = !!sheet.supernaturalState?.vampirism;
                    if ((undeadHeal && !(vampire || lich)) || (e.undeadOnly && !undeadHeal && !vampire) ||
                        (e.restorationHpHeal && lich && !undeadHeal)) { ignored.push(e.effectName); continue; }
                    const beforeHealHp=Number(vitals[0])||0;
                    for (const [field, i] of [['hp', 0], ['mp', 1]]) {
                        if (!e[field]) continue;
                        const cur = parseInt(vitals[i]) || 0, max = parseInt(vitals[i + 2]) || 0;
                        vitals[i] = String(Math.max(cur, Math.min(max, cur + Number(e[field]))));
                    }
                    const gained=(Number(vitals[0])||0)-beforeHealHp;
                    if(gained>0){const fx=window.MareCombatFX?.log(party,'',window.GridCore.tokenKey('p',uid),'heal',gained);
                        if(fx?.fx)saveLogs.push({...(e.id?{id:e.id}:{}),ts:Date.now(),author:sheet.name||'Игрок',text:'✨ '+(sheet.name||'Игрок')+': восстановлено '+gained+' ХП.',...fx});}
                    names.push(e.effectName);
                }
                // Одним коммитом меняем квест, прогресс гильдии, награду и очередь.
                for(const d of decisions){
                    const id=d.id||[d.questId,d.ts||0,!!d.ok].join('|');
                    if(questReceipts.has(id)){questDone.push(d);continue;}
                    const q=quests.find(q=>q.id===d.questId);
                    if(!q)continue; // выдача квеста мастером ещё может ждать записи в лист
                    questDone.push(d);questReceipts.add(id);
                    if(q.status==='done'||q.status==='abandoned'||window.MareNpcDialogue.reviewKind(q.kind)&&(q.status!=='review'||window.MareNpcDialogue.reviewSession(q)!==code))continue;
                    if(!d.ok){
                        if(q.status==='review'){q.status='active';rewardNotes.push('Мастер: квест «'+q.title+'» пока не выполнен.');}
                        continue;
                    }
                    if(q.kind==='paidWork'){
                        const wage=q.workWage;if(!Number.isSafeInteger(wage)||wage<=0||wage>100000||!Number.isSafeInteger(gold+wage)){q.status='active';rewardNotes.push('Не удалось подтвердить оплату работы «'+q.title+'». Попроси мастера проверить сумму.');continue;}
                        gold+=wage;rewardNotes.push('Подработка «'+q.title+'»: +'+wage+' зол. — подтверждённая сюжетная выплата мастером.');
                    }
                    q.status='done';rewardNotes.push('Квест «'+q.title+'» выполнен.');
                    if(q.jobRequestId&&window.MareNpcDialogue.workKind(q.kind)&&window.MareNpcDialogue.reviewSession(q)===code){
                        const i=residentJobs.findIndex(r=>r.id===q.jobRequestId&&r.uid===uid&&r.npcId===q.workNpcId&&r.kind===q.kind&&r.status==='accepted');
                        if(i>=0){residentJobs=residentJobs.map((r,j)=>i===j?{...r,status:'completed'}:r);residentJobsChanged=true;}
                    }
                    if(!q.guild||window.MareNpcDialogue.reviewKind(q.kind))continue;
                    const gd=guilds[q.guild],before=typeof gd==='number'?gd:parseInt(gd?.orders)||0,after=before+1;
                    guilds[q.guild]={...(typeof gd==='number'?{member:gd>0}:gd||{}),orders:after};
                    const crossed=(GUILD_RANK_TIERS[q.guild]||[]).filter(t=>t.at>0&&t.at>before&&t.at<=after).pop();
                    if(crossed)saveLogs.push({ts:Date.now(),author:sheet.name||'Игрок',text:'🏅 '+(sheet.name||'Игрок')+' достиг ранга «'+crossed.name+'» в гильдии «'+q.guild+'» — мастеру нужно выдать награду/броню'});
                    if(q.guild==='Соратники')guildRanks.push(q.guild);
                    if(q.guild==='Гильдия воров'&&after%5===0){gold+=500;rewardNotes.push('Гильдия воров: '+after+' заказов, +500 септимов.');}
                    const reward=(GUILD_ARMOR_REWARDS[q.guild]||[]).find(r=>r.at===after);
                    if(reward){
                        for(const name of reward.items){
                            const entry=stripUndefinedForCloud(guildRewardItemData(name)),existing=inventory.find(i=>i.itemId===name);
                            if(existing){existing.count=(Number(existing.count)||0)+1;Object.assign(existing,entry.extra);if(entry.effect)existing.effect=entry.effect;enrichItemFromDb(existing);}
                            else inventory.push(enrichItemFromDb({itemId:name,name,count:1,weight:entry.weight,category:entry.category,effect:entry.effect,...entry.extra}));
                        }
                        rewardNotes.push('Гильдия «'+q.guild+'» выдаёт награду: '+reward.items.join(', ')+'.');
                    }
                }
                if(!pending.length&&!questDone.length)return null;
                const prefix = 'participants.' + uid + '.';
                const patch = {
                    ...(pending.length?{[prefix + 'pendingStatusEffects']: firebase.firestore.FieldValue.arrayRemove(...pending)}:{}),
                    ...(questDone.length?{questDecisions:firebase.firestore.FieldValue.arrayRemove(...questDone),[prefix+'questDecisionReceipts']:[...questReceipts].slice(-256)}:{}),
                    ...(residentJobsChanged?{npcJobRequests:residentJobs}:{}),
                    // Защита недавних ID лечения и спасбросков от повторной доставки отправителем;
                    // транзакция защищает эти эффекты очереди даже без старого ID.
                    [prefix + 'instantEffectReceipts']: [...applied].slice(-256)
                };
                const statusChanged = stableJson(effects) !== stableJson(sheet.activeTimedEffects || []);
                const summonsChanged = stableJson(summons) !== stableJson(sheet.activeSummons || []);
                const skillChanged=stableJson(skills)!==stableJson(sheet.skills||[])||stableJson(progress)!==stableJson(sheet.skillProgress||{})||levelProgress!==(Number(sheet.levelUpProgress)||0);
                const petsChanged=stableJson(pets)!==stableJson(sheet.pets||[])||riding!==!!sheet.riding;
                const invChanged=stableJson(inventory)!==stableJson(sheet.inventory||[]);
                const keeperChanged=keeperLeft!==(typeof sheet.keeperBarrierLeft==='number'?sheet.keeperBarrierLeft:KEEPER_BARRIER_MAX);
                const deathChanged=stableJson(death)!==stableJson(sheet.deathState||{}), livesChanged=lives!==(sheet.lives==null||sheet.lives===''?50:Number(sheet.lives)||0);
                const goldChanged=gold!==(Number(sheet.gold)||0),ordersChanged=stableJson(craftOrders)!==stableJson(sheet.craftOrders||[]);
                const questsChanged=stableJson(quests)!==stableJson(sheet.playerQuests||[]),guildsChanged=stableJson(guilds)!==stableJson(sheet.guildsData||{});
                const extraChanged=petsChanged||invChanged||keeperChanged||deathChanged||livesChanged||goldChanged||ordersChanged||questsChanged||guildsChanged;
                if (stableJson(vitals) !== stableJson(sheet.vitals) || statusChanged || summonsChanged || skillChanged || extraChanged) {
                    const write = { vitals, ...(statusChanged ? { activeTimedEffects: effects } : {}), ...(summonsChanged ? {activeSummons:summons} : {}), ...(skillChanged?{skills,skillProgress:progress,levelUpProgress:levelProgress}:{}), ...(petsChanged?{pets,riding}:{}), ...(invChanged?{inventory:stripUndefinedForCloud(inventory)}:{}), ...(goldChanged?{gold}:{}), ...(ordersChanged?{craftOrders}:{}), ...(questsChanged?{playerQuests:quests}:{}), ...(guildsChanged?{guildsData:guilds}:{}), ...(deathChanged?{deathState:death}:{}), ...(livesChanged?{lives:String(lives)}:{}), ...(keeperChanged?{keeperBarrierLeft:keeperLeft,gearSpecial:{...(sheet.gearSpecial||{}),keeperBarrier:keeperLeft}}:{}), saveBy: ((statusChanged || summonsChanged || skillChanged || extraChanged) ? 'effect:' : 'heal:') + TAB_ID, saveSeq: (parseInt(sheet.saveSeq) || 0) + 1, saveBase: saveStampOf(sheet) };
                    write.saveHash = sheetHash(Object.assign({}, sheet, write));
                    tx.update(character, write);
                    patch[prefix + 'curHp'] = Number(vitals[0]) || 0;
                    patch[prefix + 'curMp'] = Number(vitals[1]) || 0;
                    if(deathChanged)patch[prefix+'fallen']=!!death.fallen;
                    if(livesChanged)patch[prefix+'lives']=lives;
                    if (summonsChanged) {
                        patch[prefix+'summons'] = (participant.summons || []).filter(old=>summons.some(s=>s.id===old.id)).map(old => {
                            const s=summons.find(x=>x.id===old.id);
                            const def=window.getSummonDefense(s,effects);
                            return {...old,curHp:s.curHp,armor:def.armor,res:def.res};
                        });
                        patch[prefix+'summonNames']=patch[prefix+'summons'].map(s=>s.name);
                    }
                    if(petsChanged){
                        patch[prefix+'pets']=(participant.pets||[]).filter(old=>pets.some(p=>p.id===old.id&&!p.dead)).map(old=>({...old,hp:pets.find(p=>p.id===old.id).hp}));
                    }
                }
                if (saveLogs.length) patch.combatLog = firebase.firestore.FieldValue.arrayUnion(...saveLogs);
                tx.update(session, patch);
                return { names, ignored, saves, wards, curseSummons, damageNotes, armorNotes, timedNames, removedNames, rewardNotes, guildRanks, questProgress:questDone.length>0 };
            });
            instantContention.delete(key);
            if (result && stillHere()) {
                questProgress=!!result.questProgress;
                const messages = [];
                if (result.names.length) messages.push('⚠ На тебя наложено: ' + result.names.join(', ') + ' (мгновенно)!');
                if (result.ignored.length) messages.push('Не действует на эту цель: ' + result.ignored.join(', ') + '.');
                if (result.saves.length) messages.push('⚠ Спасброски: ' + result.saves.join('; '));
                if (result.wards.length) messages.push('⚠ На тебя наложено: ' + result.wards.join(', '));
                if (result.timedNames.length) messages.push('⚠ На тебя наложено: '+result.timedNames.filter(Boolean).join(', '));
                if(result.guildRanks.includes('Соратники'))setTimeout(()=>companionsNotifyRewards(),200);
                if (result.rewardNotes.length) messages.push(result.rewardNotes.join('\n'));
                if (result.removedNames.length) messages.push('Эффект снят: '+result.removedNames.filter(Boolean).join(', '));
                if (result.curseSummons.length) messages.push('Проклятие ужаса: '+result.curseSummons.join('; '));
                result.armorNotes.forEach(note=>window.SheetInsight?.record(note));
                if (result.damageNotes.length) { if (typeof window.alchToast === 'function') window.alchToast(result.damageNotes.map(escHtml).join('<br>')); else messages.push(result.damageNotes.join('\n')); }
                if (messages.length) alert(messages.join('\n\n'));
            }
        } catch (e) {
            retry = true;
            const conflict = ['aborted','firestore/aborted'].includes(e?.code) ||
                (!e?.code && e?.message === 'transaction contention');
            if (conflict) {
                const count=Math.min(10,(instantContention.get(key)?.count||0)+1);
                retryDelay=Math.min(2000,300*2**(count-1));
                instantContention.set(key,{count,until:Date.now()+retryDelay});
                // Не маскируем постоянный сбой и не сбрасываем очередь.
                if (count>=3) console.error('Повторный конфликт применения мгновенных эффектов:',e);
                else console.warn('Конфликт транзакции мгновенных эффектов; повторим без потери очереди.',e);
            } else {
                instantContention.delete(key);
                console.error('Ошибка применения мгновенных эффектов:', e);
            }
        } finally {
            instantInFlight.delete(key);
            const rerun=instantRerun.delete(key);
            // Новое лечение могло прийти, пока предыдущая транзакция шла.
            if (stillHere() && (rerun || retry || (questProgress&&lastSessionData?.questDecisions?.some(d=>d?.uid===uid)) || lastSessionData?.participants?.[uid]?.pendingStatusEffects?.some(isAtomicIncomingEffect)))
                setTimeout(() => { if (stillHere()) processInstantEffects(uid, code); }, retry ? retryDelay : 250);
        }
    }

    function processMyPendingEffects(data) {
        if (!data || !currentUser || !data.participants || !data.participants[currentUser.uid]) return;
        if (!cloudDataReady) return; // применим сразу после загрузки персонажа (loadCharacterFromCloud)
        const pending = data.participants[currentUser.uid].pendingStatusEffects||[];
        if (!currentSessionCode) return;
        if(data.questDecisions?.some(d=>d?.uid===currentUser.uid))processInstantEffects(currentUser.uid,currentSessionCode);
        if (!Array.isArray(pending) || !pending.length) return;
        const other = pending.filter(e => !isAtomicIncomingEffect(e));
        if (other.length && typeof window.applyIncomingStatusEffects === 'function') {
            window.applyIncomingStatusEffects(other);
            db.collection('sessions').doc(currentSessionCode).update({
                ['participants.' + currentUser.uid + '.pendingStatusEffects']: firebase.firestore.FieldValue.arrayRemove(...other)
            }).catch(e => console.error('Ошибка очистки статус-эффектов:', e));
        }
        if (pending.some(isAtomicIncomingEffect)) processInstantEffects(currentUser.uid, currentSessionCode);
    }

    // Кэш по имени — та же защита, что в gm.js (см. подробный комментарий там). Функция чистая,
    // кэш безопасен без инвалидации.
    const _avatarCache = new Map();
    function enemyAvatarData(enemy) {
        const name = String(enemy && enemy.name || '?');
        if (_avatarCache.has(name)) return _avatarCache.get(name);
        // Рисованный аватар (art-data.js, img/enemies/*.webp), как у мастера; нет такого врага — SVG-лицо.
        { const art = window.enemyArtUrl ? window.enemyArtUrl(name) : ''; if (art) { _avatarCache.set(name, art); return art; } }
        let hash = 0; for (let i = 0; i < name.length; i++) hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
        const kind = /волк|саблезуб|медвед|мамонт|краб|рыба|злокрыс|паук|корус/i.test(name) ? 'beast' :
                     /скелет|драугр|нежить|привед/i.test(name) ? 'undead' :
                     /тролль|великан/i.test(name) ? 'troll' :
                     /сприган/i.test(name) ? 'spriggan' :
                     /ворожея/i.test(name) ? 'witch' : 'humanoid';
        const hue = Math.abs(hash) % 360;
        const skin = kind === 'undead' ? '#b8b7a3' : kind === 'troll' ? '#6e7e57' : kind === 'spriggan' ? '#66815d' : `hsl(${hue},28%,58%)`;
        const dark = kind === 'undead' ? '#3d4039' : kind === 'troll' ? '#263322' : '#201c19';
        const hair = `hsl(${(hue+35)%360},22%,20%)`;
        let features='';
        if(kind==='beast') features='<path d="M27 42 L13 25 L30 30 M73 42 L87 25 L70 30" fill="'+dark+'" stroke="#17130f" stroke-width="3"/><path d="M39 58 Q50 65 61 58" fill="none" stroke="#2b211b" stroke-width="3"/><ellipse cx="50" cy="66" rx="11" ry="7" fill="#38271e"/>';
        else if(kind==='undead') features='<path d="M25 36 Q30 17 50 18 Q70 17 75 36 L69 30 Q50 24 31 30Z" fill="#5a5b53"/><path d="M39 57 L46 61 L50 57 L54 61 L61 57" fill="none" stroke="#4a4b45" stroke-width="2"/>';
        else if(kind==='troll') features='<path d="M27 36 Q18 22 34 25 L42 35 M73 36 Q82 22 66 25 L58 35" fill="'+skin+'" stroke="#263322" stroke-width="3"/><path d="M35 67 L42 60 L50 69 L58 60 L65 67" fill="#e1d7c5" stroke="#493f32" stroke-width="2"/>';
        else if(kind==='spriggan') features='<path d="M30 36 Q20 18 38 22 M70 36 Q80 18 62 22" fill="none" stroke="#314b2f" stroke-width="7"/><path d="M37 72 Q50 79 63 72" fill="none" stroke="#355333" stroke-width="5"/>';
        else if(kind==='witch') features='<path d="M27 31 Q50 4 73 31 L67 28 Q50 18 33 28Z" fill="#332c2a"/><path d="M42 58 Q50 63 58 58" fill="none" stroke="#4d2d27" stroke-width="3"/>';
        else features='<path d="M29 38 Q31 15 50 13 Q69 15 71 38 L65 28 Q50 22 35 28Z" fill="'+hair+'"/><path d="M42 63 Q50 68 58 63" fill="none" stroke="#3a2822" stroke-width="3"/>';
        const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="bg"><stop stop-color="#6f6045"/><stop offset="1" stop-color="#17130e"/></radialGradient></defs><rect width="100" height="100" rx="50" fill="url(#bg)"/><circle cx="50" cy="52" r="32" fill="${skin}" stroke="#c5a568" stroke-width="2"/>${features}<ellipse cx="39" cy="48" rx="4" ry="5" fill="#16130f"/><ellipse cx="61" cy="48" rx="4" ry="5" fill="#16130f"/><path d="M46 55 Q50 58 54 55" fill="none" stroke="#3a2922" stroke-width="2"/><path d="M23 92 Q50 72 77 92" fill="${dark}"/></svg>`;
        const result = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
        _avatarCache.set(name, result);
        return result;
    }

    // Аватар игрока в списке отряда: миниатюра портрета с листа (portraitThumb, JPEG 48×48),
    // без портрета — кружок с первой буквой имени. Берём только data:image, чтобы чужая
    // строка из сессии не попала в src как произвольный адрес.
    function playerAvatarData(p) {
        const t = typeof p.portraitThumb === 'string' ? p.portraitThumb : '';
        if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(t)) return t;
        const letter = String(p.name || '?').trim().charAt(0).toUpperCase() || '?';
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="#2a2218"/>' +
            '<text x="24" y="31" text-anchor="middle" font-family="Georgia,serif" font-size="22" fill="#c8a566">' + escapeHtml(letter) + '</text></svg>';
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    function barRow(name, curHp, maxHp, curMp, maxMp, avatar) {
        const hpPct = maxHp > 0 ? Math.max(0, Math.min(100, (curHp / maxHp) * 100)) : 0;
        const mpPct = maxMp > 0 ? Math.max(0, Math.min(100, (curMp / maxMp) * 100)) : 0;
        return '<div class="party-row' + (avatar ? ' enemy-portrait-row' : '') + '">' +
            '<div class="row-name"><span class="name-with-avatar">' + (avatar ? '<img class="enemy-avatar" src="' + avatar + '" alt="">' : '') + '<span>' + escapeHtml(name) + '</span></span><span>HP ' + curHp + '/' + maxHp + '  MP ' + curMp + '/' + maxMp + '</span></div>' +
            '<div class="bar-track"><div class="bar-fill-hp" style="width:' + hpPct + '%"></div></div>' +
            '<div class="bar-track"><div class="bar-fill-mp" style="width:' + mpPct + '%"></div></div>' +
            '</div>';
    }

    // ===== Журнал сессии: сводка и слухи публикует мастер, «записи партии» пишут все =====
    function journalSignature(j) {
        const s = (j.summary && j.summary.ts) || 0;
        const r = (j.rumors || []).map(x => x.id + (x.verdict || '')).join(',');
        const e = (Array.isArray(j.entries) ? j.entries : []).length;
        return s + '|' + r + '|' + e;
    }
    function rumorHere(r, hold) {
        if (!r.hold || !hold) return false;
        const a = String(r.hold).toLowerCase(), b = String(hold).toLowerCase();
        return a === b || a.indexOf(b) >= 0 || b.indexOf(a) >= 0;
    }
    function rumorMarks() {
        try { return JSON.parse(localStorage.getItem('rumorMarks:' + currentSessionCode) || '{}') || {}; } catch (e) { return {}; }
    }
    window.cycleRumorMark = function (id) {
        const m = rumorMarks(); const cur = m[id] || '';
        const next = cur === '' ? 't' : cur === 't' ? 'f' : '';
        if (next) m[id] = next; else delete m[id];
        try { localStorage.setItem('rumorMarks:' + currentSessionCode, JSON.stringify(m)); } catch (e) { }
        if (window._lastJournal) renderJournal(window._lastJournal, window._lastJournalCtx);
    };
    window.refreshJournalView = function () { if (window._lastJournal) renderJournal(window._lastJournal, window._lastJournalCtx); };
    window.rumorToDiary = function (id) {
        const r = (window._journalRumors || []).find(x => x.id === id);
        if (!r || !window.addRumorDiaryEntry) return;
        window.addRumorDiaryEntry(r);
        if (window._lastJournal) renderJournal(window._lastJournal, window._lastJournalCtx); // кнопка → «✔ в дневнике»
    };
    function rumorHtml(r, marks) {
        const VERD = { true: ['✔ подтвердилось', '#2ecc71'], twist: ['≈ правда, но приукрашена', '#e0a030'], false: ['✘ оказалось ложью', '#e74c3c'] };
        const v = r.verdict && VERD[r.verdict];
        const mk = marks[r.id];
        const inDiary = !!(window.isRumorInDiary && window.isRumorInDiary(r));
        return '<div style="border-left:3px solid var(--accent-color); padding:3px 8px; margin-bottom:5px;">' +
            (r.hold ? '<span style="opacity:.65; font-size:11px;">' + escapeHtml(r.hold) + (r.day ? ' · день ' + r.day : '') + '</span><br>' : '') +
            escapeHtml(r.text || '') +
            (v ? ' <span style="font-size:12px; color:' + v[1] + ';">' + v[0] + '</span>' : '') +
            '<div style="margin-top:3px; display:flex; gap:6px; flex-wrap:wrap;">' +
            '<button type="button" style="width:auto; padding:1px 8px; font-size:12px; min-height:0;" onclick="cycleRumorMark(\'' + r.id + '\')">' + (mk === 't' ? '✔ верю' : mk === 'f' ? '✘ не верю' : '❔ сомневаюсь') + '</button>' +
            '<button type="button" style="width:auto; padding:1px 8px; font-size:12px; min-height:0;" onclick="rumorToDiary(\'' + r.id + '\')"' + (inDiary ? ' disabled title="Уже записан в «Мои записи»">✔ в дневнике' : '>📌 в дневник') + '</button></div></div>';
    }
    function renderJournal(j, ctx) {
        window._lastJournal = j; window._lastJournalCtx = ctx || {};
        const sumEl = el('journal-summary'), rumEl = el('journal-rumors'), entEl = el('journal-entries');
        if (!sumEl || !rumEl || !entEl) return;
        const sum = j.summary && j.summary.text;
        sumEl.innerHTML = sum ? escapeHtml(sum) : '<span style="opacity:.6;">Мастер пока ничего не опубликовал.</span>';
        const rumors = (j.rumors || []).slice().reverse();
        window._journalRumors = rumors;
        const here = (ctx && ctx.hold) || '';
        const marks = rumorMarks();
        const near = rumors.filter(r => rumorHere(r, here)), far = rumors.filter(r => !rumorHere(r, here));
        rumEl.innerHTML = rumors.length
            ? (near.length ? '<div style="font-weight:bold; margin:2px 0 4px;">🗣 Сейчас здесь говорят (' + escapeHtml(here) + ')</div>' + near.map(r => rumorHtml(r, marks)).join('') : '')
              + (far.length ? (near.length ? '<div style="font-weight:bold; margin:8px 0 4px; opacity:.85;">Слышали раньше и в других местах</div>' : '') + far.map(r => rumorHtml(r, marks)).join('') : '')
            : '<span style="opacity:.6;">Слухов пока нет.</span>';
        const onlyDecisions = window._journalFilter === 'decision';
        const entries = (Array.isArray(j.entries) ? j.entries : []).filter(e => !onlyDecisions || e.type === 'decision');
        entEl.innerHTML = entries.length ? entries.map(e => {
            const t = e.ts ? new Date(e.ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
            return '<div class="log-entry"><span class="log-time">' + t + '</span><span class="log-author">' + (e.type === 'decision' ? '⚖ ' : '') + escapeHtml(e.author || '?') + ':</span> ' + escapeHtml(e.text || '') + '</div>';
        }).join('') : '<span style="opacity:.6;">' + (onlyDecisions ? 'Решений пока нет.' : 'Записей пока нет.') + '</span>';
        ['journal-filter-all', 'journal-filter-decision'].forEach(id => { const b = el(id); if (b) b.classList.toggle('active', (id === 'journal-filter-decision') === onlyDecisions); });
        // Метка «есть новое» на вкладке
        window._journalSig = journalSignature(j);
        let seen = ''; try { seen = localStorage.getItem('journalSeen:' + currentSessionCode) || ''; } catch (e) { }
        const btn = el('tab14-btn');
        const empty = window._journalSig === '0||0';
        if (btn && btn.classList.contains('active')) { window.markJournalSeen(); return; }
        if (btn) btn.textContent = (!empty && seen !== window._journalSig) ? '📖 Дневник ●' : '📖 Дневник';
    }
    window.setJournalFilter = function (f) { window._journalFilter = f; if (window._lastJournal) renderJournal(window._lastJournal, window._lastJournalCtx); };
    window.markJournalSeen = function () {
        try { localStorage.setItem('journalSeen:' + currentSessionCode, window._journalSig || ''); } catch (e) { }
        const btn = el('tab14-btn'); if (btn) btn.textContent = '📖 Дневник';
    };
    // ----- Уведомления (эпик 5.5). Показываются, когда вкладка скрыта (иначе игрок и так видит). -----
    window.stNotify = function (title, body) {
        try {
            if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
            if (!document.hidden && !window.__stNotifyAlways) return;
            new Notification(title, { body: body || '', icon: 'skyrim-bg.jpg' });
        } catch (e) { }
    };
    window.stEnableNotifications = function () {
        if (typeof Notification === 'undefined') { alert('Этот браузер не поддерживает уведомления.'); return; }
        Notification.requestPermission().then(p => {
            const b = el('btn-notify'); if (b) b.textContent = p === 'granted' ? '🔔 Уведомления включены' : '🔕 Уведомления запрещены';
        });
    };
    function updateNotifyButton() {
        const b = el('btn-notify'); if (!b || typeof Notification === 'undefined') return;
        b.textContent = Notification.permission === 'granted' ? '🔔 Уведомления включены' : Notification.permission === 'denied' ? '🔕 Уведомления запрещены' : '🔔 Разрешить уведомления';
    }

    // ----- OOC-чат (3.3) -----
    function renderOoc(log) {
        const t = el('ooc-log'); if (!t) return;
        t.innerHTML = log.map(m => {
            const time = m.ts ? new Date(m.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
            return '<div class="log-entry"><span class="log-time">' + time + '</span><span class="log-author">' + escapeHtml(m.author || '?') + ':</span> ' + escapeHtml(m.text || '') + '</div>';
        }).join('');
        t.scrollTop = t.scrollHeight;
    }
    window.sendOoc = function () {
        const input = el('ooc-input'); const text = (input.value || '').trim(); if (!text) return;
        window.CloudSync.postOOC(text, (el('char-name') || {}).value || 'Игрок').then(() => { input.value = ''; }).catch(e => alert('Не удалось отправить: ' + e.message));
    };

    // ----- Опросы (3.4): модалка появляется при новом открытом опросе, за который игрок ещё не голосовал -----
    const pollDismissed = {};let pollPending=null;
    function renderPollModal(polls) {
        const modal = el('poll-modal'); if (!modal) return;
        const uid = currentUser && currentUser.uid;
        const ids = Object.keys(polls || {}).filter(id => !polls[id].closed && !((polls[id].votes || {})[uid] >= 0) && !pollDismissed[id]).sort((a, b) => (polls[a].ts || 0) - (polls[b].ts || 0));
        if (!ids.length) { modal.style.display = 'none'; return; }
        const id = ids[0], p = polls[id];
        const signature=JSON.stringify([currentSessionCode,id,p.question,p.options||[]]);
        if (modal.dataset.pollId !== id || modal.style.display === 'none') window.stNotify('Опрос партии', p.question || '');
        modal.dataset.pollId = id;
        // Another player's vote or heartbeat must not destroy the currently
        // checked radio button. Rebuild only when question/options change.
        if(modal.dataset.pollSignature!==signature){modal.dataset.pollSignature=signature;
            el('poll-question').textContent = p.question || '';
            el('poll-options').innerHTML = (p.options || []).map((o, i) => '<label style="display:flex;gap:8px;align-items:center;margin:6px 0;font-size:16px;"><input type="radio" name="poll-opt" value="' + i + '" style="width:auto;margin:0;"> ' + escapeHtml(o) + '</label>').join('');
        }
        modal.querySelector('[onclick="submitPollVote()"]').disabled=pollPending===signature;
        modal.style.display = 'flex';
    }
    window.submitPollVote = function () {
        const modal=el('poll-modal'),sel=modal.querySelector('input[name="poll-opt"]:checked'),signature=modal.dataset.pollSignature,id=modal.dataset.pollId,btn=modal.querySelector('[onclick="submitPollVote()"]');
        if(pollPending===signature)return;
        if (!sel) { alert('Выбери вариант.'); return; }
        pollPending=signature;btn.disabled=true;
        return window.CloudSync.votePoll(id,parseInt(sel.value)).then(()=>{if(modal.dataset.pollSignature===signature)modal.style.display='none';}).catch(e=>alert(e.message)).finally(()=>{if(pollPending===signature)pollPending=null;if(modal.dataset.pollSignature===signature)btn.disabled=false;});
    };
    window.dismissPoll = function () { const modal = el('poll-modal'); pollDismissed[modal.dataset.pollId] = true; modal.style.display = 'none'; };

    let journalSending=false;
    window.postJournalEntry = function (type) {
        type = (type === 'decision') ? 'decision' : 'note'; // эпик 3.5; 'rumor-log' зарезервирован под записи слухов
        const input = el('journal-new'), draft=input?.value||'',text=draft.trim();
        if (!text||journalSending) return Promise.resolve(false);
        if (!currentSessionCode || !currentUser || navigator.onLine===false) { alert('Запись партии доступна только при соединении с сессией.'); return Promise.resolve(false); }
        const author = (el('char-name') || {}).value || currentUser.email || 'Игрок';
        const buttons=[...document.querySelectorAll('#tab14 button[onclick^="postJournalEntry("]')];journalSending=true;buttons.forEach(b=>b.disabled=true);
        return db.collection('sessions').doc(currentSessionCode).update({
            'journal.entries': firebase.firestore.FieldValue.arrayUnion({ id: 'j' + Date.now() + Math.random().toString(36).slice(2, 5), ts: Date.now(), author: author, text: text, type: type })
        }).then(() => { if(input.value===draft)input.value = '';return true; }).catch(e => {alert('Не удалось записать: ' + e.message);return false;}).finally(()=>{journalSending=false;buttons.forEach(b=>b.disabled=false);});
    };

    function renderParty(participants) {
        const target = el('party-list');
        const uids = Object.keys(participants);
        if (uids.length === 0) { target.innerHTML = '<p style="opacity:.7;font-size:14px;">Пока никого нет.</p>'; return; }
        target.innerHTML = uids.map(uid => {
            const p = participants[uid] || {};
            return barRow(p.name || '?', p.curHp || 0, p.maxHp || 0, p.curMp || 0, p.maxMp || 0, playerAvatarData(p));
        }).join('');
    }

    function renderEnemies(enemies) {
        const target = el('enemies-list');
        if (!enemies.length) { target.innerHTML = '<p style="opacity:.7;font-size:14px;">Противников нет.</p>'; return; }
        target.innerHTML = enemies.map(e => {
            let extra = '';
            // Обыскать можно любой труп с добычей — зверя, драугра, автомата (раньше кнопка была только у поднимаемых гуманоидов)
            if ((e.curHp || 0) <= 0 && (e.isRaisable || e.corpseLoot || (!e.looted && e.loot))) {
                extra = (e.corpseLoot || (!e.looted && e.loot))
                    ? '<button style="width:100%; margin-top:2px; font-size:12px;" onclick="window.playerLootCorpse(\'' + e.id + '\')">💰 Обыскать труп</button>'
                    : '<div style="font-size:12px; opacity:.6; margin-top:2px;">Труп уже обыскан.</div>';
            }
            // Последователям Намиры: съесть труп человека/мера (кнопка рядом с «Обыскать»)
            if ((e.curHp || 0) <= 0 && !e.eaten && typeof window.playerCanEatCorpse === 'function' && window.playerCanEatCorpse(e)) {
                extra += '<button style="width:100%; margin-top:2px; font-size:12px;" onclick="window.playerEatCorpse(\'' + e.id + '\')">🍖 Съесть труп</button>';
            }
            return barRow(e.name || '?', e.curHp || 0, e.maxHp || 0, e.curMp || 0, e.maxMp || 0, enemyAvatarData(e)) + extra;
        }).join('');
    }

    function renderInitiative(list) {
        const target = el('initiative-list');
        if (!list.length) { target.innerHTML = '<p style="opacity:.7;font-size:14px;">Инициатива не задана.</p>'; return; }
        const sorted = list.slice().sort((a, b) => (b.roll || 0) - (a.roll || 0));
        target.innerHTML = sorted.map((item, i) =>
            '<div class="initiative-row"><span>' + (i + 1) + '. ' + escapeHtml(item.name || '?') + '</span><span>' + (item.roll ?? '') + '</span></div>'
        ).join('');
    }

    function renderLog(log) {
        const target = el('combat-log');
        target.innerHTML = log.map(entry => {
            const time = entry.ts ? new Date(entry.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
            return '<div class="log-entry"><span class="log-time">' + time + '</span><span class="log-author">' + escapeHtml(entry.author || '?') + ':</span> ' + escapeHtml(entry.text || '') + '</div>';
        }).join('');
        target.scrollTop = target.scrollHeight;
    }

    window.postLogEntry = function () {
        const input = el('log-input');
        const text = (input.value || '').trim();
        if (!text || !currentSessionCode || !currentUser) return;
        const authorName = (el('char-name') || {}).value || currentUser.email;
        db.collection('sessions').doc(currentSessionCode).update({
            combatLog: firebase.firestore.FieldValue.arrayUnion({
                ts: Date.now(),
                author: authorName,
                text: text
            })
        }).then(() => { input.value = ''; }).catch(e => console.error('Ошибка отправки в журнал:', e));
    };

    el('log-input') && el('log-input').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') window.postLogEntry();
    });

    window.sendWhisperToPlayer = function () {
        const input = el('pwhisper-input'), sel = el('pwhisper-target');
        const text = (input.value || '').trim();
        if (!currentSessionCode || !currentUser) { alert('Сначала войди в сессию.'); return; }
        if (!sel.value) { alert('Выбери, кому шепнуть.'); return; }
        if (!text) return;
        const toName = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : 'Игрок';
        const fromName = (el('char-name') || {}).value || currentUser.email;
        window.CloudSync.sendWhisperToPlayer(sel.value, toName, text, fromName)
            .then(() => { input.value = ''; })
            .catch(e => console.error('Ошибка шёпота игроку:', e));
    };
    el('pwhisper-input') && el('pwhisper-input').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') window.sendWhisperToPlayer(); });

    window.sendWhisperToGm = function () {
        const input = el('whisper-input');
        const text = (input.value || '').trim();
        if (!text || !currentSessionCode || !currentUser) return;
        const authorName = (el('char-name') || {}).value || currentUser.email;
        window.CloudSync.sendWhisperToGm(text, authorName)
            .then(() => { input.value = ''; })
            .catch(e => console.error('Ошибка отправки шёпота:', e));
    };

    el('whisper-input') && el('whisper-input').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') window.sendWhisperToGm();
    });

    // ---------- Инициализация ----------
    if (window.FIREBASE_CONFIGURED) {
        initAuth();
    } else {
        showOverlay(false);
        if (el('auth-checking')) el('auth-checking').style.display = 'none';
        console.warn('Firebase не настроен — работаем в офлайн-режиме. См. README-FIREBASE.md');
    }
})();
