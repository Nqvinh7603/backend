import type { CourseEntry, CourseLogo } from "./types";

const LOGOS = {
  redis: { file: "redis", label: "Redis", color: "#c6302b" },
  kafka: { file: "kafka-icon", label: "Kafka", color: "#475569" },
  spring: { file: "spring-icon", label: "Spring Boot", color: "#5fa62f" },
  postgres: { file: "postgresql", label: "PostgreSQL", color: "#336791" },
  docker: { file: "docker-icon", label: "Docker", color: "#2396ed" },
} satisfies Record<string, CourseLogo>;

// Số trong bảng là kết quả chạy thật của từng chương, ngày 01/01/2027 (Spring Boot 4.2.1, Kafka 4.4.0, Redis 8.12).
export const kafkaRedis: CourseEntry = {
  vi: {
    metaTitle: "Khoá học Kafka và Redis thực chiến",
    metaDescription: "Làm phần mở bán vé sự kiện bằng Spring Boot, Redis và Kafka: cache, giữ chỗ 10 phút, outbox, dead letter topic, consumer lag. Tự gây sự cố rồi sửa, chương 1 miễn phí.",
    title: "Kafka và Redis thực chiến",
    lead: "Bạn làm phần mở bán của một trang bán vé sự kiện. Cuối khoá, 5.000 người tranh 1.000 vé trong khi bạn tắt ngang một bản app và cho Kafka ngừng. Bán xong, sổ sách vẫn phải khớp.",
    pitch: "Mở bán 1.000 vé cho 5.000 người: cache, giữ chỗ 10 phút, gửi vé qua Kafka. Tự gây sự cố rồi sửa.",
    tint: LOGOS.redis.color,
    parts: [
      { from: 1, to: 2, title: "Redis làm cache", logos: [LOGOS.redis] },
      { from: 3, to: 5, title: "Giữ chỗ, đặt đơn, giới hạn lượt gọi", logos: [LOGOS.redis, LOGOS.postgres] },
      { from: 6, to: 8, title: "Kafka: gửi và nhận tin", logos: [LOGOS.kafka] },
      { from: 9, to: 11, title: "Không mất tin, không kẹt hàng, không chậm", logos: [LOGOS.kafka, LOGOS.postgres] },
      { from: 12, to: 12, title: "Mở bán 1.000 vé", logos: [LOGOS.spring, LOGOS.docker] },
    ],
    outcome: [
      { title: "Dùng cache mà không hiện dữ liệu cũ", body: "Chọn lúc nào cất, lúc nào xoá, và giữ trang mở được khi Redis treo." },
      { title: "Không bán quá số vé", body: "Kiểm và trừ vé trong một script Lua, rồi để PostgreSQL chặn lần cuối khi Redis đếm sai." },
      { title: "Hiểu Kafka giữ tin ra sao", body: "Xem tin nằm ở partition nào, nhóm đọc nhớ tới đâu, và vì sao tin gửi sau có khi được xử lý trước." },
      { title: "Lưu đơn và gửi tin không lệch nhau", body: "Ghi tin vào bảng outbox cùng transaction với đơn, rồi bỏ qua những tin được giao lại." },
      { title: "Biết khi nào chưa cần Kafka hay Redis", body: "Đo thử cách chỉ dùng PostgreSQL. Với 1.000 vé của bài cuối, bản rút gọn đó vẫn chạy được." },
    ],
    product: {
      place: "outcome",
      title: "Trước và sau khi sửa",
      lead: "Chương nào bạn cũng thấy hệ thống hỏng trước, rồi mới sửa. Đây là kết quả chạy thật:",
      figures: [
        {
          kind: "table",
          title: "Kết quả chạy",
          head: ["Việc thử", "Trước khi sửa", "Sau khi sửa"],
          rows: [
            ["Chương 1. Số lượt mở trang sự kiện mỗi giây", "293", "18.634"],
            ["Chương 3. 5.000 lượt bấm tranh 400 vé", "Giữ được 415", "Giữ được 400"],
            ["Chương 8. Tắt ngang app khi đã gửi 8 vé", "8 vé gửi hai lần", "Mỗi vé gửi một lần"],
            ["Chương 9. Đặt 4 đơn, Kafka ngừng rồi app tắt ngang", "1 khách có vé", "4 khách có vé"],
            ["Chương 11. Thời gian gửi hết 120 vé", "44 giây", "9 giây"],
          ],
          caption: "Chạy trên MacBook chip M4 với Spring Boot 4.2.1, Kafka 4.4.0, Redis 8.12 và PostgreSQL 19. Sự kiện và khách hàng do SteelReed soạn cho khoá học.",
        },
      ],
    },
    steps: [
      { title: "Gây sự cố", body: "Cho 5.000 lượt bấm cùng lúc, tắt ngang app, cho Kafka ngừng. Bạn thấy lỗi trên máy mình trước khi đọc cách sửa." },
      { title: "Sửa và hiểu vì sao", body: "Bài giải thích chuyện gì xảy ra bên trong, rồi mới tới code. Mỗi dòng cấu hình đều có lý do." },
      { title: "Chạy test rồi so với lời giải", body: "Test của chương đỏ lúc bắt đầu. Làm tới khi xanh hết rồi so với lời giải." },
    ],
    needs: [
      { title: "Kiến thức", body: "Java, SQL cơ bản và từng viết một REST API bằng Spring Boot. Chưa cần biết Kafka hay Redis." },
      { title: "Phần mềm", body: "JDK 25, Git và Docker. PostgreSQL, Redis, Kafka và công cụ k6 đều chạy trong Docker." },
      { title: "Máy tính", body: "Bài tập đã chạy trên macOS. Trên Windows bạn dùng WSL, nhưng chúng mình chưa chạy thử. Chương 1 miễn phí để bạn thử máy trước." },
    ],
    includes: ["Code khởi đầu và lời giải của từng chương", "Test và bài bắn tải chạy ngay trên máy bạn", "Câu hỏi phỏng vấn về Kafka và Redis ở mỗi chương"],
    files: { starter: "Code khởi đầu", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Course: Kafka and Redis in practice",
    metaDescription: "Build a ticket sale with Spring Boot, Redis and Kafka: caching, 10-minute holds, outbox, dead letter topic, consumer lag. Break it, then fix it. Chapter 1 is free.",
    title: "Kafka and Redis in practice",
    lead: "You build the opening sale of an event ticket site. At the end, 5,000 people compete for 1,000 tickets while you kill one app instance and pause Kafka. The books must still balance.",
    pitch: "Sell 1,000 tickets to 5,000 people: caching, 10-minute holds, tickets sent through Kafka. Break it, then fix it.",
    tint: LOGOS.redis.color,
    parts: [
      { from: 1, to: 2, title: "Redis as a cache", logos: [LOGOS.redis] },
      { from: 3, to: 5, title: "Holds, orders, rate limits", logos: [LOGOS.redis, LOGOS.postgres] },
      { from: 6, to: 8, title: "Kafka: sending and receiving", logos: [LOGOS.kafka] },
      { from: 9, to: 11, title: "No lost, stuck or slow messages", logos: [LOGOS.kafka, LOGOS.postgres] },
      { from: 12, to: 12, title: "Sell 1,000 tickets", logos: [LOGOS.spring, LOGOS.docker] },
    ],
    outcome: [
      { title: "Cache without showing old data", body: "Choose when to store and when to delete, and keep the page open when Redis hangs." },
      { title: "Never oversell", body: "Check and take tickets in one Lua script, then let PostgreSQL stop the sale if Redis counts wrong." },
      { title: "Know how Kafka keeps messages", body: "See which partition holds a message, what a consumer group remembers, and why a later message can be handled first." },
      { title: "Keep orders and messages in step", body: "Write the message to an outbox table in the order's transaction, then skip the ones delivered twice." },
      { title: "Know when you don't need Kafka or Redis", body: "Measure the PostgreSQL-only way. For the 1,000 tickets of the last chapter, that smaller version still works." },
    ],
    product: {
      place: "outcome",
      title: "Before and after the fix",
      lead: "In every chapter you see the system fail before you fix it. These are real results:",
      figures: [
        {
          kind: "table",
          title: "Results",
          head: ["Test", "Before the fix", "After the fix"],
          rows: [
            ["Chapter 1. Event page views per second", "293", "18,634"],
            ["Chapter 3. 5,000 clicks for 400 tickets", "415 held", "400 held"],
            ["Chapter 8. Kill the app after 8 tickets are sent", "8 sent twice", "Each sent once"],
            ["Chapter 9. 4 orders, Kafka down, then the app is killed", "1 ticket sent", "4 tickets sent"],
            ["Chapter 11. Time to send 120 tickets", "44 seconds", "9 seconds"],
          ],
          caption: "Run on a MacBook with an M4 chip, Spring Boot 4.2.1, Kafka 4.4.0, Redis 8.12 and PostgreSQL 19. SteelReed wrote the events and customers for this course.",
        },
      ],
    },
    steps: [
      { title: "Break it", body: "Send 5,000 clicks at once, kill the app, pause Kafka. You see the failure on your own machine before reading the fix." },
      { title: "Fix it and know why", body: "The lesson explains what happens inside before the code. Every line of configuration has a reason." },
      { title: "Run the tests, then compare", body: "The chapter's tests start red. Work until they are green, then compare with the solution." },
    ],
    needs: [
      { title: "Background", body: "Java, basic SQL, and having written one REST API with Spring Boot. No Kafka or Redis needed." },
      { title: "Software", body: "JDK 25, Git and Docker. PostgreSQL, Redis, Kafka and the k6 load tool all run in Docker." },
      { title: "Computer", body: "The exercises were run on macOS. On Windows you use WSL, which we have not tested. Chapter 1 is free, so you can try your machine first." },
    ],
    includes: ["Starter code and a solution for every chapter", "Tests and load scripts that run on your machine", "Kafka and Redis interview questions in every chapter"],
    files: { starter: "Starter code", solution: "Solution" },
  },
};
