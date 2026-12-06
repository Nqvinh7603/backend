import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/settings/access">) {
  return adminMetadata(params, "access");
}

export default function Page({ params }: PageProps<"/[lang]/admin/settings/access">) {
  return <AdminRoute params={params} page="access" />;
}
