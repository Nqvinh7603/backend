import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/settings/audit">) {
  return adminMetadata(params, "audit");
}

export default function Page({ params }: PageProps<"/[lang]/admin/settings/audit">) {
  return <AdminRoute params={params} page="audit" />;
}
