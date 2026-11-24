import { NextResponse } from "next/server";
import { isLocale, localePath } from "@/lib/i18n";

// /tags/<tag>/ của site cũ → Thư viện đã lọc sẵn theo tag (308, giữ link cũ và SEO).
export async function GET(_request: Request, ctx: RouteContext<"/[lang]/tags/[tag]">) {
  const { lang, tag } = await ctx.params;
  if (!isLocale(lang)) return new NextResponse(null, { status: 404 });
  const query = new URLSearchParams({ tag: decodeURIComponent(tag) });
  return new NextResponse(null, { status: 308, headers: { Location: `${localePath(lang, "/posts/")}?${query}` } });
}
