import { getResultShare } from "@/features/share/server/result-api";
import { renderResultImage } from "@/features/share/server/result-image";

// og:image và nút "Tải ảnh" của thẻ kết quả /s/<mã>/ (1200×630). Ngôn ngữ theo thẻ (lúc tạo). Không có thẻ thì 404.
export async function GET(_request: Request, ctx: RouteContext<"/card/s/[id]">) {
  const { id } = await ctx.params;
  const share = await getResultShare(id);
  if (!share) return new Response(null, { status: 404 });
  return renderResultImage(share);
}
