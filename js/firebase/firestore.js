import {
  getFirestore,
  connectFirestoreEmulator,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  serverTimestamp,
  Timestamp,
  writeBatch,
  runTransaction,
  increment,
  getCountFromServer
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { app, useEmulators } from "./firebase-config.js";

export const db = getFirestore(app);

if (useEmulators) {
  try {
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  } catch {
    // Already connected
  }
}

/**
 * Retry wrapper for transient Firestore network errors.
 */
export async function withRetry(fn, retries = 2, delayMs = 350) {
  let lastError;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const transient = ["unavailable", "deadline-exceeded", "aborted"].includes(err?.code);
      if (!transient || i === retries) throw err;
      await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
    }
  }
  throw lastError;
}

export {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  serverTimestamp,
  Timestamp,
  writeBatch,
  runTransaction,
  increment,
  getCountFromServer
};
