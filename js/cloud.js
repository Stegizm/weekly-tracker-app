/* =========================================================
   cloud.js — Hesap (Google, e-posta, telefon) + Firestore bulut senkronu
   =========================================================
   - Çevrimdışı öncelikli: localStorage ana kaynak, bulut yedek/senkron.
   - Yalnız ilerleme verisi senkronlanır; görünüm ayarları cihazda kalır.
   - Firebase SDK yalnızca config doluysa ve gerektiğinde (dinamik) yüklenir.
   ========================================================= */

import { store } from "./store.js";
import { $, esc, toast, openModal } from "./ui.js";
import { FIREBASE_CONFIG, firebaseConfigured } from "./firebase-config.js";

const FB_VERSION = "10.12.2";
const CDN = (m) => `https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-${m}.js`;

const META_KEY = "yks_tracker_sync_v1";
const SCHEMA = 3; // store.js SCHEMA_VERSION ile aynı

/* ------------------------- İç durum ------------------------- */

const state = {
  status: "idle",          // idle|unconfigured|signedout|loading|syncing|synced|offline|error|conflict
  user: null,              // { uid, email, phone, name, photo }
  lastRev: null,
  dirty: false,
  applyingRemote: false,
  error: "",
  lastSyncedAt: null
};

let fb = null;             // { app, auth, db, A, F } (modüller)
let pushTimer = 0;
const listeners = new Set();

export function onCloudChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() {
  const snap = snapshot();
  for (const fn of listeners) { try { fn(snap); } catch (e) { console.error(e); } }
}
export function snapshot() {
  return {
    status: state.status,
    user: state.user,
    lastRev: state.lastRev,
    dirty: state.dirty,
    error: state.error,
    lastSyncedAt: state.lastSyncedAt,
    configured: firebaseConfigured()
  };
}

export function statusLabel(s) {
  return {
    idle: "Hazır",
    unconfigured: "Kurulum gerekli",
    signedout: "Giriş yapılmadı",
    loading: "Yükleniyor…",
    syncing: "Senkronize ediliyor…",
    synced: "Senkron",
    offline: "Çevrimdışı",
    error: "Hata",
    conflict: "Çakışma"
  }[s] || "—";
}

/* ------------------------- Meta (cihaz) ------------------------- */

function readMeta() {
  try { return JSON.parse(localStorage.getItem(META_KEY) || "{}") || {}; } catch (e) { return {}; }
}
function writeMeta(obj) {
  try { localStorage.setItem(META_KEY, JSON.stringify(obj)); } catch (e) { /* yoksay */ }
}
let deviceId = "";
function ensureDeviceId() {
  const m = readMeta();
  if (!m.deviceId) {
    m.deviceId = (Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 18);
    writeMeta(m);
  }
  deviceId = m.deviceId;
}
function getSyncMeta(uid) {
  const m = readMeta();
  return (m.users && m.users[uid]) || { lastRev: null, lastSyncedAt: null };
}
function setSyncMeta(uid, patch) {
  const m = readMeta();
  m.users = m.users || {};
  m.users[uid] = { ...getSyncMeta(uid), ...patch };
  writeMeta(m);
}

/* ------------------------- Firebase (dinamik) ------------------------- */

async function loadFirebase() {
  if (fb) return fb;
  const [A, Auth, F] = await Promise.all([
    import(CDN("app")),
    import(CDN("auth")),
    import(CDN("firestore"))
  ]);
  const app = A.initializeApp(FIREBASE_CONFIG);
  const auth = Auth.getAuth(app);
  auth.languageCode = "tr"; // SMS ve e-posta dili
  try { await Auth.setPersistence(auth, Auth.browserLocalPersistence); } catch (e) { /* yoksay */ }

  let db;
  try {
    db = F.initializeFirestore(app, {
      localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() })
    });
  } catch (e) {
    db = F.getFirestore(app);
  }
  fb = { app, auth, db, A, Auth, F };
  return fb;
}

/* ------------------------- Başlat ------------------------- */

