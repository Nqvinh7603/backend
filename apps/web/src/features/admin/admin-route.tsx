import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { AdminPage } from "./admin-page";
import { areaStrings } from "./area-strings";
import type { NewsletterPost } from "./newsletter";
import { areaOf, areaTabs, type AdminPageKey } from "./sections";

// Phần chung của các route app/[lang]/admin/**: mỗi route chỉ gọi hai hàm này với khoá mục của nó.
type Params = Promise<{ lang: string }>;

export async function adminMetadata(params: Params, page: AdminPageKey): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = areaStrings(lang);
  const area = text.areas[areaOf(page)].title;
  const title = page === "overview" ? text.area : areaTabs(areaOf(page))[0] === page ? `${area} · ${text.area}` : `${text.pages[page].label} · ${area} · ${text.area}`;
  return { title, robots: { index: false } };
}

export async function AdminRoute({ params, page, newsletterPosts }: { params: Params; page: AdminPageKey; newsletterPosts?: NewsletterPost[] }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <AdminPage locale={lang} page={page} newsletterPosts={newsletterPosts} />;
}
