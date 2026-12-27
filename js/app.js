/* =========================================================
   app.js — giriş noktası: navigasyon, I/O, PWA, modül bağlama
   ========================================================= */

import { store } from "./store.js";
import { $, $$, esc, toast, openModal, confirmDialog, modalBody, initModal } from "./ui.js";
import { initSchedule, refreshSchedule } from "./schedule.js";
import { initPomodoro, isPomodoroRunning, refreshPomodoro } from "./pomodoro.js";
import { initQuestions, refreshQuestions } from "./questions.js";
import { initExams, refreshExams } from "./exams.js";
import { initNotes, refreshNotes } from "./notes.js";
import { initDashboard, refreshDashboard, renderRankChip } from "./dashboard.js";
import { initCurriculum, refreshCurriculum } from "./curriculum.js";
import { initResources, refreshResources } from "./resources.js";
import { initLeague, refreshLeague, enterLeague } from "./league.js";
import { initSettings, refreshSettings, applyFont } from "./settings.js";
import { initCloud, notifyLocalChange } from "./cloud.js";
import { evaluateQuests } from "./quests.js";
import { initOnboarding } from "./onboarding.js";

const PRIMARY = ["schedule", "pomodoro", "questions", "exams", "dashboard", "daha"];
const SECONDARY = ["konular", "kaynaklar", "notlar", "ayarlar", "lig"];
const VALID = [...PRIMARY, ...SECONDARY];

/* ------------------------- Sekme yönlendirme ------------------------- */

