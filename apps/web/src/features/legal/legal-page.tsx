import { PageBody, PageHeader } from "@/components/page-header";
import type { LegalDoc } from "./content";

// Trang Điều khoản / Quyền riêng tư: đầu trang chung, ngày cập nhật, rồi thân Markdown trên một tờ trắng bo góc.
export function LegalPage({ doc, html }: { doc: LegalDoc; html: string }) {
  return (
    <PageBody className="max-w-[52rem]">
      <PageHeader title={doc.title} lead={doc.lead}>
        <p className="mt-2 text-meta text-muted-foreground">{doc.updated}</p>
      </PageHeader>
      <div className="prose mt-6 max-w-none rounded-3xl border border-border bg-card p-5 shadow-card sm:p-10 [&>:first-child]:mt-0 [&>:first-child]:border-t-0 [&>:first-child]:pt-0" dangerouslySetInnerHTML={{ __html: html }} />
    </PageBody>
  );
}
