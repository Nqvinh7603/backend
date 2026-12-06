import { ArticleSkeleton } from "@/components/page-skeleton";

// Một luồng mô phỏng: khung chờ hiện ngay khi bấm link, trong lúc trang tải.
export default function Loading() {
  return <ArticleSkeleton />;
}
