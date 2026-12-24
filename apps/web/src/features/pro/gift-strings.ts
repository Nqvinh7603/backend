import type { Locale } from "@/lib/i18n";
import type { GiftError } from "./gift";

// Chữ của ô mã tặng Pro ở /me/pro. 30 ngày đọc là "1 tháng" cho tự nhiên.
const period = {
  vi: (days: number) => (days === 30 ? "1 tháng" : `${days} ngày`),
  en: (days: number) => (days === 30 ? "1 month" : days === 1 ? "1 day" : `${days} days`),
};

const strings = {
  vi: {
    open: "Có mã tặng Pro?",
    label: "Mã tặng Pro",
    placeholder: "VD: THREADS20",
    submit: "Dùng mã",
    busy: "Đang kiểm tra…",
    hint: "Mã tặng mở Pro sau khi bạn học vài câu hoặc bài đầu tiên, để quà đến đúng người đang ôn thật.",
    reservedTitle: (left: number, days: number) => `Học thêm ${left} câu hoặc bài để mở ${period.vi(days)} Pro`,
    reservedBody: (code: string, date: string) => `Mã ${code} đang giữ chỗ cho bạn đến hết ${date}. Pro tự mở khi bạn học đủ, không cần quay lại đây.`,
    counted: (learned: number, needed: number) => `Đã xong ${learned}/${needed}`,
    countedNote: "Tính khi bạn đọc một câu hỏi, chạy code một bài tập hoặc làm thử thách hôm nay, sau khi nhập mã. Mỗi câu, mỗi bài chỉ tính một lần.",
    start: "Học ngay",
    unlockedTitle: (days: number) => `Đã mở ${period.vi(days)} Pro`,
    unlockedBody: (code: string, date: string | null) => (date ? `Quà từ mã ${code}. Pro dùng được đến hết ${date}.` : `Quà từ mã ${code}. Tài khoản của bạn đã có Pro không giới hạn.`),
    closedTitle: "Mã này dành cho thành viên mới",
    closedBody: (code: string) => `Mã ${code} chỉ mở cho người chưa từng có Pro, và bạn đã nhận Pro từ quà khác rồi.`,
    expiredTitle: "Mã đã hết hạn giữ chỗ",
    expiredBody: (code: string) => `Mã ${code} giữ chỗ 7 ngày nhưng chưa đủ số câu và bài, nên suất đã nhường cho người khác.`,
    another: "Nhập mã khác",
    errors: {
      notFound: "Không tìm thấy mã này. Kiểm tra lại từng chữ giúp mình nhé.",
      expired: "Mã này đã hết hạn.",
      usedUp: "Mã này đã hết suất. Hẹn bạn ở đợt tặng sau.",
      alreadyUsed: "Bạn đã dùng mã này rồi.",
      membersOnly: "Mã này dành cho thành viên mới chưa từng có Pro. Cảm ơn bạn đã đồng hành.",
      holdExpired: "Mã đã hết hạn giữ chỗ: 7 ngày đã qua mà chưa đủ số câu và bài.",
      rateLimited: "Bạn thử hơi nhiều lần. Đợi vài phút rồi thử lại nhé.",
      unknown: "Chưa dùng được mã lúc này. Thử lại sau ít phút.",
    } satisfies Record<GiftError, string>,
  },
  en: {
    open: "Have a Pro gift code?",
    label: "Pro gift code",
    placeholder: "e.g. THREADS20",
    submit: "Apply",
    busy: "Checking…",
    hint: "A gift code turns Pro on after your first few questions or exercises, so the gift reaches people who really study.",
    reservedTitle: (left: number, days: number) => `Do ${left} more ${left === 1 ? "question or exercise" : "questions or exercises"} to unlock ${period.en(days)} of Pro`,
    reservedBody: (code: string, date: string) => `Code ${code} is held for you until the end of ${date}. Pro turns on by itself once you are there; no need to come back.`,
    counted: (learned: number, needed: number) => `${learned}/${needed} done`,
    countedNote: "Counts when you read a question, run code for an exercise or do today's challenge after entering the code. Each question or exercise counts once.",
    start: "Start learning",
    unlockedTitle: (days: number) => `${period.en(days)[0].toUpperCase()}${period.en(days).slice(1)} of Pro unlocked`,
    unlockedBody: (code: string, date: string | null) => (date ? `A gift from code ${code}. Pro is yours through ${date}.` : `A gift from code ${code}. Your account already has Pro with no end date.`),
    closedTitle: "This code is for new members",
    closedBody: (code: string) => `Code ${code} is only for members who never had Pro, and you already got Pro from another gift.`,
    expiredTitle: "Your hold on this code has expired",
    expiredBody: (code: string) => `Code ${code} was held for 7 days without enough questions or exercises done, so the slot went to someone else.`,
    another: "Enter another code",
    errors: {
      notFound: "We can't find this code. Please check it letter by letter.",
      expired: "This code has expired.",
      usedUp: "Every slot of this code is taken. See you at the next giveaway.",
      alreadyUsed: "You already used this code.",
      membersOnly: "This code is for new members who never had Pro. Thanks for being with us.",
      holdExpired: "Your hold on this code expired: 7 days passed without enough questions or exercises done.",
      rateLimited: "Too many tries. Please wait a few minutes.",
      unknown: "The code can't be applied right now. Try again in a few minutes.",
    } satisfies Record<GiftError, string>,
  },
};

export function giftStrings(locale: Locale) {
  return strings[locale];
}
