import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/people/activity">) {
  return adminMetadata(params, "peopleActivity");
}

export default function Page({ params }: PageProps<"/[lang]/admin/people/activity">) {
  return <AdminRoute params={params} page="peopleActivity" />;
}
