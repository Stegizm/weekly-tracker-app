/* =========================================================
   planner.js — Haftalık program üretici (saf fonksiyonlar)
   =========================================================
   DOM'a, localStorage'a ve store.js'e dokunmaz; girdi alır, çıktı döndürür.
   Boş (null) bırakılan profil alanları burada varsayılana düşer ve her biri
   `assumptions` listesinde kullanıcıya açıkça bildirilir.
   ========================================================= */

export const DAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_LABELS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

export const FIELDS = { SAY: "Sayısal", EA: "Eşit Ağırlık", SOZ: "Sözel", DIL: "Dil" };
export const FIXED_KINDS = { okul: "🏫", uyku: "😴", yemek: "🍽️", spor: "🏃", ozel: "📌" };
export const BLOCK_KINDS = {
  konu: "📖 Konu", soru: "✏️ Soru çözümü", tekrar: "🔁 Tekrar", deneme: "📝 Deneme", analiz: "🔍 Deneme analizi"
};
export const EXAM_FREQUENCIES = [0, 0.5, 1, 2, 3];

/** Yalnızca kullanıcı alanı boş bıraktığında kullanılır. */
export const PLANNER_DEFAULTS = {
  weekdayMinutes: 180, weekendMinutes: 300, sleepStart: "23:30", sleepEnd: "07:00", examsPerWeek: 1
};

const SESSION = 50;      // en uzun kesintisiz çalışma (dk)
const BREAK = 10;        // bloklar arası mola (dk)
const MIN_SLOT = 25;     // bundan kısa boşluk kullanılmaz
const DAY_END = 23 * 60 + 55;

/** Sınavdaki soru sayıları (ÖSYM'nin mevcut TYT / AYT / YDT yapısı). */
const TYT_QUESTIONS = {
  "Türkçe": 40, "Matematik": 40, "Fizik": 7, "Kimya": 7, "Biyoloji": 6,
  "Tarih": 5, "Coğrafya": 5, "Felsefe": 5, "Din Kültürü": 5
};
const AYT_QUESTIONS = {
  SAY: { "Matematik": 40, "Fizik": 14, "Kimya": 13, "Biyoloji": 13 },
  EA: { "Matematik": 40, "Edebiyat": 24, "Tarih": 10, "Coğrafya": 6 },
  SOZ: { "Edebiyat": 24, "Tarih": 21, "Coğrafya": 17, "Felsefe": 12, "Din Kültürü": 6 },
  DIL: { "Yabancı Dil": 80 }
};
const SMALL_GROUPS = {
  "Fizik": "fen", "Kimya": "fen", "Biyoloji": "fen",
  "Tarih": "sosyal", "Coğrafya": "sosyal", "Felsefe": "sosyal", "Din Kültürü": "sosyal"
};
/** Tam denemeler: süre (dk) ve soru sayısı. */
const FULL_EXAMS = {
  TYT: { minutes: 165, questions: 120 }, AYT: { minutes: 180, questions: 80 }, YDT: { minutes: 120, questions: 80 }
};

/** Zihinsel yük (sezgisel): yükü ağır ders günün en verimli saatine öncelikli gider. */
const LOAD = {
  "Matematik": 1, "Fizik": 1, "Kimya": 0.8, "Biyoloji": 0.6, "Edebiyat": 0.6, "Yabancı Dil": 0.6, "Türkçe": 0.5
};
const PRIORITY_FACTOR = { 1: 1.6, 2: 1.3, 3: 1.1 };
const TOPIC_POINTS = { "Yüksek": 3, "Orta": 2, "Düşük": 1 };

/* ------------------------- Zaman yardımcıları ------------------------- */

