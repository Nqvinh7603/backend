import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/level-test/prizes">) {
  return adminMetadata(params, "levelTestPrizes");
}

export default function Page({ params }: PageProps<"/[lang]/admin/level-test/prizes">) {
  return <AdminRoute params={params} page="levelTestPrizes" />;
}
