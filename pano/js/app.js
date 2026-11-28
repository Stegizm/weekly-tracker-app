/* =========================================================
   app.js — Başlatma, navigasyon, filtre/arama ve toplu seçim
   ========================================================= */
window.DT = window.DT || {};

(function () {
    'use strict';

    const U = DT.Utils;

    let selecting = false;
    const selectedIds = new Set();

    /* --------------------------- Ses delegasyonu --------------------------- */
    document.addEventListener('pointerdown', function (e) {
        const t = e.target.closest && e.target.closest('[data-sfx]');
        if (!t || t.disabled) return;
        t._sfxTs = performance.now();
        DT.Sound.play(t.dataset.sfx);
    }, true);
    document.addEventListener('click', function (e) {
        const t = e.target.closest && e.target.closest('[data-sfx]');
        if (!t || t.disabled) return;
        if (performance.now() - (t._sfxTs || 0) < 500) return;
        DT.Sound.play(t.dataset.sfx);
    }, true);

    /* --------------------------- Görünüm yönetimi --------------------------- */
    const VIEWS = ['today', 'pano', 'history', 'settings'];

    function setView(name) {
        if (VIEWS.indexOf(name) === -1) name = 'today';
        const prev = DT.state.view;
        if (prev === 'pano' && name !== 'pano' && DT.Pano) DT.Pano.onHide();
        exitSelection();

        DT.state.view = name;
        VIEWS.forEach(function (v) {
            const sec = document.getElementById('view-' + v);
            if (sec) sec.hidden = (v !== name);
        });
        document.body.dataset.view = name;

        document.querySelectorAll('[data-nav]').forEach(function (b) {
            if (b.dataset.nav === name) b.setAttribute('aria-current', 'page');
            else b.removeAttribute('aria-current');
        });

        const main = document.getElementById('main');
        if (main) main.classList.toggle('main--pano', name === 'pano');

        const fab = document.getElementById('fab');
        if (fab) fab.hidden = (name === 'settings' || name === 'pano');

        const selBtn = document.getElementById('selectBtn');
        if (selBtn) {
            selBtn.hidden = (name === 'settings');
            selBtn.setAttribute('aria-pressed', selecting ? 'true' : 'false');
        }

        renderCurrent();
        window.scrollTo(0, 0);
    }

    function renderCurrent() {
        if (DT.state.view === 'today') DT.Today.render();
        else if (DT.state.view === 'pano') DT.Pano.render();
        else if (DT.state.view === 'history') DT.History.render();
        else if (DT.state.view === 'settings') DT.Settings.render();

        if (DT._focusSearch) {
            DT._focusSearch = false;
            const inp = document.querySelector('.search-field input');
            if (inp) { inp.focus(); const v = inp.value; inp.value = ''; inp.value = v; }
        }
    }
    DT.refresh = renderCurrent;

    function setDate(dateStr) {
        if (!U.isValidDateStr(dateStr)) return;
        DT.state.selectedDate = dateStr;
        if (DT.state.view === 'pano') {
            // pano'da gün değişince yeni kartlar yerleşsin
        }
        renderCurrent();
    }

    /* --------------------------- Filtre / arama araç çubuğu --------------------------- */
    function buildToolbar() {
        const wrap = document.createElement('div');
        wrap.className = 'toolbar';

        const search = document.createElement('div');
        search.className = 'search-field';
        const icon = document.createElement('span');
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = '🔍';
        const input = document.createElement('input');
        input.type = 'search';
        input.placeholder = 'Başlık veya açıklamada ara';
        input.value = DT.state.filters.query;
        input.setAttribute('aria-label', 'Ara');
        let timer = null;
        input.addEventListener('input', function () {
            clearTimeout(timer);
            const val = input.value;
            timer = setTimeout(function () {
                DT.state.filters.query = val;
                DT._focusSearch = true;
                renderCurrent();
            }, 220);
        });
        search.append(icon, input);
        wrap.appendChild(search);

        // Tür filtreleri
        const typeRow = document.createElement('div');
        typeRow.className = 'chip-row';
        typeRow.setAttribute('role', 'group');
        typeRow.setAttribute('aria-label', 'Türe göre filtrele');
        const typeOpts = [['all', 'Tümü'], ['task', '☑ Görev'], ['habit', '↻ Alışkanlık'], ['note', '✎ Not']];
        typeOpts.forEach(function (o) {
            const c = document.createElement('button');
            c.type = 'button';
            c.className = 'chip';
            c.dataset.sfx = 'click';
            c.setAttribute('aria-pressed', DT.state.filters.type === o[0] ? 'true' : 'false');
            c.textContent = o[1];
            c.addEventListener('click', function () {
                DT.state.filters.type = o[0];
                renderCurrent();
            });
            typeRow.appendChild(c);
        });
        wrap.appendChild(typeRow);

        // Durum filtreleri
        const statusRow = document.createElement('div');
        statusRow.className = 'chip-row';
        statusRow.setAttribute('role', 'group');
        statusRow.setAttribute('aria-label', 'Duruma göre filtrele');
        const statusOpts = [['all', 'Tüm durumlar'], ['todo', 'Tamamlanmayan'], ['done', 'Tamamlanan']];
        statusOpts.forEach(function (o) {
            const c = document.createElement('button');
            c.type = 'button';
            c.className = 'chip chip--toggle';
            c.dataset.sfx = 'click';
            c.setAttribute('aria-pressed', DT.state.filters.status === o[0] ? 'true' : 'false');
            c.textContent = o[1];
            c.addEventListener('click', function () {
                DT.state.filters.status = o[0];
                renderCurrent();
            });
            statusRow.appendChild(c);
        });
        wrap.appendChild(statusRow);

        return wrap;
    }

    /* --------------------------- Toplu seçim --------------------------- */
    function visibleCards() {
        const view = DT.state.view === 'pano' ? '#view-pano' : (DT.state.view === 'history' ? '#view-history' : '#view-today');
        const root = document.querySelector(view);
        if (!root) return [];
        return Array.prototype.slice.call(root.querySelectorAll('.board-card, .record-card'));
    }

    function updateBulk() {
        document.querySelectorAll('.record-card--selected, .board-card--selected').forEach(function (el) {
            if (!selectedIds.has(el.dataset.id)) el.classList.remove('record-card--selected', 'board-card--selected');
        });
        const cards = visibleCards();
        cards.forEach(function (el) {
            el.classList.toggle('record-card--selected', selectedIds.has(el.dataset.id) && el.classList.contains('record-card'));
            el.classList.toggle('board-card--selected', selectedIds.has(el.dataset.id) && el.classList.contains('board-card'));
        });
        const count = document.getElementById('bulkCount');
        const del = document.getElementById('bulkDelete');
        const all = document.getElementById('bulkAll');
        if (count) count.textContent = selectedIds.size + ' seçili';
        if (del) { del.disabled = selectedIds.size === 0; del.textContent = selectedIds.size ? 'Seçilenleri Sil (' + selectedIds.size + ')' : 'Seçilenleri Sil'; }
        if (all) {
            const everyOn = cards.length > 0 && cards.every(function (el) { return selectedIds.has(el.dataset.id); });
            all.textContent = everyOn ? 'Seçimi Temizle' : 'Tümünü Seç';
            all.disabled = cards.length === 0;
        }
    }

    function enterSelection() {
        if (DT.state.view === 'pano' && DT.Pano) DT.Pano.exitConnect();
        selecting = true;
        selectedIds.clear();
        document.body.classList.add('selecting');
        const bar = document.getElementById('bulkBar');
        if (bar) bar.hidden = false;
        const selBtn = document.getElementById('selectBtn');
        if (selBtn) selBtn.setAttribute('aria-pressed', 'true');
        updateBulk();
        DT.UI.toast('Seçmek için kayıtlara dokun.', { duration: 3000 });
    }

    function exitSelection() {
        selecting = false;
        selectedIds.clear();
        document.body.classList.remove('selecting');
        const bar = document.getElementById('bulkBar');
        if (bar) bar.hidden = true;
        const selBtn = document.getElementById('selectBtn');
        if (selBtn) selBtn.setAttribute('aria-pressed', 'false');
    }
    DT.exitSelection = exitSelection;
    DT.isSelecting = function () { return selecting; };

    function confirmBulkDelete() {
        const ids = Array.from(selectedIds);
        if (!ids.length) return;
        DT.UI.confirm({
            title: 'Seçilenleri sil',
            message: ids.length + ' kayıt kalıcı olarak silinecek. Silme sonrası kısa süre "Geri Al" ile kurtarabilirsin.',
            confirmLabel: 'Sil',
            danger: true
        }).then(function (ok) {
            if (!ok) return;
            const backup = ids.map(function (id) {
                const r = DT.Store.getRecord(id);
                return r ? JSON.parse(JSON.stringify(r)) : null;
            }).filter(Boolean);
            DT.Store.deleteRecords(ids);
            DT.Sound.play('crumple');
            exitSelection();
            renderCurrent();
            DT.UI.toast(backup.length + ' kayıt silindi.', {
                type: 'info', duration: 6000,
                action: { label: 'Geri Al', run: function () { DT.Store.restoreRecords(backup); renderCurrent(); } }
            });
        });
    }

    function bulkSelectAll() {
        const cards = visibleCards();
        const everyOn = cards.length > 0 && cards.every(function (el) { return selectedIds.has(el.dataset.id); });
        cards.forEach(function (el) {
            if (everyOn) selectedIds.delete(el.dataset.id);
            else selectedIds.add(el.dataset.id);
        });
        updateBulk();
    }

    /* Seçim modunda karta dokunma */
    document.getElementById('main').addEventListener('click', function (e) {
        if (!selecting) return;
        const card = e.target.closest && e.target.closest('.board-card, .record-card');
        if (!card) return;
        e.stopPropagation();
        e.preventDefault();
        const id = card.dataset.id;
        if (selectedIds.has(id)) selectedIds.delete(id);
        else selectedIds.add(id);
        updateBulk();
    }, true);

    /* --------------------------- Klavye --------------------------- */
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        if (document.querySelector('.scrim')) return;   // katman kendi kapatır
        if (selecting) { exitSelection(); return; }
        if (DT.state.view === 'pano' && DT.Pano && DT.Pano.isConnecting()) DT.Pano.exitConnect();
    });

    /* --------------------------- Başlatma --------------------------- */
    function init() {
        DT.Store.load();
        DT.state.selectedDate = U.todayStr();
        DT.state.settings.sound = DT.state.settings.sound !== false;
        DT.Sound.setEnabled(DT.state.settings.sound);
        DT.Theme.apply();
        if (DT.Theme && document.getElementById('appThemeToggle')) { /* tema hazır */ }

        DT.onChange(renderCurrent);

        // Navigasyon
        document.querySelectorAll('[data-nav]').forEach(function (b) {
            b.addEventListener('click', function () { setView(b.dataset.nav); });
        });

        // Üst çubuk tema düğmesi
        const themeBtn = document.getElementById('appThemeToggle');
        if (themeBtn) themeBtn.addEventListener('click', function () { DT.Theme.toggleLightDark(); });

        // Toplu seçim düğmesi
        const selBtn = document.getElementById('selectBtn');
        if (selBtn) selBtn.addEventListener('click', function () {
            if (selecting) exitSelection(); else enterSelection();
        });

        // Uzun basma ile seçim moduna geç (liste kartları)
        let pressTimer = null, pressCard = null, pressX = 0, pressY = 0;
        const mainEl = document.getElementById('main');
        mainEl.addEventListener('pointerdown', function (e) {
            if (selecting) return;
            if (DT.state.view === 'pano') return;
            const card = e.target.closest && e.target.closest('.record-card');
            if (!card) return;
            pressCard = card;
            pressX = e.clientX; pressY = e.clientY;
            clearTimeout(pressTimer);
            pressTimer = setTimeout(function () {
                if (pressCard) {
                    enterSelection();
                    selectedIds.add(pressCard.dataset.id);
                    updateBulk();
                    if (navigator.vibrate) { try { navigator.vibrate(20); } catch (err) {} }
                }
                pressCard = null;
            }, 520);
        });
        mainEl.addEventListener('pointermove', function (e) {
            if (!pressCard) return;
            if (Math.hypot(e.clientX - pressX, e.clientY - pressY) > 12) {
                clearTimeout(pressTimer); pressCard = null;
            }
        });
        ['pointerup', 'pointercancel', 'scroll'].forEach(function (ev) {
            window.addEventListener(ev, function () { clearTimeout(pressTimer); pressCard = null; }, true);
        });

        // FAB
        const fab = document.getElementById('fab');
        if (fab) fab.addEventListener('click', function () { DT.Editor.openNew(DT.state.selectedDate); });

        // Toplu seçim çubuğu
        document.getElementById('bulkCancel').addEventListener('click', exitSelection);
        document.getElementById('bulkAll').addEventListener('click', bulkSelectAll);
        document.getElementById('bulkDelete').addEventListener('click', confirmBulkDelete);

        // İlk görünüm
        const start = DT.state.settings.defaultView === 'board' ? 'pano' : 'today';
        setView(start);
    }

    DT.App = {
        init: init,
        setView: setView,
        setDate: setDate,
        buildToolbar: buildToolbar,
        enterSelection: enterSelection,
        exitSelection: exitSelection
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
