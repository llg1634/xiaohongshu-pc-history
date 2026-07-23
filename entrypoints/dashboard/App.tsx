import { useState, useEffect, useRef, useCallback } from "react";
import { Toaster, toast } from "react-hot-toast";
import {
  Search,
  X,
  RefreshCw,
  Trash2,
  Download,
  ChevronDown,
  Calendar,
  Filter,
  ExternalLink,
} from "lucide-react";
import { useDebounce } from "use-debounce";
import { XHSHistoryItem } from "@/utils/types";
import { DATE_OPTIONS, SEARCH_TYPES } from "@/utils/constants";
import { formatDate, formatRelativeTime, formatCount, getAuthorUrl } from "@/utils/storage";
import { exportHistory } from "@/utils/export";
import dayjs from "dayjs";

function App() {
  const [history, setHistory] = useState<XHSHistoryItem[]>([]);
  const [keyword, setKeyword] = useState("");
  const [debouncedKeyword] = useDebounce(keyword, 500);
  const [searchType, setSearchType] = useState<"all" | "title" | "author">("all");
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const [dateOption, setDateOption] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [totalHistoryCount, setTotalHistoryCount] = useState(0);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<"html" | "txt" | "json" | "csv" | "clipboard">(
    "json"
  );
  const [exportDateRange, setExportDateRange] = useState<
    "all" | "today" | "week" | "month" | "custom"
  >("all");
  const [exportStartDate, setExportStartDate] = useState("");
  const [exportEndDate, setExportEndDate] = useState("");
  const [exportIncludeImages, setExportIncludeImages] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const loadMoreRef = useRef<HTMLDivElement>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const isLoadingRef = useRef(false);
  const historyRef = useRef<XHSHistoryItem[]>([]);
  const hasMoreRef = useRef(true);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  const getDateRange = useCallback(() => {
    if (dateOption === "all") return null;
    const today = dayjs().format("YYYY-MM-DD");
    if (dateOption === "today") {
      return { start: today, end: today };
    }
    if (dateOption === "week") {
      return {
        start: dayjs().subtract(7, "day").format("YYYY-MM-DD"),
        end: today,
      };
    }
    if (dateOption === "month") {
      return {
        start: dayjs().subtract(30, "day").format("YYYY-MM-DD"),
        end: today,
      };
    }
    if (dateOption === "custom" && startDate) {
      return { start: startDate, end: endDate || startDate };
    }
    return null;
  }, [dateOption, startDate, endDate]);

  const loadHistory = async (isAppend: boolean = false) => {
    if (isAppend && isLoadingRef.current) return;

    try {
      setIsLoading(true);
      isLoadingRef.current = true;

      let lastViewTime: number | "" = "";
      if (isAppend && historyRef.current.length > 0) {
        lastViewTime = historyRef.current[historyRef.current.length - 1].viewedAt;
      }

      const response = await browser.runtime.sendMessage({
        action: "getHistory",
        params: {
          lastViewTime,
          pageSize: 50,
          keyword: debouncedKeyword,
          dateRange: getDateRange(),
          searchType,
        },
      });

      if (response?.success) {
        const { items, hasMore } = response.data;
        if (isAppend) {
          setHistory((prev) => [...prev, ...items]);
        } else {
          setHistory(items);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        setHasMore(hasMore);
        hasMoreRef.current = hasMore;
      }
    } catch (error) {
      console.error("Failed to load history:", error);
      toast.error("加载失败");
    } finally {
      setIsLoading(false);
      isLoadingRef.current = false;
    }
  };

  const loadHistoryRef = useRef(loadHistory);
  loadHistoryRef.current = loadHistory;

  useEffect(() => {
    loadHistory(false);
  }, [debouncedKeyword, dateOption, startDate, endDate, searchType]);

  useEffect(() => {
    getTotalCount();
  }, []);

  const getTotalCount = async () => {
    const response = await browser.runtime.sendMessage({ action: "getTotalCount" });
    if (response?.success) {
      setTotalHistoryCount(response.count);
    }
  };

  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry.isIntersecting && hasMoreRef.current && !isLoadingRef.current) {
          loadHistoryRef.current(true);
        }
      },
      { threshold: 0.1, rootMargin: "200px" }
    );

    if (loadMoreRef.current) {
      observerRef.current.observe(loadMoreRef.current);
    }

    return () => observerRef.current?.disconnect();
  }, []);

  const loadMoreCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (loadMoreRef.current && observerRef.current) {
      observerRef.current.unobserve(loadMoreRef.current);
    }
    loadMoreRef.current = node;
    if (node && observerRef.current) {
      observerRef.current.observe(node);
    }
  }, []);

  const handleDelete = async (postId: string) => {
    if (!confirm("确定要删除这条记录吗？")) return;

    try {
      const response = await browser.runtime.sendMessage({
        action: "deleteHistory",
        postId,
      });
      if (response?.success) {
        setHistory((prev) => prev.filter((item) => item.postId !== postId));
        setTotalHistoryCount((prev) => prev - 1);
        toast.success("删除成功");
      }
    } catch (error) {
      toast.error("删除失败");
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      let dateRange: { start: string; end: string } | null = null;
      if (exportDateRange === "today") {
        const today = dayjs().format("YYYY-MM-DD");
        dateRange = { start: today, end: today };
      } else if (exportDateRange === "week") {
        dateRange = {
          start: dayjs().subtract(7, "day").format("YYYY-MM-DD"),
          end: dayjs().format("YYYY-MM-DD"),
        };
      } else if (exportDateRange === "month") {
        dateRange = {
          start: dayjs().subtract(30, "day").format("YYYY-MM-DD"),
          end: dayjs().format("YYYY-MM-DD"),
        };
      } else if (exportDateRange === "custom" && exportStartDate) {
        dateRange = { start: exportStartDate, end: exportEndDate || exportStartDate };
      }

      await exportHistory(exportFormat, dateRange, exportIncludeImages);

      if (exportFormat === "clipboard") {
        toast.success("已复制到剪贴板");
      } else {
        toast.success("导出成功");
      }
      setIsExportModalOpen(false);
    } catch (error) {
      toast.error("导出失败：" + (error instanceof Error ? error.message : "未知错误"));
    } finally {
      setIsExporting(false);
    }
  };

  const getLoadMoreText = () => {
    if (history.length === 0) {
      return keyword.trim() ? "没有找到匹配的记录" : "暂无历史记录";
    }
    return isLoading ? "加载中..." : hasMore ? "向下滚动加载更多" : "没有更多了";
  };

  return (
    <>
      <Toaster position="top-center" />
      <div className="min-h-screen bg-[#FAFAFA]">
        <header className="sticky top-0 bg-white/95 backdrop-blur-sm z-20 border-b border-gray-100 shadow-sm">
          <div className="flex flex-col md:flex-row items-center justify-between px-6 py-4 gap-4 max-w-[1600px] mx-auto">
            <div className="flex items-center gap-4 w-full md:w-auto">
              <span className="text-sm font-medium text-gray-500 bg-gray-50 px-3 py-1.5 rounded-full whitespace-nowrap border border-gray-100">
                {totalHistoryCount} 条记录
              </span>

              <div className="relative">
                <button
                  className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 hover:bg-gray-100 rounded-lg text-sm text-gray-700 transition-colors border border-gray-200/50"
                  onClick={() => setIsDateDropdownOpen(!isDateDropdownOpen)}
                >
                  <Calendar className="w-3.5 h-3.5 text-gray-500" />
                  <span>{DATE_OPTIONS.find((opt) => opt.value === dateOption)?.label}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
                </button>

                {isDateDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setIsDateDropdownOpen(false)}
                    ></div>
                    <div className="absolute top-full left-0 mt-1 w-40 bg-white rounded-lg shadow-lg border border-gray-100 py-1 z-20">
                      {DATE_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                            dateOption === option.value
                              ? "bg-red-50 text-[#FF2442] font-medium"
                              : "text-gray-600 hover:bg-gray-50"
                          }`}
                          onClick={() => {
                            setDateOption(option.value);
                            setIsDateDropdownOpen(false);
                          }}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 w-full md:max-w-xl px-4">
              <div className="relative group w-full flex items-center bg-gray-50 border border-gray-200 rounded-full transition-all duration-300 shadow-sm hover:shadow-md focus-within:bg-white focus-within:ring-2 focus-within:ring-red-100 focus-within:border-[#FF2442]">
                <div className="relative">
                  <button
                    className="pl-4 pr-3 py-2 text-sm text-gray-600 font-medium cursor-pointer border-r border-gray-200 hover:text-[#FF2442] flex items-center gap-1 transition-colors whitespace-nowrap"
                    onClick={() => setIsSearchDropdownOpen(!isSearchDropdownOpen)}
                  >
                    <span>{SEARCH_TYPES.find((opt) => opt.value === searchType)?.label}</span>
                    <ChevronDown className="w-3 h-3 text-gray-400" />
                  </button>

                  {isSearchDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setIsSearchDropdownOpen(false)}
                      ></div>
                      <div className="absolute top-full left-0 mt-2 w-28 bg-white rounded-lg shadow-lg border border-gray-100 py-1 z-20">
                        {SEARCH_TYPES.map((option) => (
                          <button
                            key={option.value}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                              searchType === option.value
                                ? "bg-red-50 text-[#FF2442] font-medium"
                                : "text-gray-600 hover:bg-gray-50"
                            }`}
                            onClick={() => {
                              setSearchType(option.value as any);
                              setIsSearchDropdownOpen(false);
                            }}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <input
                  type="text"
                  className="flex-1 bg-transparent border-none focus:ring-0 pl-3 pr-10 py-2 text-sm placeholder-gray-400 focus:outline-none"
                  placeholder="搜索..."
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                />

                {keyword ? (
                  <button
                    onClick={() => setKeyword("")}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                    <Search className="h-4 w-4 text-gray-400" />
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto justify-end">
              <button
                onClick={() => setIsExportModalOpen(true)}
                className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <Download className="w-4 h-4" />
                导出
              </button>

              <button
                onClick={() => {
                  getTotalCount();
                  loadHistory(false);
                }}
                className={`p-2 bg-white text-gray-500 rounded-full hover:bg-red-50 hover:text-[#FF2442] transition-all shadow-sm border border-gray-200 hover:border-red-200 ${
                  isLoading ? "opacity-50 cursor-not-allowed" : ""
                }`}
                disabled={isLoading}
              >
                <RefreshCwIcon className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {dateOption === "custom" && (
            <div className="flex items-center gap-4 px-6 pb-4 max-w-[1600px] mx-auto">
              <div className="flex items-center gap-2">
                <label className="text-sm text-gray-600">开始日期:</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-[#FF2442]"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-sm text-gray-600">结束日期:</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-[#FF2442]"
                />
              </div>
            </div>
          )}
        </header>

        <main className="p-6 pt-2 max-w-[1600px] mx-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {history.map((item) => (
              <HistoryCard
                key={item.postId}
                item={item}
                onDelete={() => handleDelete(item.postId)}
              />
            ))}
          </div>

          <div ref={loadMoreCallbackRef} className="py-8 text-center text-gray-500 text-sm">
            {getLoadMoreText()}
          </div>

          {history.length === 0 && !isLoading && (
            <div className="text-center py-20">
              <div className="text-gray-300 mb-4">
                <Search className="w-16 h-16 mx-auto opacity-50" />
              </div>
              <p className="text-gray-500 text-lg">
                {keyword || dateOption !== "all" ? "没有找到相关记录" : "暂无历史记录"}
              </p>
            </div>
          )}
        </main>
      </div>

      {isExportModalOpen && (
        <ExportModal
          format={exportFormat}
          setFormat={setExportFormat}
          dateRange={exportDateRange}
          setDateRange={setExportDateRange}
          startDate={exportStartDate}
          setStartDate={setExportStartDate}
          endDate={exportEndDate}
          setEndDate={setExportEndDate}
          includeImages={exportIncludeImages}
          setIncludeImages={setExportIncludeImages}
          isExporting={isExporting}
          onExport={handleExport}
          onClose={() => setIsExportModalOpen(false)}
        />
      )}
    </>
  );
}

