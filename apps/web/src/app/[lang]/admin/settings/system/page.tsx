import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/settings/system">) {
  return adminMetadata(params, "system");
}

export default function Page({ params }: PageProps<"/[lang]/admin/settings/system">) {
  return <AdminRoute params={params} page="system" />;
}
