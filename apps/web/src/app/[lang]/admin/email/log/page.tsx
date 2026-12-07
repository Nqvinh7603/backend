import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/email/log">) {
  return adminMetadata(params, "emailLog");
}

export default function Page({ params }: PageProps<"/[lang]/admin/email/log">) {
  return <AdminRoute params={params} page="emailLog" />;
}
