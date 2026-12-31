import type { CourseEntry, CourseLogo } from "./types";

const LOGOS = {
  agent: { file: "claude-icon", label: "Claude", color: "#d97757" },
  spring: { file: "spring-icon", label: "Spring Boot", color: "#5fa62f" },
  java: { file: "java", label: "JUnit và ArchUnit", color: "#e76f00" },
} satisfies Record<string, CourseLogo>;
const LOGOS_EN = { ...LOGOS, java: { ...LOGOS.java, label: "JUnit and ArchUnit" } };

// Kết quả chạy tools/prove.sh của khoá, ngày 29/12/2026 (H2, Spring Boot 4.2.1, Java 25).
export const review: CourseEntry = {
  vi: {
    metaTitle: "Khoá học Review code Spring Boot, miễn phí",
    metaDescription: "Sáu bài ngắn, mỗi bài một pull request do công cụ AI viết: mọi test đều xanh mà vẫn sai tiền, mất vé, chậm vì N+1 hoặc lộ dữ liệu. Bạn viết test bắt lỗi rồi sửa trên dự án Spring Boot tải về.",
    title: "Review code Spring Boot",
    lead: "Sáu pull request trên một API đặt vé, do công cụ AI viết và đều có lỗi dù test xanh. Bạn tìm lỗi, viết test để chứng minh rồi sửa.",
    pitch: "Tìm lỗi trong sáu pull request đã xanh hết test: sai tiền, mất vé, N+1, lộ dữ liệu. Cần biết Java và Spring Boot cơ bản.",
    tint: LOGOS.java.color,
    parts: [
      { from: 1, to: 2, title: "Thứ tự đọc PR và @Transactional", logos: [LOGOS.agent] },
      { from: 3, to: 5, title: "Race condition, N+1 query, phân quyền", logos: [LOGOS.spring] },
      { from: 6, to: 6, title: "AGENTS.md, luật ArchUnit và PR tổng hợp", logos: [LOGOS.java] },
    ],
    outcome: [
      { title: "Đọc một PR theo thứ tự cố định", body: "Yêu cầu, danh sách file, test, dòng bị xoá rồi mới tới code mới. Test bị sửa số mong đợi sẽ lộ ra ngay từ bước đọc test." },
      { title: "Viết test chứng minh lỗi", body: "Test đọc lại database sau khi thanh toán hỏng, test 30 người mua cùng lúc, test đếm câu SQL, test gọi API bằng người dùng khác." },
      { title: "Sửa bốn loại lỗi Spring hay gặp", body: "@Transactional bị bỏ qua, race condition khi trừ số lượng, N+1 query và API trả dữ liệu của người khác." },
      { title: "Viết yêu cầu rõ hơn", body: "Yêu cầu có ghi ca lỗi, một file AGENTS.md ngắn và ba luật ArchUnit chạy cùng test để chặn lỗi cũ." },
    ],
    product: {
      place: "outcome",
      title: "Sáu PR trong khoá",
      lead: "Code gốc của dự án chạy đúng. Bảng này là kết quả chạy thật trên code trong PR và trên bản đã sửa:",
      figures: [
        {
          kind: "table",
          title: "Kết quả chạy",
          head: ["Bài", "Code trong PR", "Sau khi sửa"],
          rows: [
            ["1. Giảm giá", "Đơn 6 vé: 630.000đ", "620.000đ"],
            ["2. Thanh toán lỗi 3 lần", "Còn 94 vé trên 100", "Còn 100 vé"],
            ["3. 30 người mua 10 vé", "Bán 30 đơn", "Bán 10 đơn"],
            ["4. Danh sách 20 đơn", "21 câu SQL", "1 câu SQL"],
            ["5. Xem đơn của người khác", "Trả về 200", "Trả về 404"],
            ["6. Bấm huỷ 8 lần cùng lúc", "Hoàn tiền 8 lần", "Hoàn tiền 1 lần"],
          ],
          caption: "Đo trên H2 với Spring Boot 4.2.1 và Java 25.",
        },
      ],
    },
    steps: [
      { title: "Áp PR vào dự án", body: "Bạn tải dự án một lần ở bài 1. Mỗi bài có một file patch, áp vào nhánh riêng rồi đọc như đọc PR trên GitHub." },
      { title: "Viết test làm lộ lỗi", body: "Bài học chỉ chỗ cần nghi ngờ và cách viết test. Test phải đỏ trên code trong PR." },
      { title: "Sửa rồi so lời giải", body: "Sửa tới khi mọi test xanh, rồi so với patch lời giải có sẵn trong thư mục tải về." },
    ],
    needs: [
      { title: "Kiến thức", body: "Java, Spring Boot và JPA cơ bản." },
      { title: "Phần mềm", body: "JDK 25 và Git. Database là H2 chạy trong bộ nhớ, không phải cài thêm." },
      { title: "Máy tính", body: "Bài tập đã chạy trên Linux. Trên Windows bạn dùng Git Bash, nhưng chúng mình chưa chạy thử." },
    ],
    includes: ["Dự án Spring Boot, sáu PR có lỗi và lời giải", "Câu phỏng vấn của mỗi bài", "Bài duyệt thêm có đáp án"],
    files: { starter: "Dự án và 6 PR", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Free course: Spring Boot code review",
    metaDescription: "Six short lessons, each with a pull request written by an AI tool: every test passes, yet the total is wrong, tickets vanish, queries multiply or data leaks. Write the test that catches it, then fix it in a Spring Boot project.",
    title: "Spring Boot code review",
    lead: "Six pull requests on a ticket API, written by an AI tool, all with a bug that the passing tests miss. You find it, prove it with a test and fix it.",
    pitch: "Find the bugs in six pull requests that pass every test: wrong totals, lost tickets, N+1 queries, leaked data. You need basic Java and Spring Boot.",
    tint: LOGOS_EN.java.color,
    parts: [
      { from: 1, to: 2, title: "Reading order for a PR, and @Transactional", logos: [LOGOS_EN.agent] },
      { from: 3, to: 5, title: "Race conditions, N+1 queries, access checks", logos: [LOGOS_EN.spring] },
      { from: 6, to: 6, title: "AGENTS.md, ArchUnit rules and a final PR", logos: [LOGOS_EN.java] },
    ],
    outcome: [
      { title: "Read a PR in a fixed order", body: "The request, the file list, the tests, the deleted lines, then the new code. A changed expected value shows up as soon as you read the tests." },
      { title: "Write a test that proves the bug", body: "Read the database again after a failed payment, let 30 people buy at once, count SQL statements, call the API as another user." },
      { title: "Fix four common Spring bugs", body: "A skipped @Transactional, a race condition on a counter, N+1 queries and an API that returns someone else's data." },
      { title: "Write clearer requests", body: "Requests that name the failure cases, a short AGENTS.md and three ArchUnit rules that run with the tests." },
    ],
    product: {
      place: "outcome",
      title: "The six PRs",
      lead: "The original project works. These are real results on the code in the PR and on the fixed version:",
      figures: [
        {
          kind: "table",
          title: "Results",
          head: ["Lesson", "Code in the PR", "After the fix"],
          rows: [
            ["1. Discount", "6 tickets: 630,000đ", "620,000đ"],
            ["2. Payment fails 3 times", "94 of 100 tickets left", "100 left"],
            ["3. 30 people, 10 tickets", "30 orders sold", "10 orders sold"],
            ["4. A list of 20 orders", "21 SQL statements", "1 SQL statement"],
            ["5. Someone else's order", "Returns 200", "Returns 404"],
            ["6. Cancel pressed 8 times at once", "Refunded 8 times", "Refunded once"],
          ],
          caption: "Measured on H2 with Spring Boot 4.2.1 and Java 25.",
        },
      ],
    },
    steps: [
      { title: "Apply the PR to the project", body: "You download the project once, in lesson 1. Each lesson has a patch file to apply on its own branch and read like a PR on GitHub." },
      { title: "Write the test that shows the bug", body: "The lesson points to the suspicious part and shows how to test it. The test must fail on the code in the PR." },
      { title: "Fix it and compare", body: "Fix until every test passes, then compare with the solution patch in the same download." },
    ],
    needs: [
      { title: "Background", body: "Basic Java, Spring Boot and JPA." },
      { title: "Software", body: "JDK 25 and Git. The database is in-memory H2, nothing else to install." },
      { title: "Computer", body: "The exercises were run on Linux. On Windows use Git Bash, which we have not tested." },
    ],
    includes: ["The Spring Boot project, six PRs with bugs, and solutions", "Interview questions in every lesson", "Extra review exercises with answers"],
    files: { starter: "Project and 6 PRs", solution: "Solution" },
  },
};
