const admin = require("firebase-admin");
const { onRequest } = require("firebase-functions/v2/https");

const SITE_URL = process.env.SITE_URL || "https://newspaper-390bc.web.app";
const DEFAULT_OG_IMAGE = `${SITE_URL}/public/assets/images/og-default.svg`;

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Server-rendered article wrapper for social crawlers (WhatsApp, Facebook, Telegram, Twitter)
 * and search engines. Hydrates full client interactive article UI.
 */
exports.ssrNews = onRequest(async (req, res) => {
  const slug = decodeURIComponent((req.path || "").replace(/^\/news\/?/, "").split("/")[0] || req.query.slug || "");

  if (!slug) {
    res.redirect(302, "/");
    return;
  }

  const db = admin.firestore();
  let article = null;

  const snap = await db
    .collection("news")
    .where("status", "==", "published")
    .where("slug", "==", slug)
    .limit(1)
    .get();

  if (!snap.empty) {
    article = { id: snap.docs[0].id, ...snap.docs[0].data() };
  } else {
    const byId = await db.collection("news").doc(slug).get();
    if (byId.exists && byId.data().status === "published") {
      article = { id: byId.id, ...byId.data() };
    }
  }

  if (!article) {
    res.status(404).set("Cache-Control", "public, max-age=30").send(`<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>Article Not Found | KeralaPulse</title>
<meta name="robots" content="noindex"></head>
<body style="font-family:sans-serif;text-align:center;padding:3rem;">
<h1>Article Not Found</h1><p>This story is unavailable or unpublished.</p>
<a href="/">Return to KeralaPulse Home</a></body></html>`);
    return;
  }

  const title = escapeHtml(article.seoTitle || article.title);
  const desc = escapeHtml(article.seoDescription || article.subtitle || "Read full story on KeralaPulse News.");
  const image = escapeHtml(article.featuredImage || DEFAULT_OG_IMAGE);
  const canonical = `${SITE_URL}/news/${encodeURIComponent(article.slug || article.id)}`;
  const publishedIso = article.publishedAt?.toDate ? article.publishedAt.toDate().toISOString() : new Date().toISOString();
  const modifiedIso = article.updatedAt?.toDate ? article.updatedAt.toDate().toISOString() : publishedIso;

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "mainEntityOfPage": { "@type": "WebPage", "@id": canonical },
    "headline": article.title,
    "description": article.seoDescription || article.subtitle || "",
    "image": [article.featuredImage || DEFAULT_OG_IMAGE],
    "datePublished": publishedIso,
    "dateModified": modifiedIso,
    "author": { "@type": "Person", "name": article.reporterName || "KeralaPulse Desk" },
    "publisher": {
      "@type": "Organization",
      "name": "KeralaPulse News",
      "logo": { "@type": "ImageObject", "url": `${SITE_URL}/public/assets/icons/favicon.svg` }
    }
  });

  res.set("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=600");
  res.status(200).send(`<!DOCTYPE html>
<html lang="ml">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} | KeralaPulse News</title>
  <meta name="description" content="${desc}">
  <link rel="canonical" href="${canonical}">
  <meta property="og:site_name" content="KeralaPulse News">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${desc}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${image}">
  <meta property="article:published_time" content="${publishedIso}">
  <meta property="article:modified_time" content="${modifiedIso}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${desc}">
  <meta name="twitter:image" content="${image}">
  <script type="application/ld+json">${jsonLd}</script>
  <link rel="icon" type="image/svg+xml" href="/public/assets/icons/favicon.svg">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=Noto+Sans+Malayalam:wght@400;600;700;800&display=swap" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
  <link rel="stylesheet" href="/css/main.css">
  <link rel="stylesheet" href="/css/responsive.css">
  <link rel="stylesheet" href="/css/mobile.css">
  <link rel="stylesheet" href="/css/news.css">
</head>
<body>
  <div id="kp-header-root"></div>
  <main id="main-content" class="container my-4">
    <div id="ad-article-top" class="mb-4"></div>
    <div class="row g-4">
      <div class="col-lg-8">
        <article id="kp-article-root">
          <h1 class="kp-article-headline">${title}</h1>
          <p class="kp-article-subtitle">${desc}</p>
        </article>
        <section class="mt-5">
          <div class="kp-section-head"><h2 class="kp-section-title">Related Stories</h2></div>
          <div class="row row-cols-1 row-cols-md-3 g-3" id="kp-related-grid"></div>
        </section>
      </div>
      <aside class="col-lg-4">
        <div class="sticky-lg-top" style="top: 90px;">
          <div id="ad-article-sidebar" class="mb-4"></div>
          <section class="bg-light border rounded-3 p-3">
            <div class="kp-section-head"><h2 class="kp-section-title">Trending</h2></div>
            <div id="kp-article-trending"></div>
          </section>
        </div>
      </aside>
    </div>
  </main>
  <div id="kp-footer-root"></div>
  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
  <script type="module" src="/js/pages/news-details.js"></script>
</body>
</html>`);
});

/**
 * XML Sitemap for published articles and homepage.
 */
exports.sitemapXml = onRequest(async (_req, res) => {
  const db = admin.firestore();
  const snap = await db
    .collection("news")
    .where("status", "==", "published")
    .orderBy("publishedAt", "desc")
    .limit(500)
    .get();

  const urls = snap.docs
    .map((d) => {
      const data = d.data();
      const loc = `${SITE_URL}/news/${encodeURIComponent(data.slug || d.id)}`;
      const lastmod = data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : new Date().toISOString();
      return `<url><loc>${escapeHtml(loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>hourly</changefreq><priority>0.8</priority></url>`;
    })
    .join("");

  res.set("Content-Type", "application/xml");
  res.set("Cache-Control", "public, max-age=300, s-maxage=900");
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE_URL}/</loc><changefreq>always</changefreq><priority>1.0</priority></url>
  ${urls}
</urlset>`);
});

/**
 * Google News Sitemap (last 48 hours of published articles).
 */
exports.newsSitemapXml = onRequest(async (_req, res) => {
  const db = admin.firestore();
  const cutoff = admin.firestore.Timestamp.fromDate(new Date(Date.now() - 48 * 3600 * 1000));
  const snap = await db
    .collection("news")
    .where("status", "==", "published")
    .where("publishedAt", ">=", cutoff)
    .orderBy("publishedAt", "desc")
    .limit(200)
    .get();

  const items = snap.docs
    .map((d) => {
      const data = d.data();
      const loc = `${SITE_URL}/news/${encodeURIComponent(data.slug || d.id)}`;
      const pubDate = data.publishedAt?.toDate ? data.publishedAt.toDate().toISOString() : new Date().toISOString();
      return `<url>
        <loc>${escapeHtml(loc)}</loc>
        <news:news>
          <news:publication><news:name>KeralaPulse News</news:name><news:language>ml</news:language></news:publication>
          <news:publication_date>${pubDate}</news:publication_date>
          <news:title>${escapeHtml(data.title)}</news:title>
        </news:news>
      </url>`;
    })
    .join("");

  res.set("Content-Type", "application/xml");
  res.set("Cache-Control", "public, max-age=180, s-maxage=600");
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
  ${items}
</urlset>`);
});
