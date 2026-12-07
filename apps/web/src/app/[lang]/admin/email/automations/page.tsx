import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/email/automations">) {
  return adminMetadata(params, "emailAutomations");
}

export default function Page({ params }: PageProps<"/[lang]/admin/email/automations">) {
  return <AdminRoute params={params} page="emailAutomations" />;
}
