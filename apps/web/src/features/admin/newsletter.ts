// Bản tin bài mới: web giữ bài viết, Spring Boot giữ người đăng ký và lịch sử gửi. Màn quản trị ghép hai bên lại:
// bài nào đã có chiến dịch (slug trùng) là "đã gửi", còn lại là ứng viên. Logic thuần ở đây để test được.

export type NewsletterCopy = { title: string; description: string; path: string };
// Một bài như màn quản trị cần: đường dẫn tương đối (server tự ghép APP_BASE_URL), ảnh bìa JPEG cho email.
export type NewsletterPost = {
  slug: string;
  date: string;
  coverPath?: string;
  coverDarkPath?: string;
  copies: { vi: NewsletterCopy; en?: NewsletterCopy };
};
export type AnnouncedPost = { slug: string; campaignId: number; sentAt: string };
export type NewsletterSummary = { subscribers: number; dailyCap: number; sentLast24h: number; remainingToday: number; announced: AnnouncedPost[] };
export type NewsletterCampaign = {
  id: number;
  slug: string;
  title: string;
  postUrl: string;
  sentByEmail?: string;
  createdAt: string;
  recipients: number;
  queued: number;
  sent: number;
  failed: number;
  finishedAt?: string;
};
export type NewsletterPreview = { subject: string; html: string; text: string };

export type PostStatus = { kind: "unsent" } | { kind: "sent"; sentAt: string; campaignId: number };
export type PostWithStatus = NewsletterPost & { status: PostStatus };

// Bài mới nhất trước; bài đã gửi giữ chỗ trong danh sách để người quản trị thấy đã gửi ngày nào.
export function withStatus(posts: NewsletterPost[], announced: AnnouncedPost[] = []): PostWithStatus[] {
  const bySlug = new Map(announced.map((item) => [item.slug, item]));
  return [...posts]
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
    .map((post) => {
      const sent = bySlug.get(post.slug);
      return { ...post, status: sent ? { kind: "sent", sentAt: sent.sentAt, campaignId: sent.campaignId } : { kind: "unsent" } };
    });
}

// Thân request của /preview và /send: đúng dạng PostRequest bên Spring Boot.
export function requestBody(post: NewsletterPost) {
  return {
    slug: post.slug,
    coverPath: post.coverPath ?? null,
    coverDarkPath: post.coverDarkPath ?? null,
    copies: post.copies.en ? { vi: post.copies.vi, en: post.copies.en } : { vi: post.copies.vi },
  };
}

// Gửi được khi bài chưa gửi và có người đăng ký. Hết hạn mức hôm nay vẫn gửi được: thư xếp hàng, mai gửi tiếp.
export function canSend(post: PostWithStatus, summary: NewsletterSummary | undefined) {
  return post.status.kind === "unsent" && Boolean(summary && summary.subscribers > 0);
}

// Số thư phải chờ sang ngày sau vì hạn mức Gmail (tính theo 24 giờ trượt).
export function deferredCount(summary: NewsletterSummary) {
  return Math.max(0, summary.subscribers - summary.remainingToday);
}

export type CampaignState = "sending" | "done" | "partial";

export function campaignState(campaign: NewsletterCampaign): CampaignState {
  if (campaign.queued > 0) return "sending";
  return campaign.failed > 0 ? "partial" : "done";
}
