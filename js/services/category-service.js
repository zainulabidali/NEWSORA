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
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch
} from "../firebase/firestore.js";
import { generateSlug, getCachedData, setCachedData, clearCacheByPrefix } from "../utils/helpers.js";

const CAT_COL = "categories";

export const DEFAULT_CATEGORIES = [
  { id: "kerala", name: "Kerala", nameMl: "കേരളം", slug: "kerala", order: 1, isActive: true },
  { id: "india", name: "India", nameMl: "ഇന്ത്യ", slug: "india", order: 2, isActive: true },
  { id: "world", name: "World", nameMl: "ലോകം", slug: "world", order: 3, isActive: true },
  { id: "business", name: "Business", nameMl: "ബിസിനസ്", slug: "business", order: 4, isActive: true },
  { id: "sports", name: "Sports", nameMl: "കായികം", slug: "sports", order: 5, isActive: true },
  { id: "tech", name: "Tech", nameMl: "ടെക്", slug: "tech", order: 6, isActive: true },
  { id: "entertainment", name: "Entertainment", nameMl: "വിനോദം", slug: "entertainment", order: 7, isActive: true }
];

export async function fetchActiveCategories() {
  const cacheKey = "categories_active";
  const cached = getCachedData(cacheKey);
  if (cached) return cached;

  try {
    const q = query(
      collection(db, CAT_COL),
      where("isActive", "==", true),
      orderBy("order", "asc"),
      limit(25)
    );
    const snap = await withRetry(() => getDocs(q));
    if (!snap.empty) {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setCachedData(cacheKey, items, 300000);
      return items;
    }
  } catch (err) {
    console.warn("Using default navigation categories:", err.message);
  }
  return DEFAULT_CATEGORIES;
}

export async function fetchAllCategories() {
  const q = query(collection(db, CAT_COL), orderBy("order", "asc"), limit(50));
  const snap = await withRetry(() => getDocs(q));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function fetchCategoryBySlug(slug) {
  const q = query(collection(db, CAT_COL), where("slug", "==", slug), limit(1));
  const snap = await withRetry(() => getDocs(q));
  if (!snap.empty) return { id: snap.docs[0].id, ...snap.docs[0].data() };
  return DEFAULT_CATEGORIES.find((c) => c.slug === slug || c.id === slug) || null;
}

export async function createCategory(data) {
  const payload = {
    name: data.name.trim(),
    nameMl: (data.nameMl || "").trim(),
    slug: generateSlug(data.slug || data.name),
    description: (data.description || "").trim(),
    imageUrl: data.imageUrl || "",
    order: Number(data.order) || 1,
    isActive: data.isActive !== false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  const ref = await addDoc(collection(db, CAT_COL), payload);
  clearCacheByPrefix("categories_");
  return { id: ref.id, ...payload };
}

export async function updateCategory(id, data) {
  await updateDoc(doc(db, CAT_COL, id), {
    ...data,
    updatedAt: serverTimestamp()
  });
  clearCacheByPrefix("categories_");
}

/**
 * Prevent deletion of categories containing articles unless reassigned.
 */
export async function deleteCategorySafely(categoryId, reassignToCategoryId = null) {
  const checkQ = query(
    collection(db, "news"),
    where("categoryId", "==", categoryId),
    limit(50)
  );
  const snap = await getDocs(checkQ);

  if (!snap.empty) {
    if (!reassignToCategoryId) {
      throw new Error(
        "This category contains articles. Please reassign those articles to another category before deleting."
      );
    }
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      batch.update(d.ref, { categoryId: reassignToCategoryId, updatedAt: serverTimestamp() });
    });
    await batch.commit();
  }

  await deleteDoc(doc(db, CAT_COL, categoryId));
  clearCacheByPrefix("categories_");
  clearCacheByPrefix("news_");
}
