import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/people/pro">) {
  return adminMetadata(params, "peoplePro");
}

export default function Page({ params }: PageProps<"/[lang]/admin/people/pro">) {
  return <AdminRoute params={params} page="peoplePro" />;
}
