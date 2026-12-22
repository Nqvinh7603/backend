import { buildPhaseZip, phaseZipFiles } from "@/features/labs/server/phase-zip";

// Mã khởi đầu, test nghiệm thu và bản tham khảo của từng chặng MiniWallet: /downloads/miniwallet/miniwallet-phase-0.zip.
// Dựng sẵn lúc build; tên lạ trả 404.

export function generateStaticParams() {
  return phaseZipFiles().map((file) => ({ file }));
}

export async function GET(_request: Request, ctx: RouteContext<"/downloads/miniwallet/[file]">) {
  const { file } = await ctx.params;
  const zip = buildPhaseZip(file);
  if (!zip) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(zip), {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${file}"`, "Cache-Control": "public, max-age=3600" },
  });
}
