import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { policyPath } from "@/features/pro/policy";
import { policyMetadata, PolicyPage } from "@/features/pro/policy-page";
import { getPolicyData } from "@/features/pro/server/policy-data";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/pro/chinh-sach">): Promise<Metadata> {
  const { lang } = await params;
  return lang === "vi" ? policyMetadata("vi") : {};
}

// Chính sách gói & nâng cấp, bản tiếng Việt (/pro/chinh-sach/). Bản tiếng Anh ở /en/pro/policy/.
export default async function PolicyViPage({ params }: PageProps<"/[lang]/pro/chinh-sach">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  if (lang !== "vi") redirect(policyPath(lang));
  return <PolicyPage locale="vi" data={await getPolicyData("vi")} />;
}
