/* =========================================================
   schedule.js — Modül A: Haftalık Program & Blok Takipçisi
   ========================================================= */

import { store } from "./store.js";
import { $, $$, esc, toast, openModal, confirmDialog, modalBody } from "./ui.js";

/** Başlangıçta bugünün gün sekmesi açılsın. */
const TODAY_DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
/** @type {import('./store.js').DayKey} */
let activeDay = TODAY_DAY_KEYS[new Date().getDay()] || "monday";

function subjectDatalistHTML() {
  const opts = store.state.settings.subjects
    .map((s) => `<option value="${esc(s)}"></option>`)
    .join("");
  return `<datalist id="subjectList">${opts}</datalist>`;
}

function renderDayTabs() {
  const wrap = $("#dayTabs");
  if (!wrap) return;
  wrap.innerHTML = store.DAYS.map((d) => {
    const st = store.dayStats(d.key);
    const active = d.key === activeDay;
    const count = st.total ? `<span class="day-tab__pct">${st.done}/${st.total}</span>` : "";
    return `<button class="day-tab ${active ? "is-active" : ""}" role="tab"
      aria-selected="${active}" data-day="${d.key}">
      ${esc(d.short)} ${count}
    </button>`;
  }).join("");

  $$(".day-tab", wrap).forEach((btn) => {
    btn.addEventListener("click", () => {
      activeDay = /** @type {any} */ (btn.dataset.day);
      render();
    });
  });
}

function renderBlocks() {
  const list = $("#blockList");
  const empty = $("#blockEmpty");
  if (!list) return;
  const blocks = store.state.schedule[activeDay] || [];

  if (blocks.length === 0) {
    list.innerHTML = "";
    if (empty) empty.hidden = false;
    return;
  }
  if (empty) empty.hidden = true;

  list.innerHTML = blocks.map((b, i) => {
    const hasResult = b.correct !== null || b.wrong !== null || b.blank !== null;
    const resultChip = hasResult
      ? `<span class="block__q block__q--ok">D: ${b.correct ?? 0} • Y: ${b.wrong ?? 0} • B: ${b.blank ?? 0}</span>`
      : (b.done && b.questionTarget ? `<span class="block__q block__q--muted">sonuç: bilgi yok</span>` : "");
    return `
    <article class="block ${b.done ? "is-done" : ""}" data-id="${b.id}">
      <div class="block__check">
        <input class="check" type="checkbox" ${b.done ? "checked" : ""}
          data-action="toggle" aria-label="Tamamlandı olarak işaretle" />
      </div>
      <div class="block__main">
        <div class="block__title-row">
          ${b.subject ? `<span class="block__subject">${esc(b.subject)}</span>` : ""}
          ${b.topic ? `<span class="block__topic">📚 ${esc(b.topic)}</span>` : ""}
          ${b.startTime && b.endTime ? `<span class="block__time">🕒 ${esc(b.startTime)}–${esc(b.endTime)}</span>` : ""}
          ${b.minutes ? `<span class="block__time">${b.minutes} dk</span>` : ""}
          ${b.questionTarget ? `<span class="block__q">🎯 ${b.questionTarget} soru</span>` : ""}
          ${resultChip}
        </div>
        <div class="block__task">${esc(b.task) || (b.topic ? "" : "<em>(açıklama yok)</em>")}</div>
      </div>
      <div class="block__actions">
        <button class="icon-btn" data-action="up" title="Yukarı taşı" ${i === 0 ? "disabled" : ""}>↑</button>
        <button class="icon-btn" data-action="down" title="Aşağı taşı" ${i === blocks.length - 1 ? "disabled" : ""}>↓</button>
        <button class="icon-btn" data-action="edit" title="Düzenle">✎</button>
        <button class="icon-btn is-danger" data-action="del" title="Sil">🗑</button>
      </div>
    </article>`;
  }).join("");

  $$(".block", list).forEach((node) => {
    const id = node.dataset.id;
    node.querySelector('[data-action="toggle"]')?.addEventListener("change", (e) => handleToggleBlock(activeDay, id, /** @type {HTMLInputElement} */ (e.target).checked));
    node.querySelector('[data-action="up"]')?.addEventListener("click", () => store.moveBlock(activeDay, id, -1));
    node.querySelector('[data-action="down"]')?.addEventListener("click", () => store.moveBlock(activeDay, id, 1));
    node.querySelector('[data-action="edit"]')?.addEventListener("click", () => openBlockModal(id));
    node.querySelector('[data-action="del"]')?.addEventListener("click", () => deleteBlock(id));
  });
}

