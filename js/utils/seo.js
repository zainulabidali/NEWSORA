import { DEFAULT_OG_IMAGE } from "./helpers.js";

function upsertMeta(attrName, attrValue, content) {
  if (!content) return;
  let el = document.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLink(rel, href) {
  if (!href) return;
  let el = document.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

/**
 * Update document title, canonical URL, Open Graph, and Twitter Card metadata.
 */
export function updatePageSeo({
  title,
  description,
  canonicalUrl,
  image,
  type = "website",
  publishedTime,
  modifiedTime,
  section
}) {
  const siteName = "KeralaPulse News";
  const fullTitle = title ? `${title} | ${siteName}` : siteName;
  const desc = description || "KeralaPulse - Independent Malayalam and English breaking news, Kerala, India, World, Business, and Sports.";
  const imgUrl = image ? new URL(image, window.location.origin).href : new URL(DEFAULT_OG_IMAGE, window.location.origin).href;
  const canonical = canonicalUrl || window.location.href;

  document.title = fullTitle;
  upsertMeta("name", "description", desc);
  upsertLink("canonical", canonical);

  // Open Graph
  upsertMeta("property", "og:site_name", siteName);
  upsertMeta("property", "og:type", type);
  upsertMeta("property", "og:title", title || siteName);
  upsertMeta("property", "og:description", desc);
  upsertMeta("property", "og:url", canonical);
  upsertMeta("property", "og:image", imgUrl);

  // Twitter Cards
  upsertMeta("name", "twitter:card", "summary_large_image");
  upsertMeta("name", "twitter:title", title || siteName);
  upsertMeta("name", "twitter:description", desc);
  upsertMeta("name", "twitter:image", imgUrl);

  if (publishedTime) upsertMeta("property", "article:published_time", publishedTime);
  if (modifiedTime) upsertMeta("property", "article:modified_time", modifiedTime);
  if (section) upsertMeta("property", "article:section", section);
}

/**
 * Inject NewsArticle and BreadcrumbList JSON-LD structured data.
 */
export function injectNewsStructuredData(article, categoryName = "News") {
  const existing = document.getElementById("kp-jsonld-article");
  if (existing) existing.remove();

  const publishedIso = article.publishedAt?.toDate
    ? article.publishedAt.toDate().toISOString()
    : article.publishedAt || new Date().toISOString();
  const modifiedIso = article.updatedAt?.toDate
    ? article.updatedAt.toDate().toISOString()
    : publishedIso;

  const canonical = `${window.location.origin}/news/${encodeURIComponent(article.slug || article.id)}`;
  const imageUrl = article.featuredImage || new URL(DEFAULT_OG_IMAGE, window.location.origin).href;

  const payload = [
    {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      "mainEntityOfPage": { "@type": "WebPage", "@id": canonical },
      "headline": article.title,
      "description": article.seoDescription || article.subtitle || "",
      "image": [imageUrl],
      "datePublished": publishedIso,
      "dateModified": modifiedIso,
      "author": {
        "@type": "Person",
        "name": article.reporterName || "KeralaPulse Desk"
      },
      "publisher": {
        "@type": "Organization",
        "name": "KeralaPulse News",
        "logo": {
          "@type": "ImageObject",
          "url": `${window.location.origin}/public/assets/icons/favicon.svg`
        }
      },
      "articleSection": categoryName
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": `${window.location.origin}/` },
        { "@type": "ListItem", "position": 2, "name": categoryName, "item": `${window.location.origin}/category.html?slug=${encodeURIComponent(article.categoryId || "")}` },
        { "@type": "ListItem", "position": 3, "name": article.title, "item": canonical }
      ]
    }
  ];

  const script = document.createElement("script");
  script.id = "kp-jsonld-article";
  script.type = "application/ld+json";
  script.textContent = JSON.stringify(payload);
  document.head.appendChild(script);
}
