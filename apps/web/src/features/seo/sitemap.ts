import { isIndexable } from "@/features/access/gate";
import { localePath, locales, type Locale } from "@/lib/i18n";
import { absoluteUrl, LANGUAGE_TAGS } from "@/lib/seo";

// Sitemap dạng chỉ mục: /sitemap.xml liệt kê các file con /sitemaps/<nguồn>-<ngôn ngữ>-<số>.xml.
// Mỗi nguồn (bài viết, phỏng vấn, từ vựng, trang tĩnh…) tự đọc từ dữ liệu của nó; file con cắt theo CHUNK_SIZE URL
// (giới hạn của giao thức là 50.000 URL / 50 MB), nên thêm hàng chục nghìn trang chỉ sinh thêm file, không sửa code.
// Trang không được lập chỉ mục (cần đăng nhập, màn xác thực, noindex: isIndexable) tự bị lọc, kể cả khi nguồn có trả về;
// mở khoá một mục (bỏ khỏi GATED_PREFIXES) là URL của nó tự vào sitemap.

export const CHUNK_SIZE = 5000;

// path không có /en, có dấu / cuối. lastmod: ISO 8601.
export type SitemapEntry = { path: string; lastmod?: string };
export type SitemapSource = { name: string; entries: (locale: Locale) => Promise<SitemapEntry[]> };
export type SitemapUrl = { loc: string; lastmod?: string; alternates: { hreflang: string; href: string }[] };
export type SitemapChunk = { file: string; source: string; locale: Locale; urls: SitemapUrl[] };

export function chunkFile(source: string, locale: Locale, index: number) {
  return `${source}-${locale}-${index + 1}.xml`;
}

// Một nguồn → các file con theo từng ngôn ngữ. hreflang chỉ trỏ tới bản ngôn ngữ thật sự có cùng path;
// x-default là bản tiếng Việt khi có.
// claimed: path đã thuộc nguồn đứng trước (mỗi URL chỉ nằm ở một file con).
export async function buildSourceChunks(source: SitemapSource, chunkSize = CHUNK_SIZE, claimed = new Map<Locale, Set<string>>()): Promise<SitemapChunk[]> {
  const byLocale = new Map<Locale, SitemapEntry[]>();
  for (const locale of locales) {
    if (!claimed.has(locale)) claimed.set(locale, new Set());
    const seen = claimed.get(locale)!;
    const entries = (await source.entries(locale)).filter((entry) => isIndexable(entry.path) && !seen.has(entry.path) && seen.add(entry.path));
    byLocale.set(locale, entries);
  }
  const available = new Map(locales.map((locale) => [locale, new Set(byLocale.get(locale)!.map((entry) => entry.path))]));
  const chunks: SitemapChunk[] = [];
  for (const locale of locales) {
    const urls = byLocale.get(locale)!.map((entry): SitemapUrl => {
      const langs = locales.filter((other) => available.get(other)!.has(entry.path));
      const alternates = langs.length > 1 ? langs.map((other) => ({ hreflang: LANGUAGE_TAGS[other], href: absoluteUrl(localePath(other, entry.path)) })) : [];
      if (alternates.length > 0) alternates.push({ hreflang: "x-default", href: absoluteUrl(localePath(langs.includes("vi") ? "vi" : langs[0], entry.path)) });
      return { loc: absoluteUrl(localePath(locale, entry.path)), lastmod: entry.lastmod, alternates };
    });
    for (let start = 0, index = 0; start < urls.length; start += chunkSize, index++) {
      chunks.push({ file: chunkFile(source.name, locale, index), source: source.name, locale, urls: urls.slice(start, start + chunkSize) });
    }
  }
  return chunks;
}

// Nguồn đứng trước thắng khi hai nguồn cùng trả một path.
export async function buildAllChunks(sources: SitemapSource[], chunkSize = CHUNK_SIZE) {
  const claimed = new Map<Locale, Set<string>>();
  const chunks: SitemapChunk[] = [];
  for (const source of sources) chunks.push(...(await buildSourceChunks(source, chunkSize, claimed)));
  return chunks;
}

const escapeXml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const newest = (urls: SitemapUrl[]) => urls.reduce<string | undefined>((max, url) => (url.lastmod && (!max || url.lastmod > max) ? url.lastmod : max), undefined);

export function renderSitemapIndex(chunks: SitemapChunk[]) {
  const items = chunks.map((chunk) => {
    const lastmod = newest(chunk.urls);
    return `<sitemap><loc>${escapeXml(absoluteUrl(`/sitemaps/${chunk.file}`))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</sitemap>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.join("\n")}\n</sitemapindex>\n`;
}

export function renderUrlset(urls: SitemapUrl[]) {
  const items = urls.map((url) => {
    const links = url.alternates.map((link) => `<xhtml:link rel="alternate" hreflang="${link.hreflang}" href="${escapeXml(link.href)}"/>`).join("");
    return `<url><loc>${escapeXml(url.loc)}</loc>${url.lastmod ? `<lastmod>${url.lastmod}</lastmod>` : ""}${links}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${items.join("\n")}\n</urlset>\n`;
}

// Sitemap đổi theo mỗi lần build (nội dung nằm trong repo): CDN giữ 1 giờ, dùng bản cũ thêm 1 ngày khi đang lấy bản mới.
export const SITEMAP_HEADERS = { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400" };
