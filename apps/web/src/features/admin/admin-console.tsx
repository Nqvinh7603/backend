"use client";

import { ShieldAlert } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { AuditPanel } from "./audit-panel";
import { ContributionsPanel } from "./contributions-panel";
import { InvitesPanel } from "./invites-panel";
import { SettingsPanel } from "./settings-panel";
import { adminStrings } from "./strings";
import { UsersPanel } from "./users-panel";

// Khu quản trị: ADMIN/OWNER thấy mọi tab; EDITOR chỉ duyệt đóng góp. Quyền thật do Spring Boot kiểm, ở đây chỉ để không bày tab vô dụng.
export function AdminConsole({ locale }: { locale: Locale }) {
  const text = adminStrings(locale);
  const { user, isLoading } = useCurrentUser();
  if (isLoading) return <div className="h-40 animate-pulse border border-border bg-card" />;
  const role = user?.role;
  const isAdmin = role === "ADMIN" || role === "OWNER";
  if (!user || !(isAdmin || role === "EDITOR")) {
    return (
      <div className="flex max-w-xl items-start gap-3 border border-border bg-card p-5">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
        <p className="text-[15px] text-foreground">{user ? text.forbidden : text.signInFirst}</p>
      </div>
    );
  }
  return (
    <Tabs defaultValue={isAdmin ? "users" : "contributions"}>
      <TabsList variant="line" className="scrollbar-clean h-11 w-full justify-start gap-5 overflow-x-auto border-b border-border p-0">
        {isAdmin && <TabsTrigger className="h-11 flex-none px-0 text-[15px] after:bottom-[-1px]!" value="users">{text.tabs.users}</TabsTrigger>}
        {isAdmin && <TabsTrigger className="h-11 flex-none px-0 text-[15px] after:bottom-[-1px]!" value="invites">{text.tabs.invites}</TabsTrigger>}
        <TabsTrigger className="h-11 flex-none px-0 text-[15px] after:bottom-[-1px]!" value="contributions">{text.tabs.contributions}</TabsTrigger>
        {isAdmin && <TabsTrigger className="h-11 flex-none px-0 text-[15px] after:bottom-[-1px]!" value="settings">{text.tabs.settings}</TabsTrigger>}
        {isAdmin && <TabsTrigger className="h-11 flex-none px-0 text-[15px] after:bottom-[-1px]!" value="audit">{text.tabs.audit}</TabsTrigger>}
      </TabsList>
      {isAdmin && (
        <TabsContent value="users" className="mt-5">
          <UsersPanel locale={locale} currentUserId={user.id} currentRole={role} />
        </TabsContent>
      )}
      {isAdmin && (
        <TabsContent value="invites" className="mt-5">
          <InvitesPanel locale={locale} currentRole={role} />
        </TabsContent>
      )}
      <TabsContent value="contributions" className="mt-5">
        <ContributionsPanel locale={locale} />
      </TabsContent>
      {isAdmin && (
        <TabsContent value="settings" className="mt-5">
          <SettingsPanel locale={locale} />
        </TabsContent>
      )}
      {isAdmin && (
        <TabsContent value="audit" className="mt-5">
          <AuditPanel locale={locale} />
        </TabsContent>
      )}
    </Tabs>
  );
}
