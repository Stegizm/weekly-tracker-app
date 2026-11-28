/* =========================================================
   editor.js — Kayıt ekleme / düzenleme bottom sheet
   ========================================================= */
window.DT = window.DT || {};

(function () {
    'use strict';

    const U = DT.Utils;

    function open(record) {
        const isNew = !record;
        const original = record ? DT.Store.normalizeRecord(JSON.parse(JSON.stringify(record))) : null;

        // Form durumu (yerel kopya)
        const draft = {
            type: original ? original.type : 'task',
            title: original ? original.title : '',
            description: original ? original.description : '',
            date: original ? original.date : (DT.state.selectedDate || U.todayStr()),
            time: original ? original.time : null,
            priority: original ? original.priority : 'medium',
            color: original ? original.color : DT.CONST.COLORS[0],
            completed: original ? original.completed : false,
            attachments: original ? original.attachments.slice() : []
        };
        const originalAttachmentIds = {};
        draft.attachments.forEach(function (a) { originalAttachmentIds[a.id] = true; });

        const objectUrls = [];
        function trackUrl(url) { objectUrls.push(url); return url; }

        const ctl = DT.UI.createOverlay({
            contentClass: 'sheet',
            label: isNew ? 'Yeni kayıt' : 'Kaydı düzenle'
        });
        const sheet = ctl.root;

        function cleanupOrphanAttachments() {
            draft.attachments.forEach(function (a) {
                if (!originalAttachmentIds[a.id] && (a.kind === 'image' || a.kind === 'file')) {
                    DT.Files.del(a.id);
                }
            });
        }
        ctl.onClose = function () {
            objectUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
            cleanupOrphanAttachments();
        };

        /* ---- İskelet ---- */
        const grab = document.createElement('div');
        grab.className = 'sheet__grabber';
        const head = document.createElement('div');
        head.className = 'sheet__head';
        const title = document.createElement('div');
        title.className = 'sheet__title';
        title.textContent = isNew ? 'Yeni kayıt' : 'Kaydı düzenle';
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'icon-btn';
        closeBtn.dataset.sfx = 'click';
        closeBtn.setAttribute('aria-label', 'Kapat');
        closeBtn.textContent = '✕';
        closeBtn.addEventListener('click', function () { ctl.close(); });
        head.append(title, closeBtn);

        const body = document.createElement('div');
        body.className = 'sheet__body';

        const foot = document.createElement('div');
        foot.className = 'sheet__foot';

        sheet.append(grab, head, body, foot);

        /* ---- Alan yardımcıları ---- */
        function field(labelText, control, hint) {
            const wrap = document.createElement('div');
            wrap.className = 'field';
            if (labelText) {
                const lbl = document.createElement('label');
                const id = 'f_' + U.uid().slice(0, 8);
                lbl.textContent = labelText;
                lbl.htmlFor = id;
                control.id = id;
                wrap.appendChild(lbl);
            }
            wrap.appendChild(control);
            if (hint) {
                const h = document.createElement('div');
                h.className = 'alt-text';
                h.textContent = hint;
                wrap.appendChild(h);
            }
            return wrap;
        }

        /* Başlık */
        const titleInput = document.createElement('input');
        titleInput.type = 'text';
        titleInput.className = 'input';
        titleInput.placeholder = 'Ne yapacaksın?';
        titleInput.value = draft.title;
        titleInput.maxLength = 200;
        titleInput.addEventListener('input', function () { draft.title = titleInput.value; });

        /* Açıklama */
        const descInput = document.createElement('textarea');
        descInput.className = 'textarea';
        descInput.placeholder = 'Açıklama (isteğe bağlı)';
        descInput.value = draft.description;
        descInput.addEventListener('input', function () { draft.description = descInput.value; });

        /* Tür segment */
        const typeRow = document.createElement('div');
        typeRow.className = 'segment';
        typeRow.setAttribute('role', 'group');
        typeRow.setAttribute('aria-label', 'Kayıt türü');
        const typeButtons = {};
        ['task', 'habit', 'note'].forEach(function (key) {
            const t = DT.CONST.TYPES[key];
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.sfx = 'click';
            b.setAttribute('aria-pressed', draft.type === key ? 'true' : 'false');
            b.textContent = t.icon + ' ' + t.label;
            b.addEventListener('click', function () {
                draft.type = key;
                Object.keys(typeButtons).forEach(function (k) {
                    typeButtons[k].setAttribute('aria-pressed', k === key ? 'true' : 'false');
                });
                syncTypeVisibility();
            });
            typeButtons[key] = b;
            typeRow.appendChild(b);
        });

        /* Tarih + saat */
        const dateInput = document.createElement('input');
        dateInput.type = 'date';
        dateInput.className = 'input';
        dateInput.value = draft.date;
        dateInput.addEventListener('change', function () {
            draft.date = U.isValidDateStr(dateInput.value) ? dateInput.value : U.todayStr();
        });

        const timeInput = document.createElement('input');
        timeInput.type = 'time';
        timeInput.className = 'input';
        timeInput.value = draft.time || '';
        timeInput.addEventListener('change', function () {
            draft.time = /^\d{2}:\d{2}$/.test(timeInput.value) ? timeInput.value : null;
        });

        /* Öncelik */
        const priorityRow = document.createElement('div');
        priorityRow.className = 'chip-row';
        priorityRow.setAttribute('role', 'group');
        priorityRow.setAttribute('aria-label', 'Öncelik');
        const priorityChips = {};
        ['low', 'medium', 'high'].forEach(function (key) {
            const p = DT.CONST.PRIORITIES[key];
            const c = document.createElement('button');
            c.type = 'button';
            c.className = 'chip';
            c.dataset.sfx = 'click';
            c.setAttribute('aria-pressed', draft.priority === key ? 'true' : 'false');
            c.textContent = p.label;
            c.addEventListener('click', function () {
                draft.priority = key;
                Object.keys(priorityChips).forEach(function (k) {
                    priorityChips[k].setAttribute('aria-pressed', k === key ? 'true' : 'false');
                });
            });
            priorityChips[key] = c;
            priorityRow.appendChild(c);
        });

        /* Renk */
        const colorRow = document.createElement('div');
        colorRow.className = 'color-swatches';
        colorRow.setAttribute('role', 'group');
        colorRow.setAttribute('aria-label', 'Renk');
        const colorButtons = {};
        DT.CONST.COLORS.forEach(function (hex) {
            const s = document.createElement('button');
            s.type = 'button';
            s.className = 'swatch';
            s.dataset.sfx = 'click';
            s.style.background = hex;
            s.setAttribute('aria-label', 'Renk ' + hex);
            s.setAttribute('aria-pressed', draft.color === hex ? 'true' : 'false');
            s.addEventListener('click', function () {
                draft.color = hex;
                Object.keys(colorButtons).forEach(function (h) { colorButtons[h].setAttribute('aria-pressed', h === hex ? 'true' : 'false'); });
            });
            colorButtons[hex] = s;
            colorRow.appendChild(s);
        });

        /* Ekler */
        const attachWrap = document.createElement('div');
        attachWrap.className = 'field';
        const attachLabel = document.createElement('div');
        attachLabel.className = 'field__label';
        attachLabel.textContent = 'Ekler';
        const attachList = document.createElement('div');
        attachList.className = 'stack';
        const attachBar = document.createElement('div');
        attachBar.className = 'chip-row';

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.multiple = true;
        fileInput.hidden = true;
        fileInput.addEventListener('change', function () {
            addFiles(fileInput.files);
            fileInput.value = '';
        });

        const anyFileInput = document.createElement('input');
        anyFileInput.type = 'file';
        anyFileInput.multiple = true;
        anyFileInput.hidden = true;
        anyFileInput.addEventListener('change', function () {
            addFiles(anyFileInput.files);
            anyFileInput.value = '';
        });

        const addImageBtn = document.createElement('button');
        addImageBtn.type = 'button';
        addImageBtn.className = 'chip';
        addImageBtn.dataset.sfx = 'click';
        addImageBtn.textContent = '🖼 Görsel ekle';
        addImageBtn.addEventListener('click', function () { fileInput.click(); });

        const addFileBtn = document.createElement('button');
        addFileBtn.type = 'button';
        addFileBtn.className = 'chip';
        addFileBtn.dataset.sfx = 'click';
        addFileBtn.textContent = '📎 Dosya ekle';
        addFileBtn.addEventListener('click', function () { anyFileInput.click(); });

        const addLinkBtn = document.createElement('button');
        addLinkBtn.type = 'button';
        addLinkBtn.className = 'chip';
        addLinkBtn.dataset.sfx = 'click';
        addLinkBtn.textContent = '🔗 Bağlantı ekle';
        addLinkBtn.addEventListener('click', askLink);

        attachBar.append(addImageBtn, addFileBtn, addLinkBtn);
        attachWrap.append(attachLabel, attachList, attachBar, fileInput, anyFileInput);

        function renderAttachments() {
            attachList.replaceChildren();
            if (!draft.attachments.length) {
                const t = document.createElement('div');
                t.className = 'alt-text';
                t.textContent = 'Henüz ek yok.';
                attachList.appendChild(t);
                return;
            }
            draft.attachments.forEach(function (a) {
                attachList.appendChild(attachmentRow(a));
            });
        }

        function attachmentRow(a) {
            const row = document.createElement('div');
            row.className = 'badge';
            row.style.justifyContent = 'space-between';
            row.style.width = '100%';
            row.style.padding = '8px 12px';

            const left = document.createElement('span');
            left.style.display = 'flex';
            left.style.alignItems = 'center';
            left.style.gap = '8px';
            left.style.minWidth = '0';

            if (a.kind === 'image') {
                const img = document.createElement('img');
                img.alt = a.name || 'görsel';
                img.style.width = '40px';
                img.style.height = '40px';
                img.style.objectFit = 'cover';
                img.style.borderRadius = '6px';
                img.style.flex = '0 0 auto';
                DT.Files.get(a.id).then(function (blob) {
                    if (blob) img.src = trackUrl(URL.createObjectURL(blob));
                });
                left.appendChild(img);
            } else {
                const ic = document.createElement('span');
                ic.textContent = a.kind === 'link' ? '🔗' : '📎';
                left.appendChild(ic);
            }
            const nm = document.createElement('span');
            nm.style.overflow = 'hidden';
            nm.style.textOverflow = 'ellipsis';
            nm.style.whiteSpace = 'nowrap';
            nm.textContent = a.name || (a.kind === 'link' ? a.url : 'dosya');
            left.appendChild(nm);

            const rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'icon-btn';
            rm.dataset.sfx = 'click';
            rm.style.width = '32px';
            rm.style.height = '32px';
            rm.style.fontSize = '15px';
            rm.setAttribute('aria-label', 'Eki kaldır: ' + (a.name || ''));
            rm.textContent = '✕';
            rm.addEventListener('click', function () {
                draft.attachments = draft.attachments.filter(function (x) { return x.id !== a.id; });
                if (a.kind !== 'link') DT.Files.del(a.id);
                renderAttachments();
            });

            row.append(left, rm);
            return row;
        }

        function addFiles(fileList) {
            const files = Array.prototype.slice.call(fileList || []);
            files.forEach(function (file) {
                const id = U.uid();
                const isImg = (file.type || '').startsWith('image/');
                DT.Files.put(id, file);
                draft.attachments.push({
                    id: id, name: file.name || (isImg ? 'görsel' : 'dosya'),
                    type: file.type || '', size: file.size || 0,
                    kind: isImg ? 'image' : 'file', url: null
                });
            });
            if (files.length) renderAttachments();
        }

        function askLink() {
            const sub = DT.UI.createOverlay({ label: 'Bağlantı ekle' });
            const box = sub.root;
            box.classList.add('dialog');
            const h = document.createElement('h2');
            h.className = 'dialog__title';
            h.textContent = 'Bağlantı ekle';
            const input = document.createElement('input');
            input.type = 'url';
            input.className = 'input';
            input.placeholder = 'https://...';
            input.style.marginTop = '12px';
            const actions = document.createElement('div');
            actions.className = 'dialog__actions';
            const cancel = document.createElement('button');
            cancel.type = 'button'; cancel.className = 'btn btn--text'; cancel.textContent = 'İptal';
            cancel.addEventListener('click', function () { sub.close(); });
            const ok = document.createElement('button');
            ok.type = 'button'; ok.className = 'btn btn--filled'; ok.textContent = 'Ekle';
            ok.addEventListener('click', function () {
                let raw = input.value.trim();
                if (!raw) return;
                if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = 'https://' + raw;
                let url;
                try { url = new URL(raw); } catch (e) { DT.UI.toast('Geçerli bir adres girin.', { type: 'error' }); return; }
                if (url.protocol !== 'http:' && url.protocol !== 'https:') {
                    DT.UI.toast('Yalnızca http/https adresleri desteklenir.', { type: 'error' }); return;
                }
                draft.attachments.push({
                    id: U.uid(), name: url.hostname.replace(/^www\./, ''), type: '', size: 0,
                    kind: 'link', url: url.href
                });
                renderAttachments();
                sub.close();
            });
            input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
            actions.append(cancel, ok);
            box.append(h, input, actions);
            setTimeout(function () { input.focus(); }, 0);
        }

        /* ---- Alanları yerleştir ---- */
        body.append(
            field('Başlık', titleInput),
            field('Açıklama', descInput),
            field('Tür', typeRow),
            (function () {
                const row = document.createElement('div');
                row.className = 'field-row';
                row.append(field('Tarih', dateInput), field('Saat', timeInput));
                return row;
            })(),
            field('Öncelik', priorityRow),
            field('Renk', colorRow),
            attachWrap
        );

        function syncTypeVisibility() {
            const noteType = draft.type === 'note';
            priorityRow.parentElement.style.display = noteType ? 'none' : '';
        }
        syncTypeVisibility();
        renderAttachments();

        /* ---- Alt butonlar ---- */
        if (!isNew) {
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'btn btn--text';
            del.dataset.sfx = 'crumple';
            del.style.color = 'var(--error)';
            del.textContent = 'Sil';
            del.addEventListener('click', function () {
                DT.UI.confirm({
                    title: 'Kaydı sil',
                    message: '"' + (draft.title || 'Başlıksız') + '" kalıcı olarak silinecek.',
                    confirmLabel: 'Sil', danger: true
                }).then(function (ok) {
                    if (!ok) return;
                    ctl.onClose = function () {
                        objectUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
                    };
                    ctl.close();
                    DT.Store.deleteRecord(original.id);
                    DT.Sound.play('crumple');
                    DT.UI.toast('Kayıt silindi.', { type: 'success' });
                });
            });
            foot.appendChild(del);
        }

        const spacer = document.createElement('span');
        spacer.className = 'spacer';
        foot.appendChild(spacer);

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn--text';
        cancelBtn.dataset.sfx = 'click';
        cancelBtn.textContent = 'Vazgeç';
        cancelBtn.addEventListener('click', function () { ctl.close(); });

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn btn--filled';
        saveBtn.dataset.sfx = 'paper';
        saveBtn.textContent = isNew ? 'Ekle' : 'Kaydet';
        saveBtn.addEventListener('click', save);

        foot.append(cancelBtn, saveBtn);

        function save() {
            const t = titleInput.value.trim();
            const d = descInput.value.trim();
            if (!t && !d) {
                DT.UI.toast('Bir başlık ya da açıklama girin.', { type: 'error' });
                titleInput.focus();
                return;
            }
            const payload = {
                type: draft.type,
                title: t,
                description: d,
                date: draft.date,
                time: draft.time,
                priority: draft.priority,
                color: draft.color,
                completed: draft.completed,
                attachments: draft.attachments
            };
            if (isNew) {
                DT.Store.addRecord(payload);
                DT.UI.toast('Kayıt eklendi.', { type: 'success', duration: 2500 });
            } else {
                DT.Store.updateRecord(original.id, payload);
                DT.UI.toast('Kayıt güncellendi.', { type: 'success', duration: 2500 });
            }
            ctl.onClose = function () {
                objectUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
            };
            ctl.close();
        }

        titleInput.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); save(); }
        });

        setTimeout(function () { titleInput.focus(); }, 60);
        return ctl;
    }

    DT.Editor = {
        open: open,
        openNew: function (date) { return open(null); },
        openEdit: function (rec) { return open(rec); },
        openPreview: function (attachment) {
            const ctl = DT.UI.createOverlay({ contentClass: 'dialog', label: attachment.name || 'Önizleme' });
            const box = ctl.root;
            box.style.width = 'min(720px, 100%)';
            const h = document.createElement('h2');
            h.className = 'dialog__title';
            h.textContent = attachment.name || 'Önizleme';
            box.appendChild(h);
            if (attachment.kind === 'link') {
                const a = document.createElement('a');
                a.href = attachment.url;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                a.className = 'btn btn--tonal';
                a.textContent = 'Bağlantıyı yeni sekmede aç';
                a.style.display = 'inline-block';
                a.style.marginTop = '12px';
                box.appendChild(a);
            } else {
                DT.Files.get(attachment.id).then(function (blob) {
                    if (!blob) { DT.UI.toast('Ek bulunamadı.', { type: 'error' }); return; }
                    const url = URL.createObjectURL(blob);
                    ctl.onClose = function () { URL.revokeObjectURL(url); };
                    if ((blob.type || '').startsWith('image/')) {
                        const img = document.createElement('img');
                        img.src = url;
                        img.alt = attachment.name || '';
                        img.style.maxWidth = '100%';
                        img.style.maxHeight = '70vh';
                        img.style.borderRadius = '12px';
                        img.style.marginTop = '12px';
                        img.style.display = 'block';
                        box.appendChild(img);
                    } else {
                        const a = document.createElement('a');
                        a.href = url; a.download = attachment.name || 'dosya';
                        a.className = 'btn btn--tonal';
                        a.textContent = 'Dosyayı indir';
                        a.style.display = 'inline-block';
                        a.style.marginTop = '12px';
                        box.appendChild(a);
                    }
                });
            }
            const actions = document.createElement('div');
            actions.className = 'dialog__actions';
            const close = document.createElement('button');
            close.type = 'button'; close.className = 'btn btn--filled'; close.textContent = 'Kapat';
            close.addEventListener('click', function () { ctl.close(); });
            actions.appendChild(close);
            box.appendChild(actions);
        }
    };
})();
