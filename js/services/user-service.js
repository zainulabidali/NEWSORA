import {
  db,
  withRetry,
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  serverTimestamp
} from "../firebase/firestore.js";
import { getFunctions, httpsCallable, connectFunctionsEmulator } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js";
import { app, useEmulators } from "../firebase/firebase-config.js";

const functions = getFunctions(app);
if (useEmulators) {
  try {
    connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  } catch {
    // Already connected
  }
}

export async function fetchReporters() {
  const q = query(collection(db, "reporters"), orderBy("name", "asc"), limit(50));
  const snap = await withRetry(() => getDocs(q));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function saveReporter(id, payload) {
  const data = {
    name: payload.name.trim(),
    email: (payload.email || "").trim(),
    designation: (payload.designation || "Staff Reporter").trim(),
    location: (payload.location || "Kerala").trim(),
    bio: (payload.bio || "").trim(),
    avatarUrl: payload.avatarUrl || "",
    isActive: payload.isActive !== false,
    updatedAt: serverTimestamp()
  };
  if (id) {
    await updateDoc(doc(db, "reporters", id), data);
  } else {
    data.createdAt = serverTimestamp();
    await addDoc(collection(db, "reporters"), data);
  }
}

export async function deleteReporter(id) {
  await deleteDoc(doc(db, "reporters", id));
}

export async function fetchAdminUsers() {
  const q = query(collection(db, "users"), orderBy("createdAt", "desc"), limit(50));
  const snap = await withRetry(() => getDocs(q));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Create a new Admin/Staff account via secure Cloud Function (Super Admin only).
 */
export async function createAdminAccount({ name, email, password, role, status = "active" }) {
  const fn = httpsCallable(functions, "createAdminUser");
  const res = await fn({ name, email, password, role, status });
  return res.data;
}

/**
 * Update privileged role or status via secure Cloud Function (Super Admin only).
 */
export async function assignUserRole(targetUid, role, status = undefined) {
  const fn = httpsCallable(functions, "setUserRole");
  const payload = { uid: targetUid };
  if (role !== undefined) payload.role = role;
  if (status !== undefined) payload.status = status;
  const res = await fn(payload);
  return res.data;
}
