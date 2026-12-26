"use client";

import { ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { AdminRole, PermissionInfo } from "@/features/api/client";
import { can, useCurrentUser, type CurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { ActivityPanel } from "./activity-panel";
import { AdminOverview } from "./admin-overview";
import { AdminTabs } from "./admin-tabs";
import { AlertsPanel } from "./alerts-panel";
import { areaStrings } from "./area-strings";
import { AuditPanel } from "./audit-panel";
import { BannerSection } from "./banner-panel";
import { ChallengeBlock } from "./challenge-block";
import { CampaignsPanel } from "./campaigns-panel";
import { CoursesPanel } from "./courses-panel";
import { ContentPanel } from "./content-panel";
import { EmailAutomationsPanel, EmailOverviewPanel } from "./email-panel";
import { FeaturesPanel } from "./features-panel";
import { FeedbackPanel } from "./feedback-panel";
import { FunnelBlock } from "./funnel-block";
import { InvitesPanel } from "./invites-panel";
import { MailLogPanel } from "./mail-log-panel";
import { MenuPanel } from "./menu-panel";
import { ModerationPanel } from "./moderation-panel";
import type { NewsletterPost } from "./newsletter";
import { OrdersPanel } from "./orders-panel";
import { PeoplePanel } from "./people-panel";
import { PlansSection } from "./pro-panel";
import { has } from "./rbac";
import { ReferralsBlock } from "./referrals-block";
import { ReferralsPanel } from "./referrals-panel";
import { AiSpendPanel } from "./ai-spend-panel";
import { AwsLabsBlock } from "./aws-labs-block";
import { LevelTestAttempts } from "./level-test-attempts";
import { LevelTestBank } from "./level-test-bank";
import { LevelTestOverview } from "./level-test-overview";
import { LevelTestBoardPanel, LevelTestPrizesPanel } from "./level-test-panel";
import { RolesPanel } from "./roles-panel";
import { areaOf, canOpen, isSubPage, pageHref, visibleTabs, type AdminPageKey } from "./sections";
import { SettingsPanel } from "./settings-panel";
import { SiteOwnerPanel } from "./site-owner-panel";
import { SourcesPanel } from "./sources-panel";
import { useResource } from "./use-resource";
import { VouchersSection } from "./vouchers-panel";
import { GiftCodesSection } from "./gift-codes-panel";

// Một trang của khu quản trị: tên trang và một câu mô tả, hàng tab (chỉ Nội dung và Cài đặt, khi mở được hơn một tab), rồi
// nội dung. Trang con của Tổng quan (Hoạt động, Nguồn & phễu) có lối "‹ Tổng quan" thay cho hàng tab. Tab gốc của trang
// không mở được (người kiểm duyệt mở /admin/settings/) thì chuyển sang tab đầu mở được; không còn tab nào thì lời nhắn và
// lối về Tổng quan. Quyền thật do API kiểm.
export function AdminPage({ locale, page, newsletterPosts = [] }: { locale: Locale; page: AdminPageKey; newsletterPosts?: NewsletterPost[] }) {
  const text = areaStrings(locale);
  const { user } = useCurrentUser();
  const router = useRouter();
  const area = areaOf(page);
  const tabs = visibleTabs(user, area);
  const fallback = !canOpen(user, page) && !isSubPage(page) ? tabs[0] : undefined;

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
  const isSub = isSubPage(page);
  const hasTabs = !isSub && tabs.length > 1;
  return (
    <>
      <header className="max-w-3xl">
        {isSub && (
          <Link href={pageHref(locale, "overview")} className="mb-2 inline-flex min-h-6 items-center text-ui font-semibold text-primary hover:underline">
            {text.back(text.areas.overview.title)}
          </Link>
        )}
        <h1 className="text-title-sm text-balance text-foreground sm:text-title">{isSub || hasTabs ? (isSub ? text.pages[page].label : text.areas[area].title) : text.areas[area].title}</h1>
        <p className="mt-1 text-ui text-muted-foreground">{text.pages[page].description}</p>
      </header>
      {hasTabs && (
        <div className="mt-5">
          <AdminTabs locale={locale} tabs={tabs} current={page} label={text.tabsLabel(text.areas[area].title)} />
        </div>
      )}
      <div className="mt-6 flex flex-col gap-4">
        <PageBody locale={locale} page={page} user={user} newsletterPosts={newsletterPosts} />
      </div>
    </>
  );
}

function PageBody({ locale, page, user, newsletterPosts }: { locale: Locale; page: AdminPageKey; user: CurrentUser; newsletterPosts: NewsletterPost[] }) {
  switch (page) {
    case "overview":
      return <AdminOverview locale={locale} actor={user} />;
    case "activity":
      return (
        <div className="flex flex-col gap-10">
          <ActivityPanel locale={locale} actor={user} />
          {can(user, "analytics.read") && <AwsLabsBlock locale={locale} />}
        </div>
      );
    case "sources":
      return (
        <div className="flex flex-col gap-10">
          <SourcesPanel locale={locale} />
          <FunnelBlock locale={locale} />
          <ChallengeBlock locale={locale} />
          <ReferralsBlock locale={locale} />
        </div>
      );
    case "aiSpend":
      return <AiSpendPanel locale={locale} actor={user} />;
    case "referrals":
      return <ReferralsPanel locale={locale} actor={user} />;
    case "levelTest":
      return <LevelTestOverview locale={locale} />;
    case "levelTestAttempts":
      return <LevelTestAttempts locale={locale} actor={user} />;
    case "levelTestBoard":
      return <LevelTestBoardPanel locale={locale} />;
    case "levelTestPrizes":
      return <LevelTestPrizesPanel locale={locale} actor={user} />;
    case "levelTestBank":
      return <LevelTestBank locale={locale} actor={user} />;
    case "people":
      return <PeopleBody locale={locale} user={user} />;
    case "orders":
      return <OrdersPanel locale={locale} actor={user} />;
    case "courses":
      return <CoursesPanel locale={locale} />;
    case "moderation":
      return <ModerationPanel locale={locale} actor={user} />;
    case "feedback":
      return <FeedbackPanel locale={locale} />;
    case "contentStatus":
      return <ContentPanel locale={locale} />;
    case "plans":
      return (
        <div className="flex flex-col gap-8">
          <PlansSection locale={locale} />
          <VouchersSection locale={locale} />
          <GiftCodesSection locale={locale} />
        </div>
      );
    case "banner":
      return <BannerSection locale={locale} />;
    case "email":
      return <EmailOverviewPanel locale={locale} />;
    case "emailAutomations":
      return <EmailAutomationsPanel locale={locale} actor={user} />;
    case "campaigns":
      return <CampaignsPanel locale={locale} actor={user} posts={newsletterPosts} />;
    case "emailLog":
      return <MailLogPanel locale={locale} />;
    case "features":
      return <FeaturesPanel locale={locale} />;
    case "menu":
      return <MenuPanel locale={locale} />;
    case "roles":
      return <RolesBody locale={locale} user={user} />;
    case "accessAudit":
      return <AuditPanel locale={locale} prefixes={ACCESS_AUDIT_PREFIXES} />;
    case "access":
      return <InvitesBody locale={locale} user={user} />;
    case "alerts":
      return <AlertsPanel locale={locale} actor={user} />;
    case "audit":
      return <AuditPanel locale={locale} />;
    case "system":
      return (
        <div className="space-y-6">
          <SettingsPanel locale={locale} />
          <SiteOwnerPanel locale={locale} />
        </div>
      );
  }
}

const NO_ROLES: AdminRole[] = [];

// Danh sách vai trò cho ô chọn vai trò ở Người dùng và Lời mời; server cho đọc khi có roles.* hoặc invites.manage.
function useRoles(user: CurrentUser) {
  const canRead = has(user, "roles.manage") || has(user, "roles.assign") || has(user, "invites.manage");
  return useResource<AdminRole[]>(canRead ? "/admin/roles" : null);
}

function PeopleBody({ locale, user }: { locale: Locale; user: CurrentUser }) {
  const roles = useRoles(user).data ?? NO_ROLES;
  return <PeoplePanel locale={locale} actor={user} roles={roles} />;
}

// Thao tác thuộc về quyền truy cập, cho tab Phân quyền › Nhật ký (API lọc theo tiền tố, tối đa năm).
const ACCESS_AUDIT_PREFIXES = ["feature.", "menu.", "role.", "user.", "invite."];

// Phân quyền › Vai trò: danh sách vai trò và ma trận vai trò × quyền (sửa được với roles.manage).
function RolesBody({ locale, user }: { locale: Locale; user: CurrentUser }) {
  const roles = useRoles(user);
  return <RolesBlock locale={locale} user={user} roles={roles.data} error={roles.error} onChanged={roles.reload} />;
}

// Cài đặt › Lời mời: mời người mới vào với một vai trò (invites.manage).
function InvitesBody({ locale, user }: { locale: Locale; user: CurrentUser }) {
  const roles = useRoles(user);
  return <InvitesPanel locale={locale} actor={user} roles={roles.data ?? NO_ROLES} />;
}

function RolesBlock({ locale, user, roles, error, onChanged }: { locale: Locale; user: CurrentUser; roles?: AdminRole[]; error?: string; onChanged: () => void }) {
  const permissions = useResource<PermissionInfo[]>("/admin/permissions");
  return <RolesPanel locale={locale} actor={user} roles={roles} permissions={permissions.data ?? []} error={error ?? permissions.error} onChanged={onChanged} />;
}
