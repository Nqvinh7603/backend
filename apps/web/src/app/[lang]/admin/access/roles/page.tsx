import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/access/roles">) {
  return adminMetadata(params, "roles");
}

export default function Page({ params }: PageProps<"/[lang]/admin/access/roles">) {
  return <AdminRoute params={params} page="roles" />;
}
