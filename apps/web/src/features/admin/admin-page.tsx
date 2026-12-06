"use client";

import { ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import type { AdminRole, PeopleCounts, PermissionInfo } from "@/features/api/client";
import { useCurrentUser, type CurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ActivityPanel } from "./activity-panel";
import { AdminOverview } from "./admin-overview";
import { AdminTabs } from "./admin-tabs";
import { AlertsPanel } from "./alerts-panel";
import { areaStrings } from "./area-strings";
import { AuditPanel } from "./audit-panel";
import { CommentsPanel } from "./comments-panel";
import { ContentPanel } from "./content-panel";
import { ContributionsPanel } from "./contributions-panel";
import { InvitesPanel } from "./invites-panel";
import type { NewsletterPost } from "./newsletter";
import { NewsletterPanel } from "./newsletter-panel";
import { isPeopleTab, PEOPLE_TABS, tabCount, type PeopleTab } from "./people-format";
import { PeoplePanel } from "./people-panel";
import { OrdersSection, PlansSection, RequestsSection } from "./pro-panel";
import { has } from "./rbac";
import { RolesPanel } from "./roles-panel";
import { SourcesPanel } from "./sources-panel";
import { areaOf, canOpen, pageHref, visibleTabs, type AdminPageKey } from "./sections";
import { SettingsPanel } from "./settings-panel";
import { BannerSection } from "./banner-panel";
import { VouchersSection } from "./vouchers-panel";
import { useResource } from "./use-resource";

// Một trang của khu quản trị: tên trang, hàng tab (khi có hơn một tab mở được), một câu mô tả tab, rồi nội dung của tab.
// Tab gốc của trang không mở được (người kiểm duyệt bình luận mở /admin/content/) thì chuyển sang tab đầu mở được;
// không còn tab nào thì lời nhắn và lối về Tổng quan. Quyền thật do API kiểm.
export function AdminPage({ locale, page, newsletterPosts = [] }: { locale: Locale; page: AdminPageKey; newsletterPosts?: NewsletterPost[] }) {
  const text = areaStrings(locale);
  const { user } = useCurrentUser();
  const router = useRouter();
  const area = areaOf(page);
  const tabs = visibleTabs(user, area);
  const fallback = !canOpen(user, page) ? tabs[0] : undefined;
  // Số dòng mỗi tab của bảng Người dùng, do bảng báo lên sau mỗi lần tải.
  const [peopleCounts, setPeopleCounts] = useState<PeopleCounts>();

  useEffect(() => {
    if (fallback) router.replace(pageHref(locale, fallback));
  }, [fallback, locale, router]);

  if (!user || fallback) return null;
  if (!canOpen(user, page)) {
    return (
      <div className="flex max-w-xl flex-col items-start gap-4 border border-border bg-card p-5">
        <p className="flex items-start gap-3 text-ui text-foreground">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
          {text.noAccess}
        </p>
        <Link href={pageHref(locale, "overview")} className="inline-flex min-h-6 items-center gap-1.5 text-ui font-semibold text-primary hover:underline">
          <ArrowLeft className="size-4" />
          {text.backToOverview}
        </Link>
      </div>
    );
  }
  const counts = peopleCounts ? Object.fromEntries(PEOPLE_TABS.map((key) => [key, tabCount(peopleCounts, key)])) : undefined;
  return (
    <>
      <PageHeader title={text.areas[area].title} className="mb-5" />
      {tabs.length > 1 && <AdminTabs locale={locale} tabs={tabs} current={page} label={text.tabsLabel(text.areas[area].title)} counts={counts} />}
      <p className={cn("max-w-3xl text-ui text-muted-foreground", tabs.length > 1 ? "mt-4 mb-5" : "-mt-2 mb-6")}>{text.pages[page].description}</p>
      {/* Thanh lọc / công cụ luôn ngay dưới mô tả, cách danh sách 16px, ở mọi tab. */}
      <div className="flex flex-col gap-4">
        <PageBody locale={locale} page={page} user={user} newsletterPosts={newsletterPosts} onPeopleCounts={setPeopleCounts} />
      </div>
    </>
  );
}

function PageBody({ locale, page, user, newsletterPosts, onPeopleCounts }: { locale: Locale; page: AdminPageKey; user: CurrentUser; newsletterPosts: NewsletterPost[]; onPeopleCounts: (counts: PeopleCounts) => void }) {
  if (isPeopleTab(page)) return <PeopleTabBody locale={locale} tab={page} user={user} onCounts={onPeopleCounts} />;
  switch (page) {
    case "overview":
      return <AdminOverview locale={locale} actor={user} />;
    case "sources":
      return <SourcesPanel locale={locale} />;
    case "peopleActivity":
      return <ActivityPanel locale={locale} actor={user} />;
    case "invites":
      return <InvitesTabBody locale={locale} user={user} />;
    case "roles":
      return <RolesTabBody locale={locale} user={user} />;
    case "proOrders":
      return <OrdersSection locale={locale} />;
    case "proRequests":
      return <RequestsSection locale={locale} actor={user} />;
    case "proPlans":
      return <PlansSection locale={locale} />;
    case "proVouchers":
      return <VouchersSection locale={locale} />;
    case "content":
      return <ContentPanel locale={locale} />;
    case "comments":
      return <CommentsPanel locale={locale} actor={user} />;
    case "contributions":
      return <ContributionsPanel locale={locale} />;
    case "newsletter":
      return <NewsletterPanel locale={locale} posts={newsletterPosts} />;
    case "alerts":
      return <AlertsPanel locale={locale} actor={user} />;
    case "audit":
      return <AuditPanel locale={locale} />;
    case "settings":
      return <SettingsPanel locale={locale} />;
    case "banner":
      return <BannerSection locale={locale} />;
  }
}

const NO_ROLES: AdminRole[] = [];

// Danh sách vai trò cho ô chọn vai trò ở Người dùng và Lời mời; server cho đọc khi có roles.* hoặc invites.manage.
function useRoles(user: CurrentUser) {
  const canRead = has(user, "roles.manage") || has(user, "roles.assign") || has(user, "invites.manage");
  return useResource<AdminRole[]>(canRead ? "/admin/roles" : null);
}

function PeopleTabBody({ locale, tab, user, onCounts }: { locale: Locale; tab: PeopleTab; user: CurrentUser; onCounts: (counts: PeopleCounts) => void }) {
  const roles = useRoles(user).data ?? NO_ROLES;
  return <PeoplePanel locale={locale} actor={user} roles={roles} tab={tab} onCounts={onCounts} />;
}

function InvitesTabBody({ locale, user }: { locale: Locale; user: CurrentUser }) {
  const roles = useRoles(user).data ?? NO_ROLES;
  return <InvitesPanel locale={locale} actor={user} roles={roles} />;
}

function RolesTabBody({ locale, user }: { locale: Locale; user: CurrentUser }) {
  const roles = useRoles(user);
  const permissions = useResource<PermissionInfo[]>("/admin/permissions");
  return <RolesPanel locale={locale} actor={user} roles={roles.data} permissions={permissions.data ?? []} error={roles.error ?? permissions.error} onChanged={roles.reload} />;
}
