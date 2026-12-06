import { ListSkeleton } from "@/components/page-skeleton";

// Phỏng vấn (và các tab con chưa có khung riêng): khung chờ hiện ngay khi bấm link, trong lúc trang tải.
export default function Loading() {
  return <ListSkeleton />;
}
