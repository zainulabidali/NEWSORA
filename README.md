# KeralaPulse News Portal

A scalable, modular, Firebase-powered digital news portal built with **HTML5, CSS3, ES6+ JavaScript, Bootstrap 5**, and **Firebase Modular SDK (v13.4.0)**.

## Architecture

- `public/` — Public reader-facing pages (`index.html`, `news.html`, `category.html`, `search.html`, `video.html`, `about.html`, `contact.html`, `privacy-policy.html`, `terms.html`)
- `admin/` — Role-protected editorial & management dashboard (`login.html`, `dashboard.html`, `news-list.html`, `create-news.html`, `edit-news.html`, `categories.html`, `media-library.html`, `advertisements.html`, `reporters.html`, `users.html`, `analytics.html`, `settings.html`)
- `css/` — Editorial design system (`main.css`, `responsive.css`, `mobile.css`, `news.css`, `admin.css`)
- `js/firebase/` — Modular Firebase initialization, Auth, Firestore, and Storage wrappers
- `js/services/` — Isolated data access & caching services (`news-service.js`, `category-service.js`, `ads-service.js`, `user-service.js`, `analytics-service.js`)
- `js/components/` — Reusable UI components (`header.js`, `footer.js`, `news-card.js`, `breaking-news.js`, `advertisement.js`, `pagination.js`)
- `js/pages/` — Page controllers
- `js/utils/` — Helpers, TTL caching, XSS sanitization/validation, SEO/JSON-LD, and social sharing
- `functions/` — Cloud Functions for SSR social previews (`ssrNews`), XML & Google News sitemaps, scheduled publishing, batched analytics aggregation, role assignment (`setUserRole`), and image variant generation (`sharp`)
- `firestore.rules`, `firestore.indexes.json`, `storage.rules` — Security rules & composite indexes

## Setup & Local Development

1. **Install Cloud Functions dependencies:**
   ```bash
   cd functions
   npm install
   cd ..
   ```

2. **Configure Environment:**
   Copy `.env.example` to `.env` and fill in optional keys (such as `FIREBASE_APPCHECK_SITE_KEY` for reCAPTCHA v3 in production, or Algolia keys for external full-text search).

3. **Run Firebase Emulator Suite locally:**
   ```bash
   firebase emulators:start
   ```
   - Hosting: `http://127.0.0.1:5000`
   - Emulator UI: `http://127.0.0.1:4000`
   - By default, localhost connects to your live Firebase project (`newspaper-390bc`). To route localhost traffic to the local Emulator Suite, append `?emulator=1` to the URL (or run `localStorage.setItem('kp_use_emulators', '1')` in DevTools).

4. **Provision the First Super Admin:**
   See the complete Super Admin & Admin Setup Guide below.

## Super Admin & Admin Setup Guide

### A. Create the First Firebase Authentication Account
1. Open [Firebase Console](https://console.firebase.google.com/) and select project **`newspaper-390bc`**.
2. Go to **Authentication → Users → Add user**.
3. Enter your email and password and click **Add user**.

### B. Find the Account UID
In **Authentication → Users**, locate your email and copy the **User UID** column (for example, `Gxi2ViGyJ8cG8r7ErRGMeEpWVkc2`).

### C. Assign the First Super Admin Role Securely
1. Go to **Project Settings (⚙️) → Service accounts → Generate new private key**.
2. Save the downloaded JSON file as `serviceAccountKey.json` in the project root (ignored by `.gitignore`).
3. Run in PowerShell:
   ```powershell
   npm install firebase-admin --no-save
   $env:GOOGLE_APPLICATION_CREDENTIALS=".\serviceAccountKey.json"
   node scripts/provision-admin.mjs Gxi2ViGyJ8cG8r7ErRGMeEpWVkc2 super_admin "Super Admin"
   ```
   This sets Custom Claims `{ "superAdmin": true, "role": "super_admin" }` and creates `users/{uid}` in Firestore.

### D. Deploy Required Cloud Functions
```powershell
cd functions
npm install
cd ..
firebase deploy --only functions:createAdminUser,functions:setUserRole
```
*(Note: Cloud Functions v2 deployment requires the Firebase Blaze plan.)*

### E. Verify Custom Claims
In `js/firebase/auth.js`, `loginWithEmail()` calls `credential.user.getIdTokenResult(true)` to force-refresh the ID token from Firebase Auth and verifies `claims.superAdmin === true` and `claims.role === "super_admin"`. If you assign claims while already signed in, **sign out and sign back in** (or refresh the ID token) because Firebase Auth caches JWT claims for up to 1 hour.

### F. Log In as Super Admin
Open `/admin/login.html`, enter your Firebase Auth email and password, and click **Sign In to NewsDesk**. You will be redirected to `/admin/dashboard.html`.

### G. Create Additional Admin / Staff Accounts
1. Sign in as Super Admin and open **Admin Management** (`/admin/users.html`).
2. Fill in **Admin Name**, **Email Address**, **Temporary Password**, **Role** (`admin`, `editor`, `reporter`, `ad_manager`), and **Account Status** (`active` / `disabled`).
3. Submit to invoke the `createAdminUser` Cloud Function, which creates the Auth user, assigns Custom Claims, and writes `users/{uid}`.

### H. Reset Passwords
On `/admin/login.html`, enter the user's email and click **Forgot password?** to send a Firebase password reset email.

### I. Disable or Remove an Admin Account
In **Admin Management** (`/admin/users.html`), use **Update Existing User Role / Status** with the user's UID and set Status to `disabled` (invokes `setUserRole`, disabling Firebase Auth login and updating `users/{uid}`).

### J. Test Role-Based Permissions
Verify:
- `super_admin` can access `/admin/users.html` and `/admin/settings.html`.
- `admin`, `editor`, `reporter`, and `ad_manager` are redirected to `/admin/login.html?error=unauthorized` if they navigate directly to `/admin/users.html`.
- Modifying `users/{uid}.role` or `users/{uid}.status` from browser DevTools is rejected by `firestore.rules`.

## Deployment

```bash
# Deploy Firestore rules, indexes, and Storage rules
firebase deploy --only firestore,storage

# Deploy Cloud Functions (SSR, Sitemaps, Scheduled Jobs, Image Processing)
firebase deploy --only functions

# Deploy Hosting
firebase deploy --only hosting
```

## Performance & Load Testing

- Public queries use bounded limits, composite indexes, cursor-based pagination, and session TTL caching.
- Article views and ad events are queued and flushed to `viewCounters`, then aggregated server-side into `news/{id}` and `analyticsDaily` to avoid hot-document contention.
- Run k6 load tests against Hosting/Emulator:
  ```bash
  k6 run tests/load-test.js
  ```

## External Credentials & Services Required for Production

- **Firebase Blaze Plan** (required for Cloud Functions v2 scheduled jobs, SSR, and Storage triggers).
- **Firebase App Check**: Register a reCAPTCHA v3 site key in Firebase Console and set it in `<meta name="kp-appcheck-key" ...>` in `public/index.html`.
- **Optional Algolia Search**: Set `window.__KP_ALGOLIA_CONFIG__` if you connect an Algolia index for full-text search.
