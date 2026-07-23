export default defineContentScript({
  matches: ["*://*.xiaohongshu.com/*"],
  runAt: "document_start",
  async main() {
    console.log("[XHS History] Content script loaded - v2.0");

    const URL_CHANGE_EVENT = "xhs-history:url-change";

    let isProcessing = false;
    let lastProcessedUrl = "";
    let lastProcessTime = 0;
    let lastMinimalHistoryUrl = "";
    const DEBOUNCE_MS = 1000;

    const extractPostId = (url: string): string | null => {
      const patterns = [
        /xiaohongshu\.com\/explore\/(\w+)/,
        /xiaohongshu\.com\/discovery\/item\/(\w+)/,
        /xhslink\.com\/\w+\/(\w+)/,
      ];
      for (const pattern of patterns) {
        const match = url.match(pattern);
        if (match) return match[1];
      }
      return null;
    };

    const isPostPage = (url: string): boolean => {
      return /xiaohongshu\.com\/(explore|discovery\/item)\//.test(url);
    };

    const waitForElement = (
      selectors: string | string[],
      timeout = 10000,
      container: Element | Document = document
    ): Promise<Element | null> => {
      const selectorList = Array.isArray(selectors) ? selectors : [selectors];

      return new Promise((resolve) => {
        for (const selector of selectorList) {
          const element = container.querySelector(selector);
          if (element) {
            console.log(`[XHS History] Found element immediately: ${selector}`);
            resolve(element);
            return;
          }
        }

        console.log(`[XHS History] Waiting for elements: ${selectorList.join(", ")}`);

        const observer = new MutationObserver(() => {
          for (const selector of selectorList) {
            const el = container.querySelector(selector);
            if (el) {
              observer.disconnect();
              console.log(`[XHS History] Found element via observer: ${selector}`);
              resolve(el);
              return;
            }
          }
        });

        observer.observe(container === document ? document.body : container, {
          childList: true,
          subtree: true,
        });

        setTimeout(() => {
          observer.disconnect();
          for (const selector of selectorList) {
            const el = container.querySelector(selector);
            if (el) {
              console.log(`[XHS History] Found element on timeout: ${selector}`);
              resolve(el);
              return;
            }
          }
          console.log(`[XHS History] Timeout waiting for elements: ${selectorList.join(", ")}`);
          resolve(null);
        }, timeout);
      });
    };

    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const getMetaContent = (key: string): string => {
      const byName = document.querySelector(`meta[name="${key}"]`);
      if (byName?.getAttribute("content")) return byName.getAttribute("content")!.trim();
      const byProp = document.querySelector(`meta[property="${key}"]`);
      return byProp?.getAttribute("content")?.trim() || "";
    };

    const saveMinimalHistory = (source: string) => {
      const postUrl = window.location.href;
      if (!isPostPage(postUrl) || postUrl === lastMinimalHistoryUrl) return;

      const postId = extractPostId(postUrl);
      if (!postId) return;

      lastMinimalHistoryUrl = postUrl;
      const title = (getMetaContent("og:title") || document.title || "小红书笔记")
        .replace(/\s*-\s*小红书\s*$/, "")
        .trim();

      // Unauthenticated pages can redirect to /login before detail DOM becomes available.
      void browser.runtime
        .sendMessage({
          action: "saveHistoryFast",
          data: {
            postId,
            title: title || "小红书笔记",
            coverUrl: "",
            authorId: "unknown",
            authorName: "未知博主",
            postUrl,
            viewedAt: Date.now(),
            mediaType: "image",
          },
        })
        .then((response) => {
          if (response?.success) {
            console.log(`[XHS History] [${source}] Minimal history saved successfully`);
          } else {
            console.error(
              `[XHS History] [${source}] Failed to save minimal history:`,
              response?.error
            );
          }
        })
        .catch((error) => {
          console.error(`[XHS History] [${source}] Error saving minimal history:`, error);
        });
    };

    const parseCount = (text: string): number => {
      if (!text) return 0;
      const cleaned = text.trim().replace(/,/g, "");
      const match = cleaned.match(/(\d+(?:\.\d+)?)\s*([万亿kKmMwW])?/);
      if (!match) return 0;
      let num = parseFloat(match[1]);
      const unit = match[2]?.toLowerCase();
      if (unit === "万" || unit === "w") num *= 1e4;
      else if (unit === "亿") num *= 1e8;
      else if (unit === "k") num *= 1e3;
      else if (unit === "m") num *= 1e6;
      return Math.round(num);
    };

    const extractEngagementCount = (
      container: Element,
      type: "like" | "collect" | "comment"
    ): number => {
      const selectors: Record<string, string[]> = {
        like: [
          '[data-v-"] .like-wrapper .count',
          ".like-wrapper .count",
          ".like-wrapper span",
          '[class*="like"] .count',
          '[class*="like"] span[class*="count"]',
          ".engage-bar .like span",
          ".note-engage .like span",
        ],
        collect: [
          '[data-v-"] .collect-wrapper .count',
          ".collect-wrapper .count",
          ".collect-wrapper span",
          '[class*="collect"] .count',
          '[class*="collect"] span[class*="count"]',
          ".engage-bar .collect span",
          ".note-engage .collect span",
        ],
        comment: [
          '[data-v-"] .comment-wrapper .count',
          ".comment-wrapper .count",
          ".comment-wrapper span",
          '[class*="comment"] .count',
          '[class*="comment"] span[class*="count"]',
          ".engage-bar .comment span",
          ".note-engage .comment span",
        ],
      };

      for (const selector of selectors[type]) {
        const el = container.querySelector(selector);
        if (el) {
          const text = el.textContent?.trim() || "";
          const count = parseCount(text);
          if (count > 0) {
            console.log(`[XHS History] Found ${type} count: ${count} via selector: ${selector}`);
            return count;
          }
        }
      }
      return 0;
    };

    const extractPostData = async () => {
      const url = window.location.href;
      const postId = extractPostId(url);

      if (!postId) {
        console.log("[XHS History] Cannot extract post ID from URL:", url);
        return null;
      }

      console.log("[XHS History] === Starting extraction for post:", postId, "===");
      console.log("[XHS History] Current URL:", url);

      await sleep(1000);

      await waitForElement(
        [
          "#detail-desc",
          '[class*="note-detail"]',
          '[class*="noteDetail"]',
          ".note-text",
          ".note-engage",
          ".engagement-bar",
          '[class*="engage"]',
        ],
        8000
      );

      await sleep(500);

      const noteDetail =
        document.querySelector("#noteContainer") ||
        document.querySelector('[class*="note-detail"]') ||
        document.querySelector('[class*="noteDetail"]') ||
        document.querySelector("#detail-desc")?.closest('div[class*="note"]') ||
        document.querySelector(".note-engage")?.closest("div") ||
        document.body;

      console.log("[XHS History] Note detail container:", noteDetail.className || "body");

      let title = "";
      const titleSelectors = [
        "#detail-title",
        '[class*="note-detail"] h1',
        ".note-title",
        ".title",
        '[class*="title"]',
      ];

      for (const selector of titleSelectors) {
        const titleEl = noteDetail.querySelector(selector);
        if (titleEl?.textContent?.trim()) {
          title = titleEl.textContent.trim();
          console.log(`[XHS History] Found title via ${selector}:`, title);
          break;
        }
      }

      if (!title) {
        title = getMetaContent("og:title") || getMetaContent("twitter:title");
        if (title) {
          title = title.replace(/\s*-\s*小红书\s*$/, "").trim();
          console.log("[XHS History] Found title via meta:", title);
        }
      }

      let isVideo = Boolean(noteDetail.querySelector("video"));
      if (isVideo) {
        console.log("[XHS History] Detected video content");
      }

      let likedCount = 0;
      let collectCount = 0;
      let commentCount = 0;

      const likeMeta = getMetaContent("og:xhs:note_like");
      const collectMeta = getMetaContent("og:xhs:note_collect");
      const commentMeta = getMetaContent("og:xhs:note_comment");

      if (likeMeta) likedCount = parseCount(likeMeta);
      if (collectMeta) collectCount = parseCount(collectMeta);
      if (commentMeta) commentCount = parseCount(commentMeta);

      console.log(
        "[XHS History] Meta counts - like:",
        likedCount,
        "collect:",
        collectCount,
        "comment:",
        commentCount
      );

      const engageContainer =
        noteDetail.querySelector(".engage-bar") ||
        noteDetail.querySelector(".note-engage") ||
        noteDetail.querySelector('[class*="engage"]') ||
        noteDetail;

      if (likedCount === 0) {
        likedCount = extractEngagementCount(engageContainer, "like");
      }
      if (collectCount === 0) {
        collectCount = extractEngagementCount(engageContainer, "collect");
      }
      if (commentCount === 0) {
        commentCount = extractEngagementCount(engageContainer, "comment");
      }

      console.log(
        "[XHS History] Final counts - like:",
        likedCount,
        "collect:",
        collectCount,
        "comment:",
        commentCount
      );

      let authorId = "";
      let authorName = "未知博主";
      let authorAvatar = "";

      try {
        const initialState = (window as any).__INITIAL_STATE__;
        if (initialState?.note?.noteDetailMap) {
          const mapValues = Object.values(initialState.note.noteDetailMap) as any[];
          const noteEntry = mapValues.find((item) => item?.note) || mapValues[0];
          const note = noteEntry?.note;

          if (note) {
            console.log("[XHS History] Found __INITIAL_STATE__ data");

            if (!title) title = note.title || note.title_title || "";

            if (typeof note.type === "number" && note.type !== 0 && note.type !== 1) {
              isVideo = true;
            }

            if (!likedCount) likedCount = note.likeCount || note.likedCount || 0;
            if (!collectCount) collectCount = note.collectCount || note.collectedCount || 0;
            if (!commentCount) commentCount = note.commentCount || note.comment_count || 0;

            if (note.user) {
              const stateAuthorId = note.user.userId || note.user.id || "";
              const stateAuthorName = note.user.nickname || note.user.name || "";
              const stateAuthorAvatar =
                note.user.avatar || note.user.imageb || note.user.images || "";
              if (stateAuthorId) {
                authorId = stateAuthorId;
                authorName = stateAuthorName || "未知博主";
                if (stateAuthorAvatar) {
                  authorAvatar = stateAuthorAvatar;
                }
              }
            }
          }
        }
      } catch (e) {
        console.log("[XHS History] Could not parse __INITIAL_STATE__:", e);
      }

      if (!authorId) {
        const authorInfoSelectors = [
          ".author-info",
          ".author-wrapper",
          '[class*="author"]',
          ".publisher-info",
          ".user-info",
        ];

        for (const selector of authorInfoSelectors) {
          const authorInfoContainer = noteDetail.querySelector(selector);
          if (authorInfoContainer) {
            const authorLinkEl =
              authorInfoContainer.querySelector(".name") ||
              authorInfoContainer.querySelector("a") ||
              authorInfoContainer.querySelector('[class*="name"]');
            if (authorLinkEl) {
              authorName = authorLinkEl.textContent?.trim() || "未知博主";
              const href = authorLinkEl.href || authorLinkEl.getAttribute("href") || "";
              const authorIdMatch = href.match(/\/user\/profile\/([^/?]+)/);
              if (authorIdMatch) {
                authorId = authorIdMatch[1];
                console.log(`[XHS History] Found author via ${selector}:`, authorName, authorId);
                break;
              }
            }
          }
        }

        if (!authorAvatar) {
          const avatarSelectors = [
            ".author-info .avatar img",
            ".author-wrapper img",
            'img[class*="avatar"]',
            ".publisher-info img",
          ];

          for (const selector of avatarSelectors) {
            const avatarImg = noteDetail.querySelector(selector);
            if (avatarImg) {
              const avatarSrc =
                avatarImg.getAttribute("src") || avatarImg.getAttribute("data-src") || "";
              if (avatarSrc) {
                authorAvatar = avatarSrc.startsWith("//") ? "https:" + avatarSrc : avatarSrc;
                console.log(`[XHS History] Found avatar via ${selector}`);
                break;
              }
            }
          }
        }
      }

      const metadata = {
        postId,
        title: title || "无标题",
        // The background refreshes the cover directly from postUrl before it is displayed.
        coverUrl: "",
        authorId: authorId || "unknown",
        authorName: authorName || "未知博主",
        authorAvatar: authorAvatar || undefined,
        postUrl: url,
        viewedAt: Date.now(),
        mediaType: isVideo ? "video" : "image",
        likedCount: likedCount || undefined,
        collectCount: collectCount || undefined,
        commentCount: commentCount || undefined,
      };

      console.log("[XHS History] === Extraction complete ===");
      console.log("[XHS History] Metadata:", JSON.stringify(metadata, null, 2));
      return metadata;
    };

    const saveHistory = async (source: string) => {
      const url = window.location.href;

      if (!isPostPage(url)) {
        console.log(`[XHS History] [${source}] Not a post page, skipping. URL:`, url);
        return;
      }

      saveMinimalHistory(source);

      const postId = extractPostId(url);
      const now = Date.now();

      if (isProcessing) {
        console.log(`[XHS History] [${source}] Already processing, skip`);
        return;
      }

      if (postId && lastProcessedUrl.includes(postId) && now - lastProcessTime < DEBOUNCE_MS) {
        console.log(`[XHS History] [${source}] Same post recently processed, skip`);
        return;
      }

      isProcessing = true;
      lastProcessedUrl = url;
      lastProcessTime = now;

      console.log(`[XHS History] [${source}] Starting save history for:`, url);

      try {
        const postData = await extractPostData();
        if (postData) {
          const response = await browser.runtime.sendMessage({
            action: "saveHistory",
            data: postData,
          });
          if (response?.success) {
            console.log(`[XHS History] [${source}] History saved successfully`);
          } else {
            console.error(`[XHS History] [${source}] Failed to save history:`, response?.error);
          }
        }
      } catch (error) {
        console.error(`[XHS History] [${source}] Error:`, error);
      } finally {
        isProcessing = false;
      }
    };

    document.addEventListener(URL_CHANGE_EVENT, () => {
      console.log("[XHS History] Main-world URL change detected:", window.location.href);
      setTimeout(() => saveHistory("mainWorld"), 0);
    });

    window.addEventListener("popstate", () => {
      console.log("[XHS History] popstate detected:", window.location.href);
      setTimeout(() => saveHistory("popstate"), 500);
    });

    let lastCheckedUrl = window.location.href;
    const urlCheckInterval = setInterval(() => {
      if (window.location.href !== lastCheckedUrl) {
        lastCheckedUrl = window.location.href;
        console.log("[XHS History] URL check detected change:", lastCheckedUrl);
        saveHistory("urlCheck");
      }
    }, 1000);

    const urlObserver = new MutationObserver(() => {
      if (window.location.href !== lastCheckedUrl) {
        lastCheckedUrl = window.location.href;
        console.log("[XHS History] MutationObserver detected URL change:", lastCheckedUrl);
        saveHistory("mutation");
      }
    });

    const startObserver = () => {
      if (document.body) {
        urlObserver.observe(document.body, { childList: true, subtree: true });
        console.log("[XHS History] MutationObserver started");
      } else {
        setTimeout(startObserver, 100);
      }
    };
    startObserver();

    saveMinimalHistory("documentStart");
    console.log("[XHS History] All listeners registered, initial check in 2s");
    setTimeout(() => saveHistory("initial"), 2000);
  },
});
