/* =========================================================
   auth-ui.js — Giriş penceresi: Google, e-posta/şifre
   Firebase çağrıları cloud.js'te; burada yalnızca form akışı var.
   ========================================================= */

import { $, $$, openModal, closeModal, toast } from "./ui.js";
import {
  authErrorText, registerEmail, resetPassword, signInEmail, signInGoogle
} from "./cloud.js";

let busy = false;

const field = (id, label, attrs) =>
  `<div class="field"><label for="${id}">${label}</label><input id="${id}" ${attrs} /></div>`;

const FORM_HTML = `
    ${field("authEmail", "E-posta", 'type="email" autocomplete="email" inputmode="email" required')}
    ${field("authPass", "Şifre", 'type="password" autocomplete="current-password" minlength="6" required')}
    <div class="head-actions">
      <button class="btn btn--primary" type="submit">Giriş Yap</button>
      <button class="btn" type="button" data-auth="register">Hesap Oluştur</button>
      <button class="btn btn--ghost btn--sm" type="button" data-auth="reset">Şifremi unuttum</button>
    </div>`;

function render() {
  const root = $("#authBox");
  if (!root) return;
  root.innerHTML = `
    <button class="btn" type="button" data-auth="google">Google ile Giriş Yap</button>
    <hr class="divider" />
    <form id="authForm" class="auth-form">${FORM_HTML}</form>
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
  const email = value("#authEmail"), pass = /** @type {HTMLInputElement} */ ($("#authPass")).value;
  run(async () => { await signInEmail(email, pass); done("Giriş yapıldı."); });
}

function click(e) {
  const btn = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest("button"));
  if (!btn || busy) return;
  const { auth } = btn.dataset;
  const form = /** @type {HTMLFormElement} */ ($("#authForm"));
  if (auth === "google") run(async () => { if (await signInGoogle()) done("Giriş yapıldı."); });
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
  openModal({
    title: "Giriş yap veya hesap oluştur",
    bodyHTML: `<div id="authBox" class="auth-box"></div>`,
    confirmText: "Kapat",
    hideCancel: true
  });
  const box = $("#authBox");
  box.addEventListener("submit", submit);
  box.addEventListener("click", click);
  render();
}
