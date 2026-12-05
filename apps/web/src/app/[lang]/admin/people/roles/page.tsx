import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/people/roles">) {
  return adminMetadata(params, "roles");
}

export default function Page({ params }: PageProps<"/[lang]/admin/people/roles">) {
  return <AdminRoute params={params} page="roles" />;
}
