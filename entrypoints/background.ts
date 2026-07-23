import { getFreshCoverUrl } from "@/utils/cover";
import type { XHSHistoryItem } from "@/utils/types";

export default defineBackground(() => {
  console.log("[XHS History] Background script loaded");

  browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log("[XHS History] Received message:", request);

    switch (request.action) {
      case "saveHistory":
        handleSaveHistory(request.data)
          .then(() => sendResponse({ success: true }))
          .catch((error) => sendResponse({ success: false, error: error.message }));
        return true;

      case "saveHistoryFast":
        handleSaveMinimalHistory(request.data)
          .then(() => sendResponse({ success: true }))
          .catch((error) => sendResponse({ success: false, error: error.message }));
        return true;

      case "getHistory":
        handleGetHistory(request.params)
          .then((result) => sendResponse({ success: true, data: result }))
          .catch((error) => sendResponse({ success: false, error: error.message }));
        return true;

      case "getTotalCount":
        handleGetTotalCount()
          .then((count) => sendResponse({ success: true, count }))
          .catch((error) => sendResponse({ success: false, error: error.message }));
        return true;

      case "deleteHistory":
        handleDeleteHistory(request.postId)
          .then(() => sendResponse({ success: true }))
          .catch((error) => sendResponse({ success: false, error: error.message }));
        return true;

      case "clearHistory":
        handleClearHistory()
          .then(() => sendResponse({ success: true }))
          .catch((error) => sendResponse({ success: false, error: error.message }));
        return true;

      case "refreshHistoryCover":
        handleRefreshHistoryCover(request.data)
          .then((coverUrl) => sendResponse({ success: true, coverUrl }))
          .catch((error) => sendResponse({ success: false, error: error.message }));
        return true;

      default:
        sendResponse({ success: false, error: "Unknown action" });
    }
  });
});

async function handleSaveHistory(data: XHSHistoryItem) {
  if (!data?.postId || !data?.postUrl) {
    throw new Error("History item is missing postId or postUrl");
  }

  const { getHistoryItem, saveHistoryItem, updateHistoryCover } = await import("@/utils/db");
  const existingItem = await getHistoryItem(data.postId);
  await saveHistoryItem({
    ...data,
    // The saved URL is the source of truth. Keep an existing cover only as a display fallback.
    coverUrl: existingItem?.coverUrl || "",
    imageUrls: existingItem?.imageUrls,
  });

  try {
    const coverUrl = await getFreshCoverUrl(data.postUrl);
    await updateHistoryCover(data.postId, coverUrl);
    console.log("[XHS History] History saved with refreshed cover:", data.postId);
  } catch (error) {
    console.warn("[XHS History] History saved without a refreshed cover:", data.postId, error);
  }
}

async function handleSaveMinimalHistory(data: XHSHistoryItem) {
  if (!data?.postId || !data?.postUrl) {
    throw new Error("History item is missing postId or postUrl");
  }

  const { getHistoryItem, saveHistoryItem } = await import("@/utils/db");
  const existingItem = await getHistoryItem(data.postId);

  await saveHistoryItem({
    ...data,
    // A redirect-safe write must not replace details collected during an earlier visit.
    title: existingItem?.title || data.title,
    authorId: existingItem?.authorId || data.authorId,
    authorName: existingItem?.authorName || data.authorName,
    authorAvatar: existingItem?.authorAvatar || data.authorAvatar,
    coverUrl: existingItem?.coverUrl || "",
    imageUrls: existingItem?.imageUrls,
    mediaType: existingItem?.mediaType || data.mediaType,
    likedCount: existingItem?.likedCount,
    collectCount: existingItem?.collectCount,
    commentCount: existingItem?.commentCount,
  });
}

async function handleGetHistory(params: {
  lastViewTime?: number | "";
  pageSize?: number;
  keyword?: string;
  dateRange?: { start: string; end: string } | null;
  searchType?: "all" | "title" | "author";
}) {
  const { getHistory } = await import("@/utils/db");
  return getHistory(
    params?.lastViewTime || "",
    params?.pageSize || 50,
    params?.keyword || "",
    params?.dateRange || null,
    params?.searchType || "all"
  );
}

async function handleGetTotalCount() {
  const { getTotalHistoryCount } = await import("@/utils/db");
  return getTotalHistoryCount();
}

async function handleDeleteHistory(postId: string) {
  const { deleteHistoryItem } = await import("@/utils/db");
  return deleteHistoryItem(postId);
}

async function handleClearHistory() {
  const { clearHistory } = await import("@/utils/db");
  return clearHistory();
}

async function handleRefreshHistoryCover(data: { postId: string; postUrl: string }) {
  if (!data?.postId || !data?.postUrl) {
    throw new Error("Cover refresh is missing postId or postUrl");
  }

  const coverUrl = await getFreshCoverUrl(data.postUrl);
  const { updateHistoryCover } = await import("@/utils/db");
  await updateHistoryCover(data.postId, coverUrl);
  return coverUrl;
}
