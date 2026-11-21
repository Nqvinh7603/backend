import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import { satteri } from "@astrojs/markdown-satteri";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { calloutsPlugin } from "./src/lib/callouts.mjs";

export default defineConfig({
  site: "https://backend.vinhnq.com",
  // Tải trước trang khi rê chuột (hoặc chạm) vào link, bấm vào là mở gần như tức thì.
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  integrations: [
    mdx(),
    sitemap({
      i18n: { defaultLocale: "vi", locales: { vi: "vi", en: "en" } },
      filter: (page) => !page.endsWith("/404/"),
    }),
  ],
  markdown: {
    processor: satteri({ features: { directive: true }, mdastPlugins: [calloutsPlugin] }),
    syntaxHighlight: { type: "shiki", excludeLangs: ["mermaid"] },
    shikiConfig: { themes: { light: "github-light", dark: "github-dark" }, defaultColor: false },
  },
  vite: { plugins: [tailwindcss()] },
});
