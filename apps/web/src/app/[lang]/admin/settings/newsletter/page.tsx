import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";
import { getNewsletterPosts } from "@/features/admin/server/newsletter-posts";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/settings/newsletter">) {
  return adminMetadata(params, "newsletter");
}

// Bài mới nhất đọc trên server (tiêu đề, mô tả, ảnh bìa cho email), truyền xuống tab Bản tin.
export default async function Page({ params }: PageProps<"/[lang]/admin/settings/newsletter">) {
  return <AdminRoute params={params} page="newsletter" newsletterPosts={await getNewsletterPosts()} />;
}