export async function initCloud() {
  ensureDeviceId();
  if (!firebaseConfigured()) {
    state.status = "unconfigured";
    emit();
    return;
  }
  state.status = "loading";
  emit();
  try {
    const f = await loadFirebase();
    f.Auth.onAuthStateChanged(f.auth, (user) => { handleUser(user).catch((e) => console.error(e)); });
    window.addEventListener("online", () => { if (state.user) { reconcile().catch(() => {}); } });
    window.addEventListener("offline", () => { if (state.user) { state.status = "offline"; emit(); } });
  } catch (e) {
    state.status = "error";
    state.error = String((e && e.message) || e);
    emit();
  }
}

async function handleUser(user) {
  if (!user) {
    state.user = null;
    state.lastRev = null;
    state.dirty = false;
    state.status = firebaseConfigured() ? "signedout" : "unconfigured";
    emit();
    return;
  }
  state.user = { uid: user.uid, email: user.email || "", phone: user.phoneNumber || "", name: user.displayName || "", photo: user.photoURL || "" };
  const meta = getSyncMeta(user.uid);
  state.lastRev = meta.lastRev ?? null;
  state.lastSyncedAt = meta.lastSyncedAt || null;
  await reconcile();
}

/* ------------------------- Giriş / çıkış ------------------------- */

const AUTH_ERRORS = {
  "auth/invalid-credential": "E-posta veya şifre hatalı.",
  "auth/wrong-password": "E-posta veya şifre hatalı.",
  "auth/user-not-found": "E-posta veya şifre hatalı.",
  "auth/invalid-email": "E-posta adresi geçersiz.",
  "auth/email-already-in-use": "Bu e-postayla zaten bir hesap var. Giriş yapmayı dene.",
  "auth/weak-password": "Şifre en az 6 karakter olmalı.",
  "auth/password-does-not-meet-requirements": "Şifre güvenlik koşullarını karşılamıyor.",
  "auth/user-disabled": "Bu hesap devre dışı bırakılmış.",
  "auth/too-many-requests": "Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.",
  "auth/quota-exceeded": "SMS sınırı doldu. Başka bir yöntemle giriş yap.",
  "auth/billing-not-enabled": "Telefonla giriş henüz etkin değil. Başka bir yöntemle giriş yap.",
  "auth/operation-not-allowed": "Bu giriş yöntemi henüz etkin değil.",
  "auth/unauthorized-domain": "Bu site adresine henüz giriş izni verilmemiş.",
  "auth/invalid-phone-number": "Telefon numarası geçersiz.",
  "auth/invalid-verification-code": "SMS kodu hatalı.",
  "auth/code-expired": "Kodun süresi doldu. Yeni kod iste.",
  "auth/captcha-check-failed": "Güvenlik doğrulaması başarısız. Tekrar dene.",
  "auth/account-exists-with-different-credential": "Bu e-posta başka bir giriş yöntemiyle kayıtlı.",
  "auth/network-request-failed": "Bağlantı kurulamadı. İnternetini kontrol et."
};
export function authErrorText(e) {
  return AUTH_ERRORS[e?.code] || `Giriş yapılamadı. (${e?.code || e?.message || e})`;
}

/** @returns {Promise<boolean>} false: kullanıcı pencereyi kapattı ya da sayfa yönlendiriliyor */
export async function signInGoogle() {
  const f = await loadFirebase();
  const provider = new f.Auth.GoogleAuthProvider();
  try {
    await f.Auth.signInWithPopup(f.auth, provider);
    return true;
  } catch (e) {
    const code = e?.code || "";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return false;
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      await f.Auth.signInWithRedirect(f.auth, provider);
      return false;
    }
    throw e;
  }
}

export async function signInEmail(email, password) {
  const f = await loadFirebase();
  await f.Auth.signInWithEmailAndPassword(f.auth, email, password);
}

export async function registerEmail(email, password) {
  const f = await loadFirebase();
  const { user } = await f.Auth.createUserWithEmailAndPassword(f.auth, email, password);
  // E-posta gitmese de hesap açılmıştır; kaydı başarısız gösterme
  try { await f.Auth.sendEmailVerification(user); } catch (e) { console.warn(e); }
}

export async function resetPassword(email) {
  const f = await loadFirebase();
  try {
    await f.Auth.sendPasswordResetEmail(f.auth, email);
  } catch (e) {
    if (e?.code !== "auth/user-not-found") throw e; // hesabın var olup olmadığını belli etme
  }
}

