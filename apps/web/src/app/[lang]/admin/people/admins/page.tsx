import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/people/admins">) {
  return adminMetadata(params, "peopleAdmins");
}

export default function Page({ params }: PageProps<"/[lang]/admin/people/admins">) {
  return <AdminRoute params={params} page="peopleAdmins" />;
}
