import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { CodeCopy } from "@/features/posts/components/code-copy";
import { getPosts } from "@/features/posts/server/content";
import { stageOfPost } from "@/features/roadmap/stages";
import { AppShell, type ShellLabels } from "@/features/shell/app-shell";
import type { SearchItem } from "@/features/shell/search-command";
import { ThemeProvider } from "@/features/shell/theme-provider";
import { getStrings, isLocale, localePath, locales, type Locale } from "@/lib/i18n";
import { SITE_URL } from "@/lib/seo";
import "../globals.css";

const appFont = Inter({ variable: "--font-app", subsets: ["latin", "vietnamese"], display: "swap" });
const codeFont = JetBrains_Mono({ variable: "--font-code", subsets: ["latin"], display: "swap" });

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const strings = getStrings(lang);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: strings.siteTitle, template: `%s · ${strings.siteTitle}` },
    description: strings.siteDescription,
    icons: { icon: "/favicon.svg", apple: "/icons/apple-touch-icon.png" },
    manifest: "/manifest.webmanifest",
  };
}

// Đọc lựa chọn thu gọn sidebar trước khi vẽ để không nháy.
const sidebarScript = `try{if(localStorage.getItem("sidebar")==="collapsed")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`;

export default async function LocaleLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const searchItems = await buildSearchItems(lang);
  const labels: ShellLabels = {
    siteTitle: strings.siteTitle,
    nav: strings.nav,
    menu: strings.web.menu,
    user: { signIn: strings.web.signIn, signOut: strings.web.signOut, loginHref: localePath(lang, "/login/") },
  };

  return (
    <html lang={lang} className={`${appFont.variable} ${codeFont.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: sidebarScript }} />
      </head>
      <body className="font-sans">
        <ThemeProvider>
          <AppShell locale={lang} labels={labels} searchItems={searchItems}>
            {children}
          </AppShell>
          <CodeCopy />
        </ThemeProvider>
      </body>
    </html>
  );
}

async function buildSearchItems(locale: Locale): Promise<SearchItem[]> {
  const posts = await getPosts(locale);
  const other = locale === "vi" ? "Khác" : "Other";
  return posts.map((post) => ({
    title: post.title,
    href: localePath(locale, `/posts/${post.slug}/`),
    group: stageOfPost(post.slug)?.title[locale] ?? other,
  }));
}
