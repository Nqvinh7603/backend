import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BANNER_HEAD_SCRIPT } from "@/features/banner/banner";
import { SiteBannerSlot } from "@/features/banner/site-banner-slot";
import { getSiteOwner } from "@/features/site-owner/server";
import { LandingBeacon } from "@/features/acquisition/landing-beacon-client";
import { OnboardingGate } from "@/features/activation/onboarding-gate";
import { CodeCopy } from "@/features/posts/components/code-copy";
import { MediaZoom } from "@/features/posts/components/media-zoom";
import { CODE_COPY_LABEL_ID } from "@/features/posts/server/code-window";
import { proQuestionTotal } from "@/features/interview/server/catalog";
import { AppShell, type ShellLabels } from "@/features/shell/app-shell";
import { getSiteMenu } from "@/features/shell/server/menu";
import { NavProgress } from "@/features/shell/nav-progress";
import { ThemeProvider } from "@/features/shell/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { Rewards } from "@/features/rewards/rewards";
import { SeasonFall } from "@/features/season/season-fall";
import { getStrings, isLocale, localePath, locales } from "@/lib/i18n";
import { absoluteUrl, OG_LOCALES, siteOgImage, SITE_URL } from "@/lib/seo";
import { SIDEBAR_HEAD_SCRIPT } from "@/features/coderun/workspace/workspace-state";
import "../globals.css";

const appFont = Inter({ variable: "--font-app", subsets: ["latin", "vietnamese"], display: "swap" });
// Chữ code chỉ xuất hiện dưới màn hình đầu: không preload, để băng thông lúc đầu dành cho HTML, CSS, Inter và ảnh bìa (LCP).
// Trong lúc chờ, chữ code dùng phông đơn cách của máy đã chỉnh cho rộng bằng JetBrains Mono ("Code Fallback …" ở prose.css) thay
// cho phông thay thế Arial của next/font: phông thật về thì dòng không ngắt lại (trang lab ở 390px từng xê dịch 0,10 vì thế).
const codeFont = JetBrains_Mono({ variable: "--font-code", subsets: ["latin", "vietnamese"], display: "swap", preload: false, adjustFontFallback: false, fallback: ["Code Fallback Menlo", "Code Fallback Consolas", "Courier New"] });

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

// Đọc lựa chọn thu gọn sidebar trước khi vẽ để không nháy (màn làm bài mặc định thu gọn, nhớ riêng: workspace-state.ts), và banner nào
// hiện cho người xem này (đối tượng lần trước, id đã đóng: features/banner) để dải không chen vào sau khi trang chạy.
const headScript = `${SIDEBAR_HEAD_SCRIPT};${BANNER_HEAD_SCRIPT}`;

export default async function LocaleLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  // Bảng mời Pro ghi số câu Pro thật sự mở (không gồm câu chỉ có ở Pro Max).
  const [questionTotal, menu, owner] = await Promise.all([proQuestionTotal(lang), getSiteMenu(), getSiteOwner()]);
  const labels: ShellLabels = {
    siteTitle: strings.siteTitle,
    nav: { ...strings.nav, searchHint: strings.web.searchHint },
    menu: strings.web.menu,
    user: { signIn: strings.web.signIn, signUp: strings.web.signUp, signUpShort: strings.web.signUpShort, signOut: strings.web.signOut, loginHref: localePath(lang, "/login/"), signupHref: localePath(lang, "/signup/") },
  };

  return (
    <html lang={lang} className={`${appFont.variable} ${codeFont.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: headScript }} />
      </head>
      <body className="font-sans">
        <ThemeProvider>
          {/* Thanh chuyển trang trên cùng (bấm link là thấy phản hồi ngay). */}
          <Suspense fallback={null}>
            <NavProgress />
          </Suspense>
          <AppShell locale={lang} labels={labels} searchUrls={[localePath(lang, "/search/pages/"), localePath(lang, "/search/questions/")]} questionTotal={questionTotal} menu={menu} owner={owner}
            // Không bọc Suspense: React gửi mọi khối Suspense trên 500 byte ở cuối HTML của trang lớn, nên banner hiện sau lần vẽ đầu và
            // đẩy cả trang xuống 71px (24/12/2026: CLS 0,087 ở / và /pro/). getSiteBanners() là "use cache" nên trang vẫn tĩnh.
            banner={<SiteBannerSlot locale={lang} />}
          >
            {children}
            {/* Bước làm quen bắt buộc của tài khoản mới (lớp phía trình duyệt, cần người dùng hiện tại: trong AppShell). */}
            <OnboardingGate locale={lang} />
            <LandingBeacon />
          </AppShell>
          <CodeCopy label={strings.web.copyCode} labelId={CODE_COPY_LABEL_ID} />
          <MediaZoom labels={strings.web.zoom} />
          {/* Thông báo thành công / thất bại của mọi thao tác (polish-checklist.md, mục 4). Đứng trên thanh tab dưới (điện thoại, máy tính bảng);
              từ máy tính lùi sang trái cột nút của Otto (features/companion) để không đè lên nhau. */}
          <Toaster position="bottom-right" offset={{ bottom: 80, right: 96 }} mobileOffset={{ bottom: 76 }} closeButton />
          <Rewards locale={lang} />
          {/* Ngày lễ (Noel, Tết, 30/4, 2/9, Trung thu…): một lượt tuyết hay cánh hoa rơi lúc vào trang (features/season). */}
          <SeasonFall />
        </ThemeProvider>
      </body>
    </html>
  );
}
