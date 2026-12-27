/* =========================================================
   auth-ui.js — Giriş penceresi: Google, e-posta/şifre, telefon
   Firebase çağrıları cloud.js'te; burada yalnızca form akışı var.
   ========================================================= */

import { $, $$, esc, openModal, closeModal, toast } from "./ui.js";
import {
  authErrorText, confirmPhoneCode, registerEmail, resetPassword, sendPhoneCode, signInEmail, signInGoogle
} from "./cloud.js";

const TABS = { email: "E-posta", phone: "Telefon" };
let tab = "email";
let codeSentTo = "";
let busy = false;

/** "0532 123 45 67" → "+905321234567"; geçersizse "". Başka ülkeler + ile yazılır. */
export function normalizePhone(raw) {
  const v = String(raw || "").replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(v)) return v;
  const m = /^0?(5\d{9})$/.exec(v);
  return m ? `+90${m[1]}` : "";
}

const field = (id, label, attrs) =>
  `<div class="field"><label for="${id}">${label}</label><input id="${id}" ${attrs} /></div>`;

function formHTML() {
  if (tab === "email") return `
    ${field("authEmail", "E-posta", 'type="email" autocomplete="email" inputmode="email" required')}
    ${field("authPass", "Şifre", 'type="password" autocomplete="current-password" minlength="6" required')}
    <div class="head-actions">
      <button class="btn btn--primary" type="submit">Giriş Yap</button>
      <button class="btn" type="button" data-auth="register">Hesap Oluştur</button>
      <button class="btn btn--ghost btn--sm" type="button" data-auth="reset">Şifremi unuttum</button>
    </div>`;
  if (!codeSentTo) return `
    ${field("authPhone", "Telefon numarası", 'type="tel" autocomplete="tel" inputmode="tel" placeholder="05xx xxx xx xx" required')}
    <p class="field-hint">Numarana tek kullanımlık kod içeren bir SMS gelir. Operatör ücreti uygulanabilir.</p>
    <div class="head-actions"><button class="btn btn--primary" type="submit">Kod Gönder</button></div>`;
  return `
    <p class="view__sub">${esc(codeSentTo)} numarasına kod gönderildi.</p>
    ${field("authCode", "SMS kodu", 'type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required')}
    <div class="head-actions">
      <button class="btn btn--primary" type="submit">Doğrula</button>
      <button class="btn btn--ghost btn--sm" type="button" data-auth="change-phone">Numarayı değiştir</button>
    </div>`;
}

function render() {
  const root = $("#authBox");
  if (!root) return;
  root.innerHTML = `
    <button class="btn" type="button" data-auth="google">Google ile Giriş Yap</button>
    <hr class="divider" />
    <div class="quick-picks" role="group" aria-label="Giriş yöntemi">
      ${Object.entries(TABS).map(([k, l]) => `<button type="button" class="quick-chip ${k === tab ? "is-active" : ""}" aria-pressed="${k === tab}" data-tab="${k}">${l}</button>`).join("")}
    </div>
    <form id="authForm" class="auth-form">${formHTML()}</form>
    <p id="authError" class="field-hint auth-error" role="alert"></p>
    <p class="field-hint">Her cihazda aynı yöntemle gir; farklı yöntem ayrı bir hesap açabilir.</p>`;
  $("#authForm")?.querySelector("input")?.focus();
}

const value = (id) => /** @type {HTMLInputElement} */ ($(id))?.value.trim() || "";
const showError = (text) => { const el = $("#authError"); if (el) el.textContent = text; };

/** Düğmeleri kilitler, hatayı pencerede gösterir. */
async function run(action) {
  if (busy) return;
  busy = true;
  showError("");
  const lock = (on) => $$("#authBox button").forEach((b) => { /** @type {HTMLButtonElement} */ (b).disabled = on; });
  lock(true);
  try {
    await action();
  } catch (e) {
    showError(authErrorText(e));
  } finally {
    busy = false;
    lock(false);
  }
}

/** Yalnızca giriş penceresi hâlâ açıksa kapatır: yerini çakışma sorusu almış olabilir. */
function done(message) {
  if ($("#authBox")) closeModal(true);
  toast(message, "success");
}

function submit(e) {
  e.preventDefault();
  if (tab === "email") {
    const email = value("#authEmail"), pass = /** @type {HTMLInputElement} */ ($("#authPass")).value;
    run(async () => { await signInEmail(email, pass); done("Giriş yapıldı."); });
  } else if (!codeSentTo) {
    const phone = normalizePhone(value("#authPhone"));
    if (!phone) { showError("Numarayı 05xx xxx xx xx biçiminde yaz. Yurt dışı için + ve ülke koduyla başla."); return; }
    run(async () => { await sendPhoneCode(phone, $("#authRecaptcha")); codeSentTo = phone; render(); });
  } else {
    const code = value("#authCode");
    run(async () => { await confirmPhoneCode(code); done("Giriş yapıldı."); });
  }
}

function click(e) {
  const btn = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest("button"));
  if (!btn || busy) return;
  const { tab: next, auth } = btn.dataset;
  const form = /** @type {HTMLFormElement} */ ($("#authForm"));
  if (next) { tab = next; codeSentTo = ""; render(); }
  else if (auth === "google") run(async () => { if (await signInGoogle()) done("Giriş yapıldı."); });
  else if (auth === "change-phone") { codeSentTo = ""; render(); }
  else if (auth === "register") {
    if (!form.reportValidity()) return;
    const email = value("#authEmail"), pass = /** @type {HTMLInputElement} */ ($("#authPass")).value;
    run(async () => { await registerEmail(email, pass); done("Hesabın oluşturuldu. Doğrulama e-postası gönderildi."); });
  } else if (auth === "reset") {
    const input = /** @type {HTMLInputElement} */ ($("#authEmail"));
    if (!input.reportValidity()) return;
    run(async () => { await resetPassword(input.value.trim()); showError("Bu adrese kayıtlı bir hesap varsa sıfırlama bağlantısı gönderildi."); });
  }
}

export function openAuth() {
  tab = "email";
  codeSentTo = "";
  openModal({
    title: "Giriş yap",
    bodyHTML: `<div id="authBox" class="auth-box"></div><div id="authRecaptcha"></div>`,
    confirmText: "Kapat",
    hideCancel: true
  });
  const box = $("#authBox");
  box.addEventListener("submit", submit);
  box.addEventListener("click", click);
  render();
}
