import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/sources">) {
  return adminMetadata(params, "sources");
}

export default function Page({ params }: PageProps<"/[lang]/admin/sources">) {
  return <AdminRoute params={params} page="sources" />;
}
