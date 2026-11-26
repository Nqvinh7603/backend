"use client";

import { ShieldAlert } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AdminRole, PermissionInfo } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { AlertsPanel } from "./alerts-panel";
import { AuditPanel } from "./audit-panel";
import { CommentsPanel } from "./comments-panel";
import { ContentPanel } from "./content-panel";
import { ContributionsPanel } from "./contributions-panel";
import { InvitesPanel } from "./invites-panel";
import type { NewsletterPost } from "./newsletter";
import { NewsletterPanel } from "./newsletter-panel";
import { ProPanel } from "./pro-panel";
import { has, visibleTabs, type AdminTab } from "./rbac";
import { RolesPanel } from "./roles-panel";
import { SettingsPanel } from "./settings-panel";
import { adminStrings } from "./strings";
import { useResource } from "./use-resource";
import { useScrollFade } from "./use-scroll-fade";
import { UsersPanel } from "./users-panel";

// Tab gạch chân: khung focus mặc định (viền + ring 3px) bị thanh cuộn ngang cắt trên dưới, chỉ còn hai vạch dọc. Focus bàn phím hiện bằng gạch chân.
const TAB_CLASS = "h-11 flex-none rounded-none border-0 px-0 text-ui font-semibold after:bottom-0! focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none focus-visible:text-foreground focus-visible:after:opacity-100";

// Khu quản trị: mỗi tab hiện theo quyền chi tiết của người đang xem (rbac.ts, ADMIN_TABS), không theo tên vai trò.
// Quyền thật do Spring Boot kiểm, ở đây chỉ để không bày tab vô dụng.
// newsletterPosts: bài mới nhất do route đọc trên server (features/admin/server), cho tab Bản tin.
export function AdminConsole({ locale, newsletterPosts = [] }: { locale: Locale; newsletterPosts?: NewsletterPost[] }) {
  const text = adminStrings(locale);
  const { user, isLoading } = useCurrentUser();
  const tabs = visibleTabs(user);
  // Danh sách vai trò dùng chung cho tab Người dùng, Lời mời, Vai trò; server cho đọc khi có một trong ba quyền này.
  const canReadRoles = has(user, "roles.manage") || has(user, "roles.assign") || has(user, "invites.manage");
  const roles = useResource<AdminRole[]>(canReadRoles ? "/admin/roles" : null);
  const permissions = useResource<PermissionInfo[]>(tabs.includes("roles") ? "/admin/permissions" : null);
  const { ref: tabsRef, style: tabsStyle } = useScrollFade<HTMLDivElement>();

  if (isLoading) return <div className="h-40 animate-pulse border border-border bg-card" />;
  if (!user || tabs.length === 0) {
    return (
      <div className="flex max-w-xl items-start gap-3 border border-border bg-card p-5">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
        <p className="text-ui text-foreground">{user ? text.forbidden : text.signInFirst}</p>
      </div>
    );
  }

  const roleList = roles.data ?? [];
  const panels: Record<AdminTab, () => React.ReactNode> = {
    users: () => <UsersPanel locale={locale} actor={user} roles={roleList} />,
    invites: () => <InvitesPanel locale={locale} actor={user} roles={roleList} />,
    contributions: () => <ContributionsPanel locale={locale} />,
    roles: () => <RolesPanel locale={locale} actor={user} roles={roles.data} permissions={permissions.data ?? []} error={roles.error ?? permissions.error} onChanged={roles.reload} />,
    content: () => <ContentPanel locale={locale} />,
    newsletter: () => <NewsletterPanel locale={locale} posts={newsletterPosts} />,
    comments: () => <CommentsPanel locale={locale} actor={user} />,
    pro: () => <ProPanel locale={locale} actor={user} />,
    alerts: () => <AlertsPanel locale={locale} actor={user} />,
    settings: () => <SettingsPanel locale={locale} />,
    audit: () => <AuditPanel locale={locale} />,
  };

  return (
    <Tabs defaultValue={tabs[0]}>
      <TabsList ref={tabsRef} style={tabsStyle} variant="line" className="scrollbar-clean h-11 group-data-[orientation=horizontal]/tabs:h-11 w-full justify-start gap-5 overflow-x-auto border-b border-border p-0">
        {tabs.map((tab) => (
          <TabsTrigger key={tab} className={TAB_CLASS} value={tab}>
            {text.tabs[tab]}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab} value={tab} className="mt-5">
          {panels[tab]()}
        </TabsContent>
      ))}
    </Tabs>
  );
}
