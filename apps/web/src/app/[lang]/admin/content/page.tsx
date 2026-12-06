import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/content">) {
  return adminMetadata(params, "moderation");
}

export default function Page({ params }: PageProps<"/[lang]/admin/content">) {
  return <AdminRoute params={params} page="moderation" />;
}
