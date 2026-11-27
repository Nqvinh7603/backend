import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/pro/members">) {
  return adminMetadata(params, "proMembers");
}

export default function Page({ params }: PageProps<"/[lang]/admin/pro/members">) {
  return <AdminRoute params={params} page="proMembers" />;
}
