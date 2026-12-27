/* =========================================================
   onboarding.js — Kurulum Sihirbazı
   =========================================================
   Tüm alanlar isteğe bağlıdır. Boş bırakılan alan `null` kaydedilir;
   varsayılanı planner.js uygular ve önizlemede "varsayım" olarak gösterir.
   Taslak bellekte tutulur, depoya yalnızca çıkışta/bitişte tek commit yazılır.
   ========================================================= */

import { store } from "./store.js";
import { $, $$, esc, openModal, toast } from "./ui.js";
import {
  BLOCK_KINDS, FIELDS, FIXED_KINDS, PLANNER_DEFAULTS, normalizeProfile, subjectsForField
} from "./planner.js";
import { openAuth } from "./auth-ui.js";
import { onCloudChange, snapshot as cloudSnapshot } from "./cloud.js";

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const EVERY_DAY = [...WEEKDAYS, "saturday", "sunday"];
/** Hızlı ekleme önerileri; saatler örnektir, kullanıcı satırda değiştirir. */
const PRESETS = [
  { kind: "okul", label: "Okul", days: WEEKDAYS, start: "08:30", end: "15:30" },
  { kind: "okul", label: "Dershane", days: ["saturday"], start: "09:00", end: "13:00" },
  { kind: "uyku", label: "Uyku", days: EVERY_DAY, start: "23:30", end: "07:00" },
  { kind: "yemek", label: "Akşam yemeği", days: EVERY_DAY, start: "19:00", end: "19:45" },
  { kind: "spor", label: "Spor", days: ["tuesday", "thursday"], start: "17:00", end: "18:00" },
  { kind: "ozel", label: "Özel", days: [], start: "", end: "" }
];
const FREQUENCY_LABELS = [
  ["", "Belirtmedim (haftada 1)"], ["0", "Deneme çözmüyorum"], ["0.5", "İki haftada 1"],
  ["1", "Haftada 1"], ["2", "Haftada 2"], ["3", "Haftada 3"]
];

/** @type {any} */
let draft = null;
/** @type {any} */
let plan = null;
let step = 0;
let mode = "keep";

const root = () => $("#onboarding");
const isOpen = () => Boolean(draft);

/* ------------------------- Taslak ------------------------- */

function createDraft() {
  const s = store.state.settings;
  const profile = normalizeProfile(store.state.planner.profile);
  // Daha önce başka sekmelerde girilmiş bilgiler hazır gelsin
  if (profile.target.rank === null) profile.target.rank = s.goals.second.targetRank || null;
  if (!profile.target.departments) profile.target.departments = s.goals.second.label;
  return { profile, topics: [], curriculumSystem: s.curriculumSystem, targetDate: s.targetDate };
}

function setPath(path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  keys.reduce((o, k) => o[k], draft)[last] = value;
}

/* ------------------------- Alan yardımcıları ------------------------- */

