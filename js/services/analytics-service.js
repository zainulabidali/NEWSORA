import {
  db,
  withRetry,
  collection,
  doc,
  getDocs,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
  getCountFromServer
} from "../firebase/firestore.js";

/**
 * Batched Analytics Queue:
 * Avoids writing directly to a single news/{id} counter on every page view.
 * Events are buffered and flushed to `viewCounters` (or Cloud Function aggregator).
 */
const eventQueue = [];
let flushTimer = null;

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(flushAnalyticsQueue, 3500);
}

export function trackArticleView(articleId, categoryId = "") {
  if (!articleId) return;
  const seenKey = `kp_viewed_${articleId}`;
  if (sessionStorage.getItem(seenKey)) return;
  sessionStorage.setItem(seenKey, "1");

  eventQueue.push({ type: "article_view", targetId: articleId, categoryId, ts: Date.now() });
  scheduleFlush();
}

export function trackAdEvent(adId, eventType = "impression") {
  if (!adId) return;
  eventQueue.push({ type: `ad_${eventType}`, targetId: adId, ts: Date.now() });
  scheduleFlush();
}

export async function flushAnalyticsQueue() {
  flushTimer = null;
  if (!eventQueue.length) return;
  const batchEvents = eventQueue.splice(0, 20);
  try {
    await addDoc(collection(db, "viewCounters"), {
      events: batchEvents,
      createdAt: serverTimestamp()
    });
  } catch {
    // Non-blocking analytics failure
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (eventQueue.length) flushAnalyticsQueue();
  });
}

/**
 * Fetch dashboard summary counts using Firestore aggregation (getCountFromServer)
 * instead of downloading entire collections.
 */
export async function fetchDashboardMetrics() {
  const newsCol = collection(db, "news");
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayTs = Timestamp.fromDate(startOfToday);

  const recentQ = query(newsCol, orderBy("createdAt", "desc"), limit(5));
  const topQ = query(newsCol, where("status", "==", "published"), orderBy("views", "desc"), limit(5));
  const dailyQ = query(collection(db, "analyticsDaily"), orderBy("date", "desc"), limit(7));

  const results = await Promise.allSettled([
    withRetry(() => getCountFromServer(query(newsCol, where("status", "==", "published")))),
    withRetry(() => getCountFromServer(query(newsCol, where("status", "==", "draft")))),
    withRetry(() => getCountFromServer(query(newsCol, where("status", "==", "scheduled")))),
    withRetry(() => getCountFromServer(query(newsCol, where("status", "==", "published"), where("publishedAt", ">=", todayTs), orderBy("publishedAt", "desc")))),
    withRetry(() => getCountFromServer(query(newsCol, where("status", "==", "published"), where("isBreaking", "==", true)))),
    withRetry(() => getCountFromServer(query(newsCol, where("status", "==", "published"), where("isFeatured", "==", true)))),
    withRetry(() => getCountFromServer(query(collection(db, "advertisements"), where("status", "==", "active")))),
    withRetry(() => getDocs(recentQ)),
    withRetry(() => getDocs(topQ)),
    withRetry(() => getDocs(dailyQ))
  ]);

  const errors = [];
  const countOrZero = (res, label) => {
    if (res.status === "fulfilled") return res.value.data().count;
    errors.push(`${label}: ${res.reason?.message || "query failed"}`);
    return 0;
  };
  const docsOrEmpty = (res, label) => {
    if (res.status === "fulfilled") return res.value.docs.map((d) => ({ id: d.id, ...d.data() }));
    errors.push(`${label}: ${res.reason?.message || "query failed"}`);
    return [];
  };

  return {
    publishedCount: countOrZero(results[0], "Published count"),
    draftCount: countOrZero(results[1], "Draft count"),
    scheduledCount: countOrZero(results[2], "Scheduled count"),
    todayCount: countOrZero(results[3], "Today's count"),
    breakingCount: countOrZero(results[4], "Breaking count"),
    featuredCount: countOrZero(results[5], "Featured count"),
    activeAdsCount: countOrZero(results[6], "Active ads"),
    recentArticles: docsOrEmpty(results[7], "Recent articles"),
    topArticles: docsOrEmpty(results[8], "Top articles"),
    dailyStats: docsOrEmpty(results[9], "Daily analytics").reverse(),
    errors
  };
}
