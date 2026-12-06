import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/settings">) {
  return adminMetadata(params, "plans");
}

export default function Page({ params }: PageProps<"/[lang]/admin/settings">) {
  return <AdminRoute params={params} page="plans" />;
}
