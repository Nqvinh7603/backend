import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/access">) {
  return adminMetadata(params, "features");
}

export default function Page({ params }: PageProps<"/[lang]/admin/access">) {
  return <AdminRoute params={params} page="features" />;
}
