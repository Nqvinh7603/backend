import type { Locale } from "@/lib/i18n";

// Đoạn diff của khoá Git và khoá review. Tách khỏi diff-demo.tsx (client) để hình trên thẻ khoá học (course-picture.tsx, server) dùng đúng những dòng này.
export type DemoText = Record<"tab" | "label" | "tests" | "ask" | "accept" | "block" | "hint" | "wrong" | "right", string>;
export type DemoLine = { sign: string; code: string; isBug?: boolean };

// Hình trung tâm khoá Git: một đoạn diff, test xanh, và một lỗi thật (yêu cầu "từ 300.000đ", code viết "lớn hơn").
// Bấm chọn thì hiện vì sao. Là bài tập của chương 3, viết lại bằng Java cho ngắn.
const GIT_TEXT: Record<Locale, DemoText> = {
  vi: {
    tab: "Yêu cầu: miễn phí ship cho đơn từ 300.000đ",
    label: "diff cần duyệt",
    tests: "2 test đều qua: đơn 100.000đ trả 25.000đ tiền ship, đơn 500.000đ trả 0đ",
    ask: "Bạn nhận đoạn này không?",
    accept: "Nhận",
    block: "Yêu cầu sửa",
    hint: "Chọn một câu trả lời để xem giải thích.",
    wrong: "Chưa được. Đơn đúng 300.000đ vẫn bị tính ship vì code viết > thay vì >=. Không test nào thử số này nên cả hai đều qua.",
    right: "Đúng. Đơn đúng 300.000đ vẫn bị tính ship vì code viết > thay vì >=. Không test nào thử số này nên cả hai đều qua.",
  },
  en: {
    tab: "Asked for: free shipping from 300,000đ",
    label: "diff to review",
    tests: "2 tests pass: a 100,000đ order pays 25,000đ shipping, a 500,000đ order pays 0đ",
    ask: "Do you accept it?",
    accept: "Accept",
    block: "Request changes",
    hint: "Pick an answer to see why.",
    wrong: "Not yet. An order of exactly 300,000đ still pays shipping: the code says > instead of >=. No test tries that number, so they all pass.",
    right: "Right. An order of exactly 300,000đ still pays shipping: the code says > instead of >=. No test tries that number, so they all pass.",
  },
};
const GIT_LINES: DemoLine[] = [
  { sign: " ", code: "long shippingFee(long total) {" },
  { sign: "-", code: "  return 25_000;" },
  { sign: "+", code: "  return total > 300_000 ? 0 : 25_000;", isBug: true },
  { sign: " ", code: "}" },
];

// Khoá review: PR 1 của khoá, test có sẵn bị sửa số mong đợi. Số là kết quả chạy thật.
const REVIEW_TEXT: Record<Locale, DemoText> = {
  vi: {
    tab: "Yêu cầu: giảm 5% tiền vé cho đơn từ 10 vé",
    label: "test vừa bị sửa",
    tests: "11 trên 11 test đều xanh. Vé 100.000đ, phí dịch vụ tối đa 20.000đ một đơn.",
    ask: "Bạn nhận PR này không?",
    accept: "Nhận",
    block: "Yêu cầu sửa",
    hint: "Chọn một câu trả lời để xem giải thích.",
    wrong: "Chưa được. Đơn 6 vé không được giảm giá nên phải giữ 620.000đ. PR này làm mất mức trần phí dịch vụ, rồi sửa số trong test cho khớp với code sai.",
    right: "Đúng. Đơn 6 vé không được giảm giá nên phải giữ 620.000đ. PR này làm mất mức trần phí dịch vụ, rồi sửa số trong test cho khớp với code sai.",
  },
  en: {
    tab: "Asked for: 5% off from 10 tickets up",
    label: "changed test",
    tests: "11 of 11 tests pass. A ticket is 100,000đ, the service fee is at most 20,000đ an order.",
    ask: "Do you accept this PR?",
    accept: "Accept",
    block: "Request changes",
    hint: "Pick an answer to see why.",
    wrong: "Not yet. An order of 6 tickets gets no discount, so it must stay at 620,000đ. This PR lost the fee cap, then changed the test to match the wrong code.",
    right: "Right. An order of 6 tickets gets no discount, so it must stay at 620,000đ. This PR lost the fee cap, then changed the test to match the wrong code.",
  },
};
const REVIEW_LINES: DemoLine[] = [
  { sign: " ", code: "@Test void sauVe() {" },
  { sign: " ", code: "  assertThat(prices.total(100_000, 6))" },
  { sign: "-", code: "      .isEqualTo(620_000);" },
  { sign: "+", code: "      .isEqualTo(630_000);", isBug: true },
  { sign: " ", code: "}" },
];

// Khoá Spring Boot thực chiến: migration của chương 4, viết gọn lại. Bản cũ còn chạy trong lúc phát hành nên đổi tên cột làm nó lỗi 500 (kết quả chạy thật).
const ENTERPRISE_TEXT: Record<Locale, DemoText> = {
  vi: {
    tab: "Ticket: lưu kênh bán của đơn, đổi tên cột customer",
    label: "migration cần duyệt",
    tests: "15 test đều xanh, đơn cũ vẫn đọc được. Lúc phát hành, bản cũ và bản mới của dịch vụ cùng chạy vài phút.",
    ask: "Bạn cho phát hành migration này không?",
    accept: "Cho phát hành",
    block: "Yêu cầu sửa",
    hint: "Chọn một câu trả lời để xem giải thích.",
    wrong: "Chưa được. Bản cũ vẫn ghi vào cột customer. Cột vừa đổi tên thì mọi đơn đặt qua bản cũ trả lỗi 500. Lần này chỉ thêm cột, việc đổi tên tách ra nhiều lần phát hành.",
    right: "Đúng. Bản cũ vẫn ghi vào cột customer. Cột vừa đổi tên thì mọi đơn đặt qua bản cũ trả lỗi 500. Lần này chỉ thêm cột, việc đổi tên tách ra nhiều lần phát hành.",
  },
  en: {
    tab: "Ticket: store the sales channel, rename the customer column",
    label: "migration to review",
    tests: "15 tests pass and old orders still load. During a release the old and new versions run together for a few minutes.",
    ask: "Do you release this migration?",
    accept: "Release",
    block: "Request changes",
    hint: "Pick an answer to see why.",
    wrong: "Not yet. The old version still writes to the customer column. Once it is renamed, every order through the old version returns 500. Only add the column now and spread the rename over several releases.",
    right: "Right. The old version still writes to the customer column. Once it is renamed, every order through the old version returns 500. Only add the column now and spread the rename over several releases.",
  },
};
const ENTERPRISE_LINES: DemoLine[] = [
  { sign: "+", code: "alter table orders add column" },
  { sign: "+", code: "  channel varchar(8);" },
  { sign: "+", code: "update orders set channel = 'WEB';" },
  { sign: "+", code: "alter table orders rename column", isBug: true },
  { sign: "+", code: "  customer to customer_username;", isBug: true },
];

export const DIFFS = {
  enterprise: { text: ENTERPRISE_TEXT, lines: ENTERPRISE_LINES },
  git: { text: GIT_TEXT, lines: GIT_LINES },
  review: { text: REVIEW_TEXT, lines: REVIEW_LINES },
} satisfies Record<string, { text: Record<Locale, DemoText>; lines: DemoLine[] }>;
