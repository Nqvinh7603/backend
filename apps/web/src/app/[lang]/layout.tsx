import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteBannerSlot } from "@/features/banner/site-banner-slot";
import { CodeCopy } from "@/features/posts/components/code-copy";
import { MediaZoom } from "@/features/posts/components/media-zoom";
import { CODE_COPY_LABEL_ID } from "@/features/posts/server/code-window";
import { getInterviewTopics, interviewTotal } from "@/features/interview/server/catalog";
import { getAllLabs } from "@/features/labs/server/labs";
import { getPosts } from "@/features/posts/server/content";
import { stageOfPost } from "@/features/roadmap/stages";
import { orderedFlows } from "@/features/simulations/layout";
import { AppShell, type ShellLabels } from "@/features/shell/app-shell";
import type { SearchItem } from "@/features/shell/search-command";
import { ThemeProvider } from "@/features/shell/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { getStrings, isLocale, localePath, locales, type Locale } from "@/lib/i18n";
import { absoluteUrl, OG_LOCALES, siteOgImage, SITE_URL } from "@/lib/seo";
import { SIDEBAR_HEAD_SCRIPT } from "@/features/coderun/workspace/workspace-state";
import "../globals.css";

const appFont = Inter({ variable: "--font-app", subsets: ["latin", "vietnamese"], display: "swap" });
// Chữ code chỉ xuất hiện dưới màn hình đầu: không preload, để băng thông lúc đầu dành cho HTML, CSS, Inter và ảnh bìa (LCP).
const codeFont = JetBrains_Mono({ variable: "--font-code", subsets: ["latin", "vietnamese"], display: "swap", preload: false });

const ICON_VERSION = 2;

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const strings = getStrings(lang);
  return {
    metadataBase: new URL(SITE_URL),
    // Mặc định cho trang không tự khai báo (trang công khai dùng pageMetadata trong lib/seo.ts, khai báo đủ bộ).
    openGraph: { siteName: strings.siteTitle, description: strings.web.tagline, type: "website", locale: OG_LOCALES[lang], alternateLocale: [OG_LOCALES[lang === "vi" ? "en" : "vi"]], images: [{ url: absoluteUrl(siteOgImage(lang)), width: 1200, height: 630, type: "image/png" }] },
    twitter: { card: "summary_large_image" },
    title: { default: strings.siteTitle, template: `%s · ${strings.siteTitle}` },
    description: strings.web.tagline,
    // ?v=: trình duyệt giữ favicon rất lâu; đổi số khi đổi logo để mọi người tải bản mới (SteelReed, 26/11/2026).
    icons: { icon: [{ url: `/favicon.ico?v=${ICON_VERSION}`, sizes: "any" }, { url: `/favicon.svg?v=${ICON_VERSION}`, type: "image/svg+xml" }], apple: `/apple-touch-icon.png?v=${ICON_VERSION}` },
    manifest: "/manifest.webmanifest",
  };
}

export const viewport: Viewport = { themeColor: "#1e40af" };

// Đọc lựa chọn thu gọn sidebar trước khi vẽ để không nháy (màn làm bài mặc định thu gọn, nhớ riêng: workspace-state.ts).
const sidebarScript = SIDEBAR_HEAD_SCRIPT;

export default async function LocaleLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const [searchItems, questionTotal] = await Promise.all([buildSearchItems(lang), interviewTotal(lang)]);
  const labels: ShellLabels = {
    siteTitle: strings.siteTitle,
    nav: { ...strings.nav, searchHint: strings.web.searchHint },
    menu: strings.web.menu,
    user: { signIn: strings.web.signIn, signUp: strings.web.signUp, signUpShort: strings.web.signUpShort, signOut: strings.web.signOut, loginHref: localePath(lang, "/login/"), signupHref: localePath(lang, "/signup/") },
  };

  return (
    <html lang={lang} className={`${appFont.variable} ${codeFont.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: sidebarScript }} />
      </head>
      <body className="font-sans">
        <ThemeProvider>
          <AppShell locale={lang} labels={labels} searchItems={searchItems} searchMoreUrl={localePath(lang, "/search/questions/")} questionTotal={questionTotal}
            banner={
              <Suspense fallback={null}>
                <SiteBannerSlot locale={lang} />
              </Suspense>
            }
          >
            {children}
          </AppShell>
          <CodeCopy label={strings.web.copyCode} labelId={CODE_COPY_LABEL_ID} />
          <MediaZoom labels={strings.web.zoom} />
          {/* Thông báo thành công / thất bại của mọi thao tác (polish-checklist.md, mục 4). Đứng trên thanh tab dưới (điện thoại, máy tính bảng). */}
          <Toaster position="bottom-right" offset={{ bottom: 80 }} mobileOffset={{ bottom: 76 }} closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}

// Mục tìm đi kèm mọi trang: bài viết (theo chặng), chủ đề và bộ câu phỏng vấn, mô phỏng, bài tập. Câu hỏi lẻ tải riêng.
async function buildSearchItems(locale: Locale): Promise<SearchItem[]> {
  const [posts, topics, labs] = await Promise.all([getPosts(locale), getInterviewTopics(locale), getAllLabs(locale)]);
  const strings = getStrings(locale);
  const other = locale === "vi" ? "Khác" : "Other";
  return [
    ...posts.map((post) => ({ title: post.title, href: localePath(locale, `/posts/${post.slug}/`), group: stageOfPost(post.slug)?.title[locale] ?? other })),
    ...topics.map((topic) => ({ title: topic.title, href: localePath(locale, `/interview/${topic.id}/`), group: strings.web.menu.interview })),
    ...orderedFlows.map((flow) => ({ title: flow.title[locale], href: localePath(locale, `/architecture/${flow.id}/`), group: strings.web.menu.simulations })),
    ...labs.map((lab) => ({ title: lab.title, href: localePath(locale, `/project/${lab.slug}/`), group: strings.web.menu.exercises })),
  ];
}
