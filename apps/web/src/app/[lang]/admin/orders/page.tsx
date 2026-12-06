import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/orders">) {
  return adminMetadata(params, "orders");
}

export default function Page({ params }: PageProps<"/[lang]/admin/orders">) {
  return <AdminRoute params={params} page="orders" />;
}
