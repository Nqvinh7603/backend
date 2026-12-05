import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/content/comments">) {
  return adminMetadata(params, "comments");
}

export default function Page({ params }: PageProps<"/[lang]/admin/content/comments">) {
  return <AdminRoute params={params} page="comments" />;
}
