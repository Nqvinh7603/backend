import { adminMetadata, AdminRoute } from "@/features/admin/admin-route";
import { getNewsletterPosts } from "@/features/admin/server/newsletter-posts";

export function generateMetadata({ params }: PageProps<"/[lang]/admin/email/campaigns">) {
  return adminMetadata(params, "campaigns");
}

// Bài mới nhất đọc trên server (tiêu đề, mô tả, ảnh bìa cho email), truyền xuống tab Chiến dịch (chọn bài cho bản tin).
export default async function Page({ params }: PageProps<"/[lang]/admin/email/campaigns">) {
  return <AdminRoute params={params} page="campaigns" newsletterPosts={await getNewsletterPosts()} />;
}
