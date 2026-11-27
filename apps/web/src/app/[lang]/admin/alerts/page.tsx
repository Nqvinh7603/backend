import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/alerts">) {
  return adminMetadata(params, "alerts");
}

export default function Page({ params }: PageProps<"/[lang]/admin/alerts">) {
  return <AdminRoute params={params} page="alerts" />;
}
