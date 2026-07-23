import { XHSHistoryItem } from "./types";
import { getAllHistory } from "./db";
import { formatDate, escapeHtml, getPostUrl, getAuthorUrl } from "./storage";
import dayjs from "dayjs";

const filterByDateRange = (
  items: XHSHistoryItem[],
  dateRange: { start: string; end: string } | null
): XHSHistoryItem[] => {
  if (!dateRange || !dateRange.start) {
    return items;
  }

  return items.filter((item) => {
    const dateStr = dayjs(item.viewedAt).format("YYYY-MM-DD");
    if (dateRange.start && !dateRange.end) {
      return dateStr === dateRange.start;
    }
    if (dateRange.start && dateRange.end) {
      return dateStr >= dateRange.start && dateStr <= dateRange.end;
    }
    return true;
  });
};

const convertToCSV = (items: XHSHistoryItem[]): string => {
  const headers = [
    "标题",
    "浏览时间",
    "作者",
    "作者主页",
    "帖子链接",
    "封面",
    "媒体类型",
    "点赞数",
    "收藏数",
    "评论数",
  ].join(",");

  const rows = items.map((item) => {
    const escapeField = (field: string | number | undefined) => {
      const fieldStr = String(field || "");
      if (fieldStr.includes(",") || fieldStr.includes('"') || fieldStr.includes("\n")) {
        return `"${fieldStr.replace(/"/g, '""')}"`;
      }
      return fieldStr;
    };

    return [
      escapeField(item.title),
      escapeField(formatDate(item.viewedAt)),
      escapeField(item.authorName),
      escapeField(getAuthorUrl(item.authorId)),
      escapeField(item.postUrl),
      escapeField(item.coverUrl),
      escapeField(item.mediaType),
      escapeField(item.likedCount),
      escapeField(item.collectCount),
      escapeField(item.commentCount),
    ].join(",");
  });

  return [headers, ...rows].join("\n");
};

const convertToTXT = (items: XHSHistoryItem[]): string => {
  return items
    .map((item, index) => {
      const stats = [];
      if (item.likedCount) stats.push(`点赞: ${item.likedCount}`);
      if (item.collectCount) stats.push(`收藏: ${item.collectCount}`);
      if (item.commentCount) stats.push(`评论: ${item.commentCount}`);
      
      return [
        `【${index + 1}】${item.title}`,
        `作者：${item.authorName}`,
        `浏览时间：${formatDate(item.viewedAt)}`,
        stats.length > 0 ? `数据：${stats.join(" | ")}` : "",
        `链接：${item.postUrl}`,
        `封面：${item.coverUrl}`,
        "",
      ].filter(Boolean).join("\n");
    })
    .join("\n---\n\n");
};

const convertToHTML = (items: XHSHistoryItem[], includeImages: boolean): string => {
  const itemsHtml = items
    .map((item) => {
      const imageHtml = includeImages
        ? `<img src="${escapeHtml(item.coverUrl)}" alt="${escapeHtml(item.title)}" style="max-width: 200px; border-radius: 8px;">`
        : "";

      return `
        <div style="display: flex; gap: 16px; padding: 16px; border: 1px solid #eee; border-radius: 8px; margin-bottom: 12px; background: #fff;">
          ${imageHtml ? `<div>${imageHtml}</div>` : ""}
          <div style="flex: 1;">
            <h3 style="margin: 0 0 8px 0; font-size: 16px; color: #333;">
              <a href="${escapeHtml(item.postUrl)}" target="_blank" style="color: #FF2442; text-decoration: none;">
                ${escapeHtml(item.title)}
              </a>
            </h3>
            <p style="margin: 0 0 4px 0; color: #666; font-size: 14px;">
              作者：<a href="${escapeHtml(getAuthorUrl(item.authorId))}" target="_blank" style="color: #666;">${escapeHtml(item.authorName)}</a>
            </p>
            <p style="margin: 0 0 4px 0; color: #999; font-size: 12px;">
              浏览时间：${formatDate(item.viewedAt)}
            </p>
            <p style="margin: 0; color: #999; font-size: 12px;">
              ${item.likedCount ? `👍 ${item.likedCount}` : ""} 
              ${item.collectCount ? `⭐ ${item.collectCount}` : ""}
              ${item.commentCount ? `💬 ${item.commentCount}` : ""}
            </p>
          </div>
        </div>
      `;
    })
    .join("");

  return `
    <!DOCTYPE html>
    <html lang="zh-CN">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>小红书浏览历史 - ${dayjs().format("YYYY-MM-DD")}</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          background: #FAFAFA;
          padding: 24px;
          max-width: 900px;
          margin: 0 auto;
        }
        h1 {
          color: #FF2442;
          margin-bottom: 24px;
        }
        .stats {
          color: #999;
          font-size: 14px;
          margin-bottom: 16px;
        }
      </style>
    </head>
    <body>
      <h1>📚 小红书浏览历史</h1>
      <div class="stats">共 ${items.length} 条记录 | 导出时间：${dayjs().format("YYYY-MM-DD HH:mm:ss")}</div>
      ${itemsHtml}
    </body>
    </html>
  `;
};

export const exportHistoryToCSV = async (
  dateRange: { start: string; end: string } | null = null
): Promise<void> => {
  const allItems = await getAllHistory();
  const items = filterByDateRange(allItems, dateRange);
  const csv = convertToCSV(items);

  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;

  const date = dayjs().format("YYYY-MM-DD");
  link.download = `xhs-history-${date}.csv`;

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const exportHistoryToTXT = async (
  dateRange: { start: string; end: string } | null = null
): Promise<void> => {
  const allItems = await getAllHistory();
  const items = filterByDateRange(allItems, dateRange);
  const txt = convertToTXT(items);

  const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;

  const date = dayjs().format("YYYY-MM-DD");
  link.download = `xhs-history-${date}.txt`;

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const exportHistoryToJSON = async (
  dateRange: { start: string; end: string } | null = null
): Promise<void> => {
  const allItems = await getAllHistory();
  const items = filterByDateRange(allItems, dateRange);
  const json = JSON.stringify(items, null, 2);

  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;

  const date = dayjs().format("YYYY-MM-DD");
  link.download = `xhs-history-${date}.json`;

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const exportHistoryToHTML = async (
  dateRange: { start: string; end: string } | null = null,
  includeImages: boolean = false
): Promise<void> => {
  const allItems = await getAllHistory();
  const items = filterByDateRange(allItems, dateRange);
  const html = convertToHTML(items, includeImages);

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;

  const date = dayjs().format("YYYY-MM-DD");
  link.download = `xhs-history-${date}.html`;

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const copyHistoryToClipboard = async (
  dateRange: { start: string; end: string } | null = null
): Promise<void> => {
  const allItems = await getAllHistory();
  const items = filterByDateRange(allItems, dateRange);
  const txt = convertToTXT(items);

  await navigator.clipboard.writeText(txt);
};

export const exportHistory = async (
  format: "html" | "txt" | "json" | "csv" | "clipboard",
  dateRange: { start: string; end: string } | null = null,
  includeImages: boolean = false
): Promise<void> => {
  switch (format) {
    case "csv":
      await exportHistoryToCSV(dateRange);
      break;
    case "txt":
      await exportHistoryToTXT(dateRange);
      break;
    case "json":
      await exportHistoryToJSON(dateRange);
      break;
    case "html":
      await exportHistoryToHTML(dateRange, includeImages);
      break;
    case "clipboard":
      await copyHistoryToClipboard(dateRange);
      break;
  }
};