const options = (pairs, selected) => pairs
  .map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(selected ?? "") ? "selected" : ""}>${esc(l)}</option>`).join("");

function field(id, label, control, hint = "") {
  return `<div class="field"><label for="${id}">${label}</label>${control}${hint ? `<small class="field-hint">${hint}</small>` : ""}</div>`;
}
const input = (id, path, value, attrs) =>
  `<input id="${id}" data-path="${path}" value="${esc(value ?? "")}" autocomplete="off" ${attrs} />`;
const select = (id, path, pairs, value) => `<select id="${id}" data-path="${path}">${options(pairs, value)}</select>`;

function duration(id, label, key, fallback) {
  const v = draft.profile.time[key];
  return `<fieldset class="field onb-duration"><legend>${label}</legend>
    <div class="onb-row">
      <input id="${id}H" data-duration="${key}" type="number" min="0" max="16" inputmode="numeric" placeholder="—" value="${v === null ? "" : Math.floor(v / 60)}" aria-label="${label}, saat" /> <span>saat</span>
      <input id="${id}M" data-duration="${key}" type="number" min="0" max="59" step="5" inputmode="numeric" placeholder="—" value="${v === null ? "" : v % 60}" aria-label="${label}, dakika" /> <span>dk</span>
    </div>
    <small class="field-hint">Mola hariç net çalışma. Boşsa ${fallback / 60} saat varsayılır.</small></fieldset>`;
}

/* ------------------------- Adımlar ------------------------- */

function examYears() {
  const now = new Date();
  const first = now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0); // YKS haziranda; temmuzdan sonra sonraki yıl
  const years = [first, first + 1, first + 2, first + 3];
  const own = draft.profile.examYear;
  if (own && !years.includes(own)) years.unshift(own);
  return years.map((y) => [y, `YKS ${y}`]);
}

const STEPS = [
  {
    title: "Hangi sınava hazırlanıyorsun?",
    html() {
      const p = draft.profile;
      const cloud = cloudSnapshot();
      return `
        <div class="grid-2">
          ${field("onbYear", "YKS yılı", select("onbYear", "profile.examYear", [["", "Henüz belli değil"], ...examYears()], p.examYear))}
          ${field("onbDate", "Sınav tarihi", input("onbDate", "targetDate", draft.targetDate, 'type="date"'), "Geri sayım için. Resmî tarihi ÖSYM takviminden gir.")}
        </div>
        <div class="field"><label>Alan</label>
          <div class="quick-picks" role="group" aria-label="Alan">
            ${Object.entries(FIELDS).map(([k, l]) => `<button type="button" class="quick-chip ${p.field === k ? "is-active" : ""}" aria-pressed="${p.field === k}" data-field="${k}">${l}</button>`).join("")}
          </div>
          <small class="field-hint">Seçmezsen yalnızca TYT dersleri planlanır.</small>
        </div>
        ${field("onbSystem", "Müfredat", select("onbSystem", "curriculumSystem", Object.entries(store.CURRICULUM_SYSTEMS).map(([k, v]) => [k, v.label]), draft.curriculumSystem), "Konu önerileri bu listeden gelir.")}
        ${cloud.configured && !cloud.user ? `<p class="field-hint">Zaten hesabın var mı? <button type="button" class="btn btn--ghost btn--sm" data-act="login">Giriş Yap</button></p>` : ""}`;
    }
  },
  {
    title: "Hedefin ne?",
    html() {
      const t = draft.profile.target;
      return `
        <div class="grid-2">
          ${field("onbRank", "Hedef sıralama", input("onbRank", "profile.target.rank", t.rank, 'type="number" min="1" inputmode="numeric" placeholder="örn. 25000"'))}
          ${field("onbScore", "Hedef puan", input("onbScore", "profile.target.score", t.score, 'type="number" min="1" max="600" inputmode="numeric" placeholder="örn. 450"'))}
        </div>
        ${field("onbDept", "Hedef bölümler", input("onbDept", "profile.target.departments", t.departments, 'type="text" maxlength="200" placeholder="örn. Bilgisayar Mühendisliği, Tıp"'))}
        <p class="field-hint">Sıralama ve bölüm, Deneme sekmesindeki ikinci aşama hedefine de yazılır. Program dağılımını hedefin değil, alanın ve eksiklerin belirler.</p>`;
    }
  },
  {
    title: "Ne kadar vaktin var?",
    html() {
      const t = draft.profile.time;
      return `
        <div class="grid-2">
          ${duration("onbWd", "Hafta içi (günlük)", "weekdayMinutes", PLANNER_DEFAULTS.weekdayMinutes)}
          ${duration("onbWe", "Hafta sonu (günlük)", "weekendMinutes", PLANNER_DEFAULTS.weekendMinutes)}
        </div>
        <div class="grid-2">
          ${field("onbPs", "En verimli saat — başlangıç", input("onbPs", "profile.time.peakStart", t.peakStart, 'type="time"'))}
          ${field("onbPe", "En verimli saat — bitiş", input("onbPe", "profile.time.peakEnd", t.peakEnd, 'type="time"'))}
        </div>
        <p class="field-hint">Ağır ve eksik derslerin bu aralığa yerleştirilir.</p>`;
    },
    validate() {
      const { peakStart, peakEnd } = draft.profile.time;
      if (Boolean(peakStart) !== Boolean(peakEnd)) return "Verimli saat için başlangıç ve bitişi birlikte gir.";
      if (peakStart && peakEnd <= peakStart) return "Verimli saatin bitişi başlangıçtan sonra olmalı.";
      return "";
    }
  },
  {
    title: "Sabit blokların",
    html() {
      return `
        <p class="view__sub">Program bu saatlere asla ders koymaz. Eklemek için dokun, sonra saatini düzelt.</p>
        <div class="quick-picks">
          ${PRESETS.map((p, i) => `<button type="button" class="quick-chip" data-preset="${i}">＋ ${FIXED_KINDS[p.kind]} ${esc(p.label)}</button>`).join("")}
        </div>
        ${draft.profile.fixed.map((f, i) => `
          <div class="onb-item">
            <div class="onb-row">
              <span aria-hidden="true">${FIXED_KINDS[f.kind]}</span>
              <input data-path="profile.fixed.${i}.label" type="text" maxlength="40" value="${esc(f.label)}" aria-label="Blok adı" />
              <button type="button" class="icon-btn is-danger" data-del-fixed="${i}" aria-label="${esc(f.label)} bloğunu sil">🗑</button>
            </div>
            <div class="onb-row">
              <input data-path="profile.fixed.${i}.start" type="time" value="${esc(f.start)}" aria-label="Başlangıç" /> <span>–</span>
              <input data-path="profile.fixed.${i}.end" type="time" value="${esc(f.end)}" aria-label="Bitiş" />
            </div>
            <div class="quick-picks" role="group" aria-label="Günler">
              ${store.DAYS.map((d) => { const on = f.days.includes(d.key); return `<button type="button" class="quick-chip ${on ? "is-active" : ""}" aria-pressed="${on}" data-fixed-day="${i}:${d.key}">${d.short}</button>`; }).join("")}
            </div>
          </div>`).join("")}`;
    },
    validate() {
      for (const f of draft.profile.fixed) {
        const name = f.label.trim() || "Sabit blok";
        if (!f.start || !f.end || f.start === f.end) return `“${name}” için geçerli başlangıç ve bitiş gir.`;
        if (!f.days.length) return `“${name}” için en az bir gün seç.`;
      }
      return "";
    }
  },
  {
    title: "Eksik ders ve konuların",
    html() {
      const subjects = subjectsForField(draft.profile.field);
      const saved = store.pendingTopics();
      return `
        <p class="view__sub">Öncelik ya da tamamlanma yüzdesi ver; ikisi de boşsa ders normal ağırlığını alır. “İhtiyaç yok” dediğin ders programa girmez.</p>
        <div class="onb-subjects">
          ${subjects.map((name) => {
            const v = draft.profile.subjects.find((s) => s.subject === name) || { priority: null, pct: null };
            return `<div class="onb-row"><strong>${esc(name)}</strong>
              <select data-subject="${esc(name)}" data-key="priority" aria-label="${esc(name)} önceliği">${options([["", "Öncelik —"], [1, "1 · Çok eksik"], [2, "2 · Eksik"], [3, "3 · Az eksik"], [0, "İhtiyaç yok"]], v.priority)}</select>
              <input data-subject="${esc(name)}" data-key="pct" type="number" min="0" max="100" inputmode="numeric" placeholder="% bitti" value="${v.pct ?? ""}" aria-label="${esc(name)} tamamlanma yüzdesi" /></div>`;
          }).join("")}
        </div>
        <hr class="divider" />
        <div class="field"><label for="onbTopic">Eksik konu ekle</label>
          <div class="onb-row onb-row--wrap">
            <select id="onbTopicSubject" aria-label="Ders">${options(subjects.map((s) => [s, s]))}</select>
            <input id="onbTopic" type="text" list="onbTopicList" placeholder="örn. Türev" autocomplete="off" />
            <select id="onbTopicPriority" aria-label="Öncelik">${options([["Yüksek", "1 · Yüksek"], ["Orta", "2 · Orta"], ["Düşük", "3 · Düşük"]], "Yüksek")}</select>
            <button type="button" class="btn btn--sm" data-act="add-topic">Ekle</button>
          </div>
          <datalist id="onbTopicList"></datalist>
          <small class="field-hint">Notlar sekmesindeki “Eksik Konular”a kaydedilir.${saved ? ` Orada zaten ${saved} bekleyen konun var; programda onlar da kullanılır.` : ""}</small>
        </div>
        <div class="subject-manager">
          ${draft.topics.map((t, i) => `<span class="subject-chip">${esc(t.subject)}: ${esc(t.title)}
            <button class="subject-chip__x" type="button" data-del-topic="${i}" aria-label="${esc(t.title)} konusunu kaldır">✕</button></span>`).join("")}
        </div>`;
    }
  },
  {
    title: "Deneme ve soru hedefi",
    html() {
      const p = draft.profile;
      return `
        <div class="grid-2">
          ${field("onbFreq", "Deneme sıklığı", select("onbFreq", "profile.exams.perWeek", FREQUENCY_LABELS, p.exams.perWeek))}
          ${field("onbExamDay", "Tercih ettiğin gün", select("onbExamDay", "profile.exams.day", [["", "Fark etmez"], ...store.DAYS.map((d) => [d.key, d.label])], p.exams.day))}
        </div>
        ${field("onbQ", "Günlük soru hedefi", input("onbQ", "profile.dailyQuestions", p.dailyQuestions, 'type="number" min="0" max="1000" inputmode="numeric" placeholder="örn. 100"')
          + `<div class="quick-picks">${[50, 80, 100, 150, 200].map((n) => `<button type="button" class="quick-chip" data-questions="${n}">${n}</button>`).join("")}</div>`,
        "Boşsa blok sürelerine göre tahmin edilir.")}
        <p class="field-hint">Her denemenin ardından analiz bloğu eklenir.</p>`;
    }
  },
  {
    title: "Programın hazır",
    html() {
      plan = store.previewPlan(draft, mode);
      const all = store.DAYS.flatMap((d) => plan.schedule[d.key]);
      const own = store.DAYS.flatMap((d) => store.state.schedule[d.key]).filter((b) => b.source !== "auto").length;
      const minutes = all.reduce((a, b) => a + b.minutes, 0);
      const questions = all.reduce((a, b) => a + b.questionTarget, 0);
      return `
        ${own ? field("onbMode", `Programındaki ${own} mevcut blok`, `<select id="onbMode">${options([["keep", "Koru, boşlukları doldur"], ["replace", "Kaldır, sıfırdan oluştur (tamamlananlar kalır)"]], mode)}</select>`) : ""}
        <p><strong>${all.length} blok • ${Math.floor(minutes / 60)} sa ${minutes % 60} dk • ${questions} soru</strong></p>
        ${plan.warnings.length ? `<div class="planner-notes"><strong>⚠️ Dikkat</strong><ul>${plan.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}
        ${plan.assumptions.length ? `<div class="planner-notes"><strong>ℹ️ Boş bıraktıkların için varsayılanlar</strong><ul>${plan.assumptions.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}
        ${store.DAYS.map((d) => `<details class="onb-day"><summary>${d.label} <span class="badge">${plan.schedule[d.key].length} blok</span></summary>
          <ul>${plan.schedule[d.key].map((b) => `<li><span class="block__time">${esc(b.startTime || "saatsiz")}${b.endTime ? "–" + esc(b.endTime) : ""}</span>
            ${esc([BLOCK_KINDS[b.kind], b.subject, b.topic || b.task].filter(Boolean).join(" · "))}</li>`).join("") || "<li>Blok yok</li>"}</ul></details>`).join("")}`;
    }
  }
];
const LAST = STEPS.length - 1;

/* ------------------------- Çizim & olaylar ------------------------- */

function render(focusTitle = false) {
  const el = root();
  const s = STEPS[step];
  const done = store.state.onboardingCompleted;
  // Aynı adım yeniden çizilirken kaydırma konumu korunur, açılış animasyonu tekrarlanmaz
  const old = $(".modal__panel", el);
  const scroll = old && !focusTitle ? old.scrollTop : 0;
  el.innerHTML = `
    <div class="modal__backdrop"></div>
    <div class="modal__panel" ${old ? 'style="animation:none"' : ""}>
      <div class="modal__head">
        <div><small class="view__sub">Kurulum • ${step + 1}/${STEPS.length}</small><h2 id="onbTitle" tabindex="-1">${s.title}</h2></div>
        <button class="btn btn--ghost btn--sm" type="button" data-act="later">${done ? "Vazgeç" : "Sonra doldur"}</button>
      </div>
      <div class="onb-progress" aria-hidden="true"><span style="width:${((step + 1) / STEPS.length) * 100}%"></span></div>
      <div class="modal__body">${s.html()}</div>
      <div class="modal__foot">
        ${step ? `<button class="btn" type="button" data-act="back">Geri</button>` : ""}
        ${step < LAST ? `<button class="btn btn--ghost" type="button" data-act="defaults">Kalanı varsayılanla geç</button>` : ""}
        <button class="btn btn--primary" type="button" data-act="next">${step < LAST ? "Devam" : "Programı Oluştur"}</button>
      </div>
    </div>`;
  if (step === 4) fillTopicList();
  $(".modal__panel", el).scrollTop = scroll;
  if (focusTitle) $("#onbTitle", el)?.focus({ preventScroll: true });
}

function fillTopicList() {
  const subject = /** @type {HTMLSelectElement} */ ($("#onbTopicSubject"))?.value;
  const list = $("#onbTopicList");
  if (!list) return;
  // Edebiyat/Türkçe, Maarif listesinde "Türk Dili ve Edebiyatı" adıyla geçer
  const names = ["Türkçe", "Edebiyat"].includes(subject) ? [subject, "Türk Dili ve Edebiyatı"] : [subject];
  const grades = new Set(store.curriculumGrades(draft.curriculumSystem));
  const titles = new Set(store.state.curriculum.filter((c) => grades.has(c.grade) && names.includes(c.subject)).map((c) => c.topic));
  list.innerHTML = [...titles].map((t) => `<option value="${esc(t)}"></option>`).join("");
}

/** Yarım bırakılmış konu girişi "Devam"da kaybolmasın. */
function addTopic() {
  const inputEl = /** @type {HTMLInputElement|null} */ ($("#onbTopic"));
  const title = inputEl?.value.trim();
  if (!title) return false;
  const subject = /** @type {HTMLSelectElement} */ ($("#onbTopicSubject")).value;
  const priority = /** @type {HTMLSelectElement} */ ($("#onbTopicPriority")).value;
  if (!draft.topics.some((t) => t.subject === subject && t.title === title)) draft.topics.push({ subject, title, priority });
  return true;
}

function handleInput(e) {
  const t = /** @type {HTMLInputElement} */ (e.target);
  if (t.dataset.path) { setPath(t.dataset.path, t.value); return; }
  if (t.dataset.duration) {
    const [h, m] = $$(`[data-duration="${t.dataset.duration}"]`, root()).map((x) => /** @type {HTMLInputElement} */ (x).value);
    draft.profile.time[t.dataset.duration] = h === "" && m === "" ? null : Math.min(960, Math.max(0, Number(h) * 60 + Number(m)));
    return;
  }
  if (t.dataset.subject) {
    const list = draft.profile.subjects;
    let row = list.find((s) => s.subject === t.dataset.subject);
    if (!row) { row = { subject: t.dataset.subject, priority: null, pct: null }; list.push(row); }
    row[/** @type {string} */ (t.dataset.key)] = t.value === "" ? null : Number(t.value);
    return;
  }
  if (t.id === "onbTopicSubject") fillTopicList();
  if (t.id === "onbMode" && e.type === "change") { mode = t.value; render(); }
}

function handleClick(e) {
  const btn = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest("button"));
  if (!btn) return;
  const d = btn.dataset;
  const p = draft.profile;
  if (d.field) { p.field = p.field === d.field ? "" : d.field; render(); }
  else if (d.preset) { const x = PRESETS[Number(d.preset)]; p.fixed.push({ ...x, days: [...x.days] }); render(); }
  else if (d.delFixed) { p.fixed.splice(Number(d.delFixed), 1); render(); }
  else if (d.fixedDay) {
    const [i, day] = d.fixedDay.split(":");
    const f = p.fixed[Number(i)];
    f.days = f.days.includes(day) ? f.days.filter((x) => x !== day) : [...f.days, day];
    btn.classList.toggle("is-active");
    btn.setAttribute("aria-pressed", String(f.days.includes(day)));
  }
  else if (d.delTopic) { draft.topics.splice(Number(d.delTopic), 1); render(); }
  else if (d.questions) { p.dailyQuestions = Number(d.questions); render(); }
  else if (d.act === "add-topic") { if (addTopic()) { render(); $("#onbTopic")?.focus(); } }
  else if (d.act === "login") openAuth();
  else if (d.act === "later") later();
  else if (d.act === "back") go(step - 1);
  else if (d.act === "defaults") go(LAST);
  else if (d.act === "next") { if (step < LAST) go(step + 1); else finish(); }
}

function go(to) {
  if (to > step) {
    const error = STEPS[step].validate?.();
    if (error) { toast(error, "error"); return; }
  }
  if (step === 4) addTopic();
  step = to;
  render(true);
}

/* ------------------------- Aç / kapat ------------------------- */

function setBackgroundInert(on) {
  $$(".topbar, .tabs, #main").forEach((n) => { n.inert = on; });
}

function close() {
  draft = plan = null;
  root().hidden = true;
  root().innerHTML = "";
  setBackgroundInert(false);
}

function later() {
  if (store.state.onboardingCompleted) { store.snoozeOnboarding(); close(); return; }
  if (step === 4) addTopic();
  const d = draft;
  close();
  store.saveOnboarding(d, null);
  toast("Girdiklerin saklandı. Program sekmesinden istediğin an devam edebilirsin.");
}

function finish() {
  const d = draft, result = plan, first = !store.state.onboardingCompleted;
  close();
  store.saveOnboarding(d, result);
  toast("Haftalık programın hazır!", "success");
  $("#btnRegenerate")?.focus();
  if (first) offerAccount();
}

/** İlk kurulumdan sonra bir kez; program bu noktada zaten kaydedilmiştir. */
async function offerAccount() {
  const cloud = cloudSnapshot();
  if (!cloud.configured || cloud.user) return;
  const answer = openModal({
    title: "Programın hazır! Kaybolmasın",
    bodyHTML: `<p>Hesap oluşturursan programın ve ilerlemen yedeklenir, telefonunda ve bilgisayarında aynı görünür.</p>
      <p class="field-hint">Şimdi istemezsen program bu cihazda kalır. Sonra Ayarlar → Bulut Senkronu'ndan açabilirsin.</p>`,
    confirmText: "Hesap Oluştur / Giriş Yap",
    cancelText: "Şimdi değil"
  });
  /** @type {HTMLElement|null} */ ($("#modalFoot .btn--primary"))?.focus();
  if (await answer) openAuth();
}

export function openOnboarding() {
  if (isOpen() || !root()) return;
  draft = createDraft();
  step = 0;
  mode = "keep";
  root().hidden = false;
  setBackgroundInert(true);
  render(true);
}

export function initOnboarding() {
  const el = root();
  if (!el) return;
  el.addEventListener("click", handleClick);
  el.addEventListener("input", handleInput);
  el.addEventListener("change", handleInput);
  // capture: üstteki ortak modal açıksa Esc yalnızca onu kapatsın
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen() && $("#modal").hidden) later();
  }, true);

  // Sihirbaz açıkken buluttan veri gelirse: kurulum orada yapılmışsa kapat, değilse taslağı tazele
  store.subscribe((detail) => {
    if (detail?.type !== "cloud" || !isOpen() || step !== 0) return;
    if (!store.needsOnboarding()) close();
    else { draft = createDraft(); render(); }
  });
  onCloudChange(() => { if (isOpen() && step === 0) render(); });

  if (store.needsOnboarding()) openOnboarding();
}
