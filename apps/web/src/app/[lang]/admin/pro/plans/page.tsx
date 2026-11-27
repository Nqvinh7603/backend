import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/pro/plans">) {
  return adminMetadata(params, "proPlans");
}

export default function Page({ params }: PageProps<"/[lang]/admin/pro/plans">) {
  return <AdminRoute params={params} page="proPlans" />;
}
