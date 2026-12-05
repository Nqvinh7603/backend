import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/payments/requests">) {
  return adminMetadata(params, "proRequests");
}

export default function Page({ params }: PageProps<"/[lang]/admin/payments/requests">) {
  return <AdminRoute params={params} page="proRequests" />;
}
