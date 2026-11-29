// Pet project MiniWallet: các chặng và bài "Tự tay làm" (khối ::::lab trong bài viết) của từng chặng, theo thứ tự làm.
// Chặng chưa có lab nào thì trang Dự án ghi "Sắp có".
type Text = { vi: string; en: string };
export type ProjectPhase = { id: string; title: Text; goal: Text; stack: string; labs: string[] };

export const PROJECT_INTRO_SLUG = "du-an-miniwallet-vi-dien-tu";

export const projectPhases: ProjectPhase[] = [
  {
    id: "phase-0",
    title: { vi: "Java thuần, chưa có framework", en: "Plain Java, no framework" },
    goal: { vi: "Mô hình tiền, tài khoản và chuyển tiền trong bộ nhớ", en: "Money, accounts and an in-memory transfer" },
    stack: "Java 21 · JUnit 5",
    labs: ["bat-bien-equals-hashcode-va-final", "ke-thua-dong-goi-va-da-hinh", "exception-trong-java", "generics-trong-java", "java-collections-ben-trong-jdk", "unit-test-junit-5-va-mockito", "race-condition-volatile-deadlock", "executorservice-va-virtual-thread"],
  },
  {
    id: "phase-1",
    title: { vi: "Một service Spring Boot", en: "One Spring Boot service" },
    goal: { vi: "API mở tài khoản, chuyển tiền, lịch sử; transaction và lock đúng", en: "Open account, transfer and history APIs with correct transactions and locking" },
    stack: "Spring MVC · JPA · PostgreSQL · Flyway",
    labs: ["thiet-ke-rest-api-spring-boot", "ioc-va-dependency-injection", "transaction-isolation-locking", "orm-va-jpa-phan-2", "optimistic-va-pessimistic-locking", "connection-pool-hikaricp", "jpa-persistence-context-va-n-plus-1", "database-phan-3", "sql-chay-the-nao-va-execution-plan"],
  },
  {
    id: "phase-2",
    title: { vi: "Làm cho chắc", en: "Make it reliable" },
    goal: { vi: "Gửi lại không trừ tiền hai lần, cache không trả số dư cũ", en: "Retries never move money twice; the cache never serves a stale balance" },
    stack: "Idempotency-Key · Outbox · Redis · Rate limit",
    labs: ["idempotency-trong-he-thong-phan-tan", "distributed-transaction-saga-2pc-outbox", "cache-aside-va-invalidation", "su-co-cache-avalanche-breakdown-penetration", "rate-limiting-thuat-toan-va-redis"],
  },
  {
    id: "phase-3",
    title: { vi: "Tách service", en: "Split into services" },
    goal: { vi: "Nạp tiền qua cổng thanh toán giả, IPN về muộn hoặc trùng, saga", en: "Top-up through a fake gateway, late or duplicate IPN, saga" },
    stack: "payment-service · notification-service · Kafka",
    labs: ["microservices-ranh-gioi-service", "message-broker-va-cach-chon", "kafka-vi-sao-nhanh-va-ben"],
  },
  {
    id: "phase-4",
    title: { vi: "Gateway và realtime", en: "Gateway and realtime" },
    goal: { vi: "JWT, rate limit ở cửa ngõ; đẩy số dư xuống trình duyệt", en: "JWT and rate limiting at the edge; push balance updates to the browser" },
    stack: "Spring Cloud Gateway · WebFlux · SSE",
    labs: ["xac-thuc-session-cookie-va-jwt", "thiet-ke-url-shortener"],
  },
  {
    id: "phase-5",
    title: { vi: "Vận hành", en: "Operate" },
    goal: { vi: "Chạy cả hệ thống, theo dõi được và chịu tải được", en: "Run the whole system, observe it and load-test it" },
    stack: "Docker Compose · CI · Tracing · k6",
    labs: ["phong-van-system-design-quy-trinh-va-yeu-cau", "uoc-luong-back-of-the-envelope", "nguyen-tac-scalability-performance-availability", "phan-tich-trade-off-nhu-senior", "sharding-chon-shard-key-va-resharding"],
  },
  {
    id: "phase-6",
    title: { vi: "Mở rộng: mua trước trả sau", en: "Extension: buy now, pay later" },
    goal: { vi: "Hạn mức, lịch trả góp, job thu kỳ đến hạn không trừ tiền hai lần", en: "Credit limit, installment schedule, a due-installment job that never debits twice" },
    stack: "bnpl-service · Quartz · Saga",
    labs: ["wrapper-bigdecimal-va-string", "datetime-timezone-cho-backend", "lap-lich-job-phan-tan-quartz-cluster"],
  },
];
