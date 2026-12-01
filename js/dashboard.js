/* =========================================================
   dashboard.js — Modül E: Rütbe, Görevler, Grafikler, Arşiv
   ========================================================= */

import { store } from "./store.js";
import { $, $$, esc, toast, confirmDialog, openModal, modalBody } from "./ui.js";
import { lineChart, donut, heatmap, stackedBarChart } from "./charts.js";
import { questsHTML } from "./quests.js";

/* ------------------------- Hedef ------------------------- */

function goalLines(st) {
  const line = (label, target, current, gap, reached, pct, isRank) => {
    if (!(target > 0)) return "";
    const cur = current ? (isRank ? current.toLocaleString("tr-TR") : current) : "—";
    const tgt = isRank ? target.toLocaleString("tr-TR") : target;
    const status = reached
      ? `<span class="goal-ok">${isRank ? "Sıralama hedefine ulaşıldı 🏅" : "Hedefe ulaşıldı 🎯"}</span>`
      : `<span class="goal-gap">${isRank
          ? (current ? `${Math.abs(gap).toLocaleString("tr-TR")} sıra kaldı` : "Denemeye sıralama gir")
          : `${Math.abs(gap)} net kaldı`}</span>`;
    return `
      <div class="goal-row">
        <div class="goal-row__top">
          <span>${label} <strong>${cur}</strong> / ${tgt}</span>
          ${status}
        </div>
        <div class="goal-bar${isRank ? " goal-bar--rank" : ""}"><span style="width:${pct}%"></span></div>
      </div>`;
  };
  const has = st.targetNet > 0 || st.targetRank > 0;
  return `
    <div class="goal-row">
      <div class="goal-row__top">
        <span><strong>${esc(st.display)}</strong>${st.label ? " • " + esc(st.label) : ""}</span>
        <span class="goal-gap">${st.count} deneme</span>
      </div>
    </div>
    ${has ? "" : `<p class="goal__empty">${esc(st.display)} için henüz hedef yok. “Hedefi Düzenle” ile ekle.</p>`}
    ${line("Net Hedefi", st.targetNet, st.lastNet, st.netGap, st.netReached, st.netPct, false)}
    ${line("Sıralama Hedefi", st.targetRank, st.lastRank, st.rankGap, st.rankReached, st.rankPct, true)}
    ${has
      ? `<p class="goal__hint">Son net: <strong>${st.lastNet}</strong> • Ort. net: <strong>${st.avgNet}</strong>${st.lastRank ? ` • Son sıra: <strong>${st.lastRank.toLocaleString("tr-TR")}</strong>` : ""}${st.avgRank ? ` • Ort. sıra: <strong>${st.avgRank.toLocaleString("tr-TR")}</strong>` : ""}</p>`
      : ""}`;
}

function renderGoal() {
  const wrap = $("#goalCard");
  if (!wrap) return;
  const statuses = store.goalStatuses();
  const isMaarif = statuses[0].display !== "TYT";
  wrap.innerHTML = `
    <div class="goal">
      <div class="goal__head">
        <div>
          <h2>Hedefim</h2>
          <p class="goal__sub">${isMaarif ? "Maarif 1. ve 2. Aşama" : "TYT ve AYT"}</p>
        </div>
        <button class="btn btn--sm" id="btnEditGoal" type="button">Hedefi Düzenle</button>
      </div>
      ${statuses.map(goalLines).join("")}
    </div>`;
  $("#btnEditGoal")?.addEventListener("click", openGoalModal);
}

