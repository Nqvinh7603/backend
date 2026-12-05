import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/people/invites">) {
  return adminMetadata(params, "invites");
}

export default function Page({ params }: PageProps<"/[lang]/admin/people/invites">) {
  return <AdminRoute params={params} page="invites" />;
}