const isTime = (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export function toMin(hhmm) {
  if (!isTime(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
export function fromMin(min) {
  const m = Math.max(0, Math.min(1439, Math.round(min)));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Aralık listesinden dolu aralıkları çıkarır. */
function subtract(free, busy) {
  let out = free;
  for (const [s, e] of busy) {
    const next = [];
    for (const [a, b] of out) {
      if (e <= a || s >= b) { next.push([a, b]); continue; }
      if (s > a) next.push([a, s]);
      if (e < b) next.push([e, b]);
    }
    out = next;
  }
  return out;
}

/** Sabit blokların bir güne düşen aralıkları (gece yarısını aşanlar ertesi güne taşar). */
export function fixedIntervals(fixed, dayKey) {
  const d = DAY_KEYS.indexOf(dayKey);
  const prev = DAY_KEYS[(d + 6) % 7];
  const out = [];
  for (const f of fixed || []) {
    const s = toMin(f.start), e = toMin(f.end);
    if (s === null || e === null || s === e) continue;
    if (e > s) { if (f.days.includes(dayKey)) out.push([s, e]); continue; }
    if (f.days.includes(dayKey)) out.push([s, 1440]);
    if (f.days.includes(prev) && e > 0) out.push([0, e]);
  }
  return out;
}

function blockInterval(b) {
  const s = toMin(b.startTime), e = toMin(b.endTime);
  return s !== null && e !== null && e > s ? [s, e] : null;
}
const blockLength = (b) => {
  const iv = blockInterval(b);
  return Number(b.minutes) || (iv ? iv[1] - iv[0] : 0);
};

/** Boş aralıklarda `len` dakikaya `prefer`e en yakın başlangıcı bulur. */
function findGap(free, len, prefer) {
  let best = null, dist = Infinity;
  for (const [a, b] of free) {
    if (b - a < len) continue;
    const s = Math.min(Math.max(prefer, a), b - len);
    if (Math.abs(s - prefer) < dist) { best = s; dist = Math.abs(s - prefer); }
  }
  return best;
}

export function sortByTime(blocks) {
  return blocks
    .map((b, i) => ({ b, i, s: toMin(b.startTime) ?? 9999 }))
    .sort((x, y) => x.s - y.s || x.i - y.i)
    .map((x) => x.b);
}

/* ------------------------- Ders eşleştirme ------------------------- */

const norm = (s) => String(s || "").trim().toLocaleLowerCase("tr");
/** Uygulamadaki ders adları → planlayıcı dersleri. */
const SUBJECT_MAP = {
  "paragraf/edebiyat": ["Türkçe", "Edebiyat"],
  "türk dili ve edebiyatı": ["Türkçe", "Edebiyat"],
  "tarih/sosyal": ["Tarih", "Coğrafya", "Felsefe", "Din Kültürü"],
  "sosyal bilimler": ["Tarih", "Coğrafya", "Felsefe", "Din Kültürü"],
  "fen bilimleri": ["Fizik", "Kimya", "Biyoloji"],
  "temel matematik": ["Matematik"], "geometri": ["Matematik"],
  "tarih-1": ["Tarih"], "tarih-2": ["Tarih"], "coğrafya-1": ["Coğrafya"], "coğrafya-2": ["Coğrafya"],
  "din": ["Din Kültürü"], "din kültürü ve ahlak bilgisi": ["Din Kültürü"], "ingilizce": ["Yabancı Dil"]
};
const ALL_SUBJECTS = [...Object.keys(TYT_QUESTIONS), "Edebiyat", "Yabancı Dil"];

function plannerSubjects(name) {
  const n = norm(name);
  const exact = ALL_SUBJECTS.find((s) => norm(s) === n);
  return exact ? [exact] : (SUBJECT_MAP[n] || []);
}

/** Planlayıcı dersini kullanıcının ders listesindeki ada çevirir (istatistikler bölünmesin). */
export function subjectLabel(subject, userSubjects) {
  const list = userSubjects || [];
  return list.find((s) => norm(s) === norm(subject))
    || list.find((s) => ["paragraf/edebiyat", "tarih/sosyal"].includes(norm(s)) && plannerSubjects(s).includes(subject))
    || subject;
}

/** Alanın sınav kalemleri; ağırlık = yerleştirme puanındaki pay (TYT %40, AYT/YDT %60). */
function examItems(field) {
  const second = AYT_QUESTIONS[field];
  const items = Object.entries(TYT_QUESTIONS).map(([subject, q]) => ({
    exam: "TYT", subject, weight: (second ? 0.4 : 1) * q / 120,
    // Alan dışı küçük TYT dersleri tek başına oturum kazanamaz; grup olarak pay alıp dönüşümlü gelir
    group: second?.[subject] ? "" : SMALL_GROUPS[subject] || ""
  }));
  for (const [subject, q] of Object.entries(second || {})) {
    items.push({ exam: field === "DIL" ? "YDT" : "AYT", subject, weight: 0.6 * q / 80 });
  }
  return items;
}

/** Alana göre sorulacak dersler. */
export function subjectsForField(field) {
  return [...new Set(examItems(field).map((i) => i.subject))];
}

/* ------------------------- Profil şeması ------------------------- */

/** null = "kullanıcı belirtmedi"; 0 geçerli bir cevaptır. */
function numOrNull(v, min, max) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : null;
}

export function emptyProfile() {
  return {
    examYear: null, field: "",
    target: { rank: null, score: null, departments: "" },
    time: { weekdayMinutes: null, weekendMinutes: null, peakStart: "", peakEnd: "" },
    fixed: [],
    subjects: [],
    exams: { perWeek: null, day: "" },
    dailyQuestions: null
  };
}

export function normalizeProfile(raw) {
  const p = emptyProfile();
  if (!raw || typeof raw !== "object") return p;
  const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
  p.examYear = numOrNull(raw.examYear, 2024, 2100);
  p.field = Object.hasOwn(FIELDS, raw.field) ? raw.field : "";
  p.target = {
    rank: numOrNull(raw.target?.rank, 1, 5000000),
    score: numOrNull(raw.target?.score, 1, 600),
    departments: String(raw.target?.departments || "").trim().slice(0, 200)
  };
  const ps = toMin(raw.time?.peakStart), pe = toMin(raw.time?.peakEnd);
  const peakOk = ps !== null && pe !== null && pe > ps;
  p.time = {
    weekdayMinutes: numOrNull(raw.time?.weekdayMinutes, 0, 960),
    weekendMinutes: numOrNull(raw.time?.weekendMinutes, 0, 960),
    peakStart: peakOk ? raw.time.peakStart : "",
    peakEnd: peakOk ? raw.time.peakEnd : ""
  };
  p.fixed = list(raw.fixed).slice(0, 30).map((f) => ({
    kind: Object.hasOwn(FIXED_KINDS, f.kind) ? f.kind : "ozel",
    label: String(f.label || "").trim().slice(0, 40) || "Sabit blok",
    days: DAY_KEYS.filter((d) => Array.isArray(f.days) && f.days.includes(d)),
    start: f.start, end: f.end
  })).filter((f) => f.days.length && isTime(f.start) && isTime(f.end) && f.start !== f.end);
  p.subjects = list(raw.subjects).filter((s) => ALL_SUBJECTS.includes(s.subject)).map((s) => ({
    subject: s.subject,
    priority: numOrNull(s.priority, 0, 3), // 0 = "ihtiyaç yok": ders programa girmez
    pct: numOrNull(s.pct, 0, 100)
  })).filter((s) => s.priority !== null || s.pct !== null);
  const rawFreq = raw.exams?.perWeek;
  p.exams = {
    perWeek: rawFreq !== null && rawFreq !== "" && EXAM_FREQUENCIES.includes(Number(rawFreq)) ? Number(rawFreq) : null,
    day: DAY_KEYS.includes(raw.exams?.day) ? raw.exams.day : ""
  };
  p.dailyQuestions = numOrNull(raw.dailyQuestions, 0, 1000);
  return p;
}

/* ------------------------- Üretim adımları ------------------------- */

/** Günlük süreyi eşit oturumlara böler; önce verimli saatleri doldurur. */
function buildSlots(free, budget, peak) {
  if (budget < MIN_SLOT) return [];
  const session = budget <= SESSION ? budget : Math.floor(budget / Math.ceil(budget / SESSION) / 5) * 5;
  const pieces = [];
  for (const [a, b] of free) {
    if (peak && a < peak[0] && peak[0] < b) pieces.push([a, peak[0] - BREAK], [peak[0], b]);
    else pieces.push([a, b]);
  }
  const slots = [];
  for (const [a, b] of pieces) {
    for (let t = a; b - t >= MIN_SLOT; t += session + BREAK) {
      const end = Math.min(t + session, b);
      const inPeak = Boolean(peak && t >= peak[0] && end <= peak[1]);
      // Verimli saat yoksa 09.00'dan itibaren sırayla doldur
      const cost = peak
        ? (inPeak ? 0 : t < peak[0] ? peak[0] - t : Math.max(1, end - peak[1]))
        : (t >= 540 ? t - 540 : 2000 - t);
      slots.push({ start: t, end, inPeak, cost });
    }
  }
  slots.sort((x, y) => x.cost - y.cost || x.start - y.start);
  const picked = [];
  let left = budget;
  for (const s of slots) {
    if (left < MIN_SLOT) break;
    const len = Math.min(s.end - s.start, left);
    picked.push({ ...s, end: s.start + len });
    left -= len;
  }
  return picked.sort((x, y) => x.start - y.start);
}

/** Ders ağırlıkları: sınav payı × ihtiyaç; tek kalem haftayı ele geçiremez. */
function weightedItems(ctx) {
  const { profile, topics, curriculum, grades } = ctx;
  const items = examItems(profile.field).filter((it) => !ctx.skipped.has(it.subject)).map((it) => {
    const own = profile.subjects.find((s) => s.subject === it.subject);
    let pct = own ? own.pct : null;
    if (pct === null) {
      const rows = curriculum.filter((c) => c.grade === grades[it.exam] && plannerSubjects(c.subject).includes(it.subject));
      const done = rows.filter((c) => c.status === "Tamam").length;
      if (done) pct = (done / rows.length) * 100;
    }
    const points = topics.filter((t) => t.subjects.includes(it.subject)).reduce((a, t) => a + t.points, 0);
    let need = own?.priority ? PRIORITY_FACTOR[own.priority] : 1;
    if (pct !== null) need *= 1.5 - pct / 100;
    need = Math.max(0.4, Math.min(2.2, need + Math.min(0.4, points * 0.05)));
    return { ...it, key: `${it.exam}|${it.subject}`, need, base: it.weight, weight: it.weight * need };
  });
  const total = items.reduce((a, i) => a + i.weight, 0);
  for (const i of items) i.weight = Math.min(i.weight / total, Math.max(0.45, i.base));
  return items;
}

/** Oturum sayısını ağırlıklara göre paylaştırır (Sainte-Laguë); grup içi pay `turn` ile döner. */
function allocate(items, count, already, turn) {
  const groups = {};
  for (const i of items) {
    const g = groups[i.group || i.key] || (groups[i.group || i.key] = { weight: 0, seats: 0, members: [] });
    g.weight += i.weight;
    g.seats += already[i.key] || 0;
    g.members.push(i);
  }
  const list = Object.values(groups);
  for (const g of list) {
    const k = turn % g.members.length;
    g.members = [...g.members.slice(k), ...g.members.slice(0, k)].sort((a, b) => b.need - a.need);
  }
  const remain = Object.fromEntries(items.map((i) => [i.key, 0]));
  if (!list.length) return remain;
  for (let n = 0; n < count; n++) {
    const best = list.reduce((a, b) => (b.weight / (2 * b.seats + 1) > a.weight / (2 * a.seats + 1) ? b : a));
    remain[best.members[best.seats % best.members.length].key]++;
    best.seats++;
  }
  return remain;
}

/** "Yeniden oluştur" her basışta aynı düzeni vermesin diye küçük, tekrarlanabilir sapma. */
function jitter(variant, ...parts) {
  if (!variant) return 0;
  let h = 2166136261;
  for (const c of `${variant}|${parts.join("|")}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000 * 1.5;
}

/** Bir günün "kötülüğü": ders yığılması + art arda aynı ders − verimli saate denk gelen ağır ders. */
function dayCost(day) {
  const counts = {};
  let cost = 0;
  day.slots.forEach((s, i) => {
    if (!s.item) return;
    const { subject, key } = s.item;
    counts[subject] = (counts[subject] || 0) + 1;
    if (day.slots[i - 1]?.item?.subject === subject) cost += 4;
    cost -= s.gain[key];
  });
  for (const c of Object.values(counts)) cost += c > 2 ? 3 + 20 * (c - 2) : c > 1 ? 3 : 0;
  return cost;
}

/** Oturumlara ders atar: sırayla dağıtır, sonra toplam maliyet düştükçe ikili takas yapar. */
function assignSubjects(days, items, remain, variant) {
  const slots = [];
  days.forEach((day, d) => day.slots.forEach((s, i) => {
    // Yorgunluk: verimli saat dışı ve günün geç oturumları daha düşük enerjili
    s.energy = (s.inPeak ? 1 : 0) + 0.8 * (1 - i / day.slots.length);
    if (s.kind) return;
    s.gain = Object.fromEntries(items.map((it) => [it.key,
      2 * s.energy * (LOAD[it.subject] ?? 0.4) * it.need + jitter(variant, d, i, it.key)]));
    slots.push({ s, d });
  }));
  const queue = items.flatMap((it) => Array(remain[it.key]).fill(it));
  // Aynı dersin kopyaları haftaya yayılsın diye günler arası sırayla yerleştir
  [...slots].sort((a, b) => a.s.start - b.s.start || a.d - b.d).forEach((x, i) => { x.s.item = queue[i]; });

  const costs = days.map(dayCost);
  for (let pass = 0, improved = true; improved && pass < 30; pass++) {
    improved = false;
    for (let a = 0; a < slots.length; a++) for (let b = a + 1; b < slots.length; b++) {
      const x = slots[a], y = slots[b];
      if (x.s.item === y.s.item) continue;
      const before = costs[x.d] + (x.d === y.d ? 0 : costs[y.d]);
      [x.s.item, y.s.item] = [y.s.item, x.s.item];
      const cx = dayCost(days[x.d]), cy = x.d === y.d ? 0 : dayCost(days[y.d]);
      if (cx + cy < before - 1e-6) { costs[x.d] = cx; if (x.d !== y.d) costs[y.d] = cy; improved = true; }
      else [x.s.item, y.s.item] = [y.s.item, x.s.item];
    }
  }
}

/** Bir kalem için sıradaki konu: eksikler → deneme yanlışları → müfredat matrisi. */
function topicPicker(ctx, usedTitles) {
  const { topics, wrongTopics, curriculum, grades } = ctx;
  const used = new Set(usedTitles.map(norm));
  const available = new Set(Object.keys(grades));
  /** Konunun geçtiği sınavlar; müfredatta yoksa boş (her sınava uyar). */
  const examsOf = (t) => [...available].filter((ex) => curriculum.some((c) => c.grade === grades[ex]
    && norm(c.topic) === norm(t.title) && plannerSubjects(c.subject).some((s) => t.subjects.includes(s))));
  const personal = [
    ...topics,
    ...wrongTopics.filter((t) => t.topic).slice(0, 5).map((t) => ({ title: t.topic, subjects: plannerSubjects(t.subject) }))
  ].map((t) => ({ ...t, exams: examsOf(t) }));
  const order = ["Tekrar Lazım", "Çalışılıyor", "Hiç Başlanmadı"];
  return (item) => {
    const p = personal.find((t) => !used.has(norm(t.title)) && t.subjects.includes(item.subject)
      && (!t.exams.length || t.exams.includes(item.exam)));
    let title = p ? p.title : "";
    if (!title) {
      const rows = curriculum.filter((c) => c.grade === grades[item.exam]
        && plannerSubjects(c.subject).includes(item.subject) && order.includes(c.status) && !used.has(norm(c.topic)));
      rows.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
      title = rows[0]?.topic || "";
    }
    if (title) used.add(norm(title));
    return title;
  };
}

/** Günlük soru hedefini bloklara böler (soru bloğu : konu bloğu = 3 : 1). */
function setQuestionTargets(blocks, daily, alreadyPlanned) {
  const list = blocks.filter((b) => b.kind === "konu" || b.kind === "soru");
  if (!list.length) return;
  if (daily === null) {
    // Hedef verilmediyse tempo: soru bloğunda ~2 dk/soru, konu bloğunda ~5 dk/soru
    for (const b of list) b.questionTarget = Math.max(5, Math.round(b.minutes / (b.kind === "soru" ? 2 : 5) / 5) * 5);
    return;
  }
  let left = Math.max(0, daily - alreadyPlanned);
  let share = list.reduce((a, b) => a + b.minutes * (b.kind === "soru" ? 3 : 1), 0);
  list.forEach((b, i) => {
    const w = b.minutes * (b.kind === "soru" ? 3 : 1);
    const q = i === list.length - 1 ? left : Math.min(left, Math.round(left * w / share / 5) * 5);
    b.questionTarget = q;
    left -= q;
    share -= w;
  });
}

/* ------------------------- Ana fonksiyon ------------------------- */

/**
 * @param {object} input
 * @param {object} input.profile        Onboarding profili
 * @param {object} input.schedule       Mevcut program
 * @param {any[]} input.topics          store.state.topics (eksik konular)
 * @param {any[]} input.curriculum      store.state.curriculum
 * @param {any[]} [input.wrongTopics]   store.examWrongTopics()
 * @param {string[]} input.userSubjects Kullanıcının ders listesi
 * @param {string} input.system         "eski" | "maarif"
 * @param {string} input.weekStart      Pazartesi (ISO)
 * @param {() => string} input.uid
 * @param {"keep"|"replace"} [input.mode] keep: elle eklenen/düzenlenen bloklar kalır; replace: yalnız tamamlananlar kalır
 * @param {number} [input.variant]
 * @returns {{schedule: Record<string, any[]>, assumptions: string[], warnings: string[]}}
 */
export function generatePlan(input) {
  const { schedule, curriculum, userSubjects, system, weekStart, uid, mode = "keep", variant = 0 } = input;
  const profile = normalizeProfile(input.profile);
  const assumptions = [], warnings = [];

  /* 1) Boş alanlar → varsayılan + bildirim */
  const time = { ...profile.time };
  if (!profile.field) assumptions.push("Alan seçilmedi: yalnızca TYT dersleri planlandı.");
  if (time.weekdayMinutes === null) {
    time.weekdayMinutes = PLANNER_DEFAULTS.weekdayMinutes;
    assumptions.push(`Hafta içi süre girilmedi: günde ${time.weekdayMinutes} dk varsayıldı.`);
  }
  if (time.weekendMinutes === null) {
    time.weekendMinutes = PLANNER_DEFAULTS.weekendMinutes;
    assumptions.push(`Hafta sonu süre girilmedi: günde ${time.weekendMinutes} dk varsayıldı.`);
  }
  const peak = time.peakStart ? [toMin(time.peakStart), toMin(time.peakEnd)] : null;
  if (!peak) assumptions.push("Verimli saat girilmedi: günün erken blokları en verimli kabul edildi.");
  const fixed = [...profile.fixed];
  if (!fixed.some((f) => f.kind === "uyku")) {
    fixed.push({ kind: "uyku", days: DAY_KEYS, start: PLANNER_DEFAULTS.sleepStart, end: PLANNER_DEFAULTS.sleepEnd });
    assumptions.push(`Uyku saati girilmedi: ${PLANNER_DEFAULTS.sleepStart}–${PLANNER_DEFAULTS.sleepEnd} boş bırakıldı.`);
  }
  if (!fixed.some((f) => f.kind === "okul")) {
    assumptions.push("Okul/dershane saati girilmedi: hafta içi gündüz saatleri boş kabul edildi.");
  }
  let perWeek = profile.exams.perWeek;
  if (perWeek === null) {
    perWeek = PLANNER_DEFAULTS.examsPerWeek;
    assumptions.push("Deneme sıklığı girilmedi: haftada 1 deneme varsayıldı.");
  }
  if (profile.dailyQuestions === null) assumptions.push("Günlük soru hedefi girilmedi: hedefler blok süresinden tahmin edildi.");
  if (system === "maarif") {
    assumptions.push("Maarif müfredatı: konu listesi Maarif'ten alındı, ders ağırlıkları mevcut TYT/AYT soru dağılımına göre.");
  }

  const grades = system === "maarif"
    ? { TYT: "Maarif 1. Aşama", AYT: "Maarif 2. Aşama" }
    : { TYT: "TYT", AYT: "AYT" };
  if (!AYT_QUESTIONS[profile.field] || profile.field === "DIL") delete grades.AYT;
  const inCurriculum = (subject, title) => curriculum.some((c) =>
    norm(c.topic) === norm(title) && plannerSubjects(c.subject).includes(subject));
  const skipped = new Set(profile.subjects.filter((s) => s.priority === 0).map((s) => s.subject));
  const topics = (input.topics || [])
    .filter((t) => t.title && t.status !== "Tamamlandı")
    .map((t) => {
      const all = plannerSubjects(t.subject);
      const exact = all.length > 1 ? all.filter((s) => inCurriculum(s, t.title)) : [];
      return { title: t.title, points: TOPIC_POINTS[t.priority] || 2, subjects: exact.length ? exact : all };
    })
    .filter((t) => !t.subjects.length || t.subjects.some((s) => !skipped.has(s)))
    .sort((a, b) => b.points - a.points);
  const ctx = { profile, skipped, topics, curriculum, grades, wrongTopics: input.wrongTopics || [] };

  /* 2) Korunacak bloklar ve günlük boş zaman */
  const days = DAY_KEYS.map((key, i) => {
    const kept = (schedule[key] || []).filter((b) => b.done || (mode === "keep" && b.source !== "auto"));
    const busy = fixedIntervals(fixed, key).map(([s, e]) => [s, e + BREAK]);
    for (const b of kept) {
      const iv = blockInterval(b);
      if (iv) busy.push([iv[0] - BREAK, iv[1] + BREAK]);
    }
    const wanted = i < 5 ? time.weekdayMinutes : time.weekendMinutes;
    return {
      key, i, kept, wanted,
      free: subtract([[0, DAY_END]], busy),
      budget: Math.max(0, wanted - kept.reduce((a, b) => a + blockLength(b), 0)),
      slots: [], blocks: [], examQuestions: 0
    };
  });
  const make = (day, start, end, data) => {
    const b = {
      id: uid(), subject: "", topic: "", task: "", minutes: end - start,
      startTime: fromMin(start), endTime: fromMin(end),
      questionTarget: 0, correct: null, wrong: null, blank: null, done: false, source: "auto", ...data
    };
    day.blocks.push(b);
    return b;
  };
  const reserve = (day, start, len, gap = BREAK) => {
    day.free = subtract(day.free, [[start - BREAK, start + len + gap]]);
    day.budget -= len;
  };

  /* 3) Denemeler ve analizleri (uzun ve bölünemez oldukları için önce) */
  const items = weightedItems(ctx);
  if (!items.length) warnings.push("Tüm dersler “İhtiyaç yok” seçildi; ders bloğu oluşturulmadı.");
  const keptExams = days.reduce((a, d) => a + d.kept.filter((b) => b.kind === "deneme").length, 0);
  const examCount = Math.max(0, Math.ceil(perWeek) - keptExams);
  const second = profile.field === "DIL" ? "YDT" : profile.field ? "AYT" : null;
  const [y, m, dd] = weekStart.split("-").map(Number);
  const weekIndex = Math.floor(Date.UTC(y, m - 1, dd) / (7 * 86400000));
  const pref = DAY_KEYS.indexOf(profile.exams.day);
  const examDays = [...new Set([...(pref >= 0 ? [pref] : []), 5, 6, 2, 4, 1, 3, 0])].map((i) => days[i]);
  const note = perWeek === 0.5 ? " (iki haftada bir; diğer hafta genel tekrar)" : "";
  let branchCount = 0;
  const placeAnalysis = (day, after, len, what) => {
    const tryDay = (d, from) => {
      const l = Math.min(len, d.budget);
      if (l < MIN_SLOT) return false;
      const s = findGap(subtract(d.free, [[0, from]]), l, Math.max(from, peak ? peak[0] : from));
      if (s === null) return false;
      make(d, s, s + l, { kind: "analiz", task: `${what} analizi: yanlış ve boşları incele, konularını not et` });
      reserve(d, s, l);
      return true;
    };
    if (!tryDay(day, after) && !tryDay(days[(day.i + 1) % 7], 0)) {
      warnings.push(`${DAY_LABELS[day.i]} ${what} analizine yer kalmadı.`);
    }
  };
  for (let n = 0; n < examCount; n++) {
    const type = second && (weekIndex + n) % 2 ? second : "TYT";
    const { minutes, questions } = FULL_EXAMS[type];
    const hasExam = (d) => [...d.kept, ...d.blocks].some((b) => b.kind === "deneme");
    let day = null, start = null;
    for (const d of examDays) {
      if (hasExam(d) || d.budget < minutes) continue;
      start = findGap(d.free, minutes, 10 * 60 + 15);
      if (start !== null) { day = d; break; }
    }
    if (day) {
      make(day, start, start + minutes, { kind: "deneme", task: `${type} genel denemesi${note}` });
      reserve(day, start, minutes, 2 * BREAK);
      day.examQuestions = questions;
      placeAnalysis(day, start + minutes + 2 * BREAK, 60, `${type} denemesi`);
      continue;
    }
    // Tam deneme sığmıyor → tek derslik branş denemesi
    const bday = items.length && examDays.find((d) => !hasExam(d) && d.budget >= 40 && findGap(d.free, 40, peak ? peak[0] : 600) !== null);
    if (!bday) { warnings.push(`${type} denemesine uygun boşluk bulunamadı.`); continue; }
    const top = [...items].sort((a, b) => b.weight - a.weight)[branchCount++ % items.length];
    const s = findGap(bday.free, 40, peak ? peak[0] : 600);
    make(bday, s, s + 40, {
      kind: "deneme", subject: subjectLabel(top.subject, userSubjects), task: `${top.exam} ${top.subject} branş denemesi${note}`
    });
    reserve(bday, s, 40);
    placeAnalysis(bday, s + 40 + BREAK, MIN_SLOT, "Branş denemesi");
    warnings.push(`${type} genel denemesi (${minutes} dk) hiçbir güne sığmadı; yerine branş denemesi kondu.`);
  }

  /* 4) Oturumlar; günün son oturumu tekrar */
  for (const d of days) {
    const budget = d.budget;
    d.slots = buildSlots(d.free, budget, peak);
    const placed = d.slots.reduce((a, s) => a + s.end - s.start, 0);
    if (budget - placed >= MIN_SLOT) {
      warnings.push(`${DAY_LABELS[d.i]}: ${d.wanted} dk hedefin ${budget - placed} dk'sı sabit bloklar yüzünden sığmadı.`);
    }
    const n = d.slots.length;
    const wantsReview = n >= 3 || (n === 2 && d.i % 2 === 1) || (n === 1 && d.i % 3 === 2);
    if (wantsReview && !d.kept.some((b) => b.kind === "tekrar")) d.slots[n - 1].kind = "tekrar";
  }

  /* 5) Ders paylaşımı (korunan bloklar paydan düşülür) */
  const already = {};
  for (const d of days) for (const b of d.kept) {
    if (["tekrar", "deneme", "analiz"].includes(b.kind)) continue;
    const names = plannerSubjects(b.subject);
    const it = items.filter((i) => names.includes(i.subject)).sort((a, c) => c.weight - a.weight)[0];
    if (it) already[it.key] = (already[it.key] || 0) + 1;
  }
  const studyCount = days.reduce((a, d) => a + d.slots.filter((s) => !s.kind).length, 0);
  assignSubjects(days, items, allocate(items, studyCount, already, weekIndex + variant), variant);

  /* 6) Konu → soru çözümü zinciri */
  const keptTopics = days.flatMap((d) => d.kept.map((b) => b.topic).filter(Boolean));
  const pick = topicPicker(ctx, keptTopics);
  const chain = {};
  const plannedTitles = new Set(keptTopics.map(norm));
  const noTopic = new Set();
  for (const d of days) {
    for (const s of d.slots) {
      if (!s.item) continue;
      const c = chain[s.item.key] || (chain[s.item.key] = { n: 0, topic: "" });
      const kind = c.n++ % 2 ? "soru" : "konu";
      if (kind === "konu") c.topic = pick(s.item);
      if (c.topic) plannedTitles.add(norm(c.topic)); else noTopic.add(s.item.subject);
      make(d, s.start, s.end, {
        kind, subject: subjectLabel(s.item.subject, userSubjects), topic: c.topic,
        task: `${s.item.exam} ${s.item.subject}: ${kind === "konu" ? "konu çalışması + kısa pekiştirme" : "soru çözümü"}`
      });
    }
  }

  /* 7) Tekrar blokları: vadesi gelen konular + dün/bugün çalışılanlar */
  const weekEnd = new Date(Date.UTC(y, m - 1, dd + 6)).toISOString().slice(0, 10);
  const due = curriculum.filter((c) => c.reviewDate && c.reviewDate <= weekEnd
    && Object.values(grades).includes(c.grade)
    && !plannerSubjects(c.subject).every((s) => skipped.has(s))).map((c) => c.topic);
  const studied = (d) => d.blocks.filter((b) => b.kind === "konu" && b.topic).map((b) => b.topic);
  for (const d of days) {
    for (const s of d.slots.filter((x) => x.kind === "tekrar")) {
      const list = [...new Set([...due.splice(0, 1), ...studied(d), ...(d.i ? studied(days[d.i - 1]) : [])])].slice(0, 4);
      make(d, s.start, s.end, {
        kind: "tekrar", task: list.length ? `Tekrar: ${list.join(" • ")}` : "Haftanın notlarını ve yanlışlarını tekrar et"
      });
    }
    const planned = d.kept.reduce((a, b) => a + (Number(b.questionTarget) || 0), 0) + d.examQuestions;
    setQuestionTargets(d.blocks, profile.dailyQuestions, planned);
    const mins = d.blocks.filter((b) => b.questionTarget).reduce((a, b) => a + b.minutes, 0);
    const qs = d.blocks.reduce((a, b) => a + b.questionTarget, 0);
    if (qs > mins) warnings.push(`${DAY_LABELS[d.i]}: ${qs} soru ${mins} dk çalışmaya göre fazla (soru başına 1 dk'dan az).`);
  }

  /* 8) Yer bulamayanları bildir */
  const missed = topics.filter((t) => !plannedTitles.has(norm(t.title))).map((t) => t.title);
  if (missed.length) {
    warnings.push(`Bu haftaya sığmayan eksik konular: ${missed.slice(0, 6).join(", ")}${missed.length > 6 ? ` (+${missed.length - 6})` : ""}.`);
  }
  const absent = [...new Set(items.map((i) => i.subject))]
    .filter((s) => !items.some((i) => i.subject === s && (chain[i.key] || already[i.key])));
  if (absent.length) warnings.push(`Bu hafta sıra gelmeyen dersler: ${absent.join(", ")}. Küçük dersler haftadan haftaya dönüşümlü gelir.`);
  if (noTopic.size) warnings.push(`Konu listesinde sırada konu bulunamayan dersler (konuyu kendin seç): ${[...noTopic].join(", ")}.`);

  return {
    schedule: Object.fromEntries(days.map((d) => [d.key, sortByTime([...d.kept, ...d.blocks])])),
    assumptions, warnings
  };
}

/* ------------------------- Sürükle-bırak yardımcıları ------------------------- */

/**
 * Bloğu gün içinde taşır. Etkilenen blokların hepsi saatliyse saatler yeni sıraya
 * göre, sabit bloklara çarpmadan yeniden dizilir.
 * @returns {any[]|null} yeni liste; sığmazsa null
 */
export function reorderBlocks(blocks, from, to, fixed, dayKey) {
  const list = [...blocks];
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved);
  const lo = Math.min(from, to), hi = Math.max(from, to);
  const range = blocks.slice(lo, hi + 1);
  if (!range.every(blockInterval)) return list;

  const times = range.map(blockInterval).sort((a, b) => a[0] - b[0]);
  const gaps = times.slice(1).map((t, i) => Math.max(0, t[0] - times[i][1]));
  const gap = Math.min(BREAK, ...gaps);
  const others = blocks.filter((_, i) => i < lo || i > hi).map(blockInterval).filter(Boolean);
  const free = subtract([[times[0][0], DAY_END]], [...fixedIntervals(fixed, dayKey), ...others]);
  let t = times[0][0];
  for (let i = lo; i <= hi; i++) {
    const [s, e] = blockInterval(list[i]);
    const slot = free.find(([a, b]) => Math.max(a, t) + (e - s) <= b);
    if (!slot) return null;
    const start = Math.max(slot[0], t);
    list[i] = { ...list[i], startTime: fromMin(start), endTime: fromMin(start + e - s) };
    t = start + (e - s) + gap;
  }
  return list;
}

/** Başka güne taşınan blok için o gündeki en yakın boş saati bulur; yoksa saatler boş döner. */
export function fitIntoDay(block, dayBlocks, fixed, dayKey) {
  const iv = blockInterval(block);
  if (!iv) return { startTime: block.startTime, endTime: block.endTime };
  const busy = [...fixedIntervals(fixed, dayKey), ...dayBlocks.map(blockInterval).filter(Boolean)];
  const start = findGap(subtract([[0, DAY_END]], busy), iv[1] - iv[0], iv[0]);
  return start === null
    ? { startTime: "", endTime: "" }
    : { startTime: fromMin(start), endTime: fromMin(start + iv[1] - iv[0]) };
}
