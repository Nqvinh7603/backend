import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/level-test">) {
  return adminMetadata(params, "levelTest");
}

export default function Page({ params }: PageProps<"/[lang]/admin/level-test">) {
  return <AdminRoute params={params} page="levelTest" />;
}
