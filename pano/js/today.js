/* =========================================================
   today.js — "Bugün" ekranı
   ========================================================= */
window.DT = window.DT || {};

(function () {
    'use strict';

    const U = DT.Utils;

    function dateNav() {
        const date = DT.state.selectedDate;
        const nav = document.createElement('div');
        nav.className = 'date-nav';

        const prev = document.createElement('button');
        prev.type = 'button';
        prev.className = 'icon-btn';
        prev.dataset.sfx = 'click';
        prev.setAttribute('aria-label', 'Önceki gün');
        prev.textContent = '‹';
        prev.addEventListener('click', function () { DT.App.setDate(U.addDays(date, -1)); });

        const label = document.createElement('div');
        label.className = 'date-nav__label';
        const rel = U.relativeDay(date);
        const main = document.createElement('span');
        main.textContent = rel || U.formatLong(date);
        label.appendChild(main);
        if (rel) {
            const sub = document.createElement('small');
            sub.textContent = U.formatLong(date);
            label.appendChild(sub);
        }

        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'icon-btn';
        next.dataset.sfx = 'click';
        next.setAttribute('aria-label', 'Sonraki gün');
        next.textContent = '›';
        next.addEventListener('click', function () { DT.App.setDate(U.addDays(date, 1)); });

        nav.append(prev, label, next);

        if (date !== U.todayStr()) {
            const today = document.createElement('button');
            today.type = 'button';
            today.className = 'today-btn';
            today.dataset.sfx = 'click';
            today.textContent = 'Bugün';
            today.addEventListener('click', function () { DT.App.setDate(U.todayStr()); });
            nav.appendChild(today);
        }
        return nav;
    }

    function progressCard(records) {
        const p = DT.Store.progressFor(records, DT.state.selectedDate);
        const card = document.createElement('div');
        card.className = 'progress-card';

        const top = document.createElement('div');
        top.className = 'progress-card__top';
        const count = document.createElement('div');
        count.className = 'progress-card__count';
        const b = document.createElement('b');
        b.textContent = p.done + '/' + p.total;
        count.append(b, document.createTextNode(' tamamlandı'));
        const pct = document.createElement('div');
        pct.className = 'progress-card__percent';
        pct.textContent = '%' + p.percent;
        top.append(count, pct);

        const bar = document.createElement('div');
        bar.className = 'progress-bar';
        bar.setAttribute('role', 'progressbar');
        bar.setAttribute('aria-valuenow', String(p.percent));
        bar.setAttribute('aria-valuemin', '0');
        bar.setAttribute('aria-valuemax', '100');
        const fill = document.createElement('div');
        fill.className = 'progress-bar__fill';
        fill.style.width = p.percent + '%';
        bar.appendChild(fill);

        const stats = document.createElement('div');
        stats.className = 'progress-card__stats';
        const groups = { task: 0, habit: 0, note: 0 };
        records.forEach(function (r) { groups[r.type]++; });
        [['task', '☑', 'görev'], ['habit', '↻', 'alışkanlık'], ['note', '✎', 'not']].forEach(function (g) {
            if (!groups[g[0]]) return;
            const s = document.createElement('span');
            s.className = 'stat';
            const bb = document.createElement('b');
            bb.textContent = String(groups[g[0]]);
            s.append(document.createTextNode(g[1] + ' '), bb, document.createTextNode(' ' + g[2]));
            stats.appendChild(s);
        });

        card.append(top, bar, stats);
        return card;
    }

    function render() {
        const root = document.getElementById('view-today');
        if (!root) return;
        root.replaceChildren();

        const date = DT.state.selectedDate;
        root.appendChild(dateNav());

        const all = DT.Store.recordsForDate(date);
        root.appendChild(progressCard(all));

        root.appendChild(DT.App.buildToolbar());

        const filtered = all.filter(function (r) { return DT.Store.matchesFilters(r); });
        const sorted = DT.Store.sortRecords(filtered, date);

        if (!sorted.length) {
            const querying = DT.state.filters.query || DT.state.filters.type !== 'all' || DT.state.filters.status !== 'all';
            if (querying) {
                root.appendChild(DT.UI.emptyState('🔍', 'Sonuç bulunamadı', 'Aramanla veya filtrelerle eşleşen kayıt yok. Filtreleri temizleyip tekrar dene.'));
            } else {
                root.appendChild(DT.UI.emptyState('🗒️', 'Bu gün için henüz kayıt yok', 'Yeni bir görev, alışkanlık ya da not eklemek için + butonuna dokun.'));
            }
            return;
        }

        const list = document.createElement('div');
        list.className = 'record-list';
        sorted.forEach(function (rec) {
            list.appendChild(DT.UI.recordCard(rec, {
                date: date,
                onToggle: function (r) {
                    DT.Store.toggleComplete(r.id, date);
                    DT.Sound.play('tap', 0.7);
                },
                onEdit: function (r) { DT.Editor.openEdit(r); }
            }));
        });
        root.appendChild(list);
    }

    DT.Today = { render: render };
})();
