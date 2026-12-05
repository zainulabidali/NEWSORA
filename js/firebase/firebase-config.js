import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAnalytics, isSupported as isAnalyticsSupported } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-analytics.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js";

/**
 * Public Firebase Web SDK configuration.
 * Security is enforced via Firestore/Storage Security Rules, App Check, and Cloud Functions.
 */
export const firebaseConfig = {
  apiKey: "AIzaSyCyw4kp86wcoZ8anXJ5jREvxmgUBqqEPbg",
  authDomain: "newspaper-390bc.firebaseapp.com",
  projectId: "newspaper-390bc",
  storageBucket: "newspaper-390bc.firebasestorage.app",
  messagingSenderId: "327637804451",
  appId: "1:327637804451:web:1163d79f82ccb97e1ca616",
  measurementId: "G-1JEE7TX584"
};

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const isLocalhost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
export const useEmulators =
  isLocalhost &&
  (new URLSearchParams(window.location.search).get("emulator") === "1" ||
    window.localStorage.getItem("kp_use_emulators") === "1");

// Initialize App Check in production when a reCAPTCHA v3 site key is configured
const appCheckKey = document.querySelector('meta[name="kp-appcheck-key"]')?.content?.trim();
if (appCheckKey && appCheckKey !== "your-recaptcha-v3-site-key" && !useEmulators) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(appCheckKey),
      isTokenAutoRefreshEnabled: true
    });
  } catch (err) {
    console.warn("App Check initialization skipped:", err.message);
  }
}

// Initialize Google Analytics lazily when supported
let analyticsInstance = null;
export async function getFirebaseAnalytics() {
  if (analyticsInstance) return analyticsInstance;
  try {
    if (await isAnalyticsSupported()) {
      analyticsInstance = getAnalytics(app);
    }
  } catch {
    // Analytics blocked by browser privacy settings or ad blocker
  }
  return analyticsInstance;
}
