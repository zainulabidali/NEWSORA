import {
  db,
  withRetry,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  serverTimestamp,
  Timestamp
} from "../firebase/firestore.js";
import { generateSlug, getCachedData, setCachedData, clearCacheByPrefix } from "../utils/helpers.js";
import { sanitizeHtml } from "../utils/validation.js";

const NEWS_COL = "news";

function mapDoc(snap) {
  return { id: snap.id, ...snap.data() };
}

/**
 * Fetch published news with cursor-based pagination.
 */
export async function fetchPublishedNews({
  pageSize = 12,
  cursor = null,
  categoryId = null,
  sortBy = "latest"
} = {}) {
  const safeLimit = Math.min(Math.max(1, pageSize), 30);
  const cacheKey = !cursor ? `news_list_${categoryId || "all"}_${sortBy}_${safeLimit}` : null;

  if (cacheKey) {
    const cached = getCachedData(cacheKey);
    if (cached) return cached;
  }

  const constraints = [where("status", "==", "published")];
  if (categoryId) constraints.push(where("categoryId", "==", categoryId));

  if (sortBy === "popular") {
    constraints.push(orderBy("views", "desc"));
  } else {
    constraints.push(orderBy("publishedAt", "desc"));
  }

  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(safeLimit));

  const q = query(collection(db, NEWS_COL), ...constraints);
  const snap = await withRetry(() => getDocs(q));
  const items = snap.docs.map(mapDoc);
  const lastDoc = snap.docs[snap.docs.length - 1] || null;
  const result = { items, lastDoc, hasMore: snap.docs.length === safeLimit };

  if (cacheKey && items.length) {
    // Cache plain serializable items (without DocumentSnapshot cursor)
    setCachedData(cacheKey, { items, lastDoc: null, hasMore: result.hasMore }, 90000);
  }
  return result;
}

export async function fetchFeaturedNews(count = 4) {
  const cacheKey = `news_featured_${count}`;
  const cached = getCachedData(cacheKey);
  if (cached) return cached;

  const q = query(
    collection(db, NEWS_COL),
    where("status", "==", "published"),
    where("isFeatured", "==", true),
    orderBy("publishedAt", "desc"),
    limit(count)
  );
  const snap = await withRetry(() => getDocs(q));
  const items = snap.docs.map(mapDoc);
  if (items.length) setCachedData(cacheKey, items, 90000);
  return items;
}

export async function fetchTrendingNews(count = 6) {
  const cacheKey = `news_trending_${count}`;
  const cached = getCachedData(cacheKey);
  if (cached) return cached;

  const q = query(
    collection(db, NEWS_COL),
    where("status", "==", "published"),
    orderBy("views", "desc"),
    limit(count)
  );
  const snap = await withRetry(() => getDocs(q));
  const items = snap.docs.map(mapDoc);
  if (items.length) setCachedData(cacheKey, items, 120000);
  return items;
}

export async function fetchBreakingNewsTicker(count = 8) {
  const cacheKey = `breaking_ticker_${count}`;
  const cached = getCachedData(cacheKey);
  if (cached) return cached;

  // Prefer dedicated breakingNews collection, fallback to isBreaking articles
  const bq = query(
    collection(db, "breakingNews"),
    where("isActive", "==", true),
    orderBy("priority", "desc"),
    limit(count)
  );
  const bSnap = await withRetry(() => getDocs(bq));
  if (!bSnap.empty) {
    const items = bSnap.docs.map(mapDoc);
    setCachedData(cacheKey, items, 60000);
    return items;
  }

  const nq = query(
    collection(db, NEWS_COL),
    where("status", "==", "published"),
    where("isBreaking", "==", true),
    orderBy("publishedAt", "desc"),
    limit(count)
  );
  const nSnap = await withRetry(() => getDocs(nq));
  const items = nSnap.docs.map(mapDoc);
  if (items.length) setCachedData(cacheKey, items, 60000);
  return items;
}

export async function fetchNewsBySlugOrId(slugOrId) {
  if (!slugOrId) return null;
  const cacheKey = `news_detail_${slugOrId}`;
  const cached = getCachedData(cacheKey);
  if (cached) return cached;

  // First try slug query
  const q = query(
    collection(db, NEWS_COL),
    where("status", "==", "published"),
    where("slug", "==", slugOrId),
    limit(1)
  );
  const snap = await withRetry(() => getDocs(q));
  if (!snap.empty) {
    const item = mapDoc(snap.docs[0]);
    setCachedData(cacheKey, item, 120000);
    return item;
  }

  // Fallback to direct document ID lookup
  const docSnap = await withRetry(() => getDoc(doc(db, NEWS_COL, slugOrId)));
  if (docSnap.exists() && docSnap.data().status === "published") {
    const item = mapDoc(docSnap);
    setCachedData(cacheKey, item, 120000);
    return item;
  }
  return null;
}

