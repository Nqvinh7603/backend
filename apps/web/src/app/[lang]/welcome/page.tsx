import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OnboardingFlow } from "@/features/activation/onboarding-flow";
import { pickSessionCards } from "@/features/activation/session-plan";
import { welcomeStrings } from "@/features/activation/welcome-strings";
import { getQuestionDeck } from "@/features/interview/server/catalog";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/welcome">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: welcomeStrings(lang).meta, robots: { index: false } } : {};
}

// Số câu free mỗi level gửi xuống (chỉ tiêu đề): đủ để bỏ những câu người này đã học mà vẫn còn 3 câu cho "Hôm nay".
const CANDIDATES = 8;

// Bước làm quen 60 giây bắt buộc của tài khoản mới (proxy / OnboardingGate đưa tới đây, ?next= là trang định mở).
// Cần đăng nhập (GATED_PREFIXES), không lập chỉ mục.
export default async function WelcomePage({ params }: PageProps<"/[lang]/welcome">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const deck = await getQuestionDeck(lang);
  const decks = { junior: pickSessionCards(deck, "junior", CANDIDATES), mid: pickSessionCards(deck, "mid", CANDIDATES), senior: pickSessionCards(deck, "senior", CANDIDATES) };
  return (
    <div className="px-4 py-10 sm:px-6 sm:py-14">
      <OnboardingFlow locale={lang} decks={decks} />
    </div>
  );
}