interface HistoryCardProps {
  item: XHSHistoryItem;
  onDelete: () => void;
}

function HistoryCard({ item, onDelete }: HistoryCardProps) {
  const [coverUrl, setCoverUrl] = useState(item.coverUrl);
  const [coverFailed, setCoverFailed] = useState(false);
  const [isRefreshingCover, setIsRefreshingCover] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCoverUrl(item.coverUrl);
    setCoverFailed(false);
  }, [item.postId, item.postUrl, item.coverUrl]);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    let cancelled = false;
    const refreshCover = async () => {
      setIsRefreshingCover(true);

      try {
        const response = await browser.runtime.sendMessage({
          action: "refreshHistoryCover",
          data: { postId: item.postId, postUrl: item.postUrl },
        });
        if (!cancelled && response?.success && response.coverUrl) {
          setCoverUrl(response.coverUrl);
          setCoverFailed(false);
        }
      } catch (error) {
        console.warn("Failed to refresh history cover:", error);
      } finally {
        if (!cancelled) setIsRefreshingCover(false);
      }
    };

    if (typeof IntersectionObserver === "undefined") {
      void refreshCover();
      return () => {
        cancelled = true;
      };
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          void refreshCover();
        }
      },
      { rootMargin: "300px" }
    );
    observer.observe(card);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [item.postId, item.postUrl]);

  return (
    <div
      ref={cardRef}
      className="bg-white rounded-lg overflow-hidden shadow-sm hover:shadow-md transition-shadow border border-gray-100 group"
    >
      <a href={item.postUrl} target="_blank" rel="noopener noreferrer" className="block">
        <div className="relative aspect-[3/4]">
          {coverUrl && !coverFailed ? (
            <img
              src={coverUrl}
              alt={item.title}
              className="w-full h-full object-cover"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setCoverFailed(true)}
            />
          ) : (
            <div className="w-full h-full bg-gray-100 flex items-center justify-center text-xs text-gray-400">
              {isRefreshingCover ? "加载封面..." : "暂无封面"}
            </div>
          )}
          {item.mediaType === "video" && (
            <div className="absolute top-2 right-2 px-1.5 py-0.5 bg-black/60 text-white text-xs rounded">
              视频
            </div>
          )}
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
        </div>
      </a>
      <div className="p-2.5">
        <div className="flex items-start justify-between gap-2">
          <a
            href={item.postUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 no-underline"
          >
            <h3 className="text-sm text-gray-800 line-clamp-2 leading-tight hover:text-[#FF2442] transition-colors">
              {item.title}
            </h3>
          </a>
          <button
            className="p-1 hover:bg-red-50 rounded-full transition-colors opacity-0 group-hover:opacity-100"
            onClick={(e) => {
              e.preventDefault();
              onDelete();
            }}
          >
            <Trash2 className="w-3.5 h-3.5 text-gray-400 hover:text-[#FF2442]" />
          </button>
        </div>
        <div className="flex items-center justify-between mt-1.5">
          <a
            href={getAuthorUrl(item.authorId)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-[#FF2442] transition-colors"
            onClick={(e) => e.stopPropagation()}
          >
            {item.authorAvatar && (
              <img
                src={item.authorAvatar}
                alt=""
                className="w-4 h-4 rounded-full"
                referrerPolicy="no-referrer"
              />
            )}
            <span className="text-xs text-gray-500 truncate max-w-[80px]">{item.authorName}</span>
          </a>
          <span className="text-[10px] text-gray-400">{formatRelativeTime(item.viewedAt)}</span>
        </div>
        {(item.likedCount || item.collectCount || item.commentCount) && (
          <div className="flex items-center gap-2 mt-1.5 text-[10px] text-gray-400">
            {item.likedCount && <span>👍 {formatCount(item.likedCount)}</span>}
            {item.collectCount && <span>⭐ {formatCount(item.collectCount)}</span>}
            {item.commentCount && <span>💬 {formatCount(item.commentCount)}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

interface ExportModalProps {
  format: "html" | "txt" | "json" | "csv" | "clipboard";
  setFormat: (format: "html" | "txt" | "json" | "csv" | "clipboard") => void;
  dateRange: "all" | "today" | "week" | "month" | "custom";
  setDateRange: (range: "all" | "today" | "week" | "month" | "custom") => void;
  startDate: string;
  setStartDate: (date: string) => void;
  endDate: string;
  setEndDate: (date: string) => void;
  includeImages: boolean;
  setIncludeImages: (include: boolean) => void;
  isExporting: boolean;
  onExport: () => void;
  onClose: () => void;
}

function ExportModal({
  format,
  setFormat,
  dateRange,
  setDateRange,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  includeImages,
  setIncludeImages,
  isExporting,
  onExport,
  onClose,
}: ExportModalProps) {
  const formats = [
    { value: "json", label: "JSON" },
    { value: "csv", label: "CSV" },
    { value: "html", label: "HTML" },
    { value: "txt", label: "TXT文本" },
    { value: "clipboard", label: "复制到剪贴板" },
  ];

  const dateRanges = [
    { value: "all", label: "全部" },
    { value: "today", label: "今天" },
    { value: "week", label: "最近一周" },
    { value: "month", label: "最近一月" },
    { value: "custom", label: "自定义" },
  ];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4">
        <div className="flex items-center justify-between p-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-gray-800">导出历史记录</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-full">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">导出格式</label>
            <div className="grid grid-cols-3 gap-2">
              {formats.map((f) => (
                <button
                  key={f.value}
                  onClick={() => setFormat(f.value as any)}
                  className={`px-3 py-2 text-sm rounded-lg border transition-colors ${
                    format === f.value
                      ? "bg-[#FF2442] text-white border-[#FF2442]"
                      : "bg-white text-gray-600 border-gray-200 hover:border-[#FF2442] hover:text-[#FF2442]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">时间范围</label>
            <div className="grid grid-cols-3 gap-2">
              {dateRanges.map((d) => (
                <button
                  key={d.value}
                  onClick={() => setDateRange(d.value as any)}
                  className={`px-3 py-2 text-sm rounded-lg border transition-colors ${
                    dateRange === d.value
                      ? "bg-[#FF2442] text-white border-[#FF2442]"
                      : "bg-white text-gray-600 border-gray-200 hover:border-[#FF2442] hover:text-[#FF2442]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {dateRange === "custom" && (
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">开始日期</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-[#FF2442]"
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">结束日期</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-[#FF2442]"
                />
              </div>
            </div>
          )}

          {format === "html" && (
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="includeImages"
                checked={includeImages}
                onChange={(e) => setIncludeImages(e.target.checked)}
                className="w-4 h-4 text-[#FF2442] rounded focus:ring-[#FF2442]"
              />
              <label htmlFor="includeImages" className="text-sm text-gray-600">
                在HTML中嵌入图片（会增加文件大小）
              </label>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 p-4 border-t border-gray-100">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          >
            取消
          </button>
          <button
            onClick={onExport}
            disabled={isExporting}
            className="px-4 py-2 text-sm text-white bg-[#FF2442] hover:bg-[#E61F3C] rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isExporting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                导出中...
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                导出
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function RefreshCwIcon({ className }: { className?: string }) {
  return <RefreshCw className={className} />;
}

export default App;
