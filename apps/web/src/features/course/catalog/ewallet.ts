import type { CourseEntry, CourseLogo } from "./types";

const LOGOS = {
  spring: { file: "spring-icon", label: "Spring Boot", color: "#5fa62f" },
  postgres: { file: "postgresql", label: "PostgreSQL", color: "#336791" },
  kafka: { file: "kafka-icon", label: "Kafka", color: "#475569" },
  redis: { file: "redis", label: "Redis", color: "#c6302b" },
  grafana: { file: "grafana", label: "Grafana", color: "#f05a28" },
  docker: { file: "docker-icon", label: "Docker", color: "#2396ed" },
  aws: { file: "aws-ec2", label: "AWS", color: "#e58a00" },
  actions: { file: "github-actions", label: "GitHub Actions", color: "#2088ff" },
} satisfies Record<string, CourseLogo>;

const TRACE = { light: "/covers/courses/ewallet-trace-light.webp", dark: "/covers/courses/ewallet-trace-dark.webp", width: 1600, height: 868 };

// Chép từ lần chạy bản lời giải ngày 26/12/2026. Lần gửi lại cùng khoá trả về đúng lệnh cũ.
const API_RUN = `$ curl -X POST localhost:8080/transfers \\
    -H "Idempotency-Key: thu-1" -H "Authorization: Bearer $TOKEN" \\
    -d '{"fromAccountId":2,"toAccountId":3,"amount":200000}'
201 {"id":1,"fromAccountId":2,"toAccountId":3,"amount":200000}

$ # @AGAIN
201 {"id":1,"fromAccountId":2,"toAccountId":3,"amount":200000}

$ curl localhost:8080/accounts/2 -H "Authorization: Bearer $TOKEN"
200 {"id":2,"ownerName":"Vi chinh","balance":300000}

$ curl localhost:8080/accounts/2
401`;

