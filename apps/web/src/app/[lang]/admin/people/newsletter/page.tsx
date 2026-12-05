import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/people/newsletter">) {
  return adminMetadata(params, "peopleNewsletter");
}

export default function Page({ params }: PageProps<"/[lang]/admin/people/newsletter">) {
  return <AdminRoute params={params} page="peopleNewsletter" />;
}
