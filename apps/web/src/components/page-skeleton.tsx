import { cn } from "@/lib/utils";

// Khung chờ của loading.tsx (bấm link là thấy ngay dáng trang trong lúc chờ dữ liệu): khối phẳng màu muted, bo nhẹ, không
// gradient, nháy nhẹ (tắt khi giảm chuyển động). Dáng bám theo trang thật: đầu trang rồi lưới thẻ, danh sách dòng hoặc bài đọc.
function Bone({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-muted motion-reduce:animate-none", className)} />;
}

function Frame({ wide, children }: { wide?: boolean; children: React.ReactNode }) {
  return (
    <div className="min-h-[calc(100dvh-4rem)] px-4 py-8 sm:px-8 lg:py-10" role="status" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div className={cn("mx-auto", wide ? "max-w-[1180px]" : "max-w-[52rem]")}>{children}</div>
    </div>
  );
}

function Header() {
  return (
    <div className="max-w-3xl">
      <Bone className="h-8 w-2/3 sm:h-9" />
      <Bone className="mt-4 h-4 w-full" />
      <Bone className="mt-2 h-4 w-4/5" />
    </div>
  );
}

/** Thư viện bài, Mô phỏng, Bài tập: đầu trang, thanh lọc, lưới thẻ 3/2/1 cột. */
export function GridSkeleton() {
  return (
    <Frame wide>
      <Header />
      <Bone className="mt-8 h-14 w-full" />
      <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="overflow-clip rounded-2xl border border-border bg-card">
            <Bone className="aspect-video w-full rounded-none" />
            <div className="p-4 sm:p-5">
              <Bone className="h-5 w-4/5" />
              <Bone className="mt-3 h-4 w-full" />
              <Bone className="mt-2 h-4 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

/** Phỏng vấn, một chủ đề: đầu trang rồi các dòng câu hỏi. */
export function ListSkeleton() {
  return (
    <Frame wide>
      <Header />
      <Bone className="mt-8 h-10 w-full max-w-md" />
      <div className="mt-6 border-t border-border">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="flex items-center gap-4 border-b border-border py-4">
            <Bone className="size-7 shrink-0" />
            <div className="min-w-0 flex-1">
              <Bone className="h-4 w-3/4" />
              <Bone className="mt-2 h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

/** Một bài viết, một câu hỏi, một luồng, một bài tập: tiêu đề và các dòng chữ. */
export function ArticleSkeleton() {
  return (
    <Frame>
      <Bone className="h-4 w-32" />
      <Bone className="mt-4 h-9 w-5/6" />
      <Bone className="mt-3 h-9 w-1/2" />
      <Bone className="mt-6 h-4 w-48" />
      <div className="mt-10 space-y-3">
        {Array.from({ length: 9 }, (_, index) => (
          <Bone key={index} className={cn("h-4", index % 4 === 3 ? "w-2/3" : "w-full")} />
        ))}
      </div>
    </Frame>
  );
}
