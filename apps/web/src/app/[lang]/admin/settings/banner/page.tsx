import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/settings/banner">) {
  return adminMetadata(params, "banner");
}

export default function Page({ params }: PageProps<"/[lang]/admin/settings/banner">) {
  return <AdminRoute params={params} page="banner" />;
}
