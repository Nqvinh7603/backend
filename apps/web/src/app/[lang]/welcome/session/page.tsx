import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FirstSession } from "@/features/activation/first-session";
import { pickSessionCards } from "@/features/activation/session-plan";
import { sessionStrings } from "@/features/activation/session-strings";
import { getQuestionDeck } from "@/features/interview/server/catalog";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/welcome/session">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: sessionStrings(lang).meta, robots: { index: false } } : {};
}

// Buổi học đầu sau đăng ký (/welcome/ chọn level xong thì tới đây). Chọn sẵn 3 câu free cho mỗi level ở server (chỉ tiêu
// đề, không đáp án); trình duyệt biết level của người mới nên chọn bộ nào. Cần đăng nhập (/welcome nằm trong GATED_PREFIXES).
export default async function FirstSessionPage({ params }: PageProps<"/[lang]/welcome/session">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const deck = await getQuestionDeck(lang);
  const decks = { junior: pickSessionCards(deck, "junior"), mid: pickSessionCards(deck, "mid"), senior: pickSessionCards(deck, "senior") };
  return (
    <div className="px-4 py-10 sm:px-6 sm:py-14">
      <FirstSession locale={lang} decks={decks} />
    </div>
  );
}
