const admin = require("firebase-admin");
const { onSchedule } = require("firebase-functions/v2/scheduler");

/**
 * Server-side analytics aggregation:
 * Drains batched viewCounters documents and atomically increments article views
 * and analyticsDaily/{YYYY-MM-DD} without creating hot-document write contention.
 */
exports.aggregateViewCounters = onSchedule("every 5 minutes", async () => {
  const db = admin.firestore();
  const snap = await db.collection("viewCounters").limit(100).get();
  if (snap.empty) return;

  const articleCounts = new Map();
  const adImpressions = new Map();
  const adClicks = new Map();
  let totalViews = 0;

  snap.docs.forEach((docSnap) => {
    const events = docSnap.data().events || [];
    for (const ev of events) {
      if (ev.type === "article_view" && ev.targetId) {
        articleCounts.set(ev.targetId, (articleCounts.get(ev.targetId) || 0) + 1);
        totalViews += 1;
      } else if (ev.type === "ad_impression" && ev.targetId) {
        adImpressions.set(ev.targetId, (adImpressions.get(ev.targetId) || 0) + 1);
      } else if (ev.type === "ad_click" && ev.targetId) {
        adClicks.set(ev.targetId, (adClicks.get(ev.targetId) || 0) + 1);
      }
    }
  });

  const batch = db.batch();
  const todayStr = new Date().toISOString().slice(0, 10);

  for (const [articleId, count] of articleCounts.entries()) {
    batch.update(db.collection("news").doc(articleId), {
      views: admin.firestore.FieldValue.increment(count)
    });
  }

  for (const [adId, count] of adImpressions.entries()) {
    batch.update(db.collection("advertisements").doc(adId), {
      impressions: admin.firestore.FieldValue.increment(count)
    });
  }

  for (const [adId, count] of adClicks.entries()) {
    batch.update(db.collection("advertisements").doc(adId), {
      clicks: admin.firestore.FieldValue.increment(count)
    });
  }

  if (totalViews > 0) {
    batch.set(
      db.collection("analyticsDaily").doc(todayStr),
      {
        date: todayStr,
        views: admin.firestore.FieldValue.increment(totalViews),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      },
      { merge: true }
    );
  }

  snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
  await batch.commit();
});