let phoneConfirmation = null;

/** @param {string} phone E.164 (+90…) @param {HTMLElement} container reCAPTCHA'nın çizileceği yer */
export async function sendPhoneCode(phone, container) {
  const f = await loadFirebase();
  const slot = container.appendChild(document.createElement("div"));
  const verifier = new f.Auth.RecaptchaVerifier(f.auth, slot, { size: "invisible" });
  try {
    phoneConfirmation = await f.Auth.signInWithPhoneNumber(f.auth, phone, verifier);
  } finally {
    verifier.clear();
    slot.remove();
  }
}

export async function confirmPhoneCode(code) {
  if (!phoneConfirmation) throw Object.assign(new Error("code"), { code: "auth/code-expired" });
  await phoneConfirmation.confirm(code);
  phoneConfirmation = null;
}

export async function signOutUser() {
  try {
    const f = await loadFirebase();
    await f.Auth.signOut(f.auth);
    state.user = null; state.lastRev = null; state.dirty = false;
    state.status = firebaseConfigured() ? "signedout" : "unconfigured";
    emit();
    toast("Çıkış yapıldı. Verilerin bu cihazda kalmaya devam ediyor.", "success");
  } catch (e) { toast("Çıkış yapılamadı.", "error"); }
}

export async function deleteCloudData() {
  if (!state.user) return;
  try {
    const f = await loadFirebase();
    await f.F.deleteDoc(f.F.doc(f.db, "users", state.user.uid));
    setSyncMeta(state.user.uid, { lastRev: 0, lastSyncedAt: null });
    state.lastRev = 0; state.lastSyncedAt = null; state.dirty = false;
    state.status = "signedout"; emit();
    toast("Bulut verisi silindi. Yerel veriler cihazında duruyor.", "success");
  } catch (e) { toast("Bulut verisi silinemedi.", "error"); }
}

/* ------------------------- Senkron ------------------------- */

function docRef(f) { return f.F.doc(f.db, "users", state.user.uid); }

async function reconcile() {
  if (!state.user || !fb) return;
  state.status = navigator.onLine === false ? "offline" : "syncing";
  emit();
  try {
    const f = fb;
    const ref = docRef(f);
    const snap = await f.F.getDoc(ref);

    if (!snap.exists()) {
      if (store.hasLocalData()) await push(true);
      else {
        state.lastRev = 0; state.lastSyncedAt = Date.now();
        setSyncMeta(state.user.uid, { lastRev: 0, lastSyncedAt: state.lastSyncedAt });
        state.status = "synced"; emit();
      }
      return;
    }

    const data = snap.data() || {};
    const rev = Number(data.revision) || 0;

    if (state.lastRev === null) {
      // Bu cihazda henüz senkron yok: yerel vs bulut
      if (store.hasLocalData()) {
        const keepLocal = await askConflict(data);
        if (keepLocal) await push(true); else await pull(data);
      } else {
        await pull(data);
      }
      return;
    }

    if (rev > state.lastRev) {
      if (state.dirty) {
        const keepLocal = await askConflict(data);
        if (keepLocal) await push(true); else await pull(data);
      } else {
        await pull(data);
      }
      return;
    }

    if (state.dirty) { await push(false); return; }
    state.status = "synced"; emit();
  } catch (e) {
    state.status = navigator.onLine === false ? "offline" : "error";
    state.error = String((e && e.message) || e);
    emit();
  }
}

