import { LinkTabs } from "@/components/link-tabs";
import { PageHeader } from "@/components/page-header";
import { localePath, type Locale } from "@/lib/i18n";
import { vocabStrings } from "./strings";

export type VocabTab = "terms" | "phrases" | "practice";

const PATHS: Record<VocabTab, string> = { terms: "/vocab/", phrases: "/vocab/phrases/", practice: "/vocab/practice/" };

// Đầu chung của ba tab Từ vựng: tên mục, một câu, số thuật ngữ và câu mẫu, rồi tab (mỗi tab một URL).
export function VocabHeader({ locale, active, terms, phrases }: { locale: Locale; active: VocabTab; terms: number; phrases: number }) {
  const text = vocabStrings(locale);
  return (
    <>
      <PageHeader title={text.title} lead={text.lead}>
        <p className="mt-1 text-[14px] text-muted-foreground tabular-nums">{text.count(terms, phrases)}</p>
      </PageHeader>
      <LinkTabs className="mt-6" label={text.title} tabs={(Object.keys(PATHS) as VocabTab[]).map((key) => ({ href: localePath(locale, PATHS[key]), label: text.tabs[key], isActive: key === active }))} />
    </>
  );
}
