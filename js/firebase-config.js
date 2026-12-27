/* =========================================================
   firebase-config.js — Firebase web ayarları (herkese açık)
   =========================================================
   KURULUM:
   1) https://console.firebase.google.com → weekly-29512 projesini aç.
   2) Projeye Web App ekle (</> simgesi) → verilen config'i buraya yapıştır.
   3) Authentication → Sign-in method → Google, E-posta/Şifre ve Telefon'u
      etkinleştir (gerçek SMS için projede faturalandırma/Blaze gerekir).
   4) Authentication → Settings → Authorized domains → şunları ekle:
        stegizm.github.io
        localhost
   5) Firestore Database oluştur → şu güvenlik kurallarını yapıştır:

      rules_version = '2';
      service cloud.firestore {
        match /databases/{database}/documents {
          match /users/{uid} {
            allow read, write: if request.auth != null && request.auth.uid == uid;
          }
        }
      }

   Config boş bırakıldığı sürece bulut özelliği kapalı kalır; uygulama
   localStorage ile sorunsuz çalışmaya devam eder.
   ========================================================= */

export const FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

/** Config doldurulunca otomatik algılanır; istersen elle true yapabilirsin. */
export function firebaseConfigured() {
  const c = FIREBASE_CONFIG || {};
  return Boolean(
    c.apiKey && c.projectId && c.appId &&
    !/https?:\/\/|buraya|\.\.\./i.test(c.apiKey) &&
    !/\s/.test(c.apiKey)
  );
}
