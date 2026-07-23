import { DB_CONFIG } from "./constants";
import { XHSHistoryItem } from "./types";
import dayjs from "dayjs";

export const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_CONFIG.name, DB_CONFIG.version);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains("history")) {
        const historyStore = db.createObjectStore("history", {
          keyPath: "postId",
        });
        historyStore.createIndex("viewedAt", "viewedAt", { unique: false });
        historyStore.createIndex("authorId", "authorId", { unique: false });
        historyStore.createIndex("title", "title", { unique: false });
      }
    };
  });
};

export const saveHistoryItem = async (item: XHSHistoryItem): Promise<void> => {
  const db = await openDB();
  const tx = db.transaction("history", "readwrite");
  const store = tx.objectStore("history");

  return new Promise((resolve, reject) => {
    const request = store.put(item);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};

export const getHistoryItem = async (postId: string): Promise<XHSHistoryItem | null> => {
  const db = await openDB();
  const tx = db.transaction("history", "readonly");
  const store = tx.objectStore("history");

  return new Promise((resolve, reject) => {
    const request = store.get(postId);
    request.onsuccess = () => resolve((request.result as XHSHistoryItem | undefined) || null);
    request.onerror = () => reject(request.error);
  });
};

export const updateHistoryCover = async (
  postId: string,
  coverUrl: string
): Promise<XHSHistoryItem | null> => {
  const db = await openDB();
  const tx = db.transaction("history", "readwrite");
  const store = tx.objectStore("history");

  return new Promise((resolve, reject) => {
    const getRequest = store.get(postId);
    getRequest.onerror = () => reject(getRequest.error);
    getRequest.onsuccess = () => {
      const item = getRequest.result as XHSHistoryItem | undefined;
      if (!item) {
        resolve(null);
        return;
      }

      const updatedItem: XHSHistoryItem = {
        ...item,
        coverUrl,
        imageUrls: [coverUrl],
      };
      const putRequest = store.put(updatedItem);
      putRequest.onsuccess = () => resolve(updatedItem);
      putRequest.onerror = () => reject(putRequest.error);
    };
  });
};

export const saveHistoryItems = async (items: XHSHistoryItem[]): Promise<void> => {
  const db = await openDB();
  const tx = db.transaction("history", "readwrite");
  const store = tx.objectStore("history");

  return new Promise((resolve, reject) => {
    let completed = 0;
    const total = items.length;

    if (total === 0) {
      resolve();
      return;
    }

    items.forEach((item) => {
      const request = store.put(item);
      request.onsuccess = () => {
        completed++;
        if (completed === total) {
          resolve();
        }
      };
      request.onerror = () => {
        console.error("保存历史记录失败:", request.error);
      };
    });

    tx.onerror = () => reject(tx.error);
  });
};

const matchCondition = (
  item: XHSHistoryItem,
  keyword: string,
  dateRange: { start: string; end: string } | null,
  searchType: "all" | "title" | "author"
) => {
  return matchKeyword(item, keyword, searchType) && matchDate(item, dateRange);
};

const matchKeyword = (
  item: XHSHistoryItem,
  keyword: string,
  searchType: "all" | "title" | "author"
) => {
  if (!keyword) return true;
  const lowerKeyword = keyword.toLowerCase();

  switch (searchType) {
    case "title":
      return item.title.toLowerCase().includes(lowerKeyword);
    case "author":
      return (
        item.authorName.toLowerCase().includes(lowerKeyword) ||
        item.authorId.toLowerCase().includes(lowerKeyword)
      );
    case "all":
    default:
      return (
        item.title.toLowerCase().includes(lowerKeyword) ||
        item.authorName.toLowerCase().includes(lowerKeyword) ||
        item.authorId.toLowerCase().includes(lowerKeyword)
      );
  }
};

const matchDate = (item: XHSHistoryItem, dateRange: { start: string; end: string } | null) => {
  if (!dateRange || !dateRange.start) {
    return true;
  }
  const d = dayjs(item.viewedAt);
  const dateStr = d.format("YYYY-MM-DD");

  if (dateRange.start && !dateRange.end) {
    return dateStr === dateRange.start;
  }
  if (dateRange.start && dateRange.end) {
    return dateStr >= dateRange.start && dateStr <= dateRange.end;
  }
  return true;
};

export const getTotalHistoryCount = async (): Promise<number> => {
  const db = await openDB();
  const tx = db.transaction("history", "readonly");
  const store = tx.objectStore("history");

  return new Promise((resolve, reject) => {
    const request = store.count();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const getHistory = async (
  lastViewTime: number | "" = "",
  pageSize: number = 50,
  keyword: string = "",
  dateRange: { start: string; end: string } | null = null,
  searchType: "all" | "title" | "author" = "all"
): Promise<{ items: XHSHistoryItem[]; hasMore: boolean }> => {
  const db = await openDB();
  const tx = db.transaction("history", "readonly");
  const store = tx.objectStore("history");
  const index = store.index("viewedAt");

  let range = null;
  if (lastViewTime) {
    range = IDBKeyRange.upperBound(lastViewTime, true);
  }

  const request = index.openCursor(range, "prev");
  const items: XHSHistoryItem[] = [];
  let hasMore = false;

  return new Promise((resolve, reject) => {
    request.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest).result as IDBCursorWithValue;

      if (cursor) {
        const value = cursor.value as XHSHistoryItem;

        if (items.length < pageSize) {
          if (matchCondition(value, keyword, dateRange, searchType)) {
            items.push(value);
          }
          cursor.continue();
        } else {
          hasMore = true;
          resolve({ items, hasMore });
        }
      } else {
        resolve({ items, hasMore });
      }
    };

    request.onerror = () => reject(request.error);
  });
};

export const getAllHistory = async (): Promise<XHSHistoryItem[]> => {
  const db = await openDB();
  const tx = db.transaction("history", "readonly");
  const store = tx.objectStore("history");
  const index = store.index("viewedAt");

  return new Promise((resolve, reject) => {
    const request = index.openCursor(null, "prev");
    const items: XHSHistoryItem[] = [];

    request.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest).result as IDBCursorWithValue;

      if (cursor) {
        items.push(cursor.value as XHSHistoryItem);
        cursor.continue();
      } else {
        resolve(items);
      }
    };

    request.onerror = () => reject(request.error);
  });
};

export const deleteHistoryItem = async (postId: string): Promise<void> => {
  const db = await openDB();
  const tx = db.transaction("history", "readwrite");
  const store = tx.objectStore("history");

  return new Promise((resolve, reject) => {
    const request = store.delete(postId);
    request.onsuccess = () => {
      console.log("历史记录删除成功, postId =", postId);
      resolve();
    };
    request.onerror = () => {
      console.error("删除历史记录失败, postId =", postId, request.error);
      reject(request.error);
    };
  });
};

export const clearHistory = async (): Promise<void> => {
  const db = await openDB();
  const tx = db.transaction("history", "readwrite");
  const store = tx.objectStore("history");

  return new Promise((resolve, reject) => {
    const request = store.clear();
    request.onsuccess = () => {
      console.log("历史记录已清空");
      resolve();
    };
    request.onerror = () => {
      console.error("清空历史记录失败:", request.error);
      reject(request.error);
    };
  });
};

export const deleteDB = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_CONFIG.name);
    request.onsuccess = () => {
      console.log("数据库删除成功");
      resolve();
    };
    request.onerror = () => {
      console.error("数据库删除失败:", request.error);
      reject(request.error);
    };
  });
};