function openGoalModal() {
  const statuses = store.goalStatuses();
  const goals = store.state.settings.goals;
  const block = (st, idx) => `
    <h3 class="goal-form__title">${esc(st.display)}</h3>
    <div class="field">
      <label for="g${idx}Label">Hedef Bölüm / Üniversite (opsiyonel)</label>
      <input id="g${idx}Label" type="text" value="${esc(goals[st.key].label || "")}" placeholder="örn. Bilgisayar Mühendisliği" />
    </div>
    <div class="grid-2">
      <div class="field">
        <label for="g${idx}Net">Hedef Net</label>
        <input id="g${idx}Net" type="number" min="0" step="0.25" value="${goals[st.key].targetNet || ""}" placeholder="örn. 90" />
      </div>
      <div class="field">
        <label for="g${idx}Rank">Hedef Sıralama</label>
        <input id="g${idx}Rank" type="number" min="0" value="${goals[st.key].targetRank || ""}" placeholder="örn. 5000" />
      </div>
    </div>`;

  openModal({
    title: "Hedef Belirle",
    bodyHTML: `
      <p class="view__sub">${esc(statuses[0].display)} ve ${esc(statuses[1].display)} için net ve sıralama hedeflerini ayrı ayrı gir.</p>
      ${block(statuses[0], 1)}
      <hr class="divider" />
      ${block(statuses[1], 2)}`,
    confirmText: "Kaydet",
    onConfirm() {
      const body = modalBody();
      const read = (idx) => ({
        label: /** @type {HTMLInputElement} */ (body.querySelector("#g" + idx + "Label")).value,
        targetNet: Number(/** @type {HTMLInputElement} */ (body.querySelector("#g" + idx + "Net")).value) || 0,
        targetRank: Number(/** @type {HTMLInputElement} */ (body.querySelector("#g" + idx + "Rank")).value) || 0
      });
      store.setGoals({ first: read(1), second: read(2) });
      toast("Hedefler kaydedildi.", "success");
      return true;
    }
  });
}

/* ------------------------- Ders Doğru/Yanlış Analizi ------------------------- */

function renderSubjectAnalysis() {
  const wrap = $("#subjectAnalysis");
  if (!wrap) return;

  const records = store.questionStatsBySubject();
  const program = store.programQuestionStats();

  // Ders bazında birleşik: Soru kayıtları + Program blokları
  const subjectMap = {};
  const ensure = (s) => (subjectMap[s] || (subjectMap[s] = { solved: 0, correct: 0, wrong: 0, blank: 0, unknown: 0 }));
  Object.entries(records).forEach(([s, v]) => {
    const r = ensure(s);
    r.solved += v.solved; r.correct += v.correct; r.wrong += v.wrong;
    r.blank += Math.max(0, v.solved - v.correct - v.wrong);
  });
  Object.entries(program.bySubject).forEach(([s, v]) => {
    const r = ensure(s);
    r.solved += v.solved; r.correct += v.correct; r.wrong += v.wrong; r.blank += v.blank; r.unknown += v.unknown;
  });

  const rows = Object.entries(subjectMap)
    .map(([subject, v]) => {
      const answered = v.correct + v.wrong + v.blank;
      return {
        subject, ...v, answered,
        rate: answered ? Math.round((v.correct / answered) * 100) : 0,
        wrongRate: answered ? Math.round((v.wrong / answered) * 100) : 0,
        blankRate: answered ? Math.round((v.blank / answered) * 100) : 0
      };
    })
    .filter((r) => r.answered > 0 || r.unknown > 0)
    .sort((a, b) => a.rate - b.rate);

  if (rows.length === 0) {
    wrap.innerHTML = `<div class="chart-empty">Analiz için “Soru” kaydı ya da “Program” bloğunda doğru/yanlış/boş gir.</div>`;
    return;
  }

  const chart = stackedBarChart(
    rows.map((r) => ({
      label: r.subject,
      parts: [
        { value: r.correct, color: "#34D399" },
        { value: r.wrong, color: "#EF4444" },
        { value: r.blank, color: "#FBBF24" },
        { value: r.unknown, color: "#CBD5E1" }
      ]
    })),
    { height: 220 }
  );

  const weak = rows.filter((r) => r.answered >= 10 && r.rate < 65);
  const insight = weak.length
    ? `<p class="insight insight--warn">⚡ Öncelik ver: ${weak.map((r) => `${esc(r.subject)} (%${r.rate})`).join(", ")}</p>`
    : `<p class="insight insight--ok">✅ Genel başarın iyi görünüyor. Böyle devam!</p>`;

  const legend = `<div class="legend">
    <span><i style="background:#34D399"></i>Doğru</span>
    <span><i style="background:#EF4444"></i>Yanlış</span>
    <span><i style="background:#FBBF24"></i>Boş</span>
    <span><i style="background:#CBD5E1"></i>Bilgi yok</span>
  </div>`;

  // Program'da yazılan konular (ders bazında)
  const topics = store.programTopicStats();
  const topicsBySubject = {};
  topics.forEach((t) => { (topicsBySubject[t.subject] || (topicsBySubject[t.subject] = [])).push(t); });

  const rowsHTML = rows.map((r) => {
    const denom = Math.max(1, r.answered);
    const cw = (r.correct / denom) * 100;
    const ww = (r.wrong / denom) * 100;
    const bw = (r.blank / denom) * 100;
    const topicChips = (topicsBySubject[r.subject] || []).map((t) => {
      const tHas = t.correct + t.wrong + t.blank > 0;
      const label = tHas
        ? `${esc(t.topic)} · D${t.correct} Y${t.wrong} B${t.blank}`
        : `${esc(t.topic)}${t.doneBlocks ? "" : " · planlandı"}`;
      return `<span class="topic-chip">${label}</span>`;
    }).join("");
    return `
      <div class="subj-analysis">
        <div class="subj-analysis__top">
          <span class="subj-analysis__name">${esc(r.subject)}</span>
          <span class="subj-analysis__rate">%${r.rate} doğru</span>
        </div>
        <div class="subj-analysis__bar" role="img" aria-label="Doğru ${r.correct}, yanlış ${r.wrong}, boş ${r.blank}">
          <span style="width:${cw}%;background:#34D399"></span>
          <span style="width:${ww}%;background:#EF4444"></span>
          <span style="width:${bw}%;background:#FBBF24"></span>
        </div>
        <div class="subj-analysis__counts">
          <span class="pill pill--ok">Doğru ${r.correct}</span>
          <span class="pill pill--bad">Yanlış ${r.wrong}</span>
          <span class="pill pill--mid">Boş ${r.blank}</span>
          ${r.unknown > 0 ? `<span class="pill pill--low">Bilgi yok ${r.unknown}</span>` : ""}
          <span class="subj-analysis__pct">%${r.wrongRate} yanlış • %${r.blankRate} boş</span>
        </div>
        ${topicChips ? `<div class="topic-chips">${topicChips}</div>` : ""}
      </div>`;
  }).join("");

  wrap.innerHTML = `${legend}${chart}${insight}<div class="subj-analysis-list">${rowsHTML}</div>`;
}