export const ewallet: CourseEntry = {
  vi: {
    metaTitle: "Khoá học xây ví điện tử từ đầu tới deploy",
    metaDescription: "Khoá học Java backend 14 chương: tự viết một ví điện tử với Spring Boot, PostgreSQL, Kafka, Redis, rồi deploy lên AWS bằng Terraform và CI/CD. Chương 1 miễn phí.",
    title: "Tự viết một ví điện tử",
    lead: "Bạn bắt đầu với một bảng tài khoản trống. 14 chương sau, ví chuyển được tiền, nhiều người bấm cùng lúc không lệch đồng nào, và chạy trên AWS của bạn. Mỗi chương tải code về, viết tới khi test xanh.",
    pitch: "Tự viết một ví điện tử bằng Java, từ bảng tài khoản đầu tiên tới lúc chạy trên AWS. Có cái để kể khi phỏng vấn hỏi về dự án.",
    parts: [
      { from: 1, to: 5, title: "Lõi ví: tiền, sổ cái, chuyển khoản", logos: [LOGOS.spring, LOGOS.postgres] },
      { from: 6, to: 8, title: "Sự kiện, Kafka và Redis", logos: [LOGOS.kafka, LOGOS.redis] },
      { from: 9, to: 11, title: "Đối soát, quan sát, đóng gói", logos: [LOGOS.grafana, LOGOS.docker] },
      { from: 12, to: 14, title: "Đưa lên AWS và đo tải", logos: [LOGOS.aws, LOGOS.actions] },
    ],
    outcome: {
      items: [
        { title: "Một cái ví mở được bằng điện thoại", body: "Nó nằm trên AWS, có địa chỉ HTTPS. Lỡ xoá hết thì một lệnh Terraform dựng lại từ đầu." },
        { title: "Đẩy code lên là server có bản mới", body: "GitHub Actions chạy test rồi tự đưa lên. Bản mới bị lỗi thì server tự quay về bản cũ." },
        { title: "Ví có chuyện là bạn biết trước khách", body: "Mở Grafana ra thấy từng lệnh chuyển tiền đi qua đâu, chậm ở đâu. Bạn cũng thử khôi phục backup một lần để biết nó dùng được." },
        { title: "Số liệu tự đo để kể khi phỏng vấn", body: "Bạn tự tìm ra một chỗ nghẽn, sửa nó, đo lại, rồi tập trả lời 30 câu người ta hay hỏi về dự án." },
      ],
      proof: "Phần AWS đã chạy trên tài khoản thật ngày 23/12/2026: phát hành 3 phút 29 giây, lùi bản 23 giây, khôi phục backup 9 phút 40 giây.",
    },
    product: {
      title: "Ví hoàn chỉnh trông như thế nào",
      lead: "Hình và số liệu dưới đây lấy từ lần chạy bản lời giải.",
      figures: [
        { kind: "terminal", title: "Gọi API của ví", text: API_RUN.replace("@AGAIN", "mạng lỗi, app gửi lại đúng lệnh đó"), caption: "Gửi lại cùng một lệnh thì ví trả kết quả cũ. Tài khoản chỉ bị trừ 200.000đ một lần." },
        { kind: "image", ...TRACE, alt: "Màn hình Grafana: một lệnh chuyển tiền gồm 8 bước, từ HTTP, đăng nhập, Redis tới Kafka", caption: "Một lệnh chuyển tiền trong Grafana: trả lời khách sau 12 mili giây, rồi sự kiện đi qua Kafka. Chương 10." },
        {
          kind: "table",
          title: "Nạp tiền, trước và sau khi sửa chỗ nghẽn",
          head: ["32 người cùng nạp", "Trước", "Sau"],
          rows: [
            ["Lệnh mỗi giây", "76", "426"],
            ["95% lệnh xong trong", "736 ms", "170 ms"],
          ],
          caption: "Đo trên máy cá nhân, có thêm 1 ms trễ tới database. Bạn tự đo lại ở chương 14.",
        },
      ],
    },
    steps: [
      { title: "Tải bản khởi đầu", body: "Một dự án Spring Boot đã chạy được, còn test thì đang đỏ." },
      { title: "Viết cho tới khi test xanh", body: "Test gọi vào API rồi xem database, nên bạn đặt tên class hay chia tầng thế nào cũng được." },
      { title: "So với lời giải", body: "Sau đó thử trả lời mấy câu phỏng vấn, và tìm lỗi trong một đoạn code do AI viết." },
    ],
    needs: [
      "Viết được Java cơ bản và đã từng chạy một dự án Spring Boot. Chưa tới đó thì học tới hết chặng 4 trong mục Học trước.",
      "Máy có JDK 25 và Docker. Không cần cài PostgreSQL, Kafka, Redis hay Maven.",
      "Khoá đã chạy trên macOS 16 GB RAM. Máy 8 GB và Windows chưa thử, nên học thử chương 1 trước khi mua.",
      "Ba chương cuối cần tài khoản AWS của bạn, tốn khoảng 1,5 USD mỗi ngày khi máy đang bật. Chương 14 có bước xoá sạch.",
    ],
    includes: ["Bản khởi đầu và lời giải của từng chương", "Bộ test chấm ngay trên máy bạn", "Câu phỏng vấn và bài review code AI mỗi chương"],
    files: { starter: "Bản khởi đầu", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Build an e-wallet, from first table to deploy",
    metaDescription: "A 14-chapter Java backend course: write an e-wallet with Spring Boot, PostgreSQL, Kafka and Redis, then deploy it to AWS with Terraform and CI/CD. Chapter 1 is free.",
    title: "Write an e-wallet yourself",
    lead: "From one accounts table to a double-entry ledger, Kafka and Redis, then onto AWS with Terraform and CI/CD. Each chapter has tests that run on your machine: all green means you passed.",
    pitch: "One Java backend project worth talking about in an interview: a double-entry ledger, Kafka, Redis, then running on AWS.",
    parts: [
      { from: 1, to: 5, title: "The core: money, ledger, transfers", logos: [LOGOS.spring, LOGOS.postgres] },
      { from: 6, to: 8, title: "Events, Kafka and Redis", logos: [LOGOS.kafka, LOGOS.redis] },
      { from: 9, to: 11, title: "Reconciliation, observability, packaging", logos: [LOGOS.grafana, LOGOS.docker] },
      { from: 12, to: 14, title: "Onto AWS, then load test", logos: [LOGOS.aws, LOGOS.actions] },
    ],
    outcome: {
      items: [
        { title: "A wallet running on AWS", body: "An HTTPS address, a server and a database in a private network, rebuilt with one Terraform command." },
        { title: "A push is a release", body: "GitHub Actions builds, tests and ships to the server. A bad release rolls back by itself." },
        { title: "You can see what the system is doing", body: "Logs, metrics, a trace from HTTP through Kafka, an alarm when the wallet goes quiet, a backup you have restored." },
        { title: "Numbers to quote in an interview", body: "A load test you measured, one bottleneck fixed, and 30 questions to defend the project." },
      ],
      proof: "The AWS part ran on a real account on 23 Dec 2026: release in 3 min 29 s, rollback in 23 s, backup restore in 9 min 40 s.",
    },
    product: {
      title: "What the finished wallet looks like",
      lead: "Everything below comes from the solution running, not from a drawing.",
      figures: [
        { kind: "terminal", title: "Calling the wallet's API", text: API_RUN.replace("@AGAIN", "the network failed, the app sends the same request again"), caption: "The same request sent twice gets the first answer back. The account pays 200,000đ once." },
        { kind: "image", ...TRACE, alt: "Grafana: one transfer in 8 steps, from HTTP and sign-in through Redis to Kafka", caption: "One transfer in Grafana: the caller gets an answer after 12 ms, then the event goes through Kafka. Chapter 10." },
        {
          kind: "table",
          title: "Top-ups before and after fixing the bottleneck",
          head: ["32 people topping up", "Before", "After"],
          rows: [
            ["Requests per second", "76", "426"],
            ["95% finish within", "736 ms", "170 ms"],
          ],
          caption: "Measured on a laptop with 1 ms of extra delay to the database. You measure it yourself in chapter 14.",
        },
      ],
    },
    steps: [
      { title: "Download the starter", body: "A Spring Boot project that runs, with its tests still red." },
      { title: "Write until the tests are green", body: "They call HTTP and read a real PostgreSQL in Docker. Class names and layers are up to you." },
      { title: "Compare with the solution", body: "Then answer the chapter's interview questions and find the bugs in code an AI wrote." },
    ],
    needs: [
      "Basic Java, and one Spring Boot project you have run before. Not there yet? Finish stage 4 under Learn first.",
      "JDK 25 and Docker. No need to install PostgreSQL, Kafka, Redis or Maven.",
      "The course was run on macOS with 16 GB of RAM. 8 GB machines and Windows are untested, so try chapter 1 before you buy.",
      "The last three chapters need your own AWS account, about 1.5 USD a day while the machines are on. Chapter 14 ends with a teardown.",
    ],
    includes: ["Starter and solution code for every chapter", "Tests that grade on your machine", "Interview questions and an AI code review in every chapter"],
    files: { starter: "Starter", solution: "Solution" },
  },
};
