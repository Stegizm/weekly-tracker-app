/* =========================================================
   ui.js — Bildirimler, dialog/modal katmanı ve ortak kart üretici
   ========================================================= */
window.DT = window.DT || {};

(function () {
    'use strict';

    const U = DT.Utils;

    /* --------------------------- Toast / Snackbar --------------------------- */
    function toast(message, opts) {
        opts = opts || {};
        const type = opts.type || 'info';
        const duration = opts.duration === undefined ? 4000 : opts.duration;
        const root = document.getElementById('toasts');
        if (!root) return { close: function () {} };

        while (root.children.length >= 4) root.firstElementChild.remove();

        const el = document.createElement('div');
        el.className = 'toast toast--' + type;
        el.setAttribute('role', type === 'error' ? 'alert' : 'status');

        const msg = document.createElement('div');
        msg.className = 'toast__msg';
        msg.textContent = message;
        el.appendChild(msg);

        let timer = null;
        let closed = false;
        function close() {
            if (closed) return;
            closed = true;
            clearTimeout(timer);
            el.classList.add('out');
            setTimeout(function () { el.remove(); }, 220);
        }

        if (opts.action && opts.action.label) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'toast__action';
            b.textContent = opts.action.label;
            b.addEventListener('click', function () {
                close();
                if (typeof opts.action.run === 'function') opts.action.run();
            });
            el.appendChild(b);
        }

        root.appendChild(el);
        if (duration > 0) timer = setTimeout(close, duration);

        return {
            close: close,
            isOpen: function () { return el.isConnected && !closed; }
        };
    }

    /* --------------------------- Katman / Modal --------------------------- */
    const overlayStack = [];

    function trapFocus(container, e) {
        const focusables = container.querySelectorAll(
            'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
        );
        const list = Array.prototype.filter.call(focusables, function (el) {
            return el.offsetParent !== null || el === document.activeElement;
        });
        if (!list.length) return;
        const first = list[0], last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault(); last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault(); first.focus();
        }
    }

    document.addEventListener('keydown', function (e) {
        if (!overlayStack.length) return;
        const top = overlayStack[overlayStack.length - 1];
        if (e.key === 'Escape') {
            if (top.escapeDisabled) return;
            e.preventDefault();
            top.close();
        } else if (e.key === 'Tab') {
            trapFocus(top.root, e);
        }
    });

    function createOverlay(opts) {
        opts = opts || {};
        const scrim = document.createElement('div');
        scrim.className = 'scrim';
        const content = document.createElement('div');
        content.className = opts.contentClass || 'dialog';
        content.setAttribute('role', 'dialog');
        content.setAttribute('aria-modal', 'true');
        if (opts.label) content.setAttribute('aria-label', opts.label);
        scrim.appendChild(content);

        const prevFocus = document.activeElement;
        const ctl = {
            root: content,
            scrim: scrim,
            escapeDisabled: !!opts.escapeDisabled,
            onClose: null,
            close: function () {
                const i = overlayStack.indexOf(ctl);
                if (i >= 0) overlayStack.splice(i, 1);
                scrim.remove();
                if (ctl.onClose) ctl.onClose();
                if (prevFocus && prevFocus.focus) {
                    try { prevFocus.focus(); } catch (e) { /* yoksay */ }
                }
            }
        };

        if (opts.closeOnScrim !== false) {
            scrim.addEventListener('pointerdown', function (e) {
                if (e.target === scrim) ctl.close();
            });
        }

        const root = document.getElementById('modalRoot') || document.body;
        root.appendChild(scrim);
        overlayStack.push(ctl);
        return ctl;
    }

    function confirmDialog(opts) {
        opts = opts || {};
        return new Promise(function (resolve) {
            let settled = false;
            const settle = function (value) {
                if (settled) return;
                settled = true;
                resolve(value);
            };
            const ctl = createOverlay({ label: opts.title || 'Onay' });
            const box = ctl.root;

            const icon = document.createElement('div');
            icon.className = 'dialog__icon';
            icon.textContent = opts.icon || (opts.danger ? '🗑' : '❔');
            box.appendChild(icon);

            const title = document.createElement('h2');
            title.className = 'dialog__title';
            title.textContent = opts.title || 'Emin misiniz?';
            box.appendChild(title);

            if (opts.message) {
                const text = document.createElement('p');
                text.className = 'dialog__text';
                text.textContent = opts.message;
                box.appendChild(text);
            }

            const actions = document.createElement('div');
            actions.className = 'dialog__actions';

            const cancel = document.createElement('button');
            cancel.type = 'button';
            cancel.className = 'btn btn--text';
            cancel.dataset.sfx = 'click';
            cancel.textContent = opts.cancelLabel || 'Vazgeç';
            cancel.addEventListener('click', function () { settle(false); ctl.close(); });

            const ok = document.createElement('button');
            ok.type = 'button';
            ok.className = 'btn ' + (opts.danger ? 'btn--danger' : 'btn--filled');
            ok.dataset.sfx = 'click';
            ok.textContent = opts.confirmLabel || 'Tamam';
            ok.addEventListener('click', function () { settle(true); ctl.close(); });

            actions.append(cancel, ok);
            box.appendChild(actions);

            ctl.onClose = function () { settle(false); };
            setTimeout(function () { (opts.danger ? cancel : ok).focus(); }, 0);
        });
    }

    /* --------------------------- Rozetler --------------------------- */
    function typeBadge(rec) {
        const t = DT.CONST.TYPES[rec.type] || DT.CONST.TYPES.task;
        const b = document.createElement('span');
        b.className = 'badge badge--type' + (rec.type === 'habit' ? ' badge--habit' : '');
        b.textContent = t.icon + ' ' + t.label;
        return b;
    }
    function priorityBadge(rec) {
        if (rec.type === 'note') return null;
        const p = DT.CONST.PRIORITIES[rec.priority] || DT.CONST.PRIORITIES.medium;
        const b = document.createElement('span');
        b.className = 'badge badge--' + p.id;
        b.textContent = p.label;
        return b;
    }

    /* --------------------------- Kayıt kartı --------------------------- */
    function recordCard(rec, opts) {
        opts = opts || {};
        const date = opts.date || DT.state.selectedDate;
        const completed = DT.Store.isCompletedOn(rec, date);

        const card = document.createElement('div');
        card.className = 'record-card' + (completed ? ' record-card--completed' : '');
        card.dataset.id = rec.id;
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', (rec.title || 'Kayıt') + ' — düzenlemek için aç');

        const accent = document.createElement('span');
        accent.className = 'record-card__accent';
        accent.style.background = rec.color;
        card.appendChild(accent);

        // Tamamlama düğmesi (görev/alışkanlık)
        if (rec.type !== 'note') {
            const check = document.createElement('button');
            check.type = 'button';
            check.className = 'check record-card__check';
            check.dataset.sfx = 'click';
            check.setAttribute('aria-pressed', completed ? 'true' : 'false');
            check.setAttribute('aria-label', completed ? 'Tamamlanmadı olarak işaretle' : 'Tamamlandı olarak işaretle');
            check.title = completed ? 'Geri al' : 'Tamamlandı işaretle';
            const box = document.createElement('span');
            box.className = 'check__box';
            box.textContent = '✓';
            check.appendChild(box);
            check.addEventListener('click', function (e) {
                e.stopPropagation();
                if (opts.onToggle) opts.onToggle(rec);
            });
            card.appendChild(check);
        }

        // Seçim kutusu (seçim modunda görünür)
        const select = document.createElement('span');
        select.className = 'record-card__select';
        const sbox = document.createElement('span');
        sbox.className = 'check__box';
        sbox.textContent = '✓';
        select.appendChild(sbox);
        card.appendChild(select);

        const body = document.createElement('div');
        body.className = 'record-card__body';

        const title = document.createElement('div');
        title.className = 'record-card__title';
        title.textContent = rec.title || '(Başlıksız)';
        body.appendChild(title);

        if (rec.description) {
            const desc = document.createElement('div');
            desc.className = 'record-card__desc';
            desc.textContent = rec.description;
            body.appendChild(desc);
        }

        const meta = document.createElement('div');
        meta.className = 'record-card__meta';
        meta.appendChild(typeBadge(rec));
        const pb = priorityBadge(rec);
        if (pb) meta.appendChild(pb);
        if (rec.time) {
            const tm = document.createElement('span');
            tm.className = 'record-card__time';
            tm.textContent = '🕘 ' + rec.time;
            meta.appendChild(tm);
        }
        if (rec.type === 'habit' && rec.habitData) {
            const st = document.createElement('span');
            st.className = 'badge badge--streak';
            st.textContent = '🔥 ' + (rec.habitData.streak || 0) + ' gün';
            meta.appendChild(st);
        }
        body.appendChild(meta);
        card.appendChild(body);

        card.addEventListener('click', function () {
            if (document.body.classList.contains('selecting')) return;
            if (opts.onEdit) opts.onEdit(rec);
        });
        card.addEventListener('keydown', function (e) {
            if (document.body.classList.contains('selecting')) return;
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (opts.onEdit) opts.onEdit(rec);
            }
        });

        if (opts.selected) card.classList.add('record-card--selected');
        return card;
    }

    function emptyState(icon, title, text) {
        const wrap = document.createElement('div');
        wrap.className = 'empty';
        const ic = document.createElement('div');
        ic.className = 'empty__icon';
        ic.textContent = icon;
        const h = document.createElement('div');
        h.className = 'empty__title';
        h.textContent = title;
        const p = document.createElement('div');
        p.className = 'empty__text';
        p.textContent = text;
        wrap.append(ic, h, p);
        return wrap;
    }

    DT.UI = {
        toast: toast,
        confirm: confirmDialog,
        createOverlay: createOverlay,
        recordCard: recordCard,
        typeBadge: typeBadge,
        priorityBadge: priorityBadge,
        emptyState: emptyState
    };
})();
