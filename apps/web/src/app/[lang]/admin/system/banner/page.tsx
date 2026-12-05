import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/system/banner">) {
  return adminMetadata(params, "banner");
}

export default function Page({ params }: PageProps<"/[lang]/admin/system/banner">) {
  return <AdminRoute params={params} page="banner" />;
}
