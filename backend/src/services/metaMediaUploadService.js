
const axios = require("axios");

const GRAPH_API_VERSION = "v23.0";

/**
 * Downloads a publicly accessible file and uploads it to Meta's
 * Resumable Upload API, returning a media handle usable in
 * `example.header_handle` for template submission.
 *
 * @param {string} fileUrl - Public URL of the sample image/video/document.
 * @returns {Promise<{ success: boolean, handle?: string, error?: string }>}
 */
const uploadHeaderMediaToMeta = async (fileUrl) => {
  try {
    if (!fileUrl || typeof fileUrl !== "string" || !fileUrl.trim()) {
      return {
        success: false,
        error: "No header media URL was provided.",
      };
    }

    if (!process.env.META_APP_ID) {
      return {
        success: false,
        error: "META_APP_ID is not configured on the server.",
      };
    }

    if (!process.env.META_SYSTEM_USER_TOKEN) {
      return {
        success: false,
        error: "META_SYSTEM_USER_TOKEN is not configured on the server.",
      };
    }

    // --------------------------------------------------------
    // STEP 1: DOWNLOAD THE SOURCE FILE
    // --------------------------------------------------------

    // 👈 NEW: be forgiving about how the URL was pasted in — strip
    // surrounding whitespace/quotes, and add a scheme if someone left
    // off "https://" (a very common copy-paste slip).
    let cleanedUrl = fileUrl
      .trim()
      .replace(/^['"<]+|['">]+$/g, "");

    if (!/^https?:\/\//i.test(cleanedUrl)) {
      cleanedUrl = `https://${cleanedUrl}`;
    }

    try {
      // Throws if this still isn't a structurally valid URL, so we can
      // give a precise error instead of letting axios fail generically.
      // eslint-disable-next-line no-new
      new URL(cleanedUrl);
    } catch (urlError) {
      return {
        success: false,
        error: `"${fileUrl}" is not a valid URL. Paste the full public link, including https://, e.g. https://res.cloudinary.com/your-cloud/image/upload/v123/sample.jpg`,
      };
    }

    let fileResponse;

    try {
      fileResponse = await axios.get(cleanedUrl, {
        responseType: "arraybuffer",
      });
    } catch (downloadError) {
      return {
        success: false,
        error: `Could not download the header media from the URL provided: ${
          downloadError.response?.status
            ? `Meta/server returned HTTP ${downloadError.response.status}`
            : downloadError.message
        }`,
      };
    }

    const fileBuffer = Buffer.from(fileResponse.data);

    const contentType =
      fileResponse.headers?.["content-type"] || "image/jpeg";

    if (fileBuffer.length === 0) {
      return {
        success: false,
        error: "The downloaded header media file is empty.",
      };
    }

    // --------------------------------------------------------
    // STEP 2: START THE UPLOAD SESSION
    // --------------------------------------------------------

    let sessionResponse;

    try {
      sessionResponse = await axios.post(
        `https://graph.facebook.com/${GRAPH_API_VERSION}/${process.env.META_APP_ID}/uploads`,
        null,
        {
          params: {
            file_length: fileBuffer.length,
            file_type: contentType,
            access_token: process.env.META_SYSTEM_USER_TOKEN,
          },
        }
      );
    } catch (sessionError) {
      return {
        success: false,
        error:
          sessionError.response?.data?.error?.message ||
          sessionError.message ||
          "Failed to start Meta upload session.",
      };
    }

    const uploadSessionId = sessionResponse.data?.id;

    if (!uploadSessionId) {
      return {
        success: false,
        error: "Meta did not return an upload session id.",
      };
    }

    // --------------------------------------------------------
    // STEP 3: UPLOAD THE FILE BYTES
    // --------------------------------------------------------

    let uploadResponse;

    try {
      uploadResponse = await axios.post(
        `https://graph.facebook.com/${GRAPH_API_VERSION}/${uploadSessionId}`,
        fileBuffer,
        {
          headers: {
            Authorization: `OAuth ${process.env.META_SYSTEM_USER_TOKEN}`,
            file_offset: 0,
            "Content-Type": "application/octet-stream",
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity,
        }
      );
    } catch (uploadError) {
      return {
        success: false,
        error:
          uploadError.response?.data?.error?.message ||
          uploadError.message ||
          "Failed to upload header media bytes to Meta.",
      };
    }

    const handle = uploadResponse.data?.h;

    if (!handle) {
      return {
        success: false,
        error: "Meta did not return a media handle for the uploaded file.",
      };
    }

    return { success: true, handle };
  } catch (error) {
    console.error(
      "META MEDIA UPLOAD ERROR:",
      error.response?.data || error.message
    );

    return {
      success: false,
      error: error.response?.data?.error?.message || error.message,
    };
  }
};

module.exports = { uploadHeaderMediaToMeta };