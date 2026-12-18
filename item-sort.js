(() => {
    const names = new Intl.Collator('ru', { sensitivity: 'base' });

    function number(value) {
        if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
    }

    function create(containerId, values, render) {
        let key = 'name', direction = 1;

        function updateButtons(container) {
            for (const button of container.querySelectorAll('[data-sort-key]')) {
                const active = button.dataset.sortKey === key;
                button.querySelector('span').textContent = active ? (direction === 1 ? ' ↑' : ' ↓') : '';
                const header = button.closest('th');
                if (header) {
                    if (active) header.setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
                    else header.removeAttribute('aria-sort');
                } else {
                    button.setAttribute('aria-pressed', String(active));
                    if (active) button.setAttribute('aria-description', direction === 1 ? 'По возрастанию' : 'По убыванию');
                    else button.removeAttribute('aria-description');
                }
            }
        }

        const container = document.getElementById(containerId);
        if (container) {
            updateButtons(container);
            container.addEventListener('click', event => {
                const button = event.target.closest('[data-sort-key]');
                if (!button) return;
                const next = button.dataset.sortKey;
                direction = next === key ? -direction : 1;
                key = next;
                updateButtons(container);
                render();
            });
        }

        return items => {
            const value = values[key];
            return items.map(item => ({ item, value: value(item) })).sort((a, b) => {
                // Пустые значения остаются в конце при любом направлении.
                if (a.value == null && b.value != null) return 1;
                if (b.value == null && a.value != null) return -1;
                let order = 0;
                if (a.value != null) {
                    order = typeof a.value === 'number' ? a.value - b.value : names.compare(a.value, b.value);
                }
                return direction * order || names.compare(a.item.name, b.item.name);
            }).map(row => row.item);
        };
    }

    window.ItemSort = { create, number };
})();
