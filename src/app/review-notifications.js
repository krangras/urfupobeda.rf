(() => {
    'use strict';

    const groups = [
        { id: 'semester1', title: 'АГиТДУ · 1 семестр', key: 'semester1_progress', count: 24 },
        { id: 'semester2', title: 'АГиТДУ · 2 семестр', key: 'exam_manager_v9', count: ticketsData.length },
        { id: 'probability', title: 'Теория вероятностей', key: 'probability_progress_v1', count: 18 }
    ];
    const toggle = document.getElementById('review-notifications-toggle');
    const dot = toggle.querySelector('.review-notifications-dot');
    const panel = document.getElementById('review-notifications-panel');
    const message = document.getElementById('review-notifications-message');
    const list = document.getElementById('review-notifications-list');
    let timer, queued = false, rendered = '';

    function setOpen(open, restoreFocus = false) {
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        if (restoreFocus) toggle.focus({ preventScroll: true });
    }

    function dueIds(group, today) {
        const probability = group.id === 'probability';
        const progress = probability
            ? Object.entries(window.ProbabilityCourse.normalizeProgress(readStoredJSON(group.key, {})).tickets)
                .map(([id, entry]) => ({ ...entry, id: Number(id) }))
            : readStoredJSON(group.key, []);
        const firstId = probability ? 1 : 0;
        const ids = new Set();
        for (const entry of progress) {
            if (!entry || !Number.isInteger(entry.id) || entry.id < firstId || entry.id >= firstId + group.count || !(entry.step > 0)) continue;
            const value = entry.nextReview;
            if ((typeof value !== 'number' && typeof value !== 'string') || value === '') continue;
            const date = new Date(value);
            if (probability) date.setHours(0, 0, 0, 0);
            if (date <= today) ids.add(entry.id);
        }
        return ids;
    }

    function update() {
        const now = new Date();
        const today = new Date(now); today.setHours(0, 0, 0, 0);
        const nextDay = new Date(today); nextDay.setDate(nextDay.getDate() + 1);
        clearTimeout(timer);
        timer = setTimeout(update, nextDay - now);

        const reminders = groups.flatMap(group => {
            const ids = dueIds(group, today);
            return ids.size ? [{ group, count: ids.size, first: Math.min(...ids) }] : [];
        });
        const signature = JSON.stringify(reminders);
        if (signature === rendered) return;
        rendered = signature;
        const total = reminders.reduce((sum, item) => sum + item.count, 0);
        dot.hidden = !total;
        toggle.setAttribute('aria-label', total ? `Уведомления. Билетов к повторению: ${total}` : 'Уведомления');
        message.textContent = 'Нет билетов к повторению.';
        message.hidden = Boolean(total);
        list.hidden = !total;
        list.replaceChildren(...reminders.map(({ group, count, first }) => {
            const item = document.createElement('li');
            const button = document.createElement('button');
            const title = document.createElement('strong');
            const detail = document.createElement('span');
            button.type = 'button';
            button.className = 'review-notification';
            title.textContent = group.title;
            detail.textContent = `К повторению: ${count} · открыть билет №${group.id === 'probability' ? first : first + 1}`;
            button.append(title, detail);
            button.addEventListener('click', async () => {
                setOpen(false, true);
                try {
                    const ticket = await window.CourseNavigation.openTicket(group.id, first);
                    const heading = ticket?.querySelector('.ticket-title');
                    if (!heading) throw new Error('Билет не найден');
                    heading.tabIndex = -1;
                    heading.focus({ preventScroll: true });
                } catch (error) {
                    console.error('Не удалось открыть билет:', error);
                    message.textContent = 'Не удалось открыть билет. Попробуйте ещё раз.';
                    message.hidden = false;
                    setOpen(true);
                    button.focus({ preventScroll: true });
                }
            });
            item.append(button);
            return item;
        }));
    }

    window.ReviewNotifications = {
        refresh(keys) {
            if (queued || (keys && !groups.some(group => keys.includes(group.key)))) return;
            queued = true;
            queueMicrotask(() => { queued = false; update(); });
        }
    };

    toggle.addEventListener('click', () => {
        if (panel.hidden) update();
        setOpen(panel.hidden);
    });
    document.addEventListener('click', event => {
        if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
    }, true);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !panel.hidden) {
            event.preventDefault();
            setOpen(false, true);
        }
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
    window.addEventListener('pageshow', update);
    window.addEventListener('storage', event => {
        if (!event.key || groups.some(group => group.key === event.key)) update();
    });
    document.addEventListener('DOMContentLoaded', update, { once: true });
})();