function renderSummary() {
  const ws = store.weekStats();
  const label = `${store.fmtTR(ws.weekStart)} – ${store.fmtTR(store.addDays(ws.weekStart, 6))}`;
  const wl = $("#weekLabel");
  if (wl) wl.textContent = label;

  const sum = $("#scheduleSummary");
  if (sum) {
    if (ws.totalBlocks === 0) {
      sum.textContent = "Plan boş. Blok ekleyerek haftanı oluştur.";
    } else {
      const qInfo = ws.plannedQuestions ? ` • 🎯 ${ws.completedQuestionTarget}/${ws.plannedQuestions} hedef soru` : "";
      sum.textContent = `Bu hafta ${ws.completedBlocks}/${ws.totalBlocks} blok tamamlandı • %${ws.pct} • ${ws.doneMinutes} dk${qInfo}`;
    }
  }
}

function render() {
  renderDayTabs();
  renderBlocks();
  renderSummary();
}

/* ------------------------- Modal: blok ekle/düzenle ------------------------- */

function systemLabel(sys) {
  return (store.CURRICULUM_SYSTEMS[sys] || store.CURRICULUM_SYSTEMS.eski).label;
}

function gradeOptions(system, selected) {
  return store.curriculumGrades(system)
    .map((g) => `<option value="${esc(g)}" ${g === selected ? "selected" : ""}>${esc(g)}</option>`)
    .join("");
}

/** Verilen ders/sınıf/müfredata uygun konu adları. */
const SUBJECT_ALIASES = {
  "paragraf/edebiyat": ["türk dili ve edebiyatı", "türkçe", "edebiyat"],
  "tarih/sosyal": ["tarih", "coğrafya", "felsefe", "din kültürü ve ahlak bilgisi"]
};
const normSubject = (s) => String(s || "").trim().toLocaleLowerCase("tr");

/** Blok dersi ile müfredat dersini (alias'lar dahil) eşleştirir. */
function subjectMatches(blockSubject, curriculumSubject) {
  const b = normSubject(blockSubject);
  const c = normSubject(curriculumSubject);
  if (!b) return true;
  if (b === c) return true;
  const aliases = SUBJECT_ALIASES[b];
  return !!(aliases && aliases.includes(c));
}

function blockTopics(subject, grade, system) {
  const allowed = new Set(store.curriculumGrades(system));
  const set = new Set();
  for (const i of store.state.curriculum) {
    if (!allowed.has(i.grade)) continue;
    if (grade && i.grade !== grade) continue;
    if (subject && !subjectMatches(subject, i.subject)) continue;
    if (i.topic) set.add(i.topic);
  }
  return [...set].sort((a, b) => a.localeCompare(b, "tr"));
}

