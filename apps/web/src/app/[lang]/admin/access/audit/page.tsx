import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/access/audit">) {
  return adminMetadata(params, "accessAudit");
}

export default function Page({ params }: PageProps<"/[lang]/admin/access/audit">) {
  return <AdminRoute params={params} page="accessAudit" />;
}
