const multer = require("multer");

// ============================================================
// TEMPLATE HEADER SAMPLE - VIDEO / DOCUMENT UPLOAD
// ============================================================
// Separate from uploadMiddleware.js (which stays image-only and is
// shared with campaign images), so nothing that already works changes.
//
// Meta accepts, for a template header sample:
//   VIDEO     MP4 (H.264 video + AAC audio)   up to 16 MB
//   DOCUMENT  PDF                              up to 100 MB at Meta;
//             capped at 10 MB here because the file is held in memory
//             and Cloudinary's free plan stores raw files up to 10 MB.
//             Raise maxBytes below if your Cloudinary plan allows more.

const MB = 1024 * 1024;

const HEADER_MEDIA_RULES = {
  VIDEO: {
    mimeTypes: ["video/mp4"],
    maxBytes: 16 * MB,
    label: "an MP4 video up to 16 MB",
  },
  DOCUMENT: {
    mimeTypes: ["application/pdf"],
    maxBytes: 10 * MB,
    label: "a PDF up to 10 MB",
  },
};

const ALL_MIME_TYPES = Object.values(HEADER_MEDIA_RULES).flatMap(
  (rule) => rule.mimeTypes
);

const largestLimit = Math.max(
  ...Object.values(HEADER_MEDIA_RULES).map((rule) => rule.maxBytes)
);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: largestLimit },
  fileFilter: (req, file, cb) => {
    if (ALL_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only MP4 videos and PDF documents are allowed."), false);
    }
  },
});

// Wraps multer so upload problems come back as a clean 400 message
// (instead of a generic server error).
const uploadHeaderMedia = (req, res, next) => {
  upload.single("headerMedia")(req, res, (error) => {
    if (!error) return next();

    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "File is too large. Video: MP4 up to 16 MB. Document: PDF up to 10 MB."
        : error.message || "File upload failed.";

    return res.status(400).json({ success: false, message });
  });
};

module.exports = { uploadHeaderMedia, HEADER_MEDIA_RULES };