import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/access/menu">) {
  return adminMetadata(params, "menu");
}

export default function Page({ params }: PageProps<"/[lang]/admin/access/menu">) {
  return <AdminRoute params={params} page="menu" />;
}
