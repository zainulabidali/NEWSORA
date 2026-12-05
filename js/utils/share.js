import { showToast } from "./helpers.js";

/**
 * Bind social sharing actions (WhatsApp, Facebook, Telegram, Copy, Native Share).
 */
export function buildShareUrls({ title, url }) {
  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(title);
  return {
    whatsapp: `https://api.whatsapp.com/send?text=${encodedText}%20${encodedUrl}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`
  };
}

export async function copyArticleLink(url) {
  try {
    await navigator.clipboard.writeText(url);
    showToast("Article link copied to clipboard!", "success");
  } catch {
    showToast("Could not copy link automatically.", "warning");
  }
}

export async function nativeShare({ title, text, url }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return true;
    } catch {
      return false;
    }
  }
  await copyArticleLink(url);
  return false;
}
