import type { CourseEntry, CourseLogo } from "./types";

const LOGOS = {
  spring: { file: "spring-icon", label: "Spring Boot", color: "#5fa62f" },
  postgres: { file: "postgresql", label: "PostgreSQL", color: "#336791" },
  java: { file: "java", label: "Java", color: "#e76f00" },
  docker: { file: "docker-icon", label: "Docker", color: "#2396ed" },
} satisfies Record<string, CourseLogo>;

// Số trong bảng lấy từ kết quả chạy từng chương của khoá, ngày 31/12/2026 (PostgreSQL 19, Spring Boot 4.2.1, Java 25).
export const enterprise: CourseEntry = {
  vi: {
    metaTitle: "Khoá học làm dự án công ty với Spring Boot",
    metaDescription: "Chín ticket trên một dịch vụ đơn hàng Spring Boot và PostgreSQL có sẵn code, test và dữ liệu cũ: lệch múi giờ, đổi bảng, đổi API, N+1 query, feature flag. Chương 1 miễn phí.",
    title: "Làm dự án công ty với Spring Boot",
    lead: "Bạn nhận chín ticket trên một dịch vụ đơn hàng đã có sẵn code, test và dữ liệu cũ. Mỗi ticket có một bản sửa làm dở để bạn kiểm lại rồi sửa cho đúng.",
    pitch: "Nhận ticket trong một dự án có sẵn: sửa lỗi, đổi bảng và API khi bản cũ còn chạy, tìm truy vấn chậm, mở tính năng cho 10% khách.",
    tint: LOGOS.postgres.color,
    parts: [
      { from: 1, to: 3, title: "Sửa lỗi: số lượng, múi giờ, huỷ đơn", logos: [LOGOS.spring] },
      { from: 4, to: 5, title: "Đổi bảng và API khi bản cũ còn chạy", logos: [LOGOS.postgres] },
      { from: 6, to: 8, title: "Refactor, truy vấn chậm, dữ liệu trong log", logos: [LOGOS.java] },
      { from: 9, to: 9, title: "Feature flag trên hai bản đang chạy", logos: [LOGOS.docker] },
    ],
    outcome: [
      { title: "Đọc ticket và hỏi lại chỗ chưa rõ", body: "Đổi từng câu trong ticket thành một việc kiểm được, rồi hỏi người tạo ticket trước khi viết code." },
      { title: "Sửa code có sẵn mà không làm hỏng phần khác", body: "Ghi lại kết quả của code cũ bằng test trước, sau đó mới refactor." },
      { title: "Đổi bảng và API khi bản cũ còn chạy", body: "Viết migration để bản cũ và bản mới cùng dùng được một database, và giữ JSON cho app cũ." },
      { title: "Tìm nguyên nhân truy vấn chậm", body: "Đếm số câu SQL của một màn hình, sửa N+1 và phân trang, đọc EXPLAIN để chọn index." },
      { title: "Mở tính năng cho 10% khách", body: "Đặt tỉ lệ trong database để mọi bản đang chạy cùng đổi, và tắt được khi có sự cố." },
    ],
    product: {
      place: "outcome",
      title: "Trước và sau khi sửa",
      lead: "Bản sửa làm dở nào cũng qua hết test có sẵn. Bảng này là kết quả chạy thật trên bản đó và trên lời giải:",
      figures: [
        {
          kind: "table",
          title: "Kết quả chạy",
          head: ["Chương", "Bản sửa làm dở", "Lời giải"],
          rows: [
            ["1. Đặt hàng với số lượng 0", "Trả về 500", "Trả về 400"],
            ["3. Hai yêu cầu huỷ đơn 3 cái nồi", "Trả về kho 6 cái", "Trả về kho 3 cái"],
            ["4. Đặt hàng qua bản cũ", "Trả về 500", "Trả về 201"],
            ["6. Đơn 12 bộ muỗng đi Cần Thơ", "540.000đ", "555.000đ"],
            ["7. Xem hết danh sách 30 đơn", "Chỉ thấy 14 đơn", "Thấy đủ 30 đơn"],
          ],
          caption: "Chạy với PostgreSQL 19, Spring Boot 4.2.1 và Java 25. Công ty, ticket và các bản sửa do SteelReed soạn cho khoá học.",
        },
      ],
    },
    steps: [
      { title: "Đọc ticket và bản sửa làm dở", body: "Tải code của chương, đọc ticket rồi áp bản sửa vào một nhánh riêng, giống như xem một pull request." },
      { title: "Viết test làm lộ lỗi", body: "Test gọi API và đọc lại database, nên nó đỏ trên bản sửa làm dở dù các test cũ đều xanh." },
      { title: "Sửa rồi so với lời giải", body: "Sửa tới khi mọi test xanh, so với lời giải, rồi viết phần mô tả cho pull request." },
    ],
    needs: [
      { title: "Kiến thức", body: "Java, Spring Boot, JPA và SQL cơ bản. Nếu chưa, hãy học hết chặng 5 trong Lộ trình trước." },
      { title: "Phần mềm", body: "JDK 25, Git và Docker. Test tự bật PostgreSQL trong Docker, không phải cài thêm." },
      { title: "Máy tính", body: "Bài tập đã chạy trên macOS và Linux. Trên Windows bạn dùng Git Bash, nhưng chúng mình chưa chạy thử. Chương 1 miễn phí để bạn thử máy trước." },
    ],
    includes: ["Code khởi đầu và lời giải của từng chương", "Test chạy ngay trên máy bạn", "Bài tự làm và câu tự kiểm tra mỗi chương"],
    files: { starter: "Code của chương", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Course: Spring Boot on a company project",
    metaDescription: "Nine tickets on a Spring Boot and PostgreSQL order service that already has code, tests and old data: time zones, table changes, API changes, N+1 queries, feature flags. Chapter 1 is free.",
    title: "Spring Boot on a company project",
    lead: "You take nine tickets on an order service that already has code, tests and old data. Each ticket comes with an unfinished fix for you to check and correct.",
    pitch: "Take tickets in an existing project: fix bugs, change tables and APIs while the old version runs, find slow queries, open a feature to 10% of customers.",
    tint: LOGOS.postgres.color,
    parts: [
      { from: 1, to: 3, title: "Bug fixes: quantities, time zones, cancelling", logos: [LOGOS.spring] },
      { from: 4, to: 5, title: "Table and API changes while the old version runs", logos: [LOGOS.postgres] },
      { from: 6, to: 8, title: "Refactoring, slow queries, data in logs", logos: [LOGOS.java] },
      { from: 9, to: 9, title: "A feature flag across two running instances", logos: [LOGOS.docker] },
    ],
    outcome: [
      { title: "Read a ticket and ask about the gaps", body: "Turn each sentence of the ticket into something you can check, then ask its author before writing code." },
      { title: "Change existing code without breaking the rest", body: "Record what the old code returns in tests first, then refactor." },
      { title: "Change tables and APIs while the old version runs", body: "Write migrations that let the old and new versions share a database, and keep the JSON old apps read." },
      { title: "Find why a query is slow", body: "Count the SQL statements behind a screen, fix N+1 and paging, read EXPLAIN to choose an index." },
      { title: "Open a feature to 10% of customers", body: "Keep the percentage in the database so every running instance follows it, and turn it off when something breaks." },
    ],
    product: {
      place: "outcome",
      title: "Before and after the fix",
      lead: "Every unfinished fix passes the existing tests. These are real results on that version and on the solution:",
      figures: [
        {
          kind: "table",
          title: "Results",
          head: ["Chapter", "Unfinished fix", "Solution"],
          rows: [
            ["1. An order with quantity 0", "Returns 500", "Returns 400"],
            ["3. Two requests cancel an order of 3 pots", "6 pots back in stock", "3 pots back in stock"],
            ["4. An order through the old version", "Returns 500", "Returns 201"],
            ["6. 12 spoon sets sent to Can Tho", "540,000đ", "555,000đ"],
            ["7. Paging through 30 orders", "Only 14 appear", "All 30 appear"],
          ],
          caption: "Run with PostgreSQL 19, Spring Boot 4.2.1 and Java 25. SteelReed wrote the company, the tickets and the fixes for this course.",
        },
      ],
    },
    steps: [
      { title: "Read the ticket and the unfinished fix", body: "Download the chapter's code, read the ticket, then apply the fix on its own branch, like reviewing a pull request." },
      { title: "Write the test that shows the bug", body: "It calls the API and reads the database again, so it fails on the unfinished fix even though the old tests pass." },
      { title: "Fix it and compare", body: "Fix until every test passes, compare with the solution, then write the pull request description." },
    ],
    needs: [
      { title: "Background", body: "Basic Java, Spring Boot, JPA and SQL. If not, finish the Roadmap up to stage 5 first." },
      { title: "Software", body: "JDK 25, Git and Docker. The tests start PostgreSQL in Docker, nothing else to install." },
      { title: "Computer", body: "The exercises were run on macOS and Linux. On Windows use Git Bash, which we have not tested. Chapter 1 is free, so you can try your machine first." },
    ],
    includes: ["Starter and solution code for every chapter", "Tests that run on your machine", "Exercises and self-check questions in every chapter"],
    files: { starter: "Chapter code", solution: "Solution" },
  },
};