/* ------------------------- Hafif mod ------------------------- */

function renderLightBanner() {
  const wrap = $("#lightBanner");
  if (!wrap) return;
  if (!store.state.settings.lightMode) { wrap.innerHTML = ""; return; }
  const ctx = store.questContext();
  const blockDone = ctx.todayBlocks >= 1;
  const qDone = ctx.todaySolved >= 10;
  wrap.innerHTML = `
    <div class="light-banner">
      <div class="light-banner__top">
        <div>
          <strong>🌙 Hafif Mod açık</strong>
          <p>Bugün tek bir mini blok ve 10 soru yeterli. Kendini yorma; devam etmek de başarıdır.</p>
        </div>
        <button id="btnLightOff" class="btn btn--ghost btn--sm" type="button">Kapat</button>
      </div>
      <div class="light-mini">
        <span class="${blockDone ? "is-ok" : ""}">${blockDone ? "✅" : "⬜"} 1 mini blok</span>
        <span class="${qDone ? "is-ok" : ""}">${qDone ? "✅" : "⬜"} 10 soru (${ctx.todaySolved}/10)</span>
      </div>
    </div>`;
  $("#btnLightOff")?.addEventListener("click", () => store.setLightMode(false));
}

/* ------------------------- Haftalık değerlendirme ------------------------- */

