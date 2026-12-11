import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/level-test/attempts">) {
  return adminMetadata(params, "levelTestAttempts");
}

export default function Page({ params }: PageProps<"/[lang]/admin/level-test/attempts">) {
  return <AdminRoute params={params} page="levelTestAttempts" />;
}
