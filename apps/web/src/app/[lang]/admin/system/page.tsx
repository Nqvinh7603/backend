import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/system">) {
  return adminMetadata(params, "alerts");
}

export default function Page({ params }: PageProps<"/[lang]/admin/system">) {
  return <AdminRoute params={params} page="alerts" />;
}
