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
  Timestamp
} from "../firebase/firestore.js";
import { getCachedData, setCachedData, clearCacheByPrefix } from "../utils/helpers.js";

const ADS_COL = "advertisements";

export const AD_PLACEMENTS = [
  { id: "home_top", label: "Homepage Top Banner" },
  { id: "home_between", label: "Homepage Between Articles" },
  { id: "article_top", label: "Article Top" },
  { id: "article_middle", label: "Article Middle" },
  { id: "article_bottom", label: "Article Bottom" },
  { id: "desktop_sidebar", label: "Desktop Sidebar" },
  { id: "mobile_banner", label: "Mobile Banner" },
  { id: "footer", label: "Footer Banner" }
];

export async function fetchActiveAdForPlacement(placement) {
  const cacheKey = `ad_${placement}`;
  const cached = getCachedData(cacheKey);
  if (cached !== null) return cached;

  try {
    const q = query(
      collection(db, ADS_COL),
      where("status", "==", "active"),
      where("placement", "==", placement),
      orderBy("priority", "desc"),
      limit(5)
    );
    const snap = await withRetry(() => getDocs(q));
    const now = Date.now();
    const validAd = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .find((ad) => {
        const start = ad.startDate?.toMillis ? ad.startDate.toMillis() : 0;
        const end = ad.endDate?.toMillis ? ad.endDate.toMillis() : Infinity;
        return now >= start && now <= end;
      }) || null;

    setCachedData(cacheKey, validAd || false, 120000);
    return validAd;
  } catch {
    return null;
  }
}

export async function fetchAllAds() {
  const q = query(collection(db, ADS_COL), orderBy("priority", "desc"), limit(50));
  const snap = await withRetry(() => getDocs(q));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function saveAd(id, payload) {
  const data = {
    title: payload.title.trim(),
    imageUrl: payload.imageUrl.trim(),
    targetUrl: payload.targetUrl.trim(),
    placement: payload.placement,
    campaignId: (payload.campaignId || "").trim(),
    priority: Number(payload.priority) || 1,
    status: payload.status || "active",
    adsenseCode: payload.adsenseCode || "",
    startDate: payload.startDate ? Timestamp.fromDate(new Date(payload.startDate)) : serverTimestamp(),
    endDate: payload.endDate ? Timestamp.fromDate(new Date(payload.endDate)) : null,
    updatedAt: serverTimestamp()
  };

  if (id) {
    await updateDoc(doc(db, ADS_COL, id), data);
  } else {
    data.createdAt = serverTimestamp();
    await addDoc(collection(db, ADS_COL), data);
  }
  clearCacheByPrefix("ad_");
}

export async function deleteAd(id) {
  await deleteDoc(doc(db, ADS_COL, id));
  clearCacheByPrefix("ad_");
}
