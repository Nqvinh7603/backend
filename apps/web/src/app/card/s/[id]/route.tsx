import { getResultShare, SHARE_DELETED } from "@/features/share/server/result-api";
import { renderResultImage } from "@/features/share/server/result-image";

// og:image và nút "Tải ảnh" của thẻ kết quả /s/<mã>/ (1200×630). Ngôn ngữ theo thẻ (lúc tạo). Không có thẻ thì 404; chủ nhân
// đã xoá thì 410, không vẽ kết quả nữa. Ảnh chỉ cache 10 phút nên bản cũ ở CDN hết sau khi xoá không lâu.
export async function GET(_request: Request, ctx: RouteContext<"/card/s/[id]">) {
  const { id } = await ctx.params;
  const share = await getResultShare(id);
  if (share === SHARE_DELETED) return new Response(null, { status: 410, headers: { "Cache-Control": "public, max-age=600" } });
  if (!share) return new Response(null, { status: 404 });
  return renderResultImage(share);
}
