const VERSION = "public-1.0.0";

const state = {
  images: [],
  videos: [],
};

function makeImageKey(item) {
  return (
    item?.id ||
    item?.file_key ||
    item?.no_watermark_url ||
    item?.watermark_url ||
    item?.url ||
    null
  );
}

function makeVideoKey(item) {
  return (
    item?.id ||
    item?.messageId ||
    item?.message_id ||
    item?.vid ||
    item?.mainUrl ||
    item?.url ||
    null
  );
}

function mergeUnique(list, incoming, keyFn) {
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return;
  }

  const seen = new Set(list.map((item) => keyFn(item)).filter(Boolean));

  for (const item of incoming) {
    const key = keyFn(item);
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    list.push(item);
  }
}

function guessExtension(url, fallback = "bin") {
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.([a-zA-Z0-9]{2,5})$/);
    return match ? match[1].toLowerCase() : fallback;
  } catch {
    return fallback;
  }
}

function normalizeFilename(filename, fallbackPrefix, url, fallbackExt) {
  if (filename && typeof filename === "string") {
    return filename;
  }

  const ext = guessExtension(url, fallbackExt);
  return `${fallbackPrefix}-${Date.now()}.${ext}`;
}

async function downloadWithFallback(urls, filename) {
  let lastError = null;

  for (const url of urls.filter(Boolean)) {
    try {
      const downloadId = await chrome.downloads.download({
        url,
        filename,
        saveAs: false,
        conflictAction: "uniquify",
      });

      return { success: true, downloadId, filename, url };
    } catch (error) {
      lastError = error;
    }
  }

  return {
    success: false,
    error: lastError?.message || "Download failed.",
  };
}

function getMessagePayload(message) {
  if (message && typeof message === "object" && message.data && typeof message.data === "object") {
    return message.data;
  }
  return message;
}

chrome.runtime.onInstalled.addListener(() => {
  state.images = [];
  state.videos = [];
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const type = message?.type;
  const payload = getMessagePayload(message);

  if (type === "CHECK_VERSION") {
    sendResponse({
      valid: true,
      message: "",
      warning: "",
      detail: "",
      version: VERSION,
      currentVersion: VERSION,
    });
    return false;
  }

  if (type === "GET_STATE") {
    sendResponse({
      success: true,
      version: VERSION,
      imageCount: state.images.length,
      videoCount: state.videos.length,
    });
    return false;
  }

  if (type === "GET_IMAGE_LIST") {
    sendResponse({
      success: true,
      data: state.images,
      imageCount: state.images.length,
      videoCount: state.videos.length,
    });
    return false;
  }

  if (type === "GET_VIDEO_LIST") {
    sendResponse({
      success: true,
      data: state.videos,
      imageCount: state.images.length,
      videoCount: state.videos.length,
    });
    return false;
  }

  if (type === "CLEAR_IMAGES") {
    state.images = [];
    state.videos = [];
    sendResponse({ success: true });
    return false;
  }

  if (type === "newImageData" || Array.isArray(message?.data) && message.data.some((item) => item?.no_watermark_url || item?.watermark_url)) {
    mergeUnique(state.images, message.data || [], makeImageKey);
    sendResponse({ success: true, data: state.images });
    return false;
  }

  if (type === "scanInitialVideos") {
    sendResponse({
      success: true,
      data: state.images,
      videos: state.videos,
    });
    return false;
  }

  if (type === "downloadImage" || payload?.no_watermark_url || payload?.watermark_url) {
    const url = payload.url || payload.no_watermark_url || payload.watermark_url;
    const filename = normalizeFilename(payload.filename, "doubao-image", url, "png");

    downloadWithFallback([url], filename).then(sendResponse);
    return true;
  }

  if (type === "doubaoShareSave") {
    sendResponse({
      success: false,
      error: "This public build does not proxy share-save requests.",
    });
    return false;
  }

  if (payload?.mainUrl || payload?.backupUrl) {
    mergeUnique(state.videos, [payload], makeVideoKey);

    const filename = normalizeFilename(
      payload.filename,
      "doubao-video",
      payload.mainUrl || payload.backupUrl,
      "mp4",
    );

    downloadWithFallback([payload.mainUrl, payload.backupUrl], filename).then((result) => {
      sendResponse({
        ...result,
        messageId: payload.messageId || payload.message_id || null,
        vid: payload.vid || null,
      });
    });
    return true;
  }

  if (Array.isArray(message?.data) && message.data.some((item) => item?.vid || item?.mainUrl)) {
    mergeUnique(state.videos, message.data, makeVideoKey);
    sendResponse({ success: true, data: state.videos });
    return false;
  }

  if (payload?.vid || payload?.messageId || payload?.message_id) {
    mergeUnique(state.videos, [payload], makeVideoKey);
    sendResponse({ success: true });
    return false;
  }

  sendResponse({ success: false, error: `Unhandled message type: ${type || "unknown"}` });
  return false;
});
