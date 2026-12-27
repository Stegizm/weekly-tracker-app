// Çalıştır: node --test tests/planner.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { CURRICULUM_SEED } from "../js/curriculumData.js";
import { DAY_KEYS, fixedIntervals, fitIntoDay, generatePlan, normalizeProfile, reorderBlocks, toMin } from "../js/planner.js";

let n = 0;
const uid = () => `id${++n}`;
const curriculum = Object.entries(CURRICULUM_SEED).flatMap(([grade, subs]) => Object.entries(subs)
  .flatMap(([subject, ts]) => ts.map((topic) => ({ grade, subject, topic, status: "Hiç Başlanmadı", reviewDate: "" }))));
const empty = () => Object.fromEntries(DAY_KEYS.map((d) => [d, []]));
const FIXED = [
  { kind: "okul", label: "Okul", days: DAY_KEYS.slice(0, 5), start: "08:30", end: "15:30" },
  { kind: "uyku", label: "Uyku", days: DAY_KEYS, start: "23:30", end: "07:00" },
  { kind: "yemek", label: "Yemek", days: DAY_KEYS, start: "19:00", end: "19:45" }
];
const PROFILE = {
  examYear: 2027, field: "SAY",
  time: { weekdayMinutes: 240, weekendMinutes: 420, peakStart: "17:00", peakEnd: "20:00" },
  fixed: FIXED, subjects: [{ subject: "Fizik", priority: 1, pct: null }],
  exams: { perWeek: 1, day: "sunday" }, dailyQuestions: 100
};
const SUBJECTS = ["Matematik", "Fizik", "Kimya", "Biyoloji", "Paragraf/Edebiyat", "Tarih/Sosyal"];
const run = (over = {}) => generatePlan({
  profile: PROFILE, schedule: empty(), topics: [], curriculum, userSubjects: SUBJECTS,
  system: "eski", weekStart: "2026-12-21", uid, ...over
});
const all = (p) => DAY_KEYS.flatMap((d) => p.schedule[d]);

/** Her çıktı için geçerli olması gereken kurallar. */
function invariants(plan, profile) {
  for (const [i, d] of DAY_KEYS.entries()) {
    const ivs = plan.schedule[d].filter((b) => b.startTime).map((b) => [toMin(b.startTime), toMin(b.endTime)]);
    for (const [s, e] of ivs) {
      assert.ok(e > s);
      for (const [fs, fe] of fixedIntervals(profile.fixed, d)) assert.ok(e <= fs || s >= fe, `${d} sabit blok çakışması`);
    }
    for (let k = 1; k < ivs.length; k++) assert.ok(ivs[k][0] >= ivs[k - 1][1], `${d} bloklar çakışıyor`);
    const limit = i < 5 ? profile.time.weekdayMinutes : profile.time.weekendMinutes;
    const auto = plan.schedule[d].filter((b) => b.source === "auto").reduce((a, b) => a + b.minutes, 0);
    if (limit !== null) assert.ok(auto <= limit, `${d} süre aşıldı: ${auto}/${limit}`);
  }
}

test("çakışma yok, süre aşılmaz; konu/soru/tekrar/deneme/analiz bulunur", () => {
  const plan = run();
  invariants(plan, PROFILE);
  assert.deepEqual([...new Set(all(plan).map((b) => b.kind))].sort(), ["analiz", "deneme", "konu", "soru", "tekrar"]);
  assert.equal(plan.schedule.sunday.filter((b) => b.kind === "deneme").length, 1);
  assert.deepEqual(plan.assumptions, []);
});

test("rastgele profillerde kurallar korunur", () => {
  let seed = 7;
  const rnd = (k) => (seed = (seed * 48271) % 2147483647) % k;
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  for (let k = 0; k < 400; k++) {
    const fixed = Array.from({ length: rnd(6) }, () => ({
      kind: ["okul", "uyku", "spor", "ozel"][rnd(4)], label: "x",
      days: DAY_KEYS.filter(() => rnd(2)), start: hm(rnd(1440)), end: hm(rnd(1440))
    }));
    const profile = normalizeProfile({
      field: ["", "SAY", "EA", "SOZ", "DIL"][rnd(5)], fixed,
      time: { weekdayMinutes: rnd(600), weekendMinutes: rnd(900), peakStart: hm(rnd(700)), peakEnd: hm(700 + rnd(700)) },
      exams: { perWeek: [0, 0.5, 1, 2, 3][rnd(5)] }, dailyQuestions: rnd(2) ? rnd(300) : null
    });
    invariants(run({ profile, variant: k % 4 }), profile);
  }
});

test("öncelikli ders daha çok süre alır; hiçbir ders günde 2'yi geçmez", () => {
  const minutes = (p) => all(p).filter((b) => b.subject === "Fizik").reduce((a, b) => a + b.minutes, 0);
  const plan = run();
  assert.ok(minutes(plan) > minutes(run({ profile: { ...PROFILE, subjects: [] } })));
  for (const d of DAY_KEYS) {
    assert.ok(plan.schedule[d].filter((b) => b.subject === "Matematik" && b.kind !== "deneme").length <= 2);
  }
});