function renderReviews() {
  const label = $("#reviewWeekLabel");
  const note = /** @type {HTMLTextAreaElement|null} */ ($("#reviewNote"));
  const hist = $("#reviewHistory");
  const ws = store.weekStart;
  if (label) label.textContent = `${store.fmtTR(ws)} – ${store.fmtTR(store.addDays(ws, 6))} haftası`;

  const existing = store.state.reviews.find((r) => r.weekStart === ws);
  if (note && document.activeElement !== note) note.value = existing ? existing.note : "";

  if (!hist) return;
  const others = store.state.reviews
    .filter((r) => r.weekStart !== ws)
    .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1));

  hist.innerHTML = others.length
    ? others.map((r) => `
      <div class="review-item" data-week="${r.weekStart}">
        <div class="review-item__head">
          <span>${store.fmtTR(r.weekStart)} – ${store.fmtTR(store.addDays(r.weekStart, 6))}</span>
          <button class="icon-btn is-danger" data-action="del" title="Sil">🗑</button>
        </div>
        <p>${esc(r.note)}</p>
      </div>`).join("")
    : `<p class="view__sub">Geçmiş hafta notu yok.</p>`;

  $$(".review-item [data-action='del']", hist).forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = btn.closest(".review-item");
      const week = /** @type {HTMLElement} */ (item).dataset.week;
      (async () => {
        const ok = await confirmDialog("Notu sil", "Bu haftalık değerlendirme notu silinsin mi?", true);
        if (ok) { store.removeReview(week); toast("Not silindi."); }
      })();
    });
  });
}

/* ------------------------- Rütbe ------------------------- */

function renderRank() {
  const wrap = $("#dashRank");
  if (!wrap) return;
  const info = store.levelInfo(store.state.xp);
  const streak = store.streak();
  wrap.innerHTML = `
    <div class="rank">
      <div class="rank__icon">${info.rank.icon}</div>
      <div class="rank__main">
        <div class="rank__top">
          <span class="rank__name">${esc(info.rank.name)}</span>
          <span class="rank__level">Seviye ${info.level}</span>
        </div>
        <div class="rank__bar"><span style="width:${info.pct}%"></span></div>
        <div class="rank__meta">
          <span>${info.inLevel} / ${info.need} XP</span>
          <span>Toplam ${store.state.xp} XP</span>
          <span>🔥 ${streak} gün seri</span>
        </div>
      </div>
    </div>`;
}

/* ------------------------- Özet kartları ------------------------- */

function renderCards() {
  const wrap = $("#dashCards");
  if (!wrap) return;
  const ws = store.weekStats();
  const pending = store.pendingTopics();
  const totalSolved = store.totalSolved();

  wrap.innerHTML = `
    <div class="stat stat--accent">
      <div class="stat__label">Bu Hafta Blok Oranı</div>
      <div class="stat__value">%${ws.pct}</div>
      <div class="stat__hint">${ws.completedBlocks}/${ws.totalBlocks} blok • ${ws.doneMinutes}/${ws.plannedMinutes} dk${ws.plannedQuestions ? ` • 🎯 ${ws.completedQuestionTarget}/${ws.plannedQuestions} hedef soru` : ""}</div>
      <div class="stat__bar"><span style="width:${ws.pct}%"></span></div>
    </div>
    <div class="stat stat--green">
      <div class="stat__label">Bu Hafta Çözülen Soru</div>
      <div class="stat__value">${ws.solvedQuestions}</div>
      <div class="stat__hint">Net ${ws.net} • %${ws.successRate} başarı • Toplam ${totalSolved}</div>
    </div>
    <div class="stat stat--amber">
      <div class="stat__label">Bu Hafta Deneme</div>
      <div class="stat__value">${ws.examCount}</div>
      <div class="stat__hint">Ort. net ${ws.examAvgNet}</div>
    </div>
    <div class="stat ${pending > 0 ? "stat--red" : "stat--green"}">
      <div class="stat__label">Bekleyen Eksik Konu</div>
      <div class="stat__value">${pending}</div>
      <div class="stat__hint">Toplam ${store.state.topics.length} konu kaydı</div>
    </div>`;
}

/* ------------------------- Toplam Soru Özeti ------------------------- */

