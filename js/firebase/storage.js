import {
  getStorage,
  connectStorageEmulator,
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
  listAll
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js";
import { app, useEmulators } from "./firebase-config.js";

export const storage = getStorage(app);

if (useEmulators) {
  try {
    connectStorageEmulator(storage, "127.0.0.1", 9199);
  } catch {
    // Already connected
  }
}

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Validate image file MIME type and size before uploading.
 */
export function validateImageFile(file) {
  if (!file) throw new Error("No file selected.");
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error("Unsupported file format. Please upload JPEG, PNG, WebP, or AVIF.");
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error("File size exceeds 5 MB limit.");
  }
}

/**
 * Upload an image to Firebase Storage with progress callback.
 */
export function uploadImage(file, storagePath, onProgress = null) {
  validateImageFile(file);
  const storageRef = ref(storage, storagePath);
  const metadata = {
    contentType: file.type,
    cacheControl: "public, max-age=31536000, immutable"
  };

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, metadata);
    task.on(
      "state_changed",
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress(pct);
        }
      },
      (error) => reject(error),
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        resolve({ url, path: storagePath, name: file.name, size: file.size, contentType: file.type });
      }
    );
  });
}

export async function deleteFileByPath(storagePath) {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    if (err?.code !== "storage/object-not-found") {
      throw err;
    }
  }
}

export { ref, listAll, getDownloadURL };
