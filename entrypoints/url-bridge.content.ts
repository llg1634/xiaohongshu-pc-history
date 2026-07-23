const URL_CHANGE_EVENT = "xhs-history:url-change";

export default defineContentScript({
  matches: ["*://*.xiaohongshu.com/*"],
  runAt: "document_start",
  world: "MAIN",
  main() {
    const bridgeWindow = window as Window & {
      __xhsHistoryUrlBridgeInstalled__?: boolean;
    };

    if (bridgeWindow.__xhsHistoryUrlBridgeInstalled__) return;
    bridgeWindow.__xhsHistoryUrlBridgeInstalled__ = true;

    const notifyUrlChange = () => {
      document.dispatchEvent(new CustomEvent(URL_CHANGE_EVENT));
    };

    const patchHistoryMethod = (method: "pushState" | "replaceState") => {
      const original = history[method];
      history[method] = function (...args: Parameters<History[typeof method]>) {
        const result = original.apply(this, args);
        notifyUrlChange();
        return result;
      };
    };

    patchHistoryMethod("pushState");
    patchHistoryMethod("replaceState");
    window.addEventListener("popstate", notifyUrlChange);
    window.addEventListener("hashchange", notifyUrlChange);
  },
});
