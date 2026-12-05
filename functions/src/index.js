const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp();
}

const { createAdminUser, setUserRole, publishScheduledNews, cleanupDeletedArticleMedia } = require("./news");
const { ssrNews, sitemapXml, newsSitemapXml } = require("./seo");
const { aggregateViewCounters } = require("./analytics");
const { processUploadedImage } = require("./image-processing");

exports.createAdminUser = createAdminUser;
exports.setUserRole = setUserRole;
exports.publishScheduledNews = publishScheduledNews;
exports.cleanupDeletedArticleMedia = cleanupDeletedArticleMedia;
exports.ssrNews = ssrNews;
exports.sitemapXml = sitemapXml;
exports.newsSitemapXml = newsSitemapXml;
exports.aggregateViewCounters = aggregateViewCounters;
exports.processUploadedImage = processUploadedImage;
