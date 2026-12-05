const admin = require("firebase-admin");
const { onObjectFinalized } = require("firebase-functions/v2/storage");
const path = require("path");
const os = require("os");
const fs = require("fs");
const sharp = require("sharp");

/**
 * Generate responsive WebP variants (large: 1200px, medium: 720px, thumbnail: 360px)
 * when an original image is uploaded under news/{newsId}/original/ or gallery/.
 */
exports.processUploadedImage = onObjectFinalized(async (event) => {
  const object = event.data;
  const filePath = object.name || "";
  const contentType = object.contentType || "";

  if (!contentType.startsWith("image/") || filePath.includes("/variants/")) {
    return;
  }
  if (!filePath.startsWith("news/") && !filePath.startsWith("gallery/")) {
    return;
  }

  const bucket = admin.storage().bucket(object.bucket);
  const fileName = path.basename(filePath, path.extname(filePath));
  const dirName = path.dirname(filePath);
  const tempInput = path.join(os.tmpdir(), path.basename(filePath));

  await bucket.file(filePath).download({ destination: tempInput });

  const sizes = [
    { name: "large", width: 1200 },
    { name: "medium", width: 720 },
    { name: "thumbnail", width: 360 }
  ];

  for (const size of sizes) {
    const outLocal = path.join(os.tmpdir(), `${fileName}_${size.name}.webp`);
    const outRemote = `${dirName}/variants/${size.name}/${fileName}.webp`;

    await sharp(tempInput)
      .resize({ width: size.width, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(outLocal);

    await bucket.upload(outLocal, {
      destination: outRemote,
      metadata: {
        contentType: "image/webp",
        cacheControl: "public, max-age=31536000, immutable"
      }
    });

    fs.unlinkSync(outLocal);
  }

  fs.unlinkSync(tempInput);
});
