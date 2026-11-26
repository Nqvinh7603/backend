import { PageBody, PageHeader } from "@/components/page-header";
import type { LegalDoc } from "./content";

// Trang Điều khoản / Quyền riêng tư: đầu trang chung, ngày cập nhật, rồi thân Markdown trong cột đọc 70ch.
export function LegalPage({ doc, html }: { doc: LegalDoc; html: string }) {
  return (
    <PageBody className="max-w-[70ch]">
      <PageHeader title={doc.title} lead={doc.lead}>
        <p className="mt-2 text-[13px] text-muted-foreground">{doc.updated}</p>
      </PageHeader>
      <div className="prose mt-6" dangerouslySetInnerHTML={{ __html: html }} />
    </PageBody>
  );
}
