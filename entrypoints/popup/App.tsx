import { useState, useEffect } from "react";
import { BookOpen, History } from "lucide-react";

function App() {
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadTotalCount();
  }, []);

  const loadTotalCount = async () => {
    try {
      const response = await browser.runtime.sendMessage({ action: "getTotalCount" });
      if (response?.success) {
        setTotalCount(response.count);
      }
    } catch (error) {
      console.error("Failed to load total count:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const openHistoryPage = () => {
    browser.tabs.create({
      url: browser.runtime.getURL("/dashboard.html"),
    });
  };

  return (
    <>
      <div className="p-4 bg-white">
        <div className="flex items-center gap-3 mb-4 pb-3 border-b border-gray-100">
          <div className="w-10 h-10 rounded-lg bg-[#FF2442] flex items-center justify-center">
            <BookOpen className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-800">小红书历史记录</h1>
            <p className="text-xs text-gray-500">自动保存浏览过的帖子</p>
          </div>
        </div>

        <div className="mb-4 p-3 bg-gray-50 rounded-lg">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600">已保存记录</span>
            <span className="text-lg font-bold text-[#FF2442]">
              {isLoading ? "..." : totalCount.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            className="w-full px-4 py-2.5 text-white bg-[#FF2442] rounded-lg hover:bg-[#E61F3C] transition-colors flex items-center justify-center gap-2 font-medium"
            onClick={openHistoryPage}
          >
            <History className="w-4 h-4" />
            打开历史记录
          </button>
        </div>

        <div className="mt-4 pt-3 border-t border-gray-100 text-center">
          <p className="text-xs text-gray-400">
            浏览小红书帖子时自动记录
          </p>
        </div>
      </div>
    </>
  );
}

export default App;