function switchView(name) {
  if (!VALID.includes(name)) name = "schedule";
  $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${name}`));
  const tabName = SECONDARY.includes(name) ? "daha" : name;
  $$(".tab").forEach((t) => {
    const active = t.dataset.view === tabName;
    t.classList.toggle("is-active", active);
    if (active) t.setAttribute("aria-current", "page");
    else t.removeAttribute("aria-current");
  });
  window.scrollTo({ top: 0, behavior: "auto" });
  location.hash = name;
  if (name === "lig") { try { enterLeague(); } catch { /* yoksay */ } }
}

function initTabs() {
  $$(".tab").forEach((tab) => {
    tab.addEventListener("click", () => switchView(/** @type {any} */ (tab.dataset.view)));
  });
  $$("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(/** @type {any} */ (btn).dataset.goto));
  });
  const initial = (location.hash || "").replace("#", "");
  switchView(initial);
}

/** Logo ana sayfaya götürür; sayfadan çıkmak çalışan sayacı sıfırladığı için önce sorar. */
function initBrandLink() {
  const link = /** @type {HTMLAnchorElement|null} */ ($("#brandLink"));
  link?.addEventListener("click", async (e) => {
    if (!isPomodoroRunning() || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (await confirmDialog("Odak sayacı çalışıyor", "Ana sayfaya geçersen sayaç sıfırlanır. Devam edilsin mi?")) location.href = link.href;
  });
}

/* ------------------------- Dışa / İçe aktarma ------------------------- */

function initIO() {
  $("#btnExport")?.addEventListener("click", () => {
    try {
      store.downloadJSON();
      toast("Veriler indirildi.", "success");
    } catch (e) {
      toast("Dışa aktarma başarısız.", "error");
    }
  });

  const file = /** @type {HTMLInputElement|null} */ ($("#importFile"));
  $("#btnImport")?.addEventListener("click", () => file?.click());

  file?.addEventListener("change", async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      const text = await f.text();
      const obj = JSON.parse(text);
      file.value = "";
      askImportMode(obj);
    } catch (e) {
      toast("Dosya okunamadı / geçersiz JSON.", "error");
      file.value = "";
    }
  });
}

function askImportMode(obj) {
  openModal({
    title: "İçe Aktarma Modu",
    bodyHTML: `
      <p class="view__sub">Bu dosya <strong>${escCount(obj)}</strong> içeriyor. Nasıl aktarılsın?</p>
      <div class="field">
        <label for="importMode">Mod</label>
        <select id="importMode">
          <option value="merge">Birleştir (mevcut verileri koru, yenileri ekle)</option>
          <option value="replace">Üzerine yaz (tüm mevcut veriler silinir)</option>
        </select>
      </div>`,
    confirmText: "Aktar",
    danger: true,
    onConfirm() {
      const body = modalBody();
      const mode = /** @type {HTMLSelectElement} */ (body.querySelector("#importMode")).value;
      try {
        store.importData(obj, /** @type {any} */ (mode));
        toast("Veriler içe aktarıldı.", "success");
        refreshAll();
        return true;
      } catch (e) {
        toast(e.message || "İçe aktarma başarısız.", "error");
        return false;
      }
    }
  });
}

function escCount(obj) {
  const q = Array.isArray(obj?.questions) ? obj.questions.length : 0;
  const t = Array.isArray(obj?.topics) ? obj.topics.length : 0;
  const e = Array.isArray(obj?.exams) ? obj.exams.length : 0;
  const c = Array.isArray(obj?.curriculum) ? obj.curriculum.length : 0;
  return `${q} soru, ${t} konu, ${e} deneme, ${c} müfredat kaydı`;
}

/* ------------------------- Geri sayım (topbar) ------------------------- */

function renderCountdown() {
  const chip = $("#countdownChip");
  if (!chip) return;
  const c = store.countdown();
  if (!c) { chip.hidden = true; return; }
  chip.hidden = false;
  const days = Math.max(0, c.days);
  chip.innerHTML = `<span class="chip__icon">⏳</span><span class="chip__count">${days} gün</span>`;
  chip.title = `${esc(c.label)} • ${store.fmtTR(c.date)} — ${c.weeks} hafta kaldı`;
}

/* ------------------------- Önbellek / SW temizliği ------------------------- */

async function clearServiceWorkersAndCaches() {
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch (e) { /* yoksay */ }
  try {
    if (window.caches && caches.keys) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (e) { /* yoksay */ }
}

// ?reset=1 → SW + cache temizle, sorguyu kaldırarak yeniden yükle
function maybeHardReset() {
  let reset = false;
  try { reset = new URLSearchParams(location.search).get("reset") === "1"; } catch (e) {}
  if (!reset) return false;
  clearServiceWorkersAndCaches().finally(() => {
    location.replace(location.pathname + location.hash);
  });
  return true;
}

function initPWA() {
  // Yeni service worker KAYDETMİYORUZ. Varsa güncellemeyi tetikliyoruz;
  // yeni "kendini imha eden" sw.js eski önbellekleri temizleyip sayfayı yeniler.
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.getRegistration()
    .then((reg) => { if (reg) reg.update(); })
    .catch(() => {});
}

/* ------------------------- Ortak yenileme ------------------------- */

function safe(label, fn) {
  try { fn(); } catch (e) { console.error("[" + label + "]", e); }
}

function refreshAll() {
  safe("schedule", refreshSchedule);
  safe("pomodoro", refreshPomodoro);
  safe("questions", refreshQuestions);
  safe("exams", refreshExams);
  safe("notes", refreshNotes);
  safe("dashboard", refreshDashboard);
  safe("curriculum", refreshCurriculum);
  safe("resources", refreshResources);
  safe("league", refreshLeague);
  safe("settings", refreshSettings);
  safe("rank", renderRankChip);
  safe("countdown", renderCountdown);
}

function handleChange() {
  refreshAll();
  safe("font", () => applyFont(store.state.settings.font));
  let granted = [];
  try { granted = evaluateQuests(); } catch (e) { console.error(e); }
  if (granted && granted.length) {
    toast(`Görev tamamlandı! ${granted.join(", ")} 🎉`, "success");
  }
}

/* ------------------------- Başlat ------------------------- */

function boot() {
  if (maybeHardReset()) return;

  // Zamanı geçmiş haftaları otomatik arşivleyip güncel haftaya geç
  let rolledWeek = false;
  try { rolledWeek = store.autoAdvanceWeek(); } catch (e) { console.error(e); }

  safe("modal", initModal);
  safe("pwa", initPWA);

  // Navigasyonu ÖNCE bağla: bir modül hata verse bile sekmeler çalışsın
  safe("tabs", initTabs);
  safe("io", initIO);

  safe("curriculum", () => store.ensureCurriculum());

  safe("schedule", initSchedule);
  safe("pomodoro", initPomodoro);
  safe("questions", initQuestions);
  safe("exams", initExams);
  safe("notes", initNotes);
  safe("dashboard", initDashboard);
  safe("konular", initCurriculum);
  safe("kaynaklar", initResources);
  safe("lig", initLeague);
  safe("ayarlar", initSettings);
  safe("brand", initBrandLink);

  safe("font", () => applyFont(store.state.settings.font));
  safe("rank", renderRankChip);
  safe("countdown", renderCountdown);

  safe("cloud", () => { initCloud(); });

  store.subscribe(handleChange);
  store.subscribe(() => notifyLocalChange());

  safe("onboarding", initOnboarding);

  let granted = [];
  try { granted = evaluateQuests(); } catch (e) {}
  if (granted.length) toast(`Görev tamamlandı! ${granted.join(", ")} 🎉`, "success");
  if (rolledWeek) toast("Yeni haftaya otomatik geçildi.", "info");

  // Sekme açıkken de hafta sınırı geçilirse otomatik ilerle
  const checkWeekRollover = () => {
    try {
      if (store.autoAdvanceWeek()) toast("Yeni haftaya otomatik geçildi.", "info");
    } catch (e) { console.error(e); }
  };
  window.addEventListener("focus", checkWeekRollover);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkWeekRollover();
  });
  setInterval(checkWeekRollover, 60 * 1000);

  $("#rankChip")?.addEventListener("click", () => switchView("dashboard"));
  $("#countdownChip")?.addEventListener("click", () => switchView("ayarlar"));

  window.addEventListener("storage", (e) => {
    if (e.key === "yks_tracker_v1") {
      toast("Veriler başka bir sekmede güncellendi.", "info");
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}