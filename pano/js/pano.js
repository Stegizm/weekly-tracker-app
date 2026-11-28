/* =========================================================
   pano.js — Pano görünümü: kartlar, sürükle-bırak, İp Bağla, kamera
   ========================================================= */
window.DT = window.DT || {};

(function () {
    'use strict';

    const U = DT.Utils;
    const BOARD_W = 6000, BOARD_H = 6000;
    const MAX_SCALE = 2.5;
    const CARD_W = 280;

    let wrap = null, canvas = null, stringLayer = null, trashEl = null;
    let panX = 0, panY = 0, scale = 1;
    let centered = false;
    let zCounter = 10;
    let isConnecting = false;
    let firstPin = null;
    let drag = null;
    let bgPointers = new Map();
    let gesture = null;
    let built = false;

    const itemWidth = function (el) { return el.offsetWidth || CARD_W; };
    const minScale = function () { return Math.max(wrap.clientWidth / BOARD_W, wrap.clientHeight / BOARD_H); };

    function applyView() {
        if (!wrap) return;
        const vw = wrap.clientWidth, vh = wrap.clientHeight;
        scale = U.clamp(scale, minScale(), MAX_SCALE);
        panX = U.clamp(panX, vw - BOARD_W * scale, 0);
        panY = U.clamp(panY, vh - BOARD_H * scale, 0);
        canvas.style.transform = 'translate(' + panX + 'px, ' + panY + 'px) scale(' + scale + ')';
    }

    function centerView() {
        scale = Math.max(minScale(), Math.min(1, minScale() * 1.1));
        panX = (wrap.clientWidth - BOARD_W * scale) / 2;
        panY = (wrap.clientHeight - BOARD_H * scale) / 2;
        applyView();
    }

    function viewCenter() {
        return { x: (wrap.clientWidth / 2 - panX) / scale, y: (wrap.clientHeight / 2 - panY) / scale };
    }

    function build() {
        const host = document.getElementById('view-pano');
        host.replaceChildren();

        wrap = document.createElement('div');
        wrap.className = 'pano-wrap';

        canvas = document.createElement('div');
        canvas.className = 'pano-canvas';
        stringLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        stringLayer.setAttribute('class', 'string-layer');
        canvas.appendChild(stringLayer);
        wrap.appendChild(canvas);

        trashEl = document.createElement('div');
        trashEl.className = 'pano-trash';
        trashEl.setAttribute('aria-hidden', 'true');
        trashEl.textContent = '🗑';
        wrap.appendChild(trashEl);

        const toolbar = document.createElement('div');
        toolbar.className = 'pano-toolbar';
        const hint = document.createElement('div');
        hint.className = 'pano-hint';
        hint.textContent = 'Taşımak için kartı sürükle · Düzenlemek için dokun';
        toolbar.appendChild(hint);

        const addPill = document.createElement('button');
        addPill.type = 'button'; addPill.className = 'pano-pill'; addPill.dataset.sfx = 'paper';
        addPill.textContent = '+ Yeni Kart';
        addPill.addEventListener('click', function () { DT.Editor.openNew(DT.state.selectedDate); });

        const connectPill = document.createElement('button');
        connectPill.type = 'button'; connectPill.className = 'pano-pill'; connectPill.dataset.sfx = 'pin';
        connectPill.textContent = '🔗 İp Bağla';
        connectPill.addEventListener('click', toggleConnectMode);

        const bgPill = document.createElement('button');
        bgPill.type = 'button'; bgPill.className = 'pano-pill'; bgPill.dataset.sfx = 'click';
        bgPill.textContent = '🎨 Arka Plan';
        bgPill.addEventListener('click', function () { DT.Settings.pickBackground(); });

        const corkPill = document.createElement('button');
        corkPill.type = 'button'; corkPill.className = 'pano-pill'; corkPill.dataset.sfx = 'click';
        corkPill.textContent = '🟤 Mantar Dokusu';
        corkPill.addEventListener('click', function () {
            DT.state.settings.background = null;
            DT.Theme.applyBackground(canvas);
            DT.changed();
            DT.UI.toast('Mantar dokusuna dönüldü.', { type: 'success', duration: 2000 });
        });

        toolbar.append(connectPill, addPill, bgPill, corkPill);
        wrap.appendChild(toolbar);
        wrap._connectPill = connectPill;
        wrap._corkPill = corkPill;

        host.appendChild(wrap);

        bindEvents();
        built = true;
    }

    function bindEvents() {
        // Kamera: arka plan sürükleme / pinch
        wrap.addEventListener('pointerdown', function (e) {
            const t = e.target;
            if (!(t === wrap || t === canvas || t === stringLayer)) return;
            if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
            if (e.pointerType === 'mouse' && e.button === 1) e.preventDefault();
            bgPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            beginGesture();
            document.body.classList.add('panning');
        });

        window.addEventListener('pointermove', function (e) {
            const p = bgPointers.get(e.pointerId);
            if (!p || !gesture) return;
            p.x = e.clientX; p.y = e.clientY;
            if (gesture.type === 'pan') {
                panX = p.x - gesture.sx;
                panY = p.y - gesture.sy;
            } else {
                const pts = Array.from(bgPointers.values());
                const a = pts[0], b = pts[1];
                const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
                const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
                const ns = U.clamp(gesture.scale * d / gesture.dist, minScale(), MAX_SCALE);
                panX = cx - (gesture.cx - gesture.panX) * (ns / gesture.scale);
                panY = cy - (gesture.cy - gesture.panY) * (ns / gesture.scale);
                scale = ns;
            }
            applyView();
        });

        function endBg(e) {
            if (!bgPointers.delete(e.pointerId)) return;
            beginGesture();
            if (!bgPointers.size) document.body.classList.remove('panning');
        }
        window.addEventListener('pointerup', endBg);
        window.addEventListener('pointercancel', endBg);

        wrap.addEventListener('wheel', function (e) {
            e.preventDefault();
            const dy = U.clamp(e.deltaY, -120, 120);
            const ns = U.clamp(scale * Math.exp(-dy * 0.0016), minScale(), MAX_SCALE);
            const rect = wrap.getBoundingClientRect();
            const mx = e.clientX - rect.left, my = e.clientY - rect.top;
            panX = mx - (mx - panX) * (ns / scale);
            panY = my - (my - panY) * (ns / scale);
            scale = ns;
            applyView();
        }, { passive: false });

        window.addEventListener('resize', function () { if (canvas && !canvas.offsetParent) return; applyView(); });

        // Kart sürükleme
        canvas.addEventListener('pointerdown', function (e) {
            if (isConnecting) return;
            if (document.body.classList.contains('selecting')) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            const t = e.target;
            const handle = t.closest ? t.closest('.board-card__head') : null;
            if (!handle) return;
            const card = handle.closest('.board-card');
            if (!card) return;
            drag = {
                card: card, pid: e.pointerId, sx: e.clientX, sy: e.clientY,
                nx: parseFloat(card.style.left) || 0, ny: parseFloat(card.style.top) || 0,
                moved: false
            };
            card.style.zIndex = ++zCounter;
        });

        window.addEventListener('pointermove', function (e) {
            if (!drag || e.pointerId !== drag.pid) return;
            const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
            if (!drag.moved) {
                if (Math.hypot(dx, dy) < 4) return;
                drag.moved = true;
                drag.card.classList.add('dragging');
            }
            const nx = U.clamp(drag.nx + dx / scale, 0, BOARD_W - itemWidth(drag.card));
            const ny = U.clamp(drag.ny + dy / scale, 14, BOARD_H - drag.card.offsetHeight);
            drag.card.style.left = nx + 'px';
            drag.card.style.top = ny + 'px';
            updateStrings();
            if (trashEl) trashEl.classList.toggle('hover', overTrash(e));
        });

        function endDrag(e, cancelled) {
            if (!drag || e.pointerId !== drag.pid) return;
            const d = drag; drag = null;
            d.card.classList.remove('dragging');
            if (trashEl) trashEl.classList.remove('hover');
            if (!d.moved) return;
            if (!cancelled && overTrash(e)) {
                DT.Sound.play('crumple');
                const id = d.card.dataset.id;
                const rec = DT.Store.getRecord(id);
                const backup = rec ? JSON.parse(JSON.stringify(rec)) : null;
                d.card.remove();
                DT.Store.deleteRecord(id);
                updateStrings();
                DT.UI.toast('Kart silindi.', {
                    type: 'info', duration: 5000,
                    action: {
                        label: 'Geri Al',
                        run: function () {
                            if (backup) DT.Store.restoreRecords([DT.Store.normalizeRecord(backup)]);
                        }
                    }
                });
                return;
            }
            // konum kaydet (yeniden çizim yapmadan)
            const rec = DT.Store.getRecord(d.card.dataset.id);
            if (rec) {
                rec.position = { x: parseFloat(d.card.style.left) || 0, y: parseFloat(d.card.style.top) || 0, z: parseInt(d.card.style.zIndex, 10) || 10 };
            }
            DT.Store.save();
            DT.Sound.play('tap', 0.7);
        }
        window.addEventListener('pointerup', function (e) { endDrag(e, false); });
        window.addEventListener('pointercancel', function (e) { endDrag(e, true); });

        // Tıklamalar
        canvas.addEventListener('click', function (e) {
            const t = e.target;
            if (document.body.classList.contains('selecting')) return;

            const pin = t.closest && t.closest('.board-card__pin');
            if (pin) {
                handlePinClick(pin);
                return;
            }
            const check = t.closest && t.closest('.board-card__check');
            if (check) {
                const card = check.closest('.board-card');
                DT.Store.toggleComplete(card.dataset.id, DT.state.selectedDate);
                DT.Sound.play('tap', 0.7);
                return;
            }
            const card = t.closest && t.closest('.board-card');
            if (card) {
                const rec = DT.Store.getRecord(card.dataset.id);
                if (rec) DT.Editor.openEdit(rec);
            }
        });
    }

    function overTrash(e) {
        if (!trashEl) return false;
        const r = trashEl.getBoundingClientRect();
        const pad = 14;
        return e.clientX >= r.left - pad && e.clientX <= r.right + pad &&
               e.clientY >= r.top - pad && e.clientY <= r.bottom + pad;
    }

    function beginGesture() {
        const pts = Array.from(bgPointers.values());
        if (pts.length === 1) {
            gesture = { type: 'pan', sx: pts[0].x - panX, sy: pts[0].y - panY };
        } else if (pts.length >= 2) {
            const a = pts[0], b = pts[1];
            gesture = {
                type: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
                cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, scale: scale, panX: panX, panY: panY
            };
        } else gesture = null;
    }

    /* --------------------------- Kart üretimi --------------------------- */
    function boardCard(rec, pos) {
        const date = DT.state.selectedDate;
        const completed = DT.Store.isCompletedOn(rec, date);

        const card = document.createElement('div');
        card.className = 'board-card board-item' + (completed ? ' board-card--completed' : '');
        card.dataset.id = rec.id;
        card._rec = rec;
        card.style.left = pos.x + 'px';
        card.style.top = pos.y + 'px';
        card.style.zIndex = String(pos.z);
        card.style.borderLeft = '6px solid ' + rec.color;
        // elle yapıştırılmış hissi için çok hafif eğim
        let h = 0;
        for (let i = 0; i < rec.id.length; i++) h = (h * 31 + rec.id.charCodeAt(i)) % 1000;
        const rot = ((h % 100) / 100 - 0.5) * 1.7;
        card.style.transform = 'rotate(' + rot.toFixed(2) + 'deg)';
        zCounter = Math.max(zCounter, pos.z);

        const pin = document.createElement('div');
        pin.className = 'board-card__pin';
        pin.setAttribute('role', 'button');
        pin.setAttribute('tabindex', '0');
        pin.setAttribute('aria-label', 'İp bağlamak için tıkla');
        pin.title = 'İp bağlamak için tıkla';

        const head = document.createElement('div');
        head.className = 'board-card__head';

        if (rec.type !== 'note') {
            const check = document.createElement('button');
            check.type = 'button';
            check.className = 'check board-card__check';
            check.setAttribute('aria-pressed', completed ? 'true' : 'false');
            check.setAttribute('aria-label', completed ? 'Geri al' : 'Tamamlandı işaretle');
            const box = document.createElement('span');
            box.className = 'check__box';
            box.textContent = '✓';
            check.appendChild(box);
            head.appendChild(check);
        }

        const titleEl = document.createElement('div');
        titleEl.className = 'board-card__title';
        titleEl.textContent = rec.title || '(Başlıksız)';
        head.appendChild(titleEl);

        card.append(pin, head);

        const dateLine = document.createElement('div');
        dateLine.className = 'board-card__date';
        if (rec.type === 'habit') {
            dateLine.textContent = 'HER GÜN' + (rec.time ? ' · ' + rec.time : '');
        } else {
            const d = U.strToDate(rec.date);
            const ds = isNaN(d.getTime()) ? '' : (U.pad2(d.getDate()) + '.' + U.pad2(d.getMonth() + 1) + '.' + d.getFullYear());
            dateLine.textContent = (ds + (rec.time ? ' · ' + rec.time : '')).trim();
        }
        card.appendChild(dateLine);

        if (rec.description) {
            const desc = document.createElement('div');
            desc.className = 'board-card__desc';
            desc.textContent = rec.description;
            card.appendChild(desc);
        }

        const foot = document.createElement('div');
        foot.className = 'board-card__foot';
        foot.appendChild(DT.UI.typeBadge(rec));
        const pb = DT.UI.priorityBadge(rec);
        if (pb) foot.appendChild(pb);
        if (rec.time) {
            const tm = document.createElement('span');
            tm.className = 'badge';
            tm.textContent = '🕘 ' + rec.time;
            foot.appendChild(tm);
        }
        if (rec.type === 'habit' && rec.habitData) {
            const st = document.createElement('span');
            st.className = 'badge';
            st.textContent = '🔥 ' + (rec.habitData.streak || 0) + ' gün';
            foot.appendChild(st);
        }
        card.appendChild(foot);

        return card;
    }

    function autoPositions(records) {
        const c = viewCenter();
        const cols = 3;
        const gapX = 320, gapY = 300;
        const startX = c.x - (cols * gapX) / 2;
        const startY = c.y - 200;
        records.forEach(function (rec, i) {
            const col = i % cols, row = Math.floor(i / cols);
            rec.position = {
                x: startX + col * gapX,
                y: startY + row * gapY,
                z: ++zCounter
            };
        });
    }

    function updateStrings() {
        if (!stringLayer) return;
        stringLayer.replaceChildren();
        const cards = {};
        Array.prototype.forEach.call(canvas.querySelectorAll('.board-card'), function (el) { cards[el.dataset.id] = el; });
        const drawn = {};
        Object.keys(cards).forEach(function (id) {
            const rec = DT.Store.getRecord(id);
            if (!rec || !rec.connections) return;
            rec.connections.forEach(function (other) {
                const a = cards[id], b = cards[other];
                if (!a || !b) return;
                const key = id < other ? id + '|' + other : other + '|' + id;
                if (drawn[key]) return;
                drawn[key] = true;
                const x1 = (parseFloat(a.style.left) || 0) + itemWidth(a) / 2;
                const y1 = (parseFloat(a.style.top) || 0) + 1;
                const x2 = (parseFloat(b.style.left) || 0) + itemWidth(b) / 2;
                const y2 = (parseFloat(b.style.top) || 0) + 1;
                const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                line.setAttribute('x1', x1); line.setAttribute('y1', y1);
                line.setAttribute('x2', x2); line.setAttribute('y2', y2);
                stringLayer.appendChild(line);
            });
        });
    }

    /* --------------------------- İp bağlama --------------------------- */
    function toggleConnectMode() {
        isConnecting = !isConnecting;
        if (wrap && wrap._connectPill) {
            wrap._connectPill.classList.toggle('pano-pill--active', isConnecting);
            wrap._connectPill.textContent = isConnecting ? (firstPin ? '2. Pini seç' : '1. Pini seç') : '🔗 İp Bağla';
        }
        if (!isConnecting && firstPin) {
            firstPin.classList.remove('board-card__pin--active');
            firstPin = null;
        }
    }

    function exitConnect() {
        if (isConnecting) toggleConnectMode();
    }

    function handlePinClick(pin) {
        if (!isConnecting) {
            isConnecting = true;
            if (wrap && wrap._connectPill) { wrap._connectPill.classList.add('pano-pill--active'); }
        }
        const card = pin.closest('.board-card');
        if (!firstPin) {
            firstPin = pin;
            pin.classList.add('board-card__pin--active');
            if (wrap && wrap._connectPill) wrap._connectPill.textContent = '2. Pini seç';
            DT.Sound.play('pin', 0.7);
        } else {
            const firstCard = firstPin.closest('.board-card');
            if (firstCard && firstCard !== card) {
                const a = DT.Store.getRecord(firstCard.dataset.id);
                const b = DT.Store.getRecord(card.dataset.id);
                if (a && b && a.connections.indexOf(b.id) === -1) {
                    a.connections.push(b.id);
                    b.connections.push(a.id);
                    DT.Store.save();
                }
                DT.Sound.play('pin', 1);
            }
            firstPin.classList.remove('board-card__pin--active');
            firstPin = null;
            toggleConnectMode();
            updateStrings();
        }
    }

    /* --------------------------- Render --------------------------- */
    function render() {
        if (!built) build();
        const host = document.getElementById('view-pano');

        DT.Theme.applyBackground(canvas);

        // İçeriği temizle (string layer korunur)
        Array.prototype.forEach.call(canvas.querySelectorAll('.board-card, .pano-empty'), function (el) { el.remove(); });
        stringLayer.replaceChildren();

        const all = DT.Store.recordsForDate(DT.state.selectedDate);
        const filtered = all.filter(function (r) { return DT.Store.matchesFilters(r); });
        const sorted = DT.Store.sortRecords(filtered, DT.state.selectedDate);

        // toolbar: gün etiketi
        if (wrap.querySelector('.pano-hint')) {
            wrap.querySelector('.pano-hint').textContent =
                U.relativeDay(DT.state.selectedDate) || U.formatLong(DT.state.selectedDate);
        }

        const needPos = sorted.filter(function (r) { return !r.position; });
        if (needPos.length) autoPositions(needPos);

        if (!sorted.length) {
            const empty = document.createElement('div');
            empty.className = 'pano-empty';
            empty.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:50;width:min(420px,80vw);background:var(--surface-container);border-radius:24px;box-shadow:var(--elev-3);';
            empty.appendChild(DT.UI.emptyState('▦', 'Panoda kart yok', 'Bu gün için kayıt yok. “Yeni Kart” ile ekle ya da Bugün ekranından kayıt oluştur.'));
            canvas.appendChild(empty);
        } else {
            sorted.forEach(function (rec) {
                canvas.appendChild(boardCard(rec, rec.position));
            });
        }

        requestAnimationFrame(function () {
            if (!centered) { centerView(); centered = true; }
            else applyView();
            updateStrings();
        });
    }

    function onHide() {
        exitConnect();
        if (DT.Store) DT.Store.save();
    }

    DT.Pano = {
        render: render,
        onHide: onHide,
        exitConnect: exitConnect,
        isConnecting: function () { return isConnecting; }
    };
})();
