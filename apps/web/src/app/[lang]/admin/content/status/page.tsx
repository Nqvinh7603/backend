import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/content/status">) {
  return adminMetadata(params, "contentStatus");
}

export default function Page({ params }: PageProps<"/[lang]/admin/content/status">) {
  return <AdminRoute params={params} page="contentStatus" />;
}
