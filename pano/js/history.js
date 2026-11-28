/* =========================================================
   history.js — Takvim / Geçmiş ekranı
   ========================================================= */
window.DT = window.DT || {};

(function () {
    'use strict';

    const U = DT.Utils;
    const DOW = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

    let viewYear = null;
    let viewMonth = null;   // 0-11

    function ensureMonth() {
        if (viewYear === null) {
            const d = U.strToDate(DT.state.selectedDate);
            viewYear = d.getFullYear();
            viewMonth = d.getMonth();
        }
    }

    function hasRecords(date) {
        const recs = DT.Store.recordsForDate(date);
        return recs.some(function (r) {
            return r.type !== 'habit' || DT.Store.isCompletedOn(r, date);
        });
    }

    function calendar() {
        ensureMonth();
        const card = document.createElement('div');
        card.className = 'calendar';

        const head = document.createElement('div');
        head.className = 'calendar__head';
        const prev = document.createElement('button');
        prev.type = 'button'; prev.className = 'icon-btn'; prev.dataset.sfx = 'click';
        prev.setAttribute('aria-label', 'Önceki ay'); prev.textContent = '‹';
        prev.addEventListener('click', function () {
            viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; }
            DT.History.render();
        });
        const label = document.createElement('div');
        label.className = 'calendar__month';
        label.textContent = U.formatMonth(viewYear, viewMonth);
        const next = document.createElement('button');
        next.type = 'button'; next.className = 'icon-btn'; next.dataset.sfx = 'click';
        next.setAttribute('aria-label', 'Sonraki ay'); next.textContent = '›';
        next.addEventListener('click', function () {
            viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; }
            DT.History.render();
        });
        head.append(prev, label, next);
        card.appendChild(head);

        const grid = document.createElement('div');
        grid.className = 'calendar__grid';
        DOW.forEach(function (d) {
            const c = document.createElement('div');
            c.className = 'calendar__dow';
            c.textContent = d;
            grid.appendChild(c);
        });

        const first = new Date(viewYear, viewMonth, 1);
        let offset = first.getDay() - 1;       // Pazartesi = 0
        if (offset < 0) offset = 6;
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const today = U.todayStr();

        for (let i = 0; i < offset; i++) {
            const blank = document.createElement('div');
            grid.appendChild(blank);
        }
        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = viewYear + '-' + U.pad2(viewMonth + 1) + '-' + U.pad2(day);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'calendar__day';
            btn.dataset.sfx = 'click';
            btn.textContent = String(day);
            if (dateStr === today) btn.classList.add('calendar__day--today');
            if (dateStr === DT.state.selectedDate) btn.classList.add('calendar__day--selected');
            if (hasRecords(dateStr)) btn.classList.add('calendar__day--has');
            btn.setAttribute('aria-label', U.formatLong(dateStr));
            btn.addEventListener('click', function () {
                DT.App.setDate(dateStr);
            });
            grid.appendChild(btn);
        }
        card.appendChild(grid);
        return card;
    }

    function render() {
        const root = document.getElementById('view-history');
        if (!root) return;
        root.replaceChildren();

        const head = document.createElement('div');
        head.className = 'section-head';
        const h = document.createElement('h2');
        h.textContent = 'Geçmiş';
        const todayBtn = document.createElement('button');
        todayBtn.type = 'button';
        todayBtn.className = 'btn btn--tonal';
        todayBtn.dataset.sfx = 'click';
        todayBtn.textContent = 'Bugüne git';
        todayBtn.addEventListener('click', function () { DT.App.setDate(U.todayStr()); });
        head.append(h, todayBtn);
        root.appendChild(head);

        root.appendChild(calendar());

        const dayHead = document.createElement('div');
        dayHead.className = 'section-head';
        const dh = document.createElement('h3');
        dh.style.fontSize = '16px';
        dh.style.fontWeight = '500';
        dh.textContent = U.formatFull(DT.state.selectedDate);
        dayHead.appendChild(dh);
        root.appendChild(dayHead);

        root.appendChild(DT.App.buildToolbar());

        const all = DT.Store.recordsForDate(DT.state.selectedDate);
        const filtered = all.filter(function (r) { return DT.Store.matchesFilters(r); });
        const sorted = DT.Store.sortRecords(filtered, DT.state.selectedDate);

        if (!sorted.length) {
            const querying = DT.state.filters.query || DT.state.filters.type !== 'all' || DT.state.filters.status !== 'all';
            root.appendChild(querying
                ? DT.UI.emptyState('🔍', 'Sonuç bulunamadı', 'Bu gün için filtreyle eşleşen kayıt yok.')
                : DT.UI.emptyState('📭', 'Bu gün için kayıt yok', 'Başka bir gün seçebilir ya da yeni kayıt ekleyebilirsin.'));
            return;
        }

        const list = document.createElement('div');
        list.className = 'record-list';
        sorted.forEach(function (rec) {
            list.appendChild(DT.UI.recordCard(rec, {
                date: DT.state.selectedDate,
                onToggle: function (r) { DT.Store.toggleComplete(r.id, DT.state.selectedDate); DT.Sound.play('tap', 0.7); },
                onEdit: function (r) { DT.Editor.openEdit(r); }
            }));
        });
        root.appendChild(list);
    }

    DT.History = { render: render };
})();