export async function fetchRelatedNews(categoryId, excludeId, count = 4) {
  if (!categoryId) return [];
  const q = query(
    collection(db, NEWS_COL),
    where("status", "==", "published"),
    where("categoryId", "==", categoryId),
    orderBy("publishedAt", "desc"),
    limit(count + 1)
  );
  const snap = await withRetry(() => getDocs(q));
  return snap.docs.map(mapDoc).filter((a) => a.id !== excludeId).slice(0, count);
}

/**
 * Search Adapter:
 * Supports future Algolia integration via window.__KP_ALGOLIA_CONFIG__
 * without downloading the entire Firestore collection.
 * Falls back to bounded Firestore indexed queries (category, date, tag, and title prefix).
 */
export async function searchNewsAdapter({
  keyword = "",
  categoryId = "",
  dateFilter = "all",
  sortBy = "latest",
  pageSize = 12,
  cursor = null
} = {}) {
  const trimmed = keyword.trim();

  // Optional external search engine hook (Algolia)
  if (window.__KP_ALGOLIA_CONFIG__?.appId && window.__KP_ALGOLIA_CONFIG__?.searchKey && trimmed) {
    const { appId, searchKey, indexName = "news_articles" } = window.__KP_ALGOLIA_CONFIG__;
    const res = await fetch(`https://${appId}-dsn.algolia.net/1/indexes/${indexName}/query`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Algolia-Application-Id": appId,
        "X-Algolia-API-Key": searchKey
      },
      body: JSON.stringify({
        query: trimmed,
        hitsPerPage: pageSize,
        filters: categoryId ? `status:published AND categoryId:${categoryId}` : "status:published"
      })
    });
    if (res.ok) {
      const data = await res.json();
      return { items: data.hits || [], lastDoc: null, hasMore: false, engine: "algolia" };
    }
  }

  // Bounded Firestore indexed query (max 24 docs per page, never full collection)
  const constraints = [where("status", "==", "published")];
  if (categoryId) constraints.push(where("categoryId", "==", categoryId));

  if (dateFilter !== "all") {
    const now = new Date();
    const start = new Date(now);
    if (dateFilter === "today") start.setHours(0, 0, 0, 0);
    else if (dateFilter === "week") start.setDate(now.getDate() - 7);
    else if (dateFilter === "month") start.setMonth(now.getMonth() - 1);
    constraints.push(where("publishedAt", ">=", Timestamp.fromDate(start)));
  }

  if (trimmed && !categoryId && dateFilter === "all") {
    // Tag-based exact match when searching a single keyword
    const tagCandidate = trimmed.toLowerCase();
    const tagQuery = query(
      collection(db, NEWS_COL),
      where("status", "==", "published"),
      where("tags", "array-contains", tagCandidate),
      orderBy("publishedAt", "desc"),
      limit(pageSize)
    );
    const tagSnap = await withRetry(() => getDocs(tagQuery));
    if (!tagSnap.empty) {
      return {
        items: tagSnap.docs.map(mapDoc),
        lastDoc: tagSnap.docs[tagSnap.docs.length - 1] || null,
        hasMore: tagSnap.docs.length === pageSize,
        engine: "firestore-tags"
      };
    }
  }

  constraints.push(orderBy(sortBy === "popular" ? "views" : "publishedAt", "desc"));
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(Math.min(pageSize * 2, 24)));

  const q = query(collection(db, NEWS_COL), ...constraints);
  const snap = await withRetry(() => getDocs(q));
  let items = snap.docs.map(mapDoc);

  if (trimmed) {
    const qLower = trimmed.toLowerCase();
    items = items.filter(
      (a) =>
        (a.title || "").toLowerCase().includes(qLower) ||
        (a.subtitle || "").toLowerCase().includes(qLower) ||
        (a.location || "").toLowerCase().includes(qLower) ||
        (a.tags || []).some((t) => String(t).toLowerCase().includes(qLower))
    );
  }

  return {
    items: items.slice(0, pageSize),
    lastDoc: snap.docs[snap.docs.length - 1] || null,
    hasMore: snap.docs.length >= pageSize,
    engine: "firestore-indexed"
  };
}

/* ---------------- ADMIN CRUD OPERATIONS ---------------- */

export async function fetchAdminNews({
  status = "",
  categoryId = "",
  reporterId = "",
  pageSize = 15,
  cursor = null
} = {}) {
  const constraints = [];
  if (status) constraints.push(where("status", "==", status));
  if (categoryId) constraints.push(where("categoryId", "==", categoryId));
  if (reporterId) constraints.push(where("reporterId", "==", reporterId));
  constraints.push(orderBy("createdAt", "desc"));
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(pageSize));

  const q = query(collection(db, NEWS_COL), ...constraints);
  const snap = await withRetry(() => getDocs(q));
  return {
    items: snap.docs.map(mapDoc),
    lastDoc: snap.docs[snap.docs.length - 1] || null,
    hasMore: snap.docs.length === pageSize
  };
}

