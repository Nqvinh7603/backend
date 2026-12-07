import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/email">) {
  return adminMetadata(params, "email");
}

export default function Page({ params }: PageProps<"/[lang]/admin/email">) {
  return <AdminRoute params={params} page="email" />;
}
