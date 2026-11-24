import { NextResponse } from "next/server";
import { isLocale, localePath } from "@/lib/i18n";

// /tags/ của site cũ: tag giờ là một bộ lọc của Thư viện, nên chuyển hẳn (308) sang /posts/.
// Location tương đối để không phụ thuộc host nội bộ khi chạy sau reverse proxy.
export async function GET(_request: Request, ctx: RouteContext<"/[lang]/tags">) {
  const { lang } = await ctx.params;
  if (!isLocale(lang)) return new NextResponse(null, { status: 404 });
  return new NextResponse(null, { status: 308, headers: { Location: localePath(lang, "/posts/") } });
}