export async function fetchAdminArticleById(id) {
  const snap = await withRetry(() => getDoc(doc(db, NEWS_COL, id)));
  return snap.exists() ? mapDoc(snap) : null;
}

export async function createNewsArticle(payload) {
  const baseSlug = generateSlug(payload.slug || payload.title);
  const uniqueSlug = await ensureUniqueSlug(baseSlug);
  const cleanContent = sanitizeHtml(payload.content || "");
  const isPublished = payload.status === "published";

  const docData = {
    title: payload.title.trim(),
    subtitle: (payload.subtitle || "").trim(),
    slug: uniqueSlug,
    categoryId: payload.categoryId,
    featuredImage: payload.featuredImage || "",
    thumbnailImage: payload.thumbnailImage || payload.featuredImage || "",
    imageCaption: (payload.imageCaption || "").trim(),
    videoUrl: (payload.videoUrl || "").trim(),
    content: cleanContent,
    reporterId: payload.reporterId || "",
    reporterName: (payload.reporterName || "KeralaPulse Desk").trim(),
    location: (payload.location || "").trim(),
    tags: Array.isArray(payload.tags) ? payload.tags.map((t) => t.trim().toLowerCase()).filter(Boolean) : [],
    seoTitle: (payload.seoTitle || payload.title).trim(),
    seoDescription: (payload.seoDescription || payload.subtitle || "").trim(),
    status: payload.status || "draft",
    isBreaking: Boolean(payload.isBreaking),
    isFeatured: Boolean(payload.isFeatured),
    isSpecialReport: Boolean(payload.isSpecialReport),
    views: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    publishedAt: isPublished ? serverTimestamp() : null,
    scheduledAt: payload.scheduledAt ? Timestamp.fromDate(new Date(payload.scheduledAt)) : null
  };

  const ref = await addDoc(collection(db, NEWS_COL), docData);
  clearCacheByPrefix("news_");
  return { id: ref.id, ...docData };
}

export async function updateNewsArticle(id, payload) {
  const updateData = {
    updatedAt: serverTimestamp()
  };

  if (payload.title !== undefined) updateData.title = payload.title.trim();
  if (payload.subtitle !== undefined) updateData.subtitle = payload.subtitle.trim();
  if (payload.slug !== undefined) updateData.slug = await ensureUniqueSlug(generateSlug(payload.slug), id);
  if (payload.categoryId !== undefined) updateData.categoryId = payload.categoryId;
  if (payload.featuredImage !== undefined) updateData.featuredImage = payload.featuredImage;
  if (payload.thumbnailImage !== undefined) updateData.thumbnailImage = payload.thumbnailImage;
  if (payload.imageCaption !== undefined) updateData.imageCaption = payload.imageCaption.trim();
  if (payload.videoUrl !== undefined) updateData.videoUrl = payload.videoUrl.trim();
  if (payload.content !== undefined) updateData.content = sanitizeHtml(payload.content);
  if (payload.reporterId !== undefined) updateData.reporterId = payload.reporterId;
  if (payload.reporterName !== undefined) updateData.reporterName = payload.reporterName.trim();
  if (payload.location !== undefined) updateData.location = payload.location.trim();
  if (payload.tags !== undefined) {
    updateData.tags = payload.tags.map((t) => t.trim().toLowerCase()).filter(Boolean);
  }
  if (payload.seoTitle !== undefined) updateData.seoTitle = payload.seoTitle.trim();
  if (payload.seoDescription !== undefined) updateData.seoDescription = payload.seoDescription.trim();
  if (payload.isBreaking !== undefined) updateData.isBreaking = Boolean(payload.isBreaking);
  if (payload.isFeatured !== undefined) updateData.isFeatured = Boolean(payload.isFeatured);
  if (payload.isSpecialReport !== undefined) updateData.isSpecialReport = Boolean(payload.isSpecialReport);

  if (payload.status !== undefined) {
    updateData.status = payload.status;
    if (payload.status === "published" && !payload.preservePublishedAt) {
      updateData.publishedAt = serverTimestamp();
    }
    if (payload.status === "scheduled" && payload.scheduledAt) {
      updateData.scheduledAt = Timestamp.fromDate(new Date(payload.scheduledAt));
    }
  }

  await updateDoc(doc(db, NEWS_COL, id), updateData);
  clearCacheByPrefix("news_");
  clearCacheByPrefix("breaking_");
}

export async function deleteNewsArticle(id) {
  await deleteDoc(doc(db, NEWS_COL, id));
  clearCacheByPrefix("news_");
}

async function ensureUniqueSlug(slug, excludeId = null) {
  const q = query(collection(db, NEWS_COL), where("slug", "==", slug), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) return slug;
  if (excludeId && snap.docs[0].id === excludeId) return slug;
  return `${slug}-${Date.now().toString(36).slice(-4)}`;
}
