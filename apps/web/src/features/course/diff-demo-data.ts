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

// Khoá SQL: câu của AI ở chương 9. Dữ liệu cửa hàng có ba tài khoản cùng email, hai cái viết hoa khác nhau (kết quả chạy thật). Email ở đây rút gọn cho vừa thẻ.
const SQL_TEXT: Record<Locale, DemoText> = {
  vi: {
    tab: "Yêu cầu: tìm khách theo email cho nhanh hơn",
    label: "câu SQL cần duyệt",
    tests: "Câu mới dùng được index trên cột email nên chạy nhanh hơn câu cũ, và không báo lỗi.",
    ask: "Bạn dùng câu mới không?",
    accept: "Dùng",
    block: "Yêu cầu sửa",
    hint: "Chọn một câu trả lời để xem giải thích.",
    wrong: "Chưa được. Câu cũ tìm thấy ba tài khoản, câu mới chỉ thấy một, vì hai người kia đăng ký email có chữ hoa. Giữ lower(email) và tạo index trên chính biểu thức đó.",
    right: "Đúng. Câu cũ tìm thấy ba tài khoản, câu mới chỉ thấy một, vì hai người kia đăng ký email có chữ hoa. Giữ lower(email) và tạo index trên chính biểu thức đó.",
  },
  en: {
    tab: "Asked for: a faster search by email",
    label: "SQL to review",
    tests: "The new query can use the index on email, so it is faster than the old one, and it runs without an error.",
    ask: "Do you use the new query?",
    accept: "Use it",
    block: "Request changes",
    hint: "Pick an answer to see why.",
    wrong: "Not yet. The old query finds three accounts, the new one only one, because two people signed up with capital letters. Keep lower(email) and index that expression.",
    right: "Right. The old query finds three accounts, the new one only one, because two people signed up with capital letters. Keep lower(email) and index that expression.",
  },
};
const SQL_LINES: DemoLine[] = [
  { sign: " ", code: "select id, full_name, email" },
  { sign: " ", code: "from users" },
  { sign: "-", code: "where lower(email) = 'hoa@example.com'" },
  { sign: "+", code: "where email = 'hoa@example.com'", isBug: true },
  { sign: " ", code: "order by id;" },
];

// Khoá Spring Security: chương 7, đọc lịch khám theo id mà không hỏi lịch đó của ai (kết quả gọi thật: 200 kèm lý do khám của người khác).
const SECURITY_TEXT: Record<Locale, DemoText> = {
  vi: {
    tab: "Ticket: bệnh nhân xem lịch khám theo id",
    label: "code cần duyệt",
    tests: "Test đều xanh: bệnh nhân đọc được lịch của mình, người chưa đăng nhập nhận 401.",
    ask: "Bạn cho merge không?",
    accept: "Cho merge",
    block: "Yêu cầu sửa",
    hint: "Chọn một câu trả lời để xem giải thích.",
    wrong: "Chưa được. Code chỉ hỏi người gọi có phải bệnh nhân không. Lan đổi số 1 thành số 2 trên đường dẫn là đọc được lý do khám của Minh. Đưa cả người gọi vào find, lịch của người khác thì trả 404.",
    right: "Đúng. Code chỉ hỏi người gọi có phải bệnh nhân không. Lan đổi số 1 thành số 2 trên đường dẫn là đọc được lý do khám của Minh. Đưa cả người gọi vào find, lịch của người khác thì trả 404.",
  },
  en: {
    tab: "Ticket: patients open a booking by id",
    label: "code to review",
    tests: "All tests pass: a patient reads their own booking, and someone who is not logged in gets 401.",
    ask: "Do you merge it?",
    accept: "Merge",
    block: "Request changes",
    hint: "Pick an answer to see why.",
    wrong: "Not yet. The code only asks whether the caller is a patient. Lan changes 1 to 2 in the URL and reads why Minh sees the doctor. Pass the caller to find, and return 404 for someone else's booking.",
    right: "Right. The code only asks whether the caller is a patient. Lan changes 1 to 2 in the URL and reads why Minh sees the doctor. Pass the caller to find, and return 404 for someone else's booking.",
  },
};
const SECURITY_LINES: DemoLine[] = [
  { sign: "+", code: '@GetMapping("/{id}")' },
  { sign: "+", code: "@PreAuthorize(\"hasRole('PATIENT')\")" },
  { sign: "+", code: "View one(@PathVariable long id) {" },
  { sign: "+", code: "  return service.find(id);", isBug: true },
  { sign: "+", code: "}" },
];

