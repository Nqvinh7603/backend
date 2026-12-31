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

export const ewallet: CourseEntry = {
  vi: {
    metaTitle: "Khoá học làm ví điện tử với Spring Boot, PostgreSQL và AWS",
    metaDescription: "Khoá học Java backend 14 chương: tự viết một ví điện tử với Spring Boot, PostgreSQL, Kafka, Redis, rồi deploy lên AWS bằng Terraform và CI/CD. Chương 1 miễn phí.",
    title: "Làm ví điện tử với Spring Boot, PostgreSQL và AWS",
    lead: "Bạn viết API nạp tiền và chuyển tiền bằng Spring Boot và PostgreSQL, thêm Kafka và Redis, rồi deploy lên tài khoản AWS của mình.",
    pitch: "Viết API nạp tiền và chuyển tiền, thêm Kafka và Redis, rồi deploy lên AWS. Học xong có một dự án backend để trình bày khi phỏng vấn.",
    tint: LOGOS.spring.color,
    parts: [
      { from: 1, to: 5, title: "Spring Boot và PostgreSQL: sổ cái, chuyển tiền", logos: [LOGOS.spring, LOGOS.postgres] },
      { from: 6, to: 8, title: "Kafka và Redis", logos: [LOGOS.kafka, LOGOS.redis] },
      { from: 9, to: 11, title: "Đối soát, giám sát bằng Grafana, Docker", logos: [LOGOS.grafana, LOGOS.docker] },
      { from: 12, to: 14, title: "Deploy lên AWS và đo tải", logos: [LOGOS.aws, LOGOS.actions] },
    ],
    outcome: [
      { title: "Viết API chuyển tiền với Spring Boot và PostgreSQL", body: "Mỗi lần chuyển được ghi vào sổ cái (ledger). Nhiều người chuyển cùng lúc thì số dư vẫn đúng, lệnh gửi lại không bị trừ tiền lần hai." },
      { title: "Gửi sự kiện qua Kafka", body: "API trả kết quả trước, sự kiện gửi qua Kafka sau, nên người chuyển không phải chờ." },
      { title: "Giám sát hệ thống bằng Grafana", body: "Xem một lệnh chuyển tiền đi qua những bước nào, chậm ở đâu, và nhận cảnh báo khi có sự cố. Có bước khôi phục thử một bản backup." },
      { title: "Deploy lên AWS bằng Terraform", body: "Ví chạy trên AWS với địa chỉ HTTPS. Xoá hết hạ tầng thì một lệnh Terraform dựng lại được." },
      { title: "Cấu hình CI/CD với GitHub Actions", body: "Mỗi lần push, GitHub Actions chạy test rồi deploy lên server. Bản mới bị lỗi thì server tự quay về bản cũ." },
      { title: "Đo tải và trình bày dự án khi phỏng vấn", body: "Tìm một chỗ nghẽn, sửa rồi đo lại để có số liệu của chính mình. Sau đó tập trả lời 30 câu phỏng vấn về dự án." },
    ],
    product: {
      place: "outcome",
      title: "Kết quả chạy thật của bản lời giải",
      lead: "Ảnh và số đo dưới đây lấy từ code lời giải của khoá học.",
      figures: [
        { kind: "image", ...TRACE, alt: "Màn hình Grafana: một lệnh chuyển tiền gồm 8 bước, từ HTTP, đăng nhập, Redis tới Kafka", caption: "Trace của một lệnh chuyển tiền trong Grafana: API trả kết quả sau 12 mili giây, sau đó sự kiện được gửi qua Kafka. Bạn làm phần này ở chương 10." },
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
        {
          kind: "table",
          title: "Phần AWS chạy trên tài khoản thật",
          head: ["Trên AWS", "Mất bao lâu"],
          rows: [
            ["Deploy", "3 phút 29 giây"],
            ["Rollback", "23 giây"],
            ["Khôi phục backup", "9 phút 40 giây"],
          ],
          caption: "Chạy trên tài khoản AWS thật ngày 23/12/2026.",
        },
      ],
    },
    steps: [
      { title: "Tải bản khởi đầu", body: "Đây là một dự án Spring Boot đã chạy được, nhưng các test của chương chưa qua." },
      { title: "Viết code cho tới khi mọi test đều qua", body: "Test gọi API qua HTTP rồi kiểm tra dữ liệu trong PostgreSQL, nên bạn tự quyết định tên class và cách chia tầng." },
      { title: "So sánh với lời giải", body: "Sau đó bạn trả lời các câu phỏng vấn của chương và tìm lỗi trong một đoạn code cho sẵn." },
    ],
    needs: [
      { title: "Kiến thức", body: "Java cơ bản và đã từng chạy một dự án Spring Boot. Nếu chưa, hãy học hết chặng 5 trong Lộ trình trước." },
      { title: "Phần mềm", body: "JDK 25 và Docker. Không cần cài PostgreSQL, Kafka, Redis hay Maven." },
      { title: "Máy tính", body: "Khoá học đã chạy trên macOS với 16 GB RAM. Máy 8 GB và Windows chưa được thử, nên hãy học thử chương 1 trước khi mua." },
      { title: "Tài khoản AWS", body: "Cần cho ba chương cuối, tốn khoảng 1,5 USD mỗi ngày khi máy chủ đang bật. Chương 14 có bước xoá toàn bộ tài nguyên trên AWS." },
    ],
    includes: ["Bản khởi đầu và lời giải của từng chương", "Bộ test chấm ngay trên máy bạn", "Câu phỏng vấn và bài review code mỗi chương"],
    files: { starter: "Bản khởi đầu", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Course: build an e-wallet with Spring Boot, PostgreSQL and AWS",
    metaDescription: "A 14-chapter Java backend course: write an e-wallet with Spring Boot, PostgreSQL, Kafka and Redis, then deploy it to AWS with Terraform and CI/CD. Chapter 1 is free.",
    title: "Build an e-wallet with Spring Boot, PostgreSQL and AWS",
    lead: "You write the top-up and transfer API with Spring Boot and PostgreSQL, add Kafka and Redis, then deploy it to your own AWS account.",
    pitch: "Write the top-up and transfer API, add Kafka and Redis, then deploy it to AWS. You finish with a backend project to present in interviews.",
    tint: LOGOS.spring.color,
    parts: [
      { from: 1, to: 5, title: "Spring Boot and PostgreSQL: ledger, transfers", logos: [LOGOS.spring, LOGOS.postgres] },
      { from: 6, to: 8, title: "Kafka and Redis", logos: [LOGOS.kafka, LOGOS.redis] },
      { from: 9, to: 11, title: "Reconciliation, Grafana monitoring, Docker", logos: [LOGOS.grafana, LOGOS.docker] },
      { from: 12, to: 14, title: "AWS deployment and load testing", logos: [LOGOS.aws, LOGOS.actions] },
    ],
    outcome: [
      { title: "Write a transfer API with Spring Boot and PostgreSQL", body: "Every transfer is recorded in a ledger. Balances stay correct when many people pay at once, and a resent request is not charged twice." },
      { title: "Send events through Kafka", body: "The API answers the transfer first and the event goes through Kafka afterwards, so the sender does not wait for it." },
      { title: "Monitor the system with Grafana", body: "See which steps a transfer goes through and where it is slow, and get an alert when something breaks. You also restore a backup once to check that it works." },
      { title: "Deploy to AWS with Terraform", body: "The wallet runs on AWS with an HTTPS address. If you delete the infrastructure, one Terraform command rebuilds it." },
      { title: "Set up CI/CD with GitHub Actions", body: "Each push runs the tests and deploys to the server. If a release fails, the server rolls back automatically." },
      { title: "Load test and present the project in interviews", body: "Run a load test, find one bottleneck, fix it and measure again. Then practise 30 interview questions about the project." },
    ],
    product: {
      place: "outcome",
      title: "Output from a real run of the solution",
      lead: "The screenshot and the numbers below come from the course's solution code.",
      figures: [
        { kind: "image", ...TRACE, alt: "Grafana: one transfer in 8 steps, from HTTP and sign-in through Redis to Kafka", caption: "The trace of one transfer in Grafana: the API responds after 12 ms, then the event is sent through Kafka. You build this in chapter 10." },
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
        {
          kind: "table",
          title: "The AWS part on a real account",
          head: ["On AWS", "Time taken"],
          rows: [
            ["Deployment", "3 min 29 s"],
            ["Rollback", "23 s"],
            ["Backup restore", "9 min 40 s"],
          ],
          caption: "Run on a real AWS account on 23 Dec 2026.",
        },
      ],
    },
    steps: [
      { title: "Download the starter", body: "It is a Spring Boot project that already runs, but the tests for the chapter do not pass yet." },
      { title: "Write code until every test passes", body: "The tests call the API over HTTP and check the data in a real PostgreSQL in Docker, so class names and layers are up to you." },
      { title: "Compare with the solution", body: "Then answer the interview questions for the chapter and find the bugs in a given piece of code." },
    ],
    needs: [
      { title: "Background", body: "Basic Java, and you have run a Spring Boot project before. If not, finish the Roadmap up to stage 5 first." },
      { title: "Software", body: "JDK 25 and Docker. You do not need to install PostgreSQL, Kafka, Redis or Maven." },
      { title: "Computer", body: "The course was run on macOS with 16 GB of RAM. Machines with 8 GB and Windows have not been tested, so try chapter 1 before you buy." },
      { title: "AWS account", body: "Needed for the last three chapters, about 1.5 USD a day while the servers are on. Chapter 14 includes a step that deletes every AWS resource." },
    ],
    includes: ["Starter and solution code for every chapter", "Tests that grade your code on your machine", "Interview questions and a code review in every chapter"],
    files: { starter: "Starter", solution: "Solution" },
  },
};