const TQ_PALETTE = [
  ["#8B5CF6", "#F472B6"],
  ["#34D399", "#8B5CF6"],
  ["#FBBF24", "#F472B6"],
  ["#38BDF8", "#34D399"],
  ["#F472B6", "#FBBF24"],
  ["#EF4444", "#F472B6"],
  ["#6366F1", "#38BDF8"],
  ["#10B981", "#34D399"]
];

function renderTotalQuestions() {
  const body = $("#totalQuestionsBody");
  const badge = $("#tqTotalBadge");
  if (!body) return;

  const records = store.questionStatsBySubject();      // Soru sekmesi kayıtları
  const program = store.programQuestionStats();        // Program bloklarındaki sorular + sonuçlar

  const recordsSolved = Object.values(records).reduce((a, v) => a + v.solved, 0);
  const recordsCorrect = Object.values(records).reduce((a, v) => a + v.correct, 0);
  const recordsWrong = Object.values(records).reduce((a, v) => a + v.wrong, 0);
  const recordsBlank = Math.max(0, recordsSolved - recordsCorrect - recordsWrong);

  const programTotal = program.solved;
  const total = recordsSolved + programTotal;

  const correct = recordsCorrect + program.correct;
  const wrong = recordsWrong + program.wrong;
  const blank = recordsBlank + program.blank;
  const unknown = program.unknown;
  const answered = correct + wrong + blank;
  const net = Math.round((correct - wrong / 4) * 100) / 100;
  const success = answered ? Math.round((correct / answered) * 100) : null;

  if (badge) badge.textContent = `${total} soru`;

  if (!total) {
    body.innerHTML = `<div class="chart-empty">Henüz soru yok. “Program” sekmesindeki bloklara hedef soru gir ya da “Soru” sekmesinden kayıt ekle; burada toplam ve ders dağılımı oluşur.</div>`;
    return;
  }

  // Ders bazında birleşik: çözülen + doğru/yanlış + bilgi yok
  const subjectMap = {};
  const subjectRow = (s) => (subjectMap[s] || (subjectMap[s] = { solved: 0, correct: 0, wrong: 0, blank: 0, unknown: 0 }));
  Object.entries(records).forEach(([s, v]) => {
    const r = subjectRow(s);
    r.solved += v.solved; r.correct += v.correct; r.wrong += v.wrong;
    r.blank += Math.max(0, v.solved - v.correct - v.wrong);
  });
  Object.entries(program.bySubject).forEach(([s, v]) => {
    const r = subjectRow(s);
    r.solved += v.solved; r.correct += v.correct; r.wrong += v.wrong; r.blank += v.blank; r.unknown += v.unknown;
  });
  const rows = Object.entries(subjectMap)
    .map(([subject, v]) => ({ subject, ...v }))
    .filter((r) => r.solved > 0)
    .sort((a, b) => b.solved - a.solved);

  const withPct = rows.map((r, i) => ({
    ...r,
    pct: Math.round((r.solved / total) * 100),
    color: TQ_PALETTE[i % TQ_PALETTE.length]
  }));

  const stacked = withPct.map((r) =>
    `<span class="tq-stack__seg" style="width:${(r.solved / total) * 100}%;background:linear-gradient(90deg, ${r.color[0]}, ${r.color[1]})" title="${esc(r.subject)}: ${r.solved} soru (%${r.pct})"></span>`
  ).join("");

  const legend = withPct.map((r) =>
    `<span><i style="background:${r.color[0]}"></i>${esc(r.subject)}</span>`
  ).join("");

  const bars = withPct.map((r) => {
    const width = Math.max((r.solved / total) * 100, 2);
    const hasInfo = r.correct + r.wrong + r.blank > 0;
    const meta = hasInfo
      ? `Doğru ${r.correct.toLocaleString("tr-TR")} • Yanlış ${r.wrong.toLocaleString("tr-TR")} • Boş ${r.blank.toLocaleString("tr-TR")}` +
        (r.unknown > 0 ? ` • bilgi yok: ${r.unknown.toLocaleString("tr-TR")}` : "")
      : "Doğru/yanlış/boş bilgisi yok";
    return `
      <div class="subj-bar">
        <div class="subj-bar__top">
          <span>${esc(r.subject)}</span>
          <span>${r.solved.toLocaleString("tr-TR")} soru • %${r.pct}</span>
        </div>
        <div class="subj-bar__track">
          <span style="width:${Math.round(width)}%;background:linear-gradient(90deg, ${r.color[0]}, ${r.color[1]})"></span>
        </div>
        <div class="subj-bar__meta ${hasInfo ? "" : "is-muted"}">${meta}</div>
      </div>`;
  }).join("");

  const plannedHint = program.planned > program.solved
    ? `<div class="tq-source-hint">Programda toplam <strong>${program.planned.toLocaleString("tr-TR")}</strong> hedef soru var; blokları tikledikçe çözülene eklenir.</div>`
    : "";

  body.innerHTML = `
    <div class="tq-summary">
      <div class="tq-summary__total">
        <span class="tq-summary__label">Toplam çözülen</span>
        <strong class="tq-summary__value">${total.toLocaleString("tr-TR")}</strong>
        <span class="tq-summary__unit">soru</span>
      </div>
      <div class="tq-summary__chips">
        <span class="pill">📋 Programdan ${programTotal.toLocaleString("tr-TR")}</span>
        <span class="pill">✏️ Kayıtlardan ${recordsSolved.toLocaleString("tr-TR")}</span>
        <span class="pill pill--ok">Doğru ${correct.toLocaleString("tr-TR")}</span>
        <span class="pill pill--bad">Yanlış ${wrong.toLocaleString("tr-TR")}</span>
        <span class="pill">Boş ${blank.toLocaleString("tr-TR")}</span>
        <span class="pill">Net ${net.toLocaleString("tr-TR")}</span>
        <span class="pill">Başarı ${success === null ? "—" : "%" + success}</span>
        ${unknown > 0 ? `<span class="pill">Bilgi yok: ${unknown.toLocaleString("tr-TR")}</span>` : ""}
        <span class="pill">${withPct.length} ders</span>
      </div>
    </div>
    <div class="tq-stack" role="img" aria-label="Derslere göre soru dağılımı">${stacked}</div>
    <div class="legend tq-legend">${legend}</div>
    <div class="tq-bars">${bars}</div>
    ${plannedHint}`;
}

