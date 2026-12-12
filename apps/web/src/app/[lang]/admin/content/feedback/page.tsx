import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/content/feedback">) {
  return adminMetadata(params, "feedback");
}

export default function Page({ params }: PageProps<"/[lang]/admin/content/feedback">) {
  return <AdminRoute params={params} page="feedback" />;
}
