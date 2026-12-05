import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/payments">) {
  return adminMetadata(params, "proOrders");
}

export default function Page({ params }: PageProps<"/[lang]/admin/payments">) {
  return <AdminRoute params={params} page="proOrders" />;
}
