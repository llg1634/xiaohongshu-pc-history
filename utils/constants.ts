export const DB_CONFIG = {
  name: "xhsHistoryDB",
  version: 1,
  stores: {
    history: {
      keyPath: "postId",
      indexes: ["viewedAt", "authorId", "title"],
    },
  },
};

export const XHS_COLORS = {
  red: "#FF2442",
  redHover: "#E61F3C",
  bg: "#FAFAFA",
  text: "#333333",
  textSecondary: "#999999",
  border: "#EEEEEE",
  borderLight: "#F5F5F5",
};

export const DATE_OPTIONS = [
  { value: "all", label: "全部时间" },
  { value: "today", label: "今天" },
  { value: "week", label: "最近一周" },
  { value: "month", label: "最近一月" },
  { value: "custom", label: "自定义" },
];

export const EXPORT_FORMATS = [
  { value: "html", label: "HTML" },
  { value: "txt", label: "TXT文本" },
  { value: "json", label: "JSON" },
  { value: "csv", label: "CSV" },
  { value: "clipboard", label: "复制到剪贴板" },
];

export const SEARCH_TYPES = [
  { value: "all", label: "综合" },
  { value: "title", label: "标题" },
  { value: "author", label: "作者" },
];
