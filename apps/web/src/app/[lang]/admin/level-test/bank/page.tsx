import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/level-test/bank">) {
  return adminMetadata(params, "levelTestBank");
}

export default function Page({ params }: PageProps<"/[lang]/admin/level-test/bank">) {
  return <AdminRoute params={params} page="levelTestBank" />;
}
