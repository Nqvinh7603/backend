import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/system/settings">) {
  return adminMetadata(params, "settings");
}

export default function Page({ params }: PageProps<"/[lang]/admin/system/settings">) {
  return <AdminRoute params={params} page="settings" />;
}
