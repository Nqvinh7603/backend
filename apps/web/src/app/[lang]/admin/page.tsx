import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin">) {
  return adminMetadata(params, "overview");
}

export default function Page({ params }: PageProps<"/[lang]/admin">) {
  return <AdminRoute params={params} page="overview" />;
}
