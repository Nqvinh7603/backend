import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/contributions">) {
  return adminMetadata(params, "contributions");
}

export default function Page({ params }: PageProps<"/[lang]/admin/contributions">) {
  return <AdminRoute params={params} page="contributions" />;
}
