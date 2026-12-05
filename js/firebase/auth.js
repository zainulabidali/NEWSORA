import {
  getAuth,
  connectAuthEmulator,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { app, useEmulators } from "./firebase-config.js";
import { resolveAppUrl } from "../utils/helpers.js";

export const auth = getAuth(app);

if (useEmulators) {
  try {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  } catch {
    // Already connected
  }
}

export const ADMIN_ROLES = [
  "super_admin",
  "admin",
  "editor",
  "reporter",
  "ad_manager"
];

/**
 * Sign in with email and password, configuring session persistence.
 */
export async function loginWithEmail(email, password, rememberMe = true) {
  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  const tokenResult = await credential.user.getIdTokenResult(true);
  const claims = tokenResult.claims || {};
  const role = claims.role || null;

  if (!role || !ADMIN_ROLES.includes(role)) {
    await signOut(auth);
    throw new Error("Unauthorized: Your account does not have editorial or admin privileges.");
  }

  if (role === "super_admin" && claims.superAdmin !== true) {
    await signOut(auth);
    throw new Error("Unauthorized: Super Admin claim verification failed.");
  }

  return { user: credential.user, role, superAdmin: claims.superAdmin === true, claims };
}

export async function logoutUser() {
  await signOut(auth);
}

export async function resetPassword(email) {
  await sendPasswordResetEmail(auth, email.trim());
}

export function onAuthChange(callback) {
  return onAuthStateChanged(auth, callback);
}

/**
 * Read verified Firebase Custom Claims from ID token (never trust client-side localStorage for roles).
 */
export async function getUserClaims(forceRefresh = false) {
  const user = auth.currentUser;
  if (!user) return null;
  const tokenResult = await user.getIdTokenResult(forceRefresh);
  return tokenResult.claims || {};
}

/**
 * Guard for admin pages. Redirects to login if unauthenticated or lacking required role.
 */
export function requireAdminAuth(allowedRoles = ADMIN_ROLES) {
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      unsubscribe();
      if (!user) {
        window.location.replace(resolveAppUrl("/admin/login.html"));
        return;
      }
      try {
        const tokenResult = await user.getIdTokenResult(true);
        const claims = tokenResult.claims || {};
        const role = claims.role;
        const isValidRole = role && allowedRoles.includes(role);
        const isValidSuper = role !== "super_admin" || claims.superAdmin === true;

        if (!isValidRole || !isValidSuper) {
          await signOut(auth);
          window.location.replace(resolveAppUrl("/admin/login.html?error=unauthorized"));
          return;
        }
        resolve({ user, role, superAdmin: claims.superAdmin === true, claims });
      } catch (err) {
        console.error("Auth verification error:", err);
        window.location.replace(resolveAppUrl("/admin/login.html?error=session"));
      }
    });
  });
}
