import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/activity">) {
  return adminMetadata(params, "activity");
}

export default function Page({ params }: PageProps<"/[lang]/admin/activity">) {
  return <AdminRoute params={params} page="activity" />;
}
