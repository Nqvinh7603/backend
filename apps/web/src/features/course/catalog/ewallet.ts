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
    lead: "Khoá học 14 chương: viết một ví điện tử bằng Spring Boot, PostgreSQL, Kafka và Redis, rồi deploy lên tài khoản AWS của bạn.",
    pitch: "Viết một ví điện tử bằng Spring Boot, PostgreSQL, Kafka và Redis, rồi deploy lên AWS. Học xong có một dự án backend để trình bày khi phỏng vấn.",
    parts: [
      { from: 1, to: 5, title: "Spring Boot và PostgreSQL: sổ cái, chuyển tiền", logos: [LOGOS.spring, LOGOS.postgres] },
      { from: 6, to: 8, title: "Kafka và Redis", logos: [LOGOS.kafka, LOGOS.redis] },
      { from: 9, to: 11, title: "Đối soát, giám sát bằng Grafana, Docker", logos: [LOGOS.grafana, LOGOS.docker] },
      { from: 12, to: 14, title: "Deploy lên AWS và đo tải", logos: [LOGOS.aws, LOGOS.actions] },
    ],
    outcome: {
      items: [
        { title: "Viết API chuyển tiền với Spring Boot và PostgreSQL", body: "Mỗi lần chuyển được ghi vào sổ cái (ledger). Số dư vẫn đúng khi nhiều người chuyển cùng lúc, và lệnh gửi lại không bị trừ tiền lần hai." },
        { title: "Gửi sự kiện qua Kafka", body: "API trả kết quả chuyển tiền trước, sau đó sự kiện mới được gửi qua Kafka, nên người chuyển không phải chờ." },
        { title: "Giám sát hệ thống bằng Grafana", body: "Xem một lệnh chuyển tiền đi qua những bước nào, chậm ở đâu, và nhận cảnh báo khi có sự cố. Có cả bước khôi phục thử một bản backup." },
        { title: "Deploy lên AWS bằng Terraform", body: "Ví chạy trên AWS với địa chỉ HTTPS. Xoá hết hạ tầng thì dựng lại được bằng một lệnh Terraform." },
        { title: "Cấu hình CI/CD với GitHub Actions", body: "Mỗi lần push code, GitHub Actions chạy test rồi deploy lên server. Bản mới bị lỗi thì server tự quay về bản cũ." },
        { title: "Đo tải và trình bày dự án khi phỏng vấn", body: "Đo tải, tìm một chỗ nghẽn, sửa rồi đo lại để có số liệu của chính mình. Sau đó tập trả lời 30 câu phỏng vấn về dự án." },
      ],
      proof: "Phần AWS đã chạy trên tài khoản thật ngày 23/12/2026: deploy mất 3 phút 29 giây, rollback 23 giây, khôi phục backup 9 phút 40 giây.",
    },
    product: {
      place: "outcome",
      title: "Kết quả chạy thật của bản lời giải",
      lead: "Khi làm xong khoá học, ví của bạn cũng có các phần này.",
      figures: [
        { kind: "terminal", title: "Gọi API của ví", text: API_RUN.replace("@AGAIN", "mạng lỗi, app gửi lại đúng lệnh đó"), caption: "Khi app gửi lại cùng một lệnh, ví trả về kết quả của lần đầu. Tài khoản chỉ bị trừ 200.000đ một lần." },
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
      ],
    },
    steps: [
      { title: "Tải bản khởi đầu", body: "Đây là một dự án Spring Boot đã chạy được, nhưng các test của chương chưa qua." },
      { title: "Viết code cho tới khi mọi test đều qua", body: "Test gọi API qua HTTP rồi kiểm tra dữ liệu trong PostgreSQL, nên bạn tự quyết định tên class và cách chia tầng." },
      { title: "So sánh với lời giải", body: "Sau đó bạn trả lời các câu phỏng vấn của chương và tìm lỗi trong một đoạn code do AI viết." },
    ],
    needs: [
      "Bạn viết được Java cơ bản và đã từng chạy một dự án Spring Boot. Nếu chưa, hãy học hết chặng 4 trong Lộ trình trước.",
      "Máy đã cài JDK 25 và Docker. Bạn không cần cài PostgreSQL, Kafka, Redis hay Maven.",
      "Khoá học đã được chạy trên macOS với 16 GB RAM. Máy 8 GB và Windows chưa được thử, nên bạn hãy học thử chương 1 trước khi mua.",
      "Ba chương cuối cần tài khoản AWS của bạn, tốn khoảng 1,5 USD mỗi ngày khi máy chủ đang bật. Chương 14 có bước xoá toàn bộ tài nguyên trên AWS.",
    ],
    includes: ["Bản khởi đầu và lời giải của từng chương", "Bộ test chấm ngay trên máy bạn", "Câu phỏng vấn và bài review code AI mỗi chương"],
    files: { starter: "Bản khởi đầu", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Build an e-wallet, from first table to deploy",
    metaDescription: "A 14-chapter Java backend course: write an e-wallet with Spring Boot, PostgreSQL, Kafka and Redis, then deploy it to AWS with Terraform and CI/CD. Chapter 1 is free.",
    title: "Write an e-wallet yourself",
    lead: "A 14-chapter course: write an e-wallet with Spring Boot, PostgreSQL, Kafka and Redis, then deploy it to your own AWS account.",
    pitch: "Write an e-wallet with Spring Boot, PostgreSQL, Kafka and Redis, then deploy it to AWS. You finish with a backend project to present in interviews.",
    parts: [
      { from: 1, to: 5, title: "Spring Boot and PostgreSQL: ledger, transfers", logos: [LOGOS.spring, LOGOS.postgres] },
      { from: 6, to: 8, title: "Kafka and Redis", logos: [LOGOS.kafka, LOGOS.redis] },
      { from: 9, to: 11, title: "Reconciliation, Grafana monitoring, Docker", logos: [LOGOS.grafana, LOGOS.docker] },
      { from: 12, to: 14, title: "AWS deployment and load testing", logos: [LOGOS.aws, LOGOS.actions] },
    ],
    outcome: {
      items: [
        { title: "Write a transfer API with Spring Boot and PostgreSQL", body: "Every transfer is recorded in a ledger. Balances stay correct when many people pay at once, and a resent request is not charged twice." },
        { title: "Send events through Kafka", body: "The API answers the transfer first and the event goes through Kafka afterwards, so the sender does not wait for it." },
        { title: "Monitor the system with Grafana", body: "See which steps a transfer goes through and where it is slow, and get an alert when something breaks. You also restore a backup once to check that it works." },
        { title: "Deploy to AWS with Terraform", body: "The wallet runs on AWS with an HTTPS address. If you delete the infrastructure, one Terraform command rebuilds it." },
        { title: "Set up CI/CD with GitHub Actions", body: "Each push runs the tests and deploys to the server. If a release fails, the server rolls back automatically." },
        { title: "Load test and present the project in interviews", body: "Run a load test, find one bottleneck, fix it and measure again. Then practise 30 interview questions about the project." },
      ],
      proof: "The AWS part ran on a real account on 23 Dec 2026: deployment in 3 min 29 s, rollback in 23 s, backup restore in 9 min 40 s.",
    },
    product: {
      place: "outcome",
      title: "Output from a real run of the solution",
      lead: "Your wallet has these parts too once you finish the course.",
      figures: [
        { kind: "terminal", title: "Calling the wallet's API", text: API_RUN.replace("@AGAIN", "the network failed, the app sends the same request again"), caption: "When the app sends the same request again, the wallet returns the first result. The account is charged 200,000đ only once." },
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
      ],
    },
    steps: [
      { title: "Download the starter", body: "It is a Spring Boot project that already runs, but the tests for the chapter do not pass yet." },
      { title: "Write code until every test passes", body: "The tests call the API over HTTP and check the data in a real PostgreSQL in Docker, so class names and layers are up to you." },
      { title: "Compare with the solution", body: "Then answer the interview questions for the chapter and find the bugs in a piece of code written by an AI." },
    ],
    needs: [
      "You can write basic Java and have run a Spring Boot project before. If not, finish the Roadmap up to stage 4 first.",
      "JDK 25 and Docker installed. You do not need to install PostgreSQL, Kafka, Redis or Maven.",
      "The course was run on macOS with 16 GB of RAM. Machines with 8 GB and Windows have not been tested, so try chapter 1 before you buy.",
      "The last three chapters need your own AWS account, which costs about 1.5 USD a day while the servers are on. Chapter 14 includes a step that deletes every AWS resource.",
    ],
    includes: ["Starter and solution code for every chapter", "Tests that grade your code on your machine", "Interview questions and an AI code review in every chapter"],
    files: { starter: "Starter", solution: "Solution" },
  },
};
