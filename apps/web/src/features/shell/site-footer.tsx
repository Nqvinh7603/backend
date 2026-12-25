"use client";

import Link from "next/link";
import { profile } from "@/features/about/profile";
import { BrandBadge } from "@/features/brand/logo";
import { communityStrings } from "@/features/community/community";
import { CommunityLink } from "@/features/community/community-link";
import { FooterFeedbackLinks } from "@/features/companion/footer-links";
import { LEGAL_PATHS, legalLabels } from "@/features/legal/content";
import { policyPath } from "@/features/pro/policy";
import { ownerRows, type SiteOwner } from "@/features/site-owner/site-owner";
import { localePath, type Locale } from "@/lib/i18n";
import { stripLocale, type MenuLabels } from "./nav";

const TEXT = {
  vi: {
    nav: "Liên kết chân trang",
    payment: "Quét mã QR bằng app ngân hàng hoặc MoMo. Chuyển xong là dùng được ngay, hết hạn không tự trừ tiền.",
    contact: "Liên hệ:",
    copyright: "© 2026 SteelReed. Khi trích dẫn nội dung, xin ghi nguồn SteelReed kèm liên kết.",
    about: "Về SteelReed",
    policies: "Gói và chính sách",
    contribute: "Đóng góp",
    planPolicy: "Chính sách gói",
  },
  en: {
    nav: "Footer links",
    payment: "Scan a QR code with your banking app or MoMo. Your plan opens right after the transfer, and you are never charged again when it ends.",
    contact: "Contact:",
    copyright: "© 2026 SteelReed. When quoting, please credit SteelReed and link to the source.",
    about: "About SteelReed",
    policies: "Plans and policies",
    contribute: "Contribute",
    planPolicy: "Plan policy",
  },
} satisfies Record<Locale, Record<string, string>>;

const LINK = "inline-flex min-h-6 items-center text-left underline-offset-4 hover:text-foreground hover:underline";

// Chân trang của mọi trang trong khung app. pr-20 / lg:pr-24: chừa cột nút nổi của Otto ở góc phải dưới để không đè link.
export function SiteFooter({ locale, owner, menu, pathname }: { locale: Locale; owner?: SiteOwner | null; menu: MenuLabels; pathname: string }) {
  const text = TEXT[locale];
  const legal = legalLabels(locale);
  const link = (href: string, label: string) => (
    <li>
      <Link href={href} prefetch={false} aria-current={pathname === stripLocale(href) ? "page" : undefined} className={LINK}>
        {label}
      </Link>
    </li>
  );
  return (
    <footer className="grid grid-cols-2 gap-x-6 gap-y-8 border-t border-border py-8 pr-20 pb-24 pl-4 text-ui text-muted-foreground sm:pl-8 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:gap-x-16 lg:pr-28 lg:pb-8">
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <p className="flex items-center gap-2 font-semibold text-foreground">
          <BrandBadge size="sm" />
          SteelReed
        </p>
        <p className="mt-3 max-w-md text-pretty">{text.payment}</p>
        {owner && (
          <dl className="mt-4 grid max-w-md gap-1">
            {ownerRows(owner, locale).map((row) => (
              <div key={row.label} className="wrap-anywhere">
                <dt className="inline font-semibold text-foreground">{row.label}:</dt> <dd className="inline">{row.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className={owner ? "mt-1" : "mt-2"}>
          {text.contact}{" "}
          <a href={`mailto:${profile.links.email}`} className="font-semibold text-foreground underline-offset-4 hover:underline">
            {profile.links.email}
          </a>
        </p>
        <p className="mt-4 max-w-md text-meta text-pretty">{text.copyright}</p>
      </div>
      <nav aria-label={text.nav} className="contents">
        <div>
          <p id="footer-about" className="font-semibold text-foreground">
            {text.about}
          </p>
          <ul aria-labelledby="footer-about" className="mt-2 space-y-1">
            {link(localePath(locale, "/about/"), menu.about)}
            {link(localePath(locale, "/mentor/"), menu.mentor)}
            {link(localePath(locale, "/resources/"), menu.resources)}
            {link(localePath(locale, "/contribute/"), text.contribute)}
            <li>
              <CommunityLink surface="footer" newTabLabel={communityStrings(locale).newTab} className={LINK}>
                {communityStrings(locale).footer}
              </CommunityLink>
            </li>
            <li className="flex flex-col items-start gap-1">
              <FooterFeedbackLinks locale={locale} className={`${LINK} cursor-pointer`} />
            </li>
          </ul>
        </div>
        <div>
          <p id="footer-policies" className="font-semibold text-foreground">
            {text.policies}
          </p>
          <ul aria-labelledby="footer-policies" className="mt-2 space-y-1">
            {link(localePath(locale, "/pro/"), menu.pro)}
            {link(policyPath(locale), text.planPolicy)}
            {link(localePath(locale, LEGAL_PATHS.purchase), legal.purchase)}
            {link(localePath(locale, LEGAL_PATHS.terms), legal.terms)}
            {link(localePath(locale, LEGAL_PATHS.privacy), legal.privacy)}
          </ul>
        </div>
      </nav>
    </footer>
  );
}
