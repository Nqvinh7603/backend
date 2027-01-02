// Khoá học giả cho e2e (mock-session-api.mjs). Chữ ở đây là chữ giả, không phải nội dung khoá học thật: repo công khai.
// Phiên: "valid-course-member-…" thấy khoá học, chưa mua; "valid-course-buyer-…" đã mua; "valid-course-max-…" mở theo Max;
// Khoá git (miễn phí): "member" đã đăng nhập mà chưa tham gia, các vai còn lại đã tham gia nên đọc được cả khoá.
// "valid-course-staff-…" quản trị nội dung (thấy cả chương nháp). Phiên khác không có cờ. Khách: khi MOCK_COURSE_LAUNCHED=1.
import { diagramKey } from "../../src/features/posts/diagram-key.ts";

const DIAGRAM = "flowchart LR\n  A[Mẫu A] --> B[Mẫu B]";
const SVG = '<svg role="img" aria-label="Mẫu A, Mẫu B" style="--dg-w:320px" viewBox="0 0 320 80" xmlns="http://www.w3.org/2000/svg"><g class="node"><rect x="8" y="16" width="110" height="48" fill="var(--dg-node,#eaf0fd)" stroke="var(--dg-border,#1e40af)"></rect><text x="63" y="45" text-anchor="middle" font-size="15" fill="var(--dg-text,#131a2b)">Mẫu A</text></g><path d="M118 40H202" stroke="var(--dg-line,#576074)"></path><g class="node"><rect x="202" y="16" width="110" height="48" fill="var(--dg-node,#eaf0fd)" stroke="var(--dg-border,#1e40af)"></rect><text x="257" y="45" text-anchor="middle" font-size="15" fill="var(--dg-text,#131a2b)">Mẫu B</text></g></svg>';

export const PAID_TEXT = "CHU-TRA-PHI-MAU";
const body = (n) => `Đoạn mở đầu mẫu của chương ${n}. ${n > 1 ? PAID_TEXT : ""}

\`\`\`mermaid
${DIAGRAM}
\`\`\`

## 1. Mục mẫu

${"Câu mẫu để trang có độ dài như thật, không phải chữ của khoá học. ".repeat(6)}

\`\`\`java title="Mau.java"
public record Mau(long id, String ten) {
    static Mau of(long id) { return new Mau(id, "một dòng code mẫu rất dài để kiểm việc cuộn ngang trong khung code"); }
}
\`\`\`

| Request | Trả về |
| --- | --- |
| \`POST /mau\` với \`{"ten": "a"}\` | \`201\` và một header \`Location: /mau/{id}\` |
| \`GET /mau/abc\` | \`400\` |

<script>window.__injected = true</script>

[link lạ](javascript:window.__injected=true)

## 2. Mục mẫu thứ hai

${"Thêm một đoạn mẫu nữa cho đủ cao. ".repeat(12)}

:::sql{title="Đơn theo trạng thái"}
\`\`\`sql
SELECT status, count(*) AS so_don
FROM orders
GROUP BY status
ORDER BY so_don DESC, status;
\`\`\`
:::

Đoạn mẫu giữa hai khối SQL.

:::sql{title="Bảng thêm của bài"}
\`\`\`sql setup
CREATE TABLE mau (id int, ten text);
INSERT INTO mau VALUES (1, 'một'), (2, NULL), (3, '');
\`\`\`
\`\`\`sql
SELECT id, ten FROM mau ORDER BY id;
\`\`\`
:::

::::deep[Đáp án]
Phần gập mẫu.

:::sql{title="Khối trong phần gập"}
\`\`\`sql
UPDATE products SET price = price + 1 WHERE id <= 2;
\`\`\`
:::
::::
`;

const TITLES = ["Chương mẫu một", "Chương mẫu hai có tên dài hơn hẳn để kiểm việc xuống dòng ở màn hẹp", "Chương mẫu ba", "Chương nháp mẫu"];
const files = [
  { kind: "starter", name: "mau-start.zip", size: 21_400 },
  { kind: "solution", name: "mau-solution.zip", size: 1_340_000 },
];

