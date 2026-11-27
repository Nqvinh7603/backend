import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/pro/orders">) {
  return adminMetadata(params, "proOrders");
}

export default function Page({ params }: PageProps<"/[lang]/admin/pro/orders">) {
  return <AdminRoute params={params} page="proOrders" />;
}
