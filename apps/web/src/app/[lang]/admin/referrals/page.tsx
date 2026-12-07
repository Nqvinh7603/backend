import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/referrals">) {
  return adminMetadata(params, "referrals");
}

export default function Page({ params }: PageProps<"/[lang]/admin/referrals">) {
  return <AdminRoute params={params} page="referrals" />;
}
