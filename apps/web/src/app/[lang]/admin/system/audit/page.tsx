import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/system/audit">) {
  return adminMetadata(params, "audit");
}

export default function Page({ params }: PageProps<"/[lang]/admin/system/audit">) {
  return <AdminRoute params={params} page="audit" />;
}