const PLANS = { ewallet: "COURSE_EWALLET", enterprise: "COURSE_COMPANY", sql: "COURSE_SQL", security: "COURSE_SECURITY", "kafka-redis": "COURSE_KAFKA", "spring-ai": "COURSE_SPRING_AI" };
const PLANNED = { ewallet: 14, enterprise: 9, sql: 12, security: 10, "kafka-redis": 12, "spring-ai": 10 };
// Khoá đã khai báo mà chưa đăng chương nào: API trả mục lục rỗng và không bán. Vai "next" thấy như đã đăng.
const UNPUBLISHED = ["enterprise", "sql", "security", "kafka-redis", "spring-ai"];
// Khoá đã có trang mà API chưa khai báo (chưa chốt giá): API trả 404.
const UNDECLARED = ["spring-ai"];

export function mockCourse(url, session) {
  const role = /^valid-course-([a-z]+)/.exec(session ?? "")?.[1] ?? null;
  const isVisible = role !== null || (!session && process.env.MOCK_COURSE_LAUNCHED === "1");
  const match = /^\/api\/courses\/(ewallet|enterprise|sql|security|kafka-redis|spring-ai|git|review)(?:\/chapters\/(\d+)(\/preview)?)?$/.exec(url.pathname);
  if (!match) return null;
  if (!isVisible) return { status: 404, body: { error: "not_found" } };
  if (UNDECLARED.includes(match[1]) && role !== "next") return { status: 404, body: { error: "not_found" } };
  const isEmpty = UNPUBLISHED.includes(match[1]) && role !== "next";
  if (isEmpty && match[2]) return { status: 404, body: { error: "not_found" } };
  const isStaff = role === "staff";
  const isFree = match[1] === "git" || match[1] === "review";
  const joined = isFree ? role !== null && role !== "member" : ["buyer", "max"].includes(role);
  const full = isFree ? joined : ["buyer", "max", "staff"].includes(role);
  const chapters = TITLES.map((title, index) => ({ number: index + 1, title, summary: `Mô tả mẫu của chương ${index + 1}, dài khoảng một câu.`, duration: "2–3 giờ", free: index === 0, published: index < 3, readable: full || index === 0, done: full && index === 0, lessons: Array.from({ length: index === 3 ? 0 : 9 }, (_, i) => (i === 4 ? "Mục mẫu có tên dài hơn để kiểm việc xuống dòng trong cột hẹp" : `Mục mẫu ${i + 1} của \`chương ${index + 1}\``)), files: index === 2 ? [] : files })).filter((chapter) => chapter.published || isStaff);
  if (!match[2]) {
    const access = { full, owned: !isFree && role === "buyer", maxUntil: !isFree && role === "max" ? "2027-03-14T17:00:00Z" : null, maxFrom: null, staff: isStaff };
    return { status: 200, body: { slug: match[1], title: "Khoá học mẫu", free: isFree, plan: isFree ? null : PLANS[match[1]], priceVnd: isFree || isEmpty ? null : 99_000, listPriceVnd: isFree ? 0 : 149_000, plannedChapters: isFree ? 3 : PLANNED[match[1]], chapters: isEmpty ? [] : chapters, access, joined, learners: null } };
  }
  const chapter = chapters.find((item) => item.number === Number(match[2]));
  if (!chapter) return { status: 404, body: { error: "not_found" } };
  if (match[3]) return { status: 200, body: { opening: `Phần đọc thử mẫu của chương ${chapter.number}.\n\n## 1. Mục mẫu\n\n${"Câu mẫu của phần đọc thử, dài như thật. ".repeat(10)}\n\n\`\`\`mermaid\n${DIAGRAM}\n\`\`\``, question: "### 1. Câu phỏng vấn mẫu?\n\nCâu trả lời mẫu, một đoạn ngắn.", diagrams: { [diagramKey(DIAGRAM)]: SVG } } };
  if (!chapter.readable) return { status: 403, body: { error: isFree ? (session ? "join_required" : "sign_in_required") : "course_required" } };
  return { status: 200, body: { ...chapter, body: body(chapter.number), diagrams: { [diagramKey(DIAGRAM)]: SVG } } };
}