/* ------------------------- Grafikler ------------------------- */

function weeklyTrendSeries() {
  const hist = [...store.state.history].sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1));
  const items = hist.map((h) => ({ label: store.fmtShort(h.weekStart), value: h.solvedQuestions || 0 }));
  const cur = store.weekStats();
  items.push({ label: store.fmtShort(cur.weekStart), value: cur.solvedQuestions });
  return items.slice(-10);
}

function renderCharts() {
  const trend = $("#dashTrend");
  if (trend) {
    const series = weeklyTrendSeries();
    trend.innerHTML = series.length
      ? lineChart(series, { color: "#8B5CF6", height: 200 })
      : `<div class="chart-empty">Yeterli veri yok. Soru çözdükçe burada haftalık trend oluşur.</div>`;
  }

  const donutEl = $("#dashDonut");
  if (donutEl) {
    const ws = store.weekStats();
    donutEl.innerHTML = `<div class="donut-wrap">${donut(ws.pct, { size: 132, stroke: 13 })}<p class="donut-caption">Haftalık blok tamamlama</p></div>`;
  }

  const subj = $("#dashSubjects");
  if (subj) {
    const by = store.questionStatsBySubject();
    const rows = Object.entries(by)
      .map(([k, v]) => ({ subject: k, solved: v.solved, rate: v.solved ? Math.round((v.correct / v.solved) * 100) : 0 }))
      .sort((a, b) => b.solved - a.solved);
    const max = Math.max(1, ...rows.map((r) => r.solved));
    subj.innerHTML = rows.length
      ? rows.map((r) => `
        <div class="subj-bar">
          <div class="subj-bar__top"><span>${esc(r.subject)}</span><span>${r.solved} soru • %${r.rate}</span></div>
          <div class="subj-bar__track"><span style="width:${Math.round((r.solved / max) * 100)}%"></span></div>
        </div>`).join("")
      : `<div class="chart-empty">Ders dağılımı için henüz kayıt yok.</div>`;
  }

  const heat = $("#dashHeatmap");
  if (heat) heat.innerHTML = heatmap(store.state.daily, { weeks: 16 });
}

