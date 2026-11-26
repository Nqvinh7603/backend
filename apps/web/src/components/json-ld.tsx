import { serializeJsonLd } from "@/lib/structured-data";

// Một khối JSON-LD (schema.org) trong trang. Dữ liệu dựng bằng các hàm ở lib/structured-data.ts.
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
