// Đoạn diff của khoá Git: hình trung tâm trang khoá (diff-demo.tsx) và hình ở trang danh sách (course-specimen.tsx).
export const TEXT = {
  vi: {
    tab: "Yêu cầu: miễn phí ship cho đơn từ 300.000đ",
    label: "agent vừa viết",
    tests: "2 test xanh: đơn 100.000đ trả 25.000, đơn 500.000đ trả 0",
    ask: "Bạn nhận đoạn này không?",
    accept: "Nhận",
    block: "Chặn lại",
    wrong: "Chưa được. Đơn đúng 300.000đ vẫn bị tính ship: code viết > thay vì >=. Test không thử đúng con số đó nên vẫn xanh.",
    right: "Đúng. Đơn đúng 300.000đ vẫn bị tính ship: code viết > thay vì >=. Test không thử đúng con số đó nên vẫn xanh.",
  },
  en: {
    tab: "Asked for: free shipping from 300,000đ",
    label: "an agent wrote this",
    tests: "2 tests pass: a 100,000đ order pays 25,000, a 500,000đ order pays 0",
    ask: "Do you accept it?",
    accept: "Accept",
    block: "Block it",
    wrong: "Not yet. An order of exactly 300,000đ still pays shipping: the code says > instead of >=. No test tries that number, so they all pass.",
    right: "Right. An order of exactly 300,000đ still pays shipping: the code says > instead of >=. No test tries that number, so they all pass.",
  },
};
export const LINES = [
  { sign: " ", code: "long shippingFee(long total) {" },
  { sign: "-", code: "  return 25_000;" },
  { sign: "+", code: "  return total > 300_000 ? 0 : 25_000;", isBug: true },
  { sign: " ", code: "}" },
];