/* ------------------------- Görevler & XP akışı ------------------------- */

function renderQuests() {
  const el = $("#quests");
  if (el) el.innerHTML = questsHTML();
}

function renderXpFeed() {
  const el = $("#xpFeed");
  if (!el) return;
  const log = store.state.xpLog.slice(0, 8);
  el.innerHTML = log.length
    ? log.map((l) => `
      <div class="xp-item">
        <span class="xp-item__amt">+${l.amount} XP</span>
        <span class="xp-item__reason">${esc(l.reason)}</span>
        <span class="xp-item__date">${esc(store.fmtShort(l.date))}</span>
      </div>`).join("")
    : `<div class="chart-empty">Henüz XP kazanmadın. Çalışmaya başla! 🌱</div>`;
}

/* ------------------------- Geçmiş ------------------------- */

function renderHistory() {
  const list = $("#historyList");
  const empty = $("#historyEmpty");
  if (!list) return;
  const history = store.state.history;

  if (history.length === 0) {
    list.innerHTML = "";
    if (empty) empty.hidden = false;
    return;
  }
  if (empty) empty.hidden = true;

  list.innerHTML = history.map((h) => {
    const range = `${store.fmtTR(h.weekStart)} – ${store.fmtTR(store.addDays(h.weekStart, 6))}`;
    const pct = h.totalBlocks ? Math.round((h.completedBlocks / h.totalBlocks) * 100) : 0;
    return `
      <div class="record" data-week="${h.weekStart}">
        <div class="record__body">
          <div class="record__title">${range}</div>
          <div class="record__meta">
            <span>Blok: <strong>${h.completedBlocks}/${h.totalBlocks}</strong> (%${pct})</span>
            <span>Çözülen soru: <strong>${h.solvedQuestions}</strong></span>
            ${h.xp ? `<span>XP: <strong>${h.xp}</strong></span>` : ""}
          </div>
        </div>
        <div class="record__actions">
          <button class="icon-btn" data-action="edit" title="Düzenle">✎</button>
          <button class="icon-btn is-danger" data-action="del" title="Sil">🗑</button>
        </div>
      </div>`;
  }).join("");

  $$(".record", list).forEach((node) => {
    const week = node.dataset.week;
    node.querySelector('[data-action="edit"]')?.addEventListener("click", () => openHistoryModal(week));
    node.querySelector('[data-action="del"]')?.addEventListener("click", async () => {
      const ok = await confirmDialog("Hafta arşivini sil", "Bu arşivlenmiş hafta kaydı silinsin mi?", true);
      if (ok) { store.removeHistory(week); toast("Arşiv kaydı silindi."); }
    });
  });
}

function openHistoryModal(weekStart) {
  const h = store.state.history.find((x) => x.weekStart === weekStart);
  if (!h) return;
  const bodyHTML = `
    <p class="view__sub">${esc(store.fmtTR(weekStart))} haftasının arşiv verilerini düzenle.</p>
    <div class="field">
      <label for="hStart">Hafta Başlangıcı</label>
      <input id="hStart" type="date" value="${h.weekStart}" />
    </div>
    <div class="grid-2">
      <div class="field"><label for="hDone">Tamamlanan Blok</label><input id="hDone" type="number" min="0" value="${h.completedBlocks}" /></div>
      <div class="field"><label for="hTotal">Toplam Blok</label><input id="hTotal" type="number" min="0" value="${h.totalBlocks}" /></div>
    </div>
    <div class="grid-2">
      <div class="field"><label for="hSolved">Çözülen Soru</label><input id="hSolved" type="number" min="0" value="${h.solvedQuestions}" /></div>
      <div class="field"><label for="hXp">XP</label><input id="hXp" type="number" min="0" value="${h.xp || 0}" /></div>
    </div>`;
  openModal({
    title: "Hafta Arşivini Düzenle",
    bodyHTML,
    confirmText: "Güncelle",
    onConfirm() {
      const body = modalBody();
      const newStart = /** @type {HTMLInputElement} */ (body.querySelector("#hStart")).value || weekStart;
      if (newStart !== weekStart && store.state.history.some((x) => x.weekStart === newStart)) {
        toast("Bu başlangıç tarihine sahip bir arşiv zaten var.", "error");
        return false;
      }
      store.updateHistory(weekStart, {
        weekStart: newStart,
        completedBlocks: Number(/** @type {HTMLInputElement} */ (body.querySelector("#hDone")).value),
        totalBlocks: Number(/** @type {HTMLInputElement} */ (body.querySelector("#hTotal")).value),
        solvedQuestions: Number(/** @type {HTMLInputElement} */ (body.querySelector("#hSolved")).value),
        xp: Number(/** @type {HTMLInputElement} */ (body.querySelector("#hXp")).value)
      });
      toast("Arşiv güncellendi.", "success");
      return true;
    }
  });
}

