const admin = require("firebase-admin");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onDocumentDeleted } = require("firebase-functions/v2/firestore");

const ALLOWED_ROLES = new Set(["super_admin", "admin", "editor", "reporter", "ad_manager"]);
const ASSIGNABLE_STAFF_ROLES = new Set(["admin", "editor", "reporter", "ad_manager"]);
const ALLOWED_STATUSES = new Set(["active", "disabled"]);

function assertSuperAdmin(request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Authentication required.");
  }
  const token = request.auth.token || {};
  if (token.superAdmin !== true || token.role !== "super_admin") {
    throw new HttpsError("permission-denied", "Only Super Admin can perform this action.");
  }
}

/**
 * Create a new Admin/Editorial/Ad account using Firebase Admin SDK.
 * Restricted strictly to Super Admin (superAdmin: true, role: "super_admin").
 */
exports.createAdminUser = onCall(async (request) => {
  assertSuperAdmin(request);

  const { name, email, password, role, status = "active" } = request.data || {};
  const cleanName = typeof name === "string" ? name.trim() : "";
  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

  if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
    throw new HttpsError("invalid-argument", "Name must be between 2 and 100 characters.");
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new HttpsError("invalid-argument", "A valid email address is required.");
  }
  if (typeof password !== "string" || password.length < 6) {
    throw new HttpsError("invalid-argument", "Temporary password must be at least 6 characters.");
  }
  if (!ASSIGNABLE_STAFF_ROLES.has(role)) {
    throw new HttpsError("invalid-argument", "Invalid role. Supported roles: admin, editor, reporter, ad_manager.");
  }
  if (!ALLOWED_STATUSES.has(status)) {
    throw new HttpsError("invalid-argument", "Status must be 'active' or 'disabled'.");
  }

  let userRecord = null;
  try {
    userRecord = await admin.auth().createUser({
      email: cleanEmail,
      password,
      displayName: cleanName,
      disabled: status === "disabled"
    });
  } catch (err) {
    if (err.code === "auth/email-already-exists") {
      throw new HttpsError("already-exists", "An account with this email address already exists.");
    }
    throw new HttpsError("internal", err.message || "Failed to create Firebase Auth user.");
  }

  try {
    await admin.auth().setCustomUserClaims(userRecord.uid, {
      superAdmin: false,
      role
    });

    await admin.firestore().collection("users").doc(userRecord.uid).set({
      uid: userRecord.uid,
      name: cleanName,
      email: cleanEmail,
      role,
      status,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    return {
      success: true,
      uid: userRecord.uid,
      email: cleanEmail,
      role,
      status
    };
  } catch (err) {
    // Rollback partial Auth user creation if claims or Firestore write fails
    await admin.auth().deleteUser(userRecord.uid).catch(() => {});
    throw new HttpsError("internal", "Account creation failed during profile setup and was rolled back.");
  }
});

/**
 * Update role or status of an existing user via Firebase Custom Claims.
 * Restricted strictly to Super Admin.
 */
exports.setUserRole = onCall(async (request) => {
  assertSuperAdmin(request);

  const { uid, role, status } = request.data || {};
  if (!uid || typeof uid !== "string") {
    throw new HttpsError("invalid-argument", "Valid target uid is required.");
  }
  if (role !== undefined && !ALLOWED_ROLES.has(role)) {
    throw new HttpsError("invalid-argument", "Invalid role specified.");
  }
  if (status !== undefined && !ALLOWED_STATUSES.has(status)) {
    throw new HttpsError("invalid-argument", "Status must be 'active' or 'disabled'.");
  }
  if (uid === request.auth.uid && (status === "disabled" || (role && role !== "super_admin"))) {
    throw new HttpsError("failed-precondition", "Super Admin cannot demote or disable their own account.");
  }

  const userRecord = await admin.auth().getUser(uid);
  const currentClaims = userRecord.customClaims || {};
  const nextRole = role || currentClaims.role;

  if (!nextRole || !ALLOWED_ROLES.has(nextRole)) {
    throw new HttpsError("invalid-argument", "A valid role is required.");
  }

  await admin.auth().setCustomUserClaims(uid, {
    superAdmin: nextRole === "super_admin",
    role: nextRole
  });

  if (status !== undefined) {
    await admin.auth().updateUser(uid, { disabled: status === "disabled" });
  }

  const profileUpdate = {
    uid,
    email: userRecord.email || "",
    role: nextRole,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  };
  if (status !== undefined) profileUpdate.status = status;

  await admin.firestore().collection("users").doc(uid).set(profileUpdate, { merge: true });

  return { success: true, uid, role: nextRole, status: status || (userRecord.disabled ? "disabled" : "active") };
});

/**
 * Publish scheduled articles whose scheduledAt <= now.
 */
exports.publishScheduledNews = onSchedule("every 5 minutes", async () => {
  const db = admin.firestore();
  const now = admin.firestore.Timestamp.now();

  const snap = await db
    .collection("news")
    .where("status", "==", "scheduled")
    .where("scheduledAt", "<=", now)
    .limit(50)
    .get();

  if (snap.empty) return;

  const batch = db.batch();
  snap.docs.forEach((docSnap) => {
    batch.update(docSnap.ref, {
      status: "published",
      publishedAt: docSnap.data().scheduledAt || now,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });
  });

  await batch.commit();
});

/**
 * Clean up orphaned Storage files when a news article is deleted.
 */
exports.cleanupDeletedArticleMedia = onDocumentDeleted("news/{newsId}", async (event) => {
  const newsId = event.params.newsId;
  const bucket = admin.storage().bucket();
  await bucket.deleteFiles({ prefix: `news/${newsId}/` }).catch(() => {});
});
