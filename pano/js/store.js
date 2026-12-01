/* =========================================================
   store.js — Veri modeli, kalıcılık (localStorage) ve dosya deposu (IndexedDB)
   ========================================================= */
window.DT = window.DT || {};

(function () {
    'use strict';

    /* --------------------------- Sabitler --------------------------- */
    const STORAGE_KEY = 'dailyTrackerData_v1';
    const DB_NAME = 'dailyTracker';
    const DB_VERSION = 1;

    const TYPES = {
        task:  { id: 'task',  label: 'Görev',      icon: '☑' },
        habit: { id: 'habit', label: 'Alışkanlık', icon: '↻' },
        note:  { id: 'note',  label: 'Not',        icon: '✎' }
    };
    const PRIORITIES = {
        low:    { id: 'low',    label: 'Düşük',  weight: 1 },
        medium: { id: 'medium', label: 'Orta',   weight: 2 },
        high:   { id: 'high',   label: 'Yüksek', weight: 3 }
    };
    const COLORS = [
        '#6750A4', '#386A20', '#B3261E', '#B26A00',
        '#0061A4', '#7D5260', '#4A4458', '#00696D'
    ];
    const DEFAULT_SETTINGS = {
        theme: 'light',         // 'system' | 'light' | 'dark' (varsayılan: açık)
        background: null,        // dataURL | null
        defaultView: 'list',     // 'list' | 'board'
        sound: true
    };

    /* --------------------------- Yardımcılar --------------------------- */
    const pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
    const clamp = function (v, a, b) { return Math.min(Math.max(v, a), b); };
    const uid = function () {
        return (window.crypto && crypto.randomUUID)
            ? crypto.randomUUID()
            : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    };
    const debounce = function (fn, wait) {
        let t = null;
        const wrapped = function () {
            const args = arguments, self = this;
            clearTimeout(t);
            t = setTimeout(function () { fn.apply(self, args); }, wait);
        };
        wrapped.flush = function () { clearTimeout(t); fn.call(null); };
        return wrapped;
    };
    const dateToStr = function (d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
    const strToDate = function (s) {
        const p = String(s || '').split('-');
        if (p.length !== 3) return new Date(NaN);
        return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    };
    const todayStr = function () { return dateToStr(new Date()); };
    const addDays = function (dateStr, n) {
        const d = strToDate(dateStr);
        d.setDate(d.getDate() + n);
        return dateToStr(d);
    };
    const isValidDateStr = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); };

    let fmtFull = null, fmtLong = null, fmtMonth = null;
    try {
        fmtFull = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'full' });
        fmtLong = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
        fmtMonth = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' });
    } catch (e) { /* eski tarayıcı: yedek biçim */ }

    const formatFull = function (dateStr) {
        const d = strToDate(dateStr);
        if (isNaN(d.getTime())) return String(dateStr || '');
        if (fmtFull) return fmtFull.format(d);
        return dateStr;
    };
    const formatLong = function (dateStr) {
        const d = strToDate(dateStr);
        if (isNaN(d.getTime())) return String(dateStr || '');
        if (fmtLong) return fmtLong.format(d);
        return dateStr;
    };
    const formatMonth = function (year, monthIndex) {
        const d = new Date(year, monthIndex, 1);
        if (fmtMonth) return fmtMonth.format(d);
        return (monthIndex + 1) + '/' + year;
    };
    const relativeDay = function (dateStr) {
        const t = todayStr();
        if (dateStr === t) return 'Bugün';
        if (dateStr === addDays(t, -1)) return 'Dün';
        if (dateStr === addDays(t, 1)) return 'Yarın';
        return '';
    };
    const escapeHtml = function (s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    };

    DT.Utils = {
        pad2: pad2, clamp: clamp, uid: uid, debounce: debounce,
        dateToStr: dateToStr, strToDate: strToDate, todayStr: todayStr,
        addDays: addDays, isValidDateStr: isValidDateStr,
        formatFull: formatFull, formatLong: formatLong, formatMonth: formatMonth,
        relativeDay: relativeDay, escapeHtml: escapeHtml
    };
    DT.CONST = {
        STORAGE_KEY: STORAGE_KEY, TYPES: TYPES, PRIORITIES: PRIORITIES, COLORS: COLORS,
        DEFAULT_SETTINGS: DEFAULT_SETTINGS
    };

    /* --------------------------- Durum --------------------------- */
    DT.state = {
        records: [],
        settings: Object.assign({}, DEFAULT_SETTINGS),
        selectedDate: todayStr(),
        filters: { query: '', type: 'all', status: 'all' },
        view: 'today',
        soundOn: true
    };

    const listeners = [];
    DT.onChange = function (fn) { listeners.push(fn); };
    DT.changed = function () {
        save();
        for (let i = 0; i < listeners.length; i++) {
            try { listeners[i](); } catch (e) { /* dinleyici hatası yutulur */ }
        }
    };

    /* --------------------------- Kalıcılık --------------------------- */
    const save = debounce(function () {
        try {
            const payload = {
                version: 1,
                settings: DT.state.settings,
                records: DT.state.records
            };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        } catch (e) {
            if (DT.UI && DT.UI.toast) {
                DT.UI.toast('Veriler tarayıcıya kaydedilemedi (depolama dolu olabilir). JSON olarak yedekleyin.', { type: 'error', duration: 8000 });
            }
        }
    }, 300);

    function load() {
        let raw = null;
        try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
        if (!raw) return;
        let data = null;
        try { data = JSON.parse(raw); } catch (e) { data = null; }
        if (!data || typeof data !== 'object') return;

        if (data.settings && typeof data.settings === 'object') {
            DT.state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings);
            // Eski varsayılan 'system'di: bir kez 'light'a taşı (açık tema varsayılanı)
            if (DT.state.settings.theme === 'system' && !DT.state.settings.lightDefaultMigrated) {
                DT.state.settings.theme = 'light';
                DT.state.settings.lightDefaultMigrated = true;
                save();
            }
        }
        if (Array.isArray(data.records)) {
            DT.state.records = data.records.map(normalizeRecord).filter(Boolean);
        }
    }

    /* --------------------------- Kayıt normalizasyonu --------------------------- */
    function normalizeRecord(input) {
        if (!input || typeof input !== 'object') return null;
        const type = TYPES[input.type] ? input.type : 'task';
        const priority = PRIORITIES[input.priority] ? input.priority : 'medium';
        const now = Date.now();
        const rec = {
            id: typeof input.id === 'string' && input.id ? input.id : uid(),
            type: type,
            title: typeof input.title === 'string' ? input.title : '',
            description: typeof input.description === 'string' ? input.description : '',
            date: isValidDateStr(input.date) ? input.date : todayStr(),
            time: (typeof input.time === 'string' && /^\d{2}:\d{2}$/.test(input.time)) ? input.time : null,
            completed: !!input.completed,
            color: (typeof input.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.color)) ? input.color : COLORS[0],
            priority: priority,
            createdAt: Number.isFinite(input.createdAt) ? input.createdAt : now,
            updatedAt: Number.isFinite(input.updatedAt) ? input.updatedAt : now,
            habitData: null,
            connections: Array.isArray(input.connections) ? input.connections.filter(function (x) { return typeof x === 'string'; }) : [],
            position: null,
            attachments: [],
            favorite: !!input.favorite,
            archived: !!input.archived
        };
        if (type === 'habit') {
            const hd = (input.habitData && typeof input.habitData === 'object') ? input.habitData : {};
            const history = {};
            if (hd.history && typeof hd.history === 'object') {
                Object.keys(hd.history).forEach(function (k) {
                    if (isValidDateStr(k) && hd.history[k]) history[k] = true;
                });
            }
            rec.habitData = {
                streak: Number.isFinite(hd.streak) ? hd.streak : 0,
                lastCompletedDate: isValidDateStr(hd.lastCompletedDate) ? hd.lastCompletedDate : null,
                history: history
            };
            recomputeStreak(rec);
        }
        if (input.position && typeof input.position === 'object') {
            rec.position = {
                x: Number.isFinite(input.position.x) ? input.position.x : 0,
                y: Number.isFinite(input.position.y) ? input.position.y : 0,
                z: Number.isFinite(input.position.z) ? input.position.z : 10
            };
        }
        if (Array.isArray(input.attachments)) {
            rec.attachments = input.attachments.filter(function (a) {
                return a && typeof a.id === 'string' && (a.kind === 'image' || a.kind === 'file' || a.kind === 'link');
            }).map(function (a) {
                return {
                    id: a.id, name: String(a.name || ''), type: String(a.type || ''),
                    size: Number(a.size || 0), kind: a.kind, url: a.url || null
                };
            });
        }
        return rec;
    }

    /* --------------------------- Sorgular --------------------------- */
    function getRecord(id) {
        for (let i = 0; i < DT.state.records.length; i++) {
            if (DT.state.records[i].id === id) return DT.state.records[i];
        }
        return null;
    }

    function occursOn(rec, date) {
        if (!rec || rec.archived) return false;
        if (rec.type === 'habit') return true;      // alışkanlıklar her gün görünür
        return rec.date === date;
    }

    function isCompletedOn(rec, date) {
        if (!rec) return false;
        if (rec.type === 'habit') {
            return !!(rec.habitData && rec.habitData.history && rec.habitData.history[date]);
        }
        return !!rec.completed;
    }

    function recordsForDate(date) {
        return DT.state.records.filter(function (r) { return occursOn(r, date); });
    }

    function matchesFilters(rec) {
        const f = DT.state.filters;
        if (f.type !== 'all' && rec.type !== f.type) return false;
        if (f.status === 'done' && !isCompletedOn(rec, DT.state.selectedDate)) return false;
        if (f.status === 'todo' && isCompletedOn(rec, DT.state.selectedDate)) return false;
        if (f.query) {
            const q = f.query.toLocaleLowerCase('tr');
            const hay = (rec.title + ' ' + rec.description).toLocaleLowerCase('tr');
            if (hay.indexOf(q) === -1) return false;
        }
        return true;
    }

    /* --------------------------- Sıralama --------------------------- */
    function sortRecords(records, date) {
        return records.slice().sort(function (a, b) {
            const ad = isCompletedOn(a, date) ? 1 : 0;
            const bd = isCompletedOn(b, date) ? 1 : 0;
            if (ad !== bd) return ad - bd;                       // tamamlanmayanlar üstte
            if (a.time && b.time && a.time !== b.time) return a.time < b.time ? -1 : 1;
            if (a.time && !b.time) return -1;
            if (!a.time && b.time) return 1;
            return (PRIORITIES[b.priority].weight - PRIORITIES[a.priority].weight)
                || (a.createdAt - b.createdAt);
        });
    }

    /* --------------------------- Mutasyonlar --------------------------- */
    function addRecord(partial) {
        const rec = normalizeRecord(Object.assign({}, partial, { id: null, createdAt: Date.now(), updatedAt: Date.now() }));
        if (!rec) return null;
        DT.state.records.push(rec);
        DT.changed();
        return rec;
    }

    function updateRecord(id, patch) {
        const rec = getRecord(id);
        if (!rec) return null;
        const merged = normalizeRecord(Object.assign({}, rec, patch, { id: rec.id, updatedAt: Date.now() }));
        const idx = DT.state.records.indexOf(rec);
        if (idx >= 0) DT.state.records[idx] = merged;
        DT.changed();
        return merged;
    }

    function deleteRecord(id) {
        const idx = DT.state.records.findIndex(function (r) { return r.id === id; });
        if (idx < 0) return null;
        const removed = DT.state.records.splice(idx, 1)[0];
        // bu kayda işaret eden bağlantıları temizle
        DT.state.records.forEach(function (r) {
            const i = r.connections.indexOf(id);
            if (i >= 0) r.connections.splice(i, 1);
        });
        (removed.attachments || []).forEach(function (a) {
            if (a.kind === 'image' || a.kind === 'file') DT.Files.del(a.id);
        });
        DT.changed();
        return removed;
    }

    function deleteRecords(ids) {
        const set = {};
        ids.forEach(function (id) { set[id] = true; });
        const removed = [];
        DT.state.records = DT.state.records.filter(function (r) {
            if (set[r.id]) { removed.push(r); return false; }
            return true;
        });
        DT.state.records.forEach(function (r) {
            r.connections = r.connections.filter(function (c) { return !set[c]; });
        });
        removed.forEach(function (removedRec) {
            (removedRec.attachments || []).forEach(function (a) {
                if (a.kind === 'image' || a.kind === 'file') DT.Files.del(a.id);
            });
        });
        DT.changed();
        return removed;
    }

    function restoreRecords(records) {
        records.forEach(function (r) {
            if (!getRecord(r.id)) DT.state.records.push(r);
        });
        DT.changed();
    }

    function recomputeStreak(rec) {
        if (!rec || rec.type !== 'habit' || !rec.habitData) return;
        const h = rec.habitData.history || {};
        let streak = 0;
        let d = todayStr();
        if (!h[d]) d = addDays(d, -1);
        while (h[d]) { streak++; d = addDays(d, -1); }
        rec.habitData.streak = streak;
        const done = Object.keys(h).filter(function (k) { return h[k]; }).sort();
        rec.habitData.lastCompletedDate = done.length ? done[done.length - 1] : null;
    }

    function toggleComplete(id, date) {
        const rec = getRecord(id);
        if (!rec) return null;
        const day = date || DT.state.selectedDate || todayStr();
        if (rec.type === 'habit') {
            if (!rec.habitData) rec.habitData = { streak: 0, lastCompletedDate: null, history: {} };
            if (!rec.habitData.history) rec.habitData.history = {};
            if (rec.habitData.history[day]) delete rec.habitData.history[day];
            else rec.habitData.history[day] = true;
            recomputeStreak(rec);
            rec.completed = !!rec.habitData.history[todayStr()];
        } else {
            rec.completed = !rec.completed;
        }
        rec.updatedAt = Date.now();
        DT.changed();
        return rec;
    }

    function progressFor(records, date) {
        let total = 0, done = 0;
        records.forEach(function (r) {
            if (r.type === 'note') return;      // notlar tamamlanabilir değil, ilerlemeye sayılmaz
            total++;
            if (isCompletedOn(r, date)) done++;
        });
        return { total: total, done: done, percent: total ? Math.round((done / total) * 100) : 0 };
    }

    /* --------------------------- İçe / Dışa aktarma --------------------------- */
    function exportData() {
        return JSON.stringify({
            version: 1,
            exportedAt: new Date().toISOString(),
            settings: DT.state.settings,
            records: DT.state.records
        }, null, 2);
    }

    function importData(jsonText, mode) {
        let data;
        try { data = JSON.parse(jsonText); } catch (e) { throw new Error('Geçersiz JSON dosyası.'); }
        if (!data || typeof data !== 'object' || !Array.isArray(data.records)) {
            throw new Error('Bu dosya bir Günlük Takip yedeği değil.');
        }
        const incoming = data.records.map(normalizeRecord).filter(Boolean);
        if (mode === 'replace') {
            DT.state.records = incoming;
            if (data.settings && typeof data.settings === 'object') {
                DT.state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings);
            }
        } else {
            const existing = {};
            DT.state.records.forEach(function (r) { existing[r.id] = true; });
            incoming.forEach(function (r) {
                if (!existing[r.id]) { DT.state.records.push(r); existing[r.id] = true; }
            });
        }
        DT.changed();
        return incoming.length;
    }

    function resetData() {
        DT.state.records = [];
        DT.state.settings = Object.assign({}, DEFAULT_SETTINGS);
        DT.changed();
        DT.Files.clear().catch(function () {});
    }

    /* --------------------------- Dosya deposu (IndexedDB) --------------------------- */
    const Files = (function () {
        const mem = new Map();
        let dbPromise = null;
        function open() {
            if (dbPromise) return dbPromise;
            dbPromise = new Promise(function (resolve) {
                try {
                    if (!window.indexedDB) return resolve(null);
                    const req = indexedDB.open(DB_NAME, DB_VERSION);
                    req.onupgradeneeded = function () {
                        const db = req.result;
                        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
                    };
                    req.onsuccess = function () { resolve(req.result); };
                    req.onerror = function () { resolve(null); };
                    req.onblocked = function () { resolve(null); };
                } catch (e) { resolve(null); }
            });
            return dbPromise;
        }
        function put(id, blob) {
            return open().then(function (db) {
                if (!db) { mem.set(id, blob); return false; }
                return new Promise(function (resolve, reject) {
                    try {
                        const t = db.transaction('files', 'readwrite');
                        t.objectStore('files').put(blob, id);
                        t.oncomplete = function () { mem.delete(id); resolve(true); };
                        t.onerror = function () { reject(t.error); };
                        t.onabort = function () { reject(t.error || new Error('abort')); };
                    } catch (e) { reject(e); }
                }).catch(function () { mem.set(id, blob); return false; });
            });
        }
        function get(id) {
            if (mem.has(id)) return Promise.resolve(mem.get(id));
            return open().then(function (db) {
                if (!db) return undefined;
                return new Promise(function (resolve, reject) {
                    try {
                        const q = db.transaction('files', 'readonly').objectStore('files').get(id);
                        q.onsuccess = function () { resolve(q.result); };
                        q.onerror = function () { reject(q.error); };
                    } catch (e) { reject(e); }
                });
            });
        }
        function del(id) {
            mem.delete(id);
            return open().then(function (db) {
                if (!db) return;
                return new Promise(function (resolve) {
                    try {
                        const t = db.transaction('files', 'readwrite');
                        t.objectStore('files').delete(id);
                        t.oncomplete = function () { resolve(); };
                        t.onerror = function () { resolve(); };
                    } catch (e) { resolve(); }
                });
            }).catch(function () {});
        }
        function clear() {
            mem.clear();
            return open().then(function (db) {
                if (!db) return;
                return new Promise(function (resolve) {
                    try {
                        const t = db.transaction('files', 'readwrite');
                        t.objectStore('files').clear();
                        t.oncomplete = function () { resolve(); };
                        t.onerror = function () { resolve(); };
                    } catch (e) { resolve(); }
                });
            }).catch(function () {});
        }
        return { put: put, get: get, del: del, clear: clear };
    })();

    /* --------------------------- Dışa aktarılan API --------------------------- */
    DT.Store = {
        load: load,
        save: save,
        addRecord: addRecord,
        updateRecord: updateRecord,
        deleteRecord: deleteRecord,
        deleteRecords: deleteRecords,
        restoreRecords: restoreRecords,
        getRecord: getRecord,
        toggleComplete: toggleComplete,
        recordsForDate: recordsForDate,
        occursOn: occursOn,
        isCompletedOn: isCompletedOn,
        matchesFilters: matchesFilters,
        sortRecords: sortRecords,
        progressFor: progressFor,
        recomputeStreak: recomputeStreak,
        normalizeRecord: normalizeRecord,
        exportData: exportData,
        importData: importData,
        resetData: resetData,
        saveNow: function () { save.flush(); }
    };
    DT.Files = Files;
})();
