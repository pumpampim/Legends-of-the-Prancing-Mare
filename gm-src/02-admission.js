    let stopRequests = null;
    function clearRequests() {
        if (stopRequests) stopRequests();
        stopRequests = null;
        el('gm-requests').replaceChildren();
    }

    async function createManagedSession() {
        const button = el('gm-create');
        if (button.disabled) return;
        button.disabled = true;
        try {
            const inherited = await gmCollectInheritedStash();
            const key = 'mare.create.' + currentUser.uid;
            const requestId = sessionStorage.getItem(key) || crypto.randomUUID();
            const modeKey=key+'.worldMode',worldMode=sessionStorage.getItem(modeKey)||(el('gm-world-mode').value==='individual'?'individual':'classic');
            sessionStorage.setItem(modeKey,worldMode);
            sessionStorage.setItem(key, requestId);
            const result = await SessionAdmission.call('create', { joinMode: el('gm-join-mode').value, requestId });
            if (!result.code) throw new Error(result.status === 'limited' ? 'Слишком много попыток. Попробуй позже.' : 'Не удалось создать сессию.');
            const code = result.code;
            // Compatible with a deployed older admission callable: the
            // authenticated owner initializes the opt-in before exposing code.
            if(worldMode==='individual'){
                const ref=db.collection('sessions').doc(code);
                await db.runTransaction(async tx=>{const doc=await tx.get(ref),d=doc.data();if(!d||d.gmUid!==currentUser.uid||d.status!=='active')throw Error('Сессия недоступна.');if(d.worldMode!=='individual'){if(Object.keys(d.participants||{}).length)throw Error('Нельзя менять режим уже начатой сессии.');tx.update(ref,{worldMode:'individual',cityAssignments:{}});}});
            }
            localStorage.setItem(GM_SESSION_KEY, code);
            sessionStorage.removeItem(key);sessionStorage.removeItem(modeKey);
            if (inherited.refs.length) {
                const batch = db.batch();
                batch.update(db.collection('sessions').doc(code), { partyGold: inherited.gold, partyStash: inherited.stash });
                inherited.refs.forEach(ref => batch.update(ref, { stashInherited: true, stashInheritedTo: code }));
                await batch.commit();
                alert('Сундук перенесён из прошлой сессии.');
            }
            enterSessionView(code);
        } catch (e) {
            alert(e.message);
        } finally {
            button.disabled = false;
        }
    }

    function watchRequests(code) {
        clearRequests();
        el('gm-admission').hidden = false;
        const mode = el('gm-active-mode');
        mode.onchange = async () => {
            mode.disabled = true;
            try {
                await db.collection('sessions').doc(code).update({ joinMode: mode.value });
            } catch {
                mode.value = lastData.joinMode || 'approval';
                alert('Не удалось изменить режим входа.');
            } finally { mode.disabled = false; }
        };
        let seen = new Set();
        const box = el('gm-requests');
        stopRequests = db.collection('joinQueues').doc(code).onSnapshot(doc => {
            if (currentCode !== code) return;
            const entries = Object.entries(doc.data()?.requests || {}).sort((a, b) => a[1].at - b[1].at);
            const pending = entries.filter(([, r]) => r.status === 'pending');
            const fresh = pending.filter(([, r]) => !seen.has(r.requestId));
            seen = new Set(pending.map(([, r]) => r.requestId));
            box.textContent = pending.length ? '🔔 Заявки на вход (' + pending.length + ')' : 'Нет новых заявок';
            if (fresh.length) gmNotify('Заявка на вход', 'Ожидают решения: ' + pending.length);
            for (const [target, request] of entries) {
                const row = document.createElement('div');
                row.textContent = request.name + ' · ' + target.slice(-6) + ' ';
                const button = (label, action) => {
                    const b = document.createElement('button');
                    b.textContent = label;
                    b.style.width = 'auto';
                    b.onclick = async () => {
                        row.querySelectorAll('button').forEach(item => item.disabled = true);
                        try {
                            const result = await SessionAdmission.call(action, { code, target, requestId: request.requestId });
                            if (result.status === 'unavailable') alert('Эта заявка уже недоступна.');
                        } catch (e) { alert(e.message); }
                        finally { row.querySelectorAll('button').forEach(item => item.disabled = false); }
                    };
                    row.append(b);
                };
                if (request.status === 'pending') {
                    button('Принять', 'accept');
                    button('Отклонить', 'reject');
                } else button('Разрешить новую заявку', 'reset');
                box.append(row);
            }
        }, () => { box.textContent = 'Не удалось загрузить заявки. Обнови страницу.'; });
    }

    async function closeManagedSession() {
        const result = await SessionAdmission.call('close', { code: currentCode });
        if (result.status !== 'closed') throw new Error('Сессия недоступна.');
        clearRequests();
    }