test("ihtiyaç yok: ders programa girmez; boş öncelik bunu tetiklemez", () => {
  const skip = (names) => ({ ...PROFILE, subjects: names.map((subject) => ({ subject, priority: 0, pct: null })) });
  const plan = run({ profile: skip(["Kimya"]), topics: [{ subject: "Kimya", title: "Gazlar", priority: "Yüksek", status: "Eksik" }] });
  assert.ok(!all(plan).some((b) => b.subject === "Kimya"));
  assert.ok(!plan.warnings.some((w) => /Kimya|Gazlar/.test(w)));
  const none = run({ profile: skip(["Türkçe", "Matematik", "Fizik", "Kimya", "Biyoloji", "Tarih", "Coğrafya", "Felsefe", "Din Kültürü"]) });
  assert.ok(!all(none).some((b) => b.kind === "konu"));
  assert.ok(none.warnings.some((w) => w.includes("İhtiyaç yok")));
  for (const v of [null, "", undefined]) {
    assert.equal(normalizeProfile({ subjects: [{ subject: "Fizik", priority: v, pct: 50 }] }).subjects[0].priority, null);
  }
});

test("eksik konular önce planlanır, tamamlananlar planlanmaz", () => {
  const plan = run({ topics: [
    { subject: "Matematik", title: "Türev", priority: "Yüksek", status: "Eksik" },
    { subject: "Fizik", title: "Tork", priority: "Orta", status: "Tamamlandı" }
  ] });
  const titles = all(plan).map((b) => b.topic);
  assert.ok(titles.includes("Türev"));
  assert.ok(!titles.includes("Tork"));
  // Müfredatta başka derste geçen başlık da kullanıcının seçtiği derste planlanır
  const odd = run({ topics: [{ subject: "Paragraf/Edebiyat", title: "Türev", priority: "Yüksek", status: "Eksik" }] });
  assert.ok(all(odd).some((b) => b.topic === "Türev" && b.subject === "Paragraf/Edebiyat"));
});

test("günlük soru hedefi deneme olmayan günlerde tam tutar", () => {
  const plan = run();
  for (const d of DAY_KEYS.slice(0, 6)) {
    if (plan.schedule[d].some((b) => b.kind === "deneme")) continue;
    assert.equal(plan.schedule[d].reduce((a, b) => a + b.questionTarget, 0), 100);
  }
});

test("yeniden üretim elle eklenen ve tamamlanan blokları korur", () => {
  const first = run();
  first.schedule.monday[0].done = true;
  const keepId = first.schedule.monday[0].id;
  const own = { id: "own", subject: "Kimya", topic: "", task: "etüt", minutes: 60, startTime: "21:00", endTime: "22:00", questionTarget: 0, done: false, source: "manual" };
  first.schedule.tuesday = [own];
  const next = run({ schedule: first.schedule, variant: 1 });
  invariants(next, PROFILE);
  assert.ok(next.schedule.monday.some((b) => b.id === keepId));
  assert.ok(next.schedule.tuesday.some((b) => b.id === "own"));
  const wiped = run({ schedule: first.schedule, mode: "replace" });
  assert.ok(wiped.schedule.monday.some((b) => b.id === keepId));
  assert.ok(!wiped.schedule.tuesday.some((b) => b.id === "own"));
});

test("boş profil: her varsayılan bildirilir; 0 dk geçerli cevaptır", () => {
  const plan = run({ profile: null });
  assert.ok(all(plan).length > 0);
  assert.ok(plan.assumptions.length >= 6);
  const none = run({ profile: { ...PROFILE, time: { weekdayMinutes: 0, weekendMinutes: 0 } } });
  assert.equal(all(none).length, 0);
});

test("sığmayan deneme branş denemesine düşer ve uyarır", () => {
  const plan = run({ profile: { ...PROFILE, time: { ...PROFILE.time, weekdayMinutes: 90, weekendMinutes: 90 } } });
  assert.ok(all(plan).some((b) => b.task.includes("branş denemesi")));
  assert.ok(plan.warnings.some((w) => w.includes("sığmadı")));
});

test("sıralama saatleri sabit bloğa çarpmadan yeniden dizer; sığmazsa null", () => {
  const b = (id, startTime, endTime) => ({ id, startTime, endTime });
  const fixed = [{ kind: "ozel", days: ["monday"], start: "17:00", end: "18:00" }];
  const list = [b("a", "16:00", "17:00"), b("b", "18:00", "18:30")];
  assert.deepEqual(reorderBlocks(list, 0, 1, fixed, "monday"), [b("b", "16:00", "16:30"), b("a", "18:00", "19:00")]);
  const tight = [...list, b("c", "18:30", "23:50")];
  assert.equal(reorderBlocks(tight, 0, 1, fixed, "monday"), null);
  assert.deepEqual(fitIntoDay(b("x", "17:00", "18:00"), [], fixed, "monday").startTime, "16:00");
});
