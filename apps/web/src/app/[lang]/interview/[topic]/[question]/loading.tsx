import { ArticleSkeleton } from "@/components/page-skeleton";

// Một câu hỏi (link tới câu không prefetch, nên khung này hiện ngay khi bấm): khung chờ hiện ngay khi bấm link, trong lúc trang tải.
export default function Loading() {
  return <ArticleSkeleton />;
}