function openBlockModal(id) {
  const isEdit = Boolean(id);
  const block = isEdit
    ? (store.state.schedule[activeDay].find((b) => b.id === id))
    : null;
  if (isEdit && !block) return;

  const settings = store.state.settings;
  const system = settings.blockSystem || "eski";
  const preGrade = settings.blockGrade || "";
  const setupDone = Boolean(settings.topicSetupDone);

  const bodyHTML = `
    <div class="block-setup${setupDone ? " is-collapsed" : ""}" id="bSetup">
      <div class="block-setup__head">
        <div>
          <strong>Konu önerileri — sınıf &amp; müfredat</strong>
          <p class="block-setup__sub">${setupDone
            ? `${esc(preGrade || "Seçilmedi")} • ${esc(systemLabel(system))}`
            : "Bir kez seç; konu listesi buna göre gelsin. Bu adım opsiyoneldir."}</p>
        </div>
        <button type="button" class="btn btn--ghost btn--sm" id="bSetupToggle">${setupDone ? "Değiştir" : "Gizle"}</button>
      </div>
      <div class="block-setup__body" id="bSetupBody" ${setupDone ? "hidden" : ""}>
        <div class="grid-2">
          <div class="field">
            <label for="bSystem">Müfredat</label>
            <select id="bSystem">
              ${Object.entries(store.CURRICULUM_SYSTEMS).map(([k, v]) => `<option value="${k}" ${k === system ? "selected" : ""}>${esc(v.label)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label for="bGrade">Sınıf / Seviye</label>
            <select id="bGrade">
              <option value="">Seçilmedi</option>
              ${gradeOptions(system, preGrade)}
            </select>
          </div>
        </div>
        <small class="field-hint">Sınıf seçmezsen konu önerileri tüm seviyelerden gelir.</small>
      </div>
    </div>

    <div class="field">
      <label for="bSubject">Ders / Etiket</label>
      <input id="bSubject" list="subjectList" type="text" placeholder="örn. Matematik"
        value="${esc(block?.subject || "")}" autocomplete="off" />
      ${subjectDatalistHTML()}
      <small class="field-hint">Listede yoksa yaz; yeni ders olarak otomatik eklenir.</small>
    </div>
    <div class="field">
      <label for="bTopic">Konu (opsiyonel)</label>
      <input id="bTopic" list="blockTopicList" type="text" placeholder="Konu seç ya da yaz"
        value="${esc(block?.topic || "")}" autocomplete="off" />
      <datalist id="blockTopicList"></datalist>
      <small class="field-hint" id="bTopicHint">Konu seçersen açıklama boş kalabilir.</small>
    </div>
    <div class="field">
      <label for="bTask">Görev / Açıklama</label>
      <input id="bTask" type="text" placeholder="örn. 25 soru çöz"
        value="${esc(block?.task || "")}" autocomplete="off" />
      <small class="field-hint">Konu seçersen boş bırakabilirsin.</small>
    </div>
    <div class="grid-2">
      <div class="field">
        <label for="bStart">Başlangıç Saati</label>
        <input id="bStart" type="time" value="${block?.startTime || ""}" />
      </div>
      <div class="field">
        <label for="bEnd">Bitiş Saati</label>
        <input id="bEnd" type="time" value="${block?.endTime || ""}" />
      </div>
    </div>
    <div class="grid-2">
      <div class="field">
        <label for="bMinutes">Tahmini Süre (dk)</label>
        <input id="bMinutes" type="number" min="0" max="600" inputmode="numeric"
          placeholder="örn. 40" value="${block?.minutes || ""}" />
      </div>
      <div class="field">
        <label for="bQuestionTarget">Hedef Soru Sayısı</label>
        <input id="bQuestionTarget" type="number" min="0" inputmode="numeric"
          placeholder="örn. 25" value="${block?.questionTarget || ""}" />
        <div class="quick-picks" id="bQQuick" role="group" aria-label="Hızlı soru seçimi">
          ${[10, 15, 20, 25, 30, 40].map((n) => `<button type="button" class="quick-chip" data-q="${n}">${n}</button>`).join("")}
        </div>
      </div>
    </div>
    <div class="field">
      <label>Sonuç (opsiyonel)</label>
      <div class="grid-3">
        <div class="field field--sm">
          <label for="bCorrect">Doğru</label>
          <input id="bCorrect" type="number" min="0" inputmode="numeric" placeholder="—" value="${block?.correct ?? ""}" />
        </div>
        <div class="field field--sm">
          <label for="bWrong">Yanlış</label>
          <input id="bWrong" type="number" min="0" inputmode="numeric" placeholder="—" value="${block?.wrong ?? ""}" />
        </div>
        <div class="field field--sm">
          <label for="bBlank">Boş</label>
          <input id="bBlank" type="number" min="0" inputmode="numeric" placeholder="—" value="${block?.blank ?? ""}" />
        </div>
      </div>
      <small class="field-hint">Üçünü de boş bırakırsan özette "bilgi yok" olarak görünür.</small>
    </div>
  `;

  openModal({
    title: isEdit ? "Bloğu Düzenle" : "Yeni Çalışma Bloğu",
    bodyHTML,
    confirmText: isEdit ? "Güncelle" : "Ekle",
    onConfirm() {
      const body = modalBody();
      const subject = /** @type {HTMLInputElement} */ (body.querySelector("#bSubject")).value.trim();
      const topic = /** @type {HTMLInputElement} */ (body.querySelector("#bTopic")).value.trim();
      const task = /** @type {HTMLInputElement} */ (body.querySelector("#bTask")).value.trim();
      const startTime = /** @type {HTMLInputElement} */ (body.querySelector("#bStart")).value;
      const endTime = /** @type {HTMLInputElement} */ (body.querySelector("#bEnd")).value;
      const minutes = Number(/** @type {HTMLInputElement} */ (body.querySelector("#bMinutes")).value) || 0;
      const questionTarget = Number(/** @type {HTMLInputElement} */ (body.querySelector("#bQuestionTarget")).value) || 0;

      if (!task && !topic) { toast("Görev açıklaması ya da konu girin.", "error"); return false; }
      if (startTime && endTime && endTime <= startTime) {
        toast("Bitiş saati başlangıçtan sonra olmalı.", "error");
        return false;
      }

      const cRaw = /** @type {HTMLInputElement} */ (body.querySelector("#bCorrect")).value.trim();
      const wRaw = /** @type {HTMLInputElement} */ (body.querySelector("#bWrong")).value.trim();
      const blRaw = /** @type {HTMLInputElement} */ (body.querySelector("#bBlank")).value.trim();
      const correct = cRaw === "" ? null : Math.max(0, Number(cRaw) || 0);
      const wrong = wRaw === "" ? null : Math.max(0, Number(wRaw) || 0);
      const blank = blRaw === "" ? null : Math.max(0, Number(blRaw) || 0);
      const answered = (correct || 0) + (wrong || 0) + (blank || 0);
      if (questionTarget > 0 && answered > questionTarget) {
        toast("Doğru + yanlış + boş, hedef soru sayısını aşamaz.", "error");
        return false;
      }

      if (subject) store.addSubject(subject);
      const sys = /** @type {HTMLSelectElement} */ (body.querySelector("#bSystem")).value;
      const grade = /** @type {HTMLSelectElement} */ (body.querySelector("#bGrade")).value;
      store.setBlockTopicPrefs({ system: sys, grade });

      const payload = { subject, topic, task, minutes, startTime, endTime, questionTarget, correct, wrong, blank };
      if (isEdit) store.updateBlock(activeDay, id, payload);
      else store.addBlock(activeDay, payload);
      toast(isEdit ? "Blok güncellendi." : "Blok eklendi.", "success");
      return true;
    }
  });

  /* ---- Konu önerileri ve sınıf/müfredat etkileşimleri ---- */
  const bSystem = /** @type {HTMLSelectElement|null} */ ($("#bSystem"));
  const bGrade = /** @type {HTMLSelectElement|null} */ ($("#bGrade"));
  const bSubject = /** @type {HTMLInputElement|null} */ ($("#bSubject"));
  const bTopic = /** @type {HTMLInputElement|null} */ ($("#bTopic"));
  const topicList = $("#blockTopicList");
  const topicHint = $("#bTopicHint");
  const setupBody = $("#bSetupBody");
  const setupToggle = $("#bSetupToggle");

  function refreshGrades() {
    if (!bSystem || !bGrade) return;
    const prev = bGrade.value;
    bGrade.innerHTML = `<option value="">Seçilmedi</option>` + gradeOptions(bSystem.value, prev);
    bGrade.value = prev;
  }

  function updateTopics() {
    if (!topicList) return;
    const subject = bSubject ? bSubject.value.trim() : "";
    const grade = bGrade ? bGrade.value : "";
    const sys = bSystem ? bSystem.value : system;
    const topics = blockTopics(subject, grade, sys);
    topicList.innerHTML = topics.map((t) => `<option value="${esc(t)}"></option>`).join("");
    if (topicHint) {
      if (!subject) topicHint.textContent = "Ders yazınca konu önerileri gelir; konuyu elle de yazabilirsin.";
      else if (topics.length === 0) topicHint.textContent = "Bu ders/seviye için hazır konu yok; konuyu elle yazabilirsin.";
      else topicHint.textContent = topics.length + " konu önerisi • Konu seçersen açıklama boş kalabilir.";
    }
  }

  bSystem?.addEventListener("change", () => { refreshGrades(); updateTopics(); });
  bGrade?.addEventListener("change", updateTopics);
  bSubject?.addEventListener("input", updateTopics);
  setupToggle?.addEventListener("click", () => {
    if (!setupBody) return;
    setupBody.hidden = !setupBody.hidden;
    setupToggle.textContent = setupBody.hidden ? "Değiştir" : "Gizle";
    if (!setupBody.hidden) updateTopics();
  });

  void bTopic;
  updateTopics();

  // Hedef soru için hızlı seçim çipleri
  const input = /** @type {HTMLInputElement|null} */ ($("#bQuestionTarget"));
  const markActive = () => {
    if (!input) return;
    $$("#bQQuick .quick-chip").forEach((c) =>
      c.classList.toggle("is-active", Number(/** @type {HTMLElement} */ (c).dataset.q) === Number(input.value))
    );
  };
  $$("#bQQuick .quick-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!input) return;
      input.value = /** @type {HTMLElement} */ (chip).dataset.q || "";
      markActive();
    });
  });
  input?.addEventListener("input", markActive);
  markActive();
}

/* ------------------------- Tamamlarken sonuç sorma ------------------------- */

function openResultModal(block) {
  let captured = null;
  return openModal({
    title: "Sonuçları gir (opsiyonel)",
    bodyHTML: `
      <p class="view__sub">${esc(block.subject || "")}${block.topic ? " • " + esc(block.topic) : ""}${block.questionTarget ? " • 🎯 " + block.questionTarget + " soru" : ""}</p>
      <div class="grid-3">
        <div class="field">
          <label for="rCorrect">Doğru</label>
          <input id="rCorrect" type="number" min="0" inputmode="numeric" placeholder="—" value="${block.correct ?? ""}" />
        </div>
        <div class="field">
          <label for="rWrong">Yanlış</label>
          <input id="rWrong" type="number" min="0" inputmode="numeric" placeholder="—" value="${block.wrong ?? ""}" />
        </div>
        <div class="field">
          <label for="rBlank">Boş</label>
          <input id="rBlank" type="number" min="0" inputmode="numeric" placeholder="—" value="${block.blank ?? ""}" />
        </div>
      </div>
      <small class="field-hint">Hepsini boş bırakırsan "bilgi yok" olarak kaydedilir.</small>`,
    confirmText: "Kaydet",
    cancelText: "Bilgi yok (atla)",
    onConfirm() {
      const body = modalBody();
      const cRaw = /** @type {HTMLInputElement} */ (body.querySelector("#rCorrect")).value.trim();
      const wRaw = /** @type {HTMLInputElement} */ (body.querySelector("#rWrong")).value.trim();
      const blRaw = /** @type {HTMLInputElement} */ (body.querySelector("#rBlank")).value.trim();
      const c = cRaw === "" ? null : Math.max(0, Number(cRaw) || 0);
      const w = wRaw === "" ? null : Math.max(0, Number(wRaw) || 0);
      const bl = blRaw === "" ? null : Math.max(0, Number(blRaw) || 0);
      if (block.questionTarget > 0 && (c || 0) + (w || 0) + (bl || 0) > block.questionTarget) {
        toast("Doğru + yanlış + boş, hedef soru sayısını aşamaz.", "error");
        return false;
      }
      captured = { correct: c, wrong: w, blank: bl };
      return true;
    }
  }).then((ok) => (ok ? captured : null));
}

async function handleToggleBlock(day, id, checked) {
  const b = (store.state.schedule[day] || []).find((x) => x.id === id);
  if (!b) return;
  if (!checked) { store.toggleBlock(day, id); return; }

  const hasInfo = b.correct !== null || b.wrong !== null || b.blank !== null;
  // Tik atmadan önce (hedef soru varsa ve sonuç girilmediyse) opsiyonel sonuç sor
  if (b.questionTarget > 0 && !hasInfo && !b.done) {
    const res = await openResultModal(b);
    if (res) store.setBlockResult(day, id, res);
  }
  store.toggleBlock(day, id);
}

async function deleteBlock(id) {
  const ok = await confirmDialog("Bloğu sil", "Bu çalışma bloğu silinsin mi?", true);
  if (ok) { store.removeBlock(activeDay, id); toast("Blok silindi."); }
}

/* ------------------------- Aksiyonlar ------------------------- */

function openCopyModal() {
  const others = store.DAYS.filter((d) => d.key !== activeDay);
  const bodyHTML = `
    <p class="view__sub">“<strong>${esc(store.DAYS.find((d) => d.key === activeDay)?.label || "")}</strong>”
    gününün bloklarını seçtiğin günlere kopyala (mevcut içeriğin değişir):</p>
    <div class="field">
      ${others.map((d) => `
        <label style="display:flex;align-items:center;gap:10px;min-height:38px;font-weight:600;color:var(--text)">
          <input type="checkbox" class="copy-day" value="${d.key}" style="width:20px;min-height:auto;height:20px" />
          ${esc(d.label)}
        </label>
      `).join("")}
    </div>
  `;
  openModal({
    title: "Günü Kopyala",
    bodyHTML,
    confirmText: "Kopyala",
    onConfirm() {
      const body = modalBody();
      const targets = Array.from(body.querySelectorAll(".copy-day:checked")).map(
        (c) => /** @type {HTMLInputElement} */ (c).value
      );
      if (targets.length === 0) { toast("En az bir gün seç.", "error"); return false; }
      store.copyDay(activeDay, /** @type {any} */ (targets));
      toast(`${targets.length} güne kopyalandı.`, "success");
      return true;
    }
  });
}

async function clearWeekAction() {
  const ok = await confirmDialog(
    "Haftayı Temizle",
    "Tüm günlerdeki bloklar kalıcı olarak silinecek. Emin misin?",
    true
  );
  if (ok) { store.clearWeek(); toast("Hafta temizlendi."); }
}

async function newWeekAction() {
  const ws = store.weekStats();
  const oldWeek = store.weekStart;
  const ok = await confirmDialog(
    "Yeni Haftaya Geç",
    `Bu hafta arşive kaydedilecek (${ws.completedBlocks}/${ws.totalBlocks} blok, ${ws.solvedQuestions} soru) ve tüm tikler sıfırlanacak. Program yapın korunur. Devam?`,
    false
  );
  if (!ok) return;
  store.startNewWeek();
  let msg = "Yeni haftaya geçildi.";
  if (store.state.settings.autoBackup !== false) {
    try {
      store.downloadJSON(`yks-yedek-${oldWeek}.json`);
      msg = "Yeni haftaya geçildi. Yedek indirildi.";
    } catch { /* yoksay */ }
  }
  toast(msg, "success");
}

/* ------------------------- Başlat ------------------------- */

export function initSchedule() {
  render();
  $("#btnAddBlock")?.addEventListener("click", () => openBlockModal());
  $("#btnCopyDay")?.addEventListener("click", openCopyModal);
  $("#btnClearWeek")?.addEventListener("click", clearWeekAction);
  $("#btnNewWeek")?.addEventListener("click", newWeekAction);
}

/** Uygulama yeniden render edildiğinde (başka modül değişince) çağrılır. */
export function refreshSchedule() { render(); }
