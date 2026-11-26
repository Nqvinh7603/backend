import { profile } from "@/features/about/profile";
import type { Locale } from "@/lib/i18n";
import type { Author } from "@/lib/structured-data";

// Tác giả của mọi bài (JSON-LD Person, trang Giới thiệu), lấy từ hồ sơ ở features/about/profile.ts.
export function siteAuthor(locale: Locale): Author {
  return {
    name: profile.name[locale],
    jobTitle: profile.title[locale],
    description: profile.bio[locale],
    image: profile.avatar,
    sameAs: [profile.links.github, profile.links.linkedin, profile.links.portfolio[locale]],
  };
}
