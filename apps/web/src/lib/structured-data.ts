import { localePath, type Locale } from "./i18n";
import { absoluteUrl, clampDescription, LANGUAGE_TAGS, SITE_URL } from "./seo";

// JSON-LD (schema.org) cho máy tìm kiếm. Hàm thuần, trả object; <JsonLd> (components/json-ld.tsx) in ra thẻ script.
// Kiểm hình dạng ở structured-data.test.ts. Mọi URL tuyệt đối, dựng từ SITE_URL.

type Thing = Record<string, unknown>;
const CONTEXT = "https://schema.org";

// @id cố định để các khối trỏ nhau (bài viết → tác giả, → website) thay vì lặp lại.
export const ids = {
  website: (locale: Locale) => `${absoluteUrl(localePath(locale, "/"))}#website`,
  author: () => `${SITE_URL}/about/#person`,
  organization: () => `${SITE_URL}/#organization`,
};

// Logo vuông PNG cho Organization (Google cần ảnh raster, cạnh ≥ 112px).
export const ORGANIZATION_LOGO = { path: "/icons/icon-512.png", size: 512 };

// Nhà phát hành là thương hiệu SteelReed (tên site), không phải cá nhân tác giả.
export function organization(name: string): Thing {
  return {
    "@type": "Organization",
    "@id": ids.organization(),
    name,
    url: `${SITE_URL}/`,
    logo: { "@type": "ImageObject", url: absoluteUrl(ORGANIZATION_LOGO.path), width: ORGANIZATION_LOGO.size, height: ORGANIZATION_LOGO.size },
  };
}

export type Author = { name: string; jobTitle?: string; image?: string; sameAs?: string[]; description?: string };

export function personJsonLd(locale: Locale, author: Author): Thing {
  return {
    "@context": CONTEXT,
    "@type": "Person",
    "@id": ids.author(),
    name: author.name,
    url: absoluteUrl(localePath(locale, "/about/")),
    ...(author.jobTitle && { jobTitle: author.jobTitle }),
    ...(author.description && { description: clampDescription(author.description, 300) }),
    ...(author.image && { image: absoluteUrl(author.image) }),
    ...(author.sameAs?.length && { sameAs: author.sameAs }),
  };
}

// Trang chủ: WebSite (tên SteelReed, nhà phát hành là Organization) kèm SearchAction (ô tìm của Thư viện đọc ?q=).
export function websiteJsonLd(locale: Locale, site: { name: string; description: string }): Thing {
  return {
    "@context": CONTEXT,
    "@type": "WebSite",
    "@id": ids.website(locale),
    url: absoluteUrl(localePath(locale, "/")),
    name: site.name,
    description: clampDescription(site.description),
    inLanguage: LANGUAGE_TAGS[locale],
    publisher: organization(site.name),
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${absoluteUrl(localePath(locale, "/posts/"))}?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

export type ArticleInput = {
  locale: Locale;
  slug: string;
  title: string;
  description: string;
  date: string;
  updated?: string;
  tags: string[];
  image: string;
  author: string;
  siteName: string;
  // Bài Pro: phần sau chỗ cắt nằm trong khối class PAYWALL_CLASS (đầy đủ cho người được đọc, bảng mời Pro cho người khác).
  paywalled?: boolean;
};

// Nội dung trả phí theo hướng dẫn của Google (isAccessibleForFree + hasPart.cssSelector): máy tìm kiếm nhận đúng bản khách
// nhận (phần đầu bài + bảng mời), không cloaking; khai báo này cho Google biết phần còn lại bị khoá có chủ đích.
export const PAYWALL_CLASS = "pro-gated";

// Bài viết: TechArticle (bài kỹ thuật, có cấp độ độc giả ngầm hiểu qua nội dung).
export function articleJsonLd(post: ArticleInput): Thing {
  const url = absoluteUrl(localePath(post.locale, `/posts/${post.slug}/`));
  return {
    "@context": CONTEXT,
    "@type": "TechArticle",
    "@id": `${url}#article`,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    headline: post.title.length > 110 ? `${post.title.slice(0, 109)}…` : post.title,
    description: clampDescription(post.description),
    image: { "@type": "ImageObject", url: absoluteUrl(post.image), width: 1200, height: 630 },
    datePublished: post.date,
    dateModified: post.updated ?? post.date,
    inLanguage: LANGUAGE_TAGS[post.locale],
    ...(post.tags.length > 0 && { keywords: post.tags.join(", ") }),
    author: { "@type": "Person", "@id": ids.author(), name: post.author, url: absoluteUrl(localePath(post.locale, "/about/")) },
    publisher: organization(post.siteName),
    isPartOf: { "@type": "WebSite", "@id": ids.website(post.locale), name: post.siteName, url: absoluteUrl(localePath(post.locale, "/")) },
    ...(post.paywalled && { isAccessibleForFree: false, hasPart: { "@type": "WebPageElement", isAccessibleForFree: false, cssSelector: `.${PAYWALL_CLASS}` } }),
  };
}

// Đường dẫn vụn bánh mì: path không có /en (hàm tự thêm theo locale).
export function breadcrumbJsonLd(locale: Locale, items: { name: string; path: string }[]): Thing {
  return {
    "@context": CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: absoluteUrl(localePath(locale, item.path)) })),
  };
}

// Từ vựng: một DefinedTermSet mô tả bộ thuật ngữ (không liệt kê từng từ: cả bộ vài trăm KB, tải phía trình duyệt).
export function definedTermSetJsonLd(locale: Locale, set: { name: string; description: string; path: string; terms?: { name: string; description: string }[] }): Thing {
  const url = absoluteUrl(localePath(locale, set.path));
  return {
    "@context": CONTEXT,
    "@type": "DefinedTermSet",
    "@id": `${url}#terms`,
    url,
    name: set.name,
    description: clampDescription(set.description),
    inLanguage: LANGUAGE_TAGS[locale],
    ...(set.terms?.length && { hasDefinedTerm: set.terms.map((term) => ({ "@type": "DefinedTerm", name: term.name, description: term.description, inDefinedTermSet: `${url}#terms` })) }),
  };
}

// Bản xem trước của một mô phỏng / bài tập: LearningResource (schema.org), gọn. path không có /en.
export type LearningResourceInput = {
  locale: Locale;
  path: string;
  name: string;
  description: string;
  resourceType: string;
  level?: string;
  keywords?: string[];
  minutes?: number;
  siteName: string;
};

export function learningResourceJsonLd(input: LearningResourceInput): Thing {
  const url = absoluteUrl(localePath(input.locale, input.path));
  return {
    "@context": CONTEXT,
    "@type": "LearningResource",
    "@id": `${url}#resource`,
    url,
    name: input.name,
    description: clampDescription(input.description),
    inLanguage: LANGUAGE_TAGS[input.locale],
    learningResourceType: input.resourceType,
    ...(input.level && { educationalLevel: input.level }),
    ...(input.keywords?.length && { keywords: input.keywords.join(", ") }),
    ...(input.minutes && { timeRequired: `PT${input.minutes}M` }),
    isAccessibleForFree: true,
    publisher: organization(input.siteName),
    isPartOf: { "@type": "WebSite", "@id": ids.website(input.locale), name: input.siteName, url: absoluteUrl(localePath(input.locale, "/")) },
  };
}

// Chuỗi an toàn để nhúng vào <script type="application/ld+json">: không để "</script>" hay "<!--" đóng thẻ sớm.
export function serializeJsonLd(data: Thing | Thing[]) {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
