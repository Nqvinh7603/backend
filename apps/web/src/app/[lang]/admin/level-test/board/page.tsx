import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/level-test/board">) {
  return adminMetadata(params, "levelTestBoard");
}

export default function Page({ params }: PageProps<"/[lang]/admin/level-test/board">) {
  return <AdminRoute params={params} page="levelTestBoard" />;
}
