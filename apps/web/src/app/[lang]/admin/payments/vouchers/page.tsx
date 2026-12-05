import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/payments/vouchers">) {
  return adminMetadata(params, "proVouchers");
}

export default function Page({ params }: PageProps<"/[lang]/admin/payments/vouchers">) {
  return <AdminRoute params={params} page="proVouchers" />;
}
