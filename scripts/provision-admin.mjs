/**
 * Authorized One-Time Super Admin / Staff Provisioning Script (Firebase Admin SDK)
 *
 * Usage:
 *   $env:GOOGLE_APPLICATION_CREDENTIALS=".\serviceAccountKey.json"
 *   node scripts/provision-admin.mjs <uid-or-email> [role] [name]
 *
 * Examples:
 *   node scripts/provision-admin.mjs Gxi2ViGyJ8cG8r7ErRGMeEpWVkc2 super_admin "Super Admin"
 *   node scripts/provision-admin.mjs jkjack203@gmail.com super_admin "Super Admin"
 */
import { initializeApp, getApps, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

if (!getApps().length) {
  initializeApp({
    credential: applicationDefault(),
    projectId: "newspaper-390bc"
  });
}

const VALID_ROLES = new Set(["super_admin", "admin", "editor", "reporter", "ad_manager"]);
const [, , identifier, role = "super_admin", displayName = ""] = process.argv;

if (!identifier || !VALID_ROLES.has(role)) {
  console.error("Usage: node scripts/provision-admin.mjs <uid-or-email> <super_admin|admin|editor|reporter|ad_manager> [name]");
  process.exit(1);
}

try {
  const auth = getAuth();
  const user = identifier.includes("@")
    ? await auth.getUserByEmail(identifier.trim())
    : await auth.getUser(identifier.trim());

  const claims = {
    superAdmin: role === "super_admin",
    role
  };

  await auth.setCustomUserClaims(user.uid, claims);

  const db = getFirestore();
  const userRef = db.collection("users").doc(user.uid);
  const existing = await userRef.get();

  const profileData = {
    uid: user.uid,
    name: displayName.trim() || user.displayName || (user.email ? user.email.split("@")[0] : "Admin User"),
    email: user.email || "",
    role,
    status: user.disabled ? "disabled" : "active",
    updatedAt: FieldValue.serverTimestamp()
  };

  if (!existing.exists) {
    profileData.createdAt = FieldValue.serverTimestamp();
  }

  await userRef.set(profileData, { merge: true });

  console.log(`Success: Assigned claims ${JSON.stringify(claims)} to ${user.email || user.uid} (uid: ${user.uid}).`);
  console.log("Note: The user must sign out and sign in again (or refresh their ID token) for new claims to take effect.");
} catch (err) {
  console.error("Provisioning failed:", err.message);
  process.exit(1);
}