function renderWeekLabel() {
  const el = $("#dashWeek");
  if (!el) return;
  const ws = store.weekStats();
  el.textContent = `Aktif hafta: ${store.fmtTR(ws.weekStart)} – ${store.fmtTR(store.addDays(ws.weekStart, 6))}`;
}

function exportHistoryCSV() {
  const history = store.state.history;
  if (history.length === 0) { toast("Arşivlenmiş hafta yok.", "error"); return; }
  const rows = [["Hafta Başlangıcı", "Hafta Bitişi", "Tamamlanan Blok", "Toplam Blok", "Oran %", "Çözülen Soru", "XP"]];
  for (const h of history) {
    const pct = h.totalBlocks ? Math.round((h.completedBlocks / h.totalBlocks) * 100) : 0;
    rows.push([h.weekStart, store.addDays(h.weekStart, 6), h.completedBlocks, h.totalBlocks, pct, h.solvedQuestions, h.xp || 0]);
  }
  const csv = rows.map((r) => r.join(";")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `yks-haftalik-arsiv-${store.toISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast("CSV indirildi.", "success");
}

function render() {
  renderRank();
  renderWeekLabel();
  renderGoal();
  renderLightBanner();
  renderCards();
  renderTotalQuestions();
  renderCharts();
  renderSubjectAnalysis();
  renderQuests();
  renderXpFeed();
  renderReviews();
  renderHistory();
}

export function initDashboard() {
  render();
  $("#btnExportHistory")?.addEventListener("click", exportHistoryCSV);
  $("#btnSaveReview")?.addEventListener("click", () => {
    const note = /** @type {HTMLTextAreaElement} */ ($("#reviewNote")).value;
    if (!note.trim()) { toast("Not boş. Birkaç cümle yaz.", "error"); return; }
    store.saveReview(store.weekStart, note);
    toast("Haftalık değerlendirme kaydedildi.", "success");
  });
  $("#btnClearHistory")?.addEventListener("click", async () => {
    if (store.state.history.length === 0) { toast("Arşiv zaten boş.", "info"); return; }
    const ok = await confirmDialog(
      "Arşivi Temizle",
      `Tüm geçmiş hafta kayıtları (${store.state.history.length} hafta) silinecek. Emin misin?`,
      true
    );
    if (ok) { store.clearHistory(); toast("Arşiv temizlendi."); }
  });
}

export function refreshDashboard() { render(); }

/** Üst bardaki kompakt rütbe göstergesi. */
export function renderRankChip() {
  const chip = $("#rankChip");
  if (!chip) return;
  const info = store.levelInfo(store.state.xp);
  chip.innerHTML = `
    <span class="chip__icon">${info.rank.icon}</span>
    <span class="chip__text">
      <span class="chip__name">${esc(info.rank.name)} • Sv.${info.level}</span>
      <span class="chip__bar"><i style="width:${info.pct}%"></i></span>
    </span>
    <span class="chip__xp">${store.state.xp} XP</span>`;
}
