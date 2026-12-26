import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/courses">) {
  return adminMetadata(params, "courses");
}

export default function Page({ params }: PageProps<"/[lang]/admin/courses">) {
  return <AdminRoute params={params} page="courses" />;
}
