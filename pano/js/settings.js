/* =========================================================
   settings.js — Ayarlar ekranı (tema, arka plan, veri yönetimi)
   ========================================================= */
window.DT = window.DT || {};

(function () {
    'use strict';

    const U = DT.Utils;

    function group(titleText) {
        const g = document.createElement('div');
        g.className = 'settings-group';
        const t = document.createElement('div');
        t.className = 'settings-group__title';
        t.textContent = titleText;
        g.appendChild(t);
        return g;
    }

    function row(labelText, subText, control) {
        const r = document.createElement('div');
        r.className = 'set-row';
        const text = document.createElement('div');
        text.className = 'set-row__text';
        const l = document.createElement('div');
        l.className = 'set-row__label';
        l.textContent = labelText;
        text.appendChild(l);
        if (subText) {
            const s = document.createElement('div');
            s.className = 'set-row__sub';
            s.textContent = subText;
            text.appendChild(s);
        }
        r.appendChild(text);
        if (control) {
            const c = document.createElement('div');
            c.className = 'set-row__control';
            c.appendChild(control);
            r.appendChild(c);
        }
        return r;
    }

    function themeSegment() {
        const seg = document.createElement('div');
        seg.className = 'segment';
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', 'Tema');
        const opts = [['light', 'Açık'], ['dark', 'Koyu'], ['system', 'Sistem']];
        const btns = {};
        opts.forEach(function (o) {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.sfx = 'click';
            b.textContent = o[1];
            b.setAttribute('aria-pressed', DT.state.settings.theme === o[0] ? 'true' : 'false');
            b.addEventListener('click', function () {
                DT.state.settings.theme = o[0];
                DT.Theme.apply();
                Object.keys(btns).forEach(function (k) { btns[k].setAttribute('aria-pressed', k === o[0] ? 'true' : 'false'); });
                DT.Store.save();
            });
            btns[o[0]] = b;
            seg.appendChild(b);
        });
        return seg;
    }

    function viewSegment() {
        const seg = document.createElement('div');
        seg.className = 'segment';
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', 'Varsayılan görünüm');
        const opts = [['list', 'Liste'], ['board', 'Pano']];
        const btns = {};
        opts.forEach(function (o) {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.sfx = 'click';
            b.textContent = o[1];
            b.setAttribute('aria-pressed', DT.state.settings.defaultView === o[0] ? 'true' : 'false');
            b.addEventListener('click', function () {
                DT.state.settings.defaultView = o[0];
                Object.keys(btns).forEach(function (k) { btns[k].setAttribute('aria-pressed', k === o[0] ? 'true' : 'false'); });
                DT.Store.save();
                DT.UI.toast('Varsayılan görünüm: ' + o[1], { duration: 2000 });
            });
            btns[o[0]] = b;
            seg.appendChild(b);
        });
        return seg;
    }

    function soundSwitch() {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'switch';
        sw.setAttribute('role', 'switch');
        sw.setAttribute('aria-label', 'Ses efektleri');
        sw.setAttribute('aria-checked', DT.state.settings.sound ? 'true' : 'false');
        sw.addEventListener('click', function () {
            const on = !(DT.state.settings.sound);
            DT.state.settings.sound = on;
            sw.setAttribute('aria-checked', on ? 'true' : 'false');
            DT.Sound.setEnabled(on);
            if (on) DT.Sound.play('click');
            DT.Store.save();
        });
        return sw;
    }

    function bgPreview() {
        const el = document.createElement('div');
        el.className = 'bg-preview';
        if (DT.state.settings.background) {
            el.style.backgroundImage = 'url("' + DT.state.settings.background + '")';
        } else {
            el.style.backgroundImage = DT.Theme.corkTextureURL();
            el.style.backgroundSize = '300px 300px';
        }
        return el;
    }

    /* --------------------------- Arka plan --------------------------- */
    let bgInput = null;
    function pickBackground() {
        if (!bgInput) {
            bgInput = document.createElement('input');
            bgInput.type = 'file';
            bgInput.accept = 'image/*';
            bgInput.hidden = true;
            bgInput.addEventListener('change', function () {
                const file = bgInput.files && bgInput.files[0];
                bgInput.value = '';
                if (!file) return;
                if (!(file.type || '').startsWith('image/')) { DT.UI.toast('Bir görsel dosyası seçin.', { type: 'error' }); return; }
                const reader = new FileReader();
                reader.onload = function (e) {
                    DT.state.settings.background = e.target.result;
                    DT.changed();
                    DT.UI.toast('Arka plan güncellendi.', { type: 'success', duration: 2000 });
                };
                reader.onerror = function () { DT.UI.toast('Görsel okunamadı.', { type: 'error' }); };
                reader.readAsDataURL(file);
            });
            document.body.appendChild(bgInput);
        }
        bgInput.click();
    }

    function resetBackground() {
        DT.state.settings.background = null;
        DT.changed();
        DT.UI.toast('Mantar dokusuna dönüldü.', { type: 'success', duration: 2000 });
    }

    /* --------------------------- Veri işlemleri --------------------------- */
    function exportJson() {
        const blob = new Blob([DT.Store.exportData()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const stamp = U.todayStr();
        a.href = url;
        a.download = 'gunluk-takip-' + stamp + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
        DT.UI.toast('Yedek dosyası indirildi.', { type: 'success' });
    }

    let importInput = null;
    let importMode = 'replace';
    function importJson(mode) {
        importMode = mode;
        if (!importInput) {
            importInput = document.createElement('input');
            importInput.type = 'file';
            importInput.accept = 'application/json,.json';
            importInput.hidden = true;
            importInput.addEventListener('change', function () {
                const file = importInput.files && importInput.files[0];
                importInput.value = '';
                if (!file) return;
                const reader = new FileReader();
                reader.onload = function (e) {
                    try {
                        const n = DT.Store.importData(String(e.target.result), importMode);
                        DT.UI.toast(n + ' kayıt içe aktarıldı.', { type: 'success' });
                    } catch (err) {
                        DT.UI.toast(err.message || 'İçe aktarma başarısız.', { type: 'error' });
                    }
                };
                reader.onerror = function () { DT.UI.toast('Dosya okunamadı.', { type: 'error' }); };
                reader.readAsText(file);
            });
            document.body.appendChild(importInput);
        }
        importInput.click();
    }

    function resetAll() {
        DT.UI.confirm({
            title: 'Tüm verileri sıfırla',
            message: 'Bütün görevler, alışkanlıklar, notlar ve ayarlar kalıcı olarak silinecek. Bu işlem geri alınamaz.',
            confirmLabel: 'Her şeyi sil',
            danger: true
        }).then(function (ok) {
            if (!ok) return;
            DT.Store.resetData();
            DT.UI.toast('Tüm veriler sıfırlandı.', { type: 'success' });
        });
    }

    function storageInfo() {
        try {
            const raw = localStorage.getItem(DT.CONST.STORAGE_KEY) || '';
            const kb = (raw.length / 1024).toFixed(1);
            const count = DT.state.records.length;
            return count + ' kayıt · yaklaşık ' + kb + ' KB';
        } catch (e) { return ''; }
    }

    function render() {
        const root = document.getElementById('view-settings');
        if (!root) return;
        root.replaceChildren();

        const head = document.createElement('div');
        head.className = 'section-head';
        const h = document.createElement('h2');
        h.textContent = 'Ayarlar';
        head.appendChild(h);
        root.appendChild(head);

        // Görünüm
        const g1 = group('Görünüm');
        g1.appendChild(row('Tema', 'Açık, koyu ya da sistem tercihi', themeSegment()));
        g1.appendChild(row('Varsayılan görünüm', 'Açılışta hangi ekran gelsin', viewSegment()));
        g1.appendChild(row('Ses efektleri', 'Dokunma ve tamamlama sesleri', soundSwitch()));
        root.appendChild(g1);

        // Arka plan
        const g2 = group('Pano arka planı');
        const bgWrap = document.createElement('div');
        bgWrap.style.padding = '14px 18px 18px';
        bgWrap.appendChild(bgPreview());
        const bgBtns = document.createElement('div');
        bgBtns.style.display = 'flex';
        bgBtns.style.gap = '8px';
        bgBtns.style.flexWrap = 'wrap';
        const pickBtn = document.createElement('button');
        pickBtn.type = 'button'; pickBtn.className = 'btn btn--tonal'; pickBtn.dataset.sfx = 'click';
        pickBtn.textContent = 'Arka Planı Değiştir';
        pickBtn.addEventListener('click', pickBackground);
        const corkBtn = document.createElement('button');
        corkBtn.type = 'button'; corkBtn.className = 'btn btn--outlined'; corkBtn.dataset.sfx = 'click';
        corkBtn.textContent = 'Mantar Dokusuna Dön';
        corkBtn.addEventListener('click', resetBackground);
        bgBtns.append(pickBtn, corkBtn);
        bgWrap.appendChild(bgBtns);
        g2.appendChild(bgWrap);
        root.appendChild(g2);

        // Veri
        const g3 = group('Veri ve yedekleme');
        g3.appendChild(row('Depolama', storageInfo()));
        const dataBtns = document.createElement('div');
        dataBtns.style.padding = '14px 18px';
        dataBtns.style.display = 'flex';
        dataBtns.style.gap = '8px';
        dataBtns.style.flexWrap = 'wrap';
        const exp = document.createElement('button');
        exp.type = 'button'; exp.className = 'btn btn--tonal'; exp.dataset.sfx = 'click';
        exp.textContent = 'JSON Dışa Aktar';
        exp.addEventListener('click', exportJson);
        const impR = document.createElement('button');
        impR.type = 'button'; impR.className = 'btn btn--outlined'; impR.dataset.sfx = 'click';
        impR.textContent = 'JSON İçe Aktar (üzerine yaz)';
        impR.addEventListener('click', function () { importJson('replace'); });
        const impM = document.createElement('button');
        impM.type = 'button'; impM.className = 'btn btn--outlined'; impM.dataset.sfx = 'click';
        impM.textContent = 'JSON İçe Aktar (birleştir)';
        impM.addEventListener('click', function () { importJson('merge'); });
        dataBtns.append(exp, impR, impM);
        g3.appendChild(dataBtns);
        root.appendChild(g3);

        // Sıfırlama
        const g4 = group('Tehlikeli bölge');
        const resetRow = row('Verileri sıfırla', 'Tüm kayıtları ve ayarları sil', (function () {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'btn btn--danger'; b.dataset.sfx = 'crumple';
            b.textContent = 'Sıfırla';
            b.addEventListener('click', resetAll);
            return b;
        })());
        g4.appendChild(resetRow);
        root.appendChild(g4);

        // Hakkında
        const g5 = group('Hakkında');
        g5.appendChild(row('Günlük Takip', 'Basit, hafif ve çevrimdışı çalışan günlük takip uygulaması. Verileriniz yalnızca bu tarayıcıda saklanır.'));
        root.appendChild(g5);
    }

    DT.Settings = {
        render: render,
        pickBackground: pickBackground,
        resetBackground: resetBackground
    };
})();
