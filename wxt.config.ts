import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "小红书历史记录",
    description: "自动保存小红书PC端浏览历史记录，支持搜索和导出",
    permissions: ["storage", "tabs", "activeTab"],
    host_permissions: ["*://*.xiaohongshu.com/*"],
    icons: {
      16: "/icon/16.png",
      48: "/icon/48.png",
      128: "/icon/128.png",
    },
    action: {
      default_icon: {
        16: "/icon/16.png",
        48: "/icon/48.png",
        128: "/icon/128.png",
      },
      default_title: "小红书历史记录",
    },
    web_accessible_resources: [
      {
        resources: ["injected.js"],
        matches: ["*://*.xiaohongshu.com/*"],
      },
    ],
  },
});