// Khoá Kafka và Redis: chương 9, gửi tin trong transaction nên đơn không lưu được mà khách vẫn nhận vé (kết quả chạy thật: topic có tin của một đơn không tồn tại).
const KAFKA_TEXT: Record<Locale, DemoText> = {
  vi: {
    tab: "Ticket: đặt đơn xong thì gửi vé cho khách",
    label: "code cần duyệt",
    tests: "Test đều xanh: đặt đơn thì có đơn trong database và có tin trong Kafka.",
    ask: "Bạn cho merge không?",
    accept: "Cho merge",
    block: "Yêu cầu sửa",
    hint: "Chọn một câu trả lời để xem giải thích.",
    wrong: "Chưa được. Tin đi trước khi đơn được commit, và Kafka không lùi lại theo PostgreSQL. Commit lỗi thì khách nhận vé của một đơn không tồn tại. Ghi tin vào bảng outbox trong cùng transaction, rồi gửi sau.",
    right: "Đúng. Tin đi trước khi đơn được commit, và Kafka không lùi lại theo PostgreSQL. Commit lỗi thì khách nhận vé của một đơn không tồn tại. Ghi tin vào bảng outbox trong cùng transaction, rồi gửi sau.",
  },
  en: {
    tab: "Ticket: send the ticket once the order is placed",
    label: "code to review",
    tests: "All tests pass: placing an order saves it in the database and puts a message in Kafka.",
    ask: "Do you merge it?",
    accept: "Merge",
    block: "Request changes",
    hint: "Pick an answer to see why.",
    wrong: "Not yet. The message leaves before the order commits, and Kafka does not roll back with PostgreSQL. If the commit fails, the customer gets a ticket for an order that does not exist. Write the message to an outbox table in the same transaction and send it later.",
    right: "Right. The message leaves before the order commits, and Kafka does not roll back with PostgreSQL. If the commit fails, the customer gets a ticket for an order that does not exist. Write the message to an outbox table in the same transaction and send it later.",
  },
};
const KAFKA_LINES: DemoLine[] = [
  { sign: " ", code: "@Transactional" },
  { sign: " ", code: "Order place(Hold hold) {" },
  { sign: " ", code: "  var order = orders.save(from(hold));" },
  { sign: "+", code: '  kafka.send("orders", event(order));', isBug: true },
  { sign: " ", code: "  return order;" },
  { sign: " ", code: "}" },
];

// Khoá Spring AI: chương 5 và 9, điều kiện "phải là chủ đơn" chỉ nằm trong lời mô tả cho model, code không kiểm.
const SPRING_AI_TEXT: Record<Locale, DemoText> = {
  vi: {
    tab: "Ticket: trợ lý trả lời khách hỏi đơn hàng",
    label: "code cần duyệt",
    tests: "Test đều xanh: khách đưa đúng mã đơn thì trợ lý trả lời đúng tình trạng giao.",
    ask: "Bạn cho merge không?",
    accept: "Cho merge",
    block: "Yêu cầu sửa",
    hint: "Chọn một câu trả lời để xem giải thích.",
    wrong: "Chưa được. Câu \"chỉ khi khách là chủ đơn\" là lời dặn cho model, và model có lúc không làm theo. Ai gõ mã đơn của người khác cũng có thể xem được đơn đó. Code phải tự kiểm khách đã xác nhận đơn chưa rồi mới trả kết quả.",
    right: "Đúng. Câu \"chỉ khi khách là chủ đơn\" là lời dặn cho model, và model có lúc không làm theo. Ai gõ mã đơn của người khác cũng có thể xem được đơn đó. Code phải tự kiểm khách đã xác nhận đơn chưa rồi mới trả kết quả.",
  },
  en: {
    tab: "Ticket: the assistant answers questions about orders",
    label: "code to review",
    tests: "All tests pass: given a valid order code, the assistant reports the right delivery status.",
    ask: "Do you merge it?",
    accept: "Merge",
    block: "Request changes",
    hint: "Pick an answer to see why.",
    wrong: "Not yet. \"Only if the customer owns it\" is an instruction to the model, and the model does not always follow it. Anyone who types another person's order code may see that order. The code must check that the customer has verified the order before it returns anything.",
    right: "Right. \"Only if the customer owns it\" is an instruction to the model, and the model does not always follow it. Anyone who types another person's order code may see that order. The code must check that the customer has verified the order before it returns anything.",
  },
};
const SPRING_AI_LINES: DemoLine[] = [
  { sign: "+", code: '@Tool(description = "Tra đơn, chỉ' },
  { sign: "+", code: '    khi khách là chủ đơn")', isBug: true },
  { sign: "+", code: "String findOrder(String code) {" },
  { sign: "+", code: "  return orders.find(code)" },
  { sign: "+", code: "      .map(this::describe)" },
  { sign: "+", code: '      .orElse("Không có đơn này.");' },
  { sign: "+", code: "}" },
];

export const DIFFS = {
  enterprise: { text: ENTERPRISE_TEXT, lines: ENTERPRISE_LINES },
  sql: { text: SQL_TEXT, lines: SQL_LINES },
  security: { text: SECURITY_TEXT, lines: SECURITY_LINES },
  "kafka-redis": { text: KAFKA_TEXT, lines: KAFKA_LINES },
  "spring-ai": { text: SPRING_AI_TEXT, lines: SPRING_AI_LINES },
  git: { text: GIT_TEXT, lines: GIT_LINES },
  review: { text: REVIEW_TEXT, lines: REVIEW_LINES },
} satisfies Record<string, { text: Record<Locale, DemoText>; lines: DemoLine[] }>;
