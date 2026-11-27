import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/users">) {
  return adminMetadata(params, "users");
}

export default function Page({ params }: PageProps<"/[lang]/admin/users">) {
  return <AdminRoute params={params} page="users" />;
}
