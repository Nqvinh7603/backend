"use client";

import { ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import type { AdminRole, PermissionInfo } from "@/features/api/client";
import { useCurrentUser, type CurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { AdminOverview } from "./admin-overview";
import { AlertsPanel } from "./alerts-panel";
import { areaStrings } from "./area-strings";
import { AuditPanel } from "./audit-panel";
import { CommentsPanel } from "./comments-panel";
import { ContentPanel } from "./content-panel";
import { ContributionsPanel } from "./contributions-panel";
import { InvitesPanel } from "./invites-panel";
import type { NewsletterPost } from "./newsletter";
import { NewsletterPanel } from "./newsletter-panel";
import { MembersSection, OrdersSection, PlansSection, RequestsSection } from "./pro-panel";
import { has } from "./rbac";
import { RolesPanel } from "./roles-panel";
import { SourcesPanel } from "./sources-panel";
import { canOpen, pageHref, type AdminPageKey } from "./sections";
import { SettingsPanel } from "./settings-panel";
import { useResource } from "./use-resource";
import { UsersPanel } from "./users-panel";

// Một trang của khu quản trị: tên mục + một câu mô tả, rồi danh sách của mục (giữ nguyên component cũ của tab).
// Người không có quyền của mục (gõ thẳng URL) thấy lời nhắn và lối về Tổng quan; quyền thật do API kiểm.
export function AdminPage({ locale, page, newsletterPosts = [] }: { locale: Locale; page: AdminPageKey; newsletterPosts?: NewsletterPost[] }) {
  const text = areaStrings(locale);
  const { user } = useCurrentUser();
  if (!user) return null;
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
  return (
    <>
      <PageHeader title={text.pages[page].title} lead={text.pages[page].description} className="mb-6" />
      {/* Thanh lọc / công cụ luôn ngay dưới mô tả, cách danh sách 16px, ở mọi mục. */}
      <div className="flex flex-col gap-4">
        <PageBody locale={locale} page={page} user={user} newsletterPosts={newsletterPosts} />
      </div>
    </>
  );
}

function PageBody({ locale, page, user, newsletterPosts }: { locale: Locale; page: AdminPageKey; user: CurrentUser; newsletterPosts: NewsletterPost[] }) {
  switch (page) {
    case "overview":
      return <AdminOverview locale={locale} actor={user} />;
    case "users":
    case "invites":
      return <PeoplePage locale={locale} page={page} user={user} />;
    case "roles":
      return <RolesPage locale={locale} user={user} />;
    case "proOrders":
      return <OrdersSection locale={locale} />;
    case "proRequests":
      return <RequestsSection locale={locale} actor={user} />;
    case "proMembers":
      return <MembersSection locale={locale} actor={user} />;
    case "proPlans":
      return <PlansSection locale={locale} />;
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
    case "sources":
      return <SourcesPanel locale={locale} />;
    case "audit":
      return <AuditPanel locale={locale} />;
    case "settings":
      return <SettingsPanel locale={locale} />;
  }
}

// Danh sách vai trò cho ô chọn vai trò ở Người dùng và Lời mời; server cho đọc khi có roles.* hoặc invites.manage.
function useRoles(user: CurrentUser) {
  const canRead = has(user, "roles.manage") || has(user, "roles.assign") || has(user, "invites.manage");
  return useResource<AdminRole[]>(canRead ? "/admin/roles" : null);
}

function PeoplePage({ locale, page, user }: { locale: Locale; page: "users" | "invites"; user: CurrentUser }) {
  const roles = useRoles(user).data ?? [];
  return page === "users" ? <UsersPanel locale={locale} actor={user} roles={roles} /> : <InvitesPanel locale={locale} actor={user} roles={roles} />;
}

function RolesPage({ locale, user }: { locale: Locale; user: CurrentUser }) {
  const roles = useRoles(user);
  const permissions = useResource<PermissionInfo[]>("/admin/permissions");
  return <RolesPanel locale={locale} actor={user} roles={roles.data} permissions={permissions.data ?? []} error={roles.error ?? permissions.error} onChanged={roles.reload} />;
}
