import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/people">) {
  return adminMetadata(params, "people");
}

export default function Page({ params }: PageProps<"/[lang]/admin/people">) {
  return <AdminRoute params={params} page="people" />;
}
