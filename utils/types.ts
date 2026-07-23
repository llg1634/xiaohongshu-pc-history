export interface XHSHistoryItem {
  postId: string;
  title: string;
  coverUrl: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  postUrl: string;
  viewedAt: number;
  mediaType: "image" | "video";
  imageUrls?: string[];
  likedCount?: number;
  collectCount?: number;
  commentCount?: number;
  desc?: string;
}

export interface DBConfig {
  name: string;
  version: number;
  stores: {
    history: {
      keyPath: string;
      indexes: string[];
    };
  };
}

export interface ExportOptions {
  format: "html" | "txt" | "json" | "csv" | "clipboard";
  dateRange: {
    start: string;
    end: string;
  } | null;
  includeImages: boolean;
  fields: string[];
}

export interface SearchParams {
  keyword: string;
  searchType: "all" | "title" | "author";
  dateRange: {
    start: string;
    end: string;
  } | null;
}
