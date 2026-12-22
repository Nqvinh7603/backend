import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { LinkTabs } from "@/components/link-tabs";
import { PageHeader } from "@/components/page-header";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { VOCAB_PATHS, type VocabTab } from "./paths";
import { vocabStrings } from "./strings";

// Đầu chung của ba tab Từ vựng: tên mục, một câu, số thuật ngữ và câu mẫu, rồi tab (mỗi tab một URL).
export function VocabHeader({ locale, active, terms, phrases }: { locale: Locale; active: VocabTab; terms: number; phrases: number }) {
  const text = vocabStrings(locale);
  return (
    <>
      {/* Từ vựng nằm trong Bài viết: một link về, không thêm hàng tab thứ hai trên tab của chính trang này. */}
      <Link href={localePath(locale, "/posts/")} className="mb-4 inline-flex min-h-6 items-center gap-1.5 text-ui font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {getStrings(locale).web.menu.posts}
      </Link>
      <PageHeader title={text.title} lead={text.lead}>
        <p className="mt-1 text-ui text-muted-foreground tabular-nums">{text.count(terms, phrases)}</p>
      </PageHeader>
      <LinkTabs className="mt-6" label={text.title} tabs={(Object.keys(VOCAB_PATHS) as VocabTab[]).map((key) => ({ href: localePath(locale, VOCAB_PATHS[key]), label: text.tabs[key], isActive: key === active }))} />
    </>
  );
}
