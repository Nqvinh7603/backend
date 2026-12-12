import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/ai-interview">) {
  return adminMetadata(params, "aiSpend");
}

export default function Page({ params }: PageProps<"/[lang]/admin/ai-interview">) {
  return <AdminRoute params={params} page="aiSpend" />;
}