async function push(force) {
  if (!state.user || !fb) return;
  const f = fb;
  const ref = docRef(f);
  const payload = store.getSyncSnapshot();
  const base = state.lastRev ?? 0;
  state.status = "syncing"; emit();
  try {
    let newRev;
    if (navigator.onLine === false) {
      // Çevrimdışı: kuyruğa al (Firestore offline persistence)
      newRev = base + 1;
      await f.F.setDoc(ref, {
        state: payload, revision: newRev, updatedBy: deviceId,
        schemaVersion: SCHEMA, updatedAt: f.F.serverTimestamp()
      });
    } else {
      await f.F.runTransaction(f.db, async (tx) => {
        const snap = await tx.get(ref);
        const srev = snap.exists() ? (Number(snap.data().revision) || 0) : 0;
        if (!force && snap.exists() && srev !== base) {
          const err = new Error("CONFLICT"); err.code = "conflict"; err.server = snap.data(); throw err;
        }
        newRev = (snap.exists() ? srev : 0) + 1;
        tx.set(ref, {
          state: payload, revision: newRev, updatedBy: deviceId,
          schemaVersion: SCHEMA, updatedAt: f.F.serverTimestamp()
        });
      });
    }
    state.lastRev = newRev;
    state.dirty = false;
    state.lastSyncedAt = Date.now();
    setSyncMeta(state.user.uid, { lastRev: newRev, lastSyncedAt: state.lastSyncedAt });
    state.status = "synced"; emit();
  } catch (e) {
    if (e && e.code === "conflict") {
      const keepLocal = await askConflict(e.server);
      if (keepLocal) return push(true);
      return pull(e.server);
    }
    state.status = navigator.onLine === false ? "offline" : "error";
    state.error = String((e && e.message) || e);
    emit();
  }
}

async function pull(data) {
  if (!state.user) return;
  if (data && data.state) {
    state.applyingRemote = true;
    try { store.applySyncSnapshot(data.state); } finally { state.applyingRemote = false; }
  }
  state.lastRev = Number(data && data.revision) || 0;
  state.dirty = false;
  state.lastSyncedAt = Date.now();
  setSyncMeta(state.user.uid, { lastRev: state.lastRev, lastSyncedAt: state.lastSyncedAt });
  state.status = "synced"; emit();
}

/* ------------------------- Dışa açılan senkron aksiyonları ------------------------- */

export function notifyLocalChange() {
  if (!state.user || state.applyingRemote) return;
  state.dirty = true;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { if (state.dirty) push(false); }, 1800);
}

export async function syncNow() {
  if (!state.user) { toast("Önce giriş yap.", "info"); return; }
  await reconcile();
  if (state.status === "synced") toast("Senkronize edildi.", "success");
}

export async function pushNow() {
  if (!state.user) { toast("Önce giriş yap.", "info"); return; }
  await push(true);
  if (state.status === "synced") toast("Buluta gönderildi.", "success");
}

export async function pullNow() {
  if (!state.user) { toast("Önce giriş yap.", "info"); return; }
  try {
    const f = fb || await loadFirebase();
    const snap = await f.F.getDoc(docRef(f));
    if (!snap.exists()) { toast("Bulutta kayıt yok.", "info"); return; }
    await pull(snap.data());
    toast("Buluttan geri yüklendi.", "success");
  } catch (e) {
    toast("Buluttan yüklenemedi.", "error");
  }
}

/* ------------------------- Çakışma diyaloğu ------------------------- */

function fmtTs(ts) {
  try {
    if (!ts) return "bilinmiyor";
    const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
    return d.toLocaleString("tr-TR");
  } catch (e) { return "bilinmiyor"; }
}

function askConflict(server) {
  state.status = "conflict"; emit();
  const remoteAt = fmtTs(server && server.updatedAt);
  const localAt = state.lastSyncedAt ? new Date(state.lastSyncedAt).toLocaleString("tr-TR") : "bilinmiyor";
  return openModal({
    title: "Senkron çakışması",
    bodyHTML: `
      <p class="view__sub">Bulut ile bu cihazdaki veriler farklı. Hangisi tutulsun?</p>
      <div class="field"><strong>Bu cihaz</strong><p class="view__sub">Son senkron: ${esc(localAt)}</p></div>
      <hr class="divider" />
      <div class="field"><strong>Bulut</strong><p class="view__sub">Güncelleme: ${esc(remoteAt)} · sürüm ${esc(String((server && server.revision) || "?"))}</p></div>
      <p class="field-hint">“Bu cihazı koru” buluttakini bu cihazla değiştirir; “Buluttakini al” bu cihazı bulutla eşitler.</p>`,
    confirmText: "Bu cihazı koru",
    cancelText: "Buluttakini al"
  }).then((keepLocal) => {
    state.status = state.user ? "syncing" : "signedout"; emit();
    return keepLocal;
  });
}
