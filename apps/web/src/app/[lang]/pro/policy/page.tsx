import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { policyPath } from "@/features/pro/policy";
import { policyMetadata, PolicyPage } from "@/features/pro/policy-page";
import { getPolicyData } from "@/features/pro/server/policy-data";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/pro/policy">): Promise<Metadata> {
  const { lang } = await params;
  return lang === "en" ? policyMetadata("en") : {};
}

// Plan & upgrade policy, English (/en/pro/policy/). The Vietnamese page lives at /pro/chinh-sach/.
export default async function PolicyEnPage({ params }: PageProps<"/[lang]/pro/policy">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  if (lang !== "en") redirect(policyPath(lang));
  return <PolicyPage locale="en" data={await getPolicyData("en")} />;
}
