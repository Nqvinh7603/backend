import type { Locale } from "../lib/i18n";

type Level = "junior" | "mid" | "senior";
type Text = Record<Locale, string>;

// Một chủ đề trên roadmap. `posts` là slug bài đã viết; chủ đề chưa có bài là việc cần viết tiếp.
export type RoadmapNode = { id: string; title: Text; posts: string[] };
export type RoadmapStage = { id: string; title: Text; goal: Text; level: Level; nodes: RoadmapNode[] };

const node = (id: string, vi: string, en: string, posts: string[] = []): RoadmapNode => ({ id, title: { vi, en }, posts });

// Đi từ trên xuống: mỗi chặng dựa trên các chặng trước.
export const stages: RoadmapStage[] = [
  {
    id: "java-basics",
    title: { vi: "1. Java cơ bản", en: "1. Java basics" },
    goal: { vi: "Viết được chương trình Java đúng và đọc được code người khác", en: "Write correct Java and read other people's code" },
    level: "junior",
    nodes: [
      node("jvm", "JDK, JRE, JVM", "JDK, JRE, JVM", ["java-co-ban", "hello-world-va-ba-loai-loi-java"]),
      node("types-control", "Kiểu dữ liệu, toán tử, điều kiện", "Types, operators, conditions", ["bien-va-kieu-du-lieu-java", "toan-tu-va-re-nhanh-java"]),
      node("loops-methods-io", "Vòng lặp, hàm, mảng, chuỗi", "Loops, methods, arrays, strings", ["java-co-ban-phan-2", "mang-va-chuoi-java"]),
      node("java-io", "Nhập xuất, file, serialization", "I/O, files, serialization", ["doc-ghi-file-java", "byte-stream-va-serialization"]),
      node("oop-pillars", "OOP: 4 tính chất", "OOP: the four pillars", ["lap-trinh-huong-doi-tuong", "bat-bien-equals-hashcode-va-final", "ke-thua-dong-goi-va-da-hinh", "abstract-class-va-interface"]),
      node("class-design", "Thiết kế class, UML", "Class design, UML", ["lap-trinh-huong-doi-tuong-phan-2", "tao-object-static-factory-builder-singleton", "wrapper-bigdecimal-va-string"]),
      node("enum-nested", "Enum, nested class", "Enums, nested classes", ["enum-va-nested-class", "enum-trong-database-va-api", "nested-class-va-lambda"]),
      node("exceptions", "Exception", "Exceptions", ["exception-trong-java"]),
      node("git", "Git", "Git", ["git", "git-remote-tag-va-backup", "git-branching-merge-rebase"]),
    ],
  },
  {
    id: "dsa",
    title: { vi: "2. Cấu trúc dữ liệu & thuật toán", en: "2. Data structures & algorithms" },
    goal: { vi: "Chọn đúng cấu trúc, ước lượng được độ phức tạp", en: "Pick the right structure and estimate complexity" },
    level: "junior",
    nodes: [
      node("big-o", "Big-O", "Big-O", ["thuat-toan-co-ban"]),
      node("linear-structures", "Array, List, Stack, Queue, Map", "Arrays, lists, stacks, queues, maps", ["cau-truc-du-lieu", "java-collections-list-set-map", "treemap-comparator-va-iterator", "java-collections-ben-trong-jdk"]),
      node("sorting-searching", "Sắp xếp, tìm kiếm, đệ quy", "Sorting, searching, recursion", ["thuat-toan-co-ban", "de-quy-va-tim-kiem-nhi-phan", "thuat-toan-co-ban-phan-2", "bai-tap-de-quy-va-sap-xep"]),
      node("trees-heaps", "Cây, heap", "Trees, heaps", ["cay-va-heap-cho-phong-van"]),
      node("graphs-dp", "Đồ thị, quy hoạch động", "Graphs, dynamic programming", ["do-thi-va-quy-hoach-dong"]),
    ],
  },
  {
    id: "advanced-java",
    title: { vi: "3. Java nâng cao", en: "3. Advanced Java" },
    goal: { vi: "Viết Java hiện đại, hiểu chuyện gì xảy ra trong JVM", en: "Write modern Java and understand what the JVM does" },
    level: "mid",
    nodes: [
      node("generics", "Generics", "Generics", ["generics-trong-java", "generics-wildcard-va-pecs", "generics-type-erasure"]),
      node("lambda-stream", "Lambda, Stream API", "Lambdas, Stream API", ["lambda-va-stream-api"]),
      node("modern-java", "Java 17–21: record, sealed, pattern matching", "Java 17–21: records, sealed types, pattern matching", ["java-17-21-record-sealed-pattern-matching"]),
      node("threads", "Thread, ExecutorService", "Threads, ExecutorService", ["thread-va-concurrency-co-ban", "executorservice-va-virtual-thread"]),
      node("jmm-locks", "Race condition, volatile, deadlock", "Race conditions, volatile, deadlock", ["race-condition-volatile-deadlock"]),
      node("async", "CompletableFuture, virtual thread", "CompletableFuture, virtual threads", ["completablefuture-va-lap-trinh-bat-dong-bo"]),
      node("design-patterns", "Design pattern qua refactor", "Design patterns through refactoring", ["solid-voi-vi-du-java", "design-pattern-qua-refactor", "template-method-va-composition", "observer-pattern-va-spring-event", "adapter-va-factory-pattern"]),
      node("clean-code", "Clean code, refactoring", "Clean code, refactoring", ["clean-code-dat-ten-ham-va-luong-dieu-khien", "clean-code-loi-boundary-va-refactor"]),
      node("regex", "Regex: cú pháp, engine, ReDoS", "Regex: syntax, engines, ReDoS", ["regex-cu-phap-va-bai-tap", "regex-bai-tap-log-lookbehind-dong-trung", "regex-engine-backtracking-va-redos", "redos-trong-java-su-co-va-phong-thu"]),
      node("datetime", "Ngày giờ, timezone", "Dates, times, time zones", ["datetime-timezone-cho-backend", "luu-ngay-gio-trong-database-va-json"]),
      node("jvm-gc", "Bộ nhớ JVM, GC", "JVM memory, GC", ["jvm-vung-nho-va-classloader", "garbage-collector-g1-zgc-va-oom", "bo-nho-ao-page-cache-va-jvm"]),
      node("reflection-annotation", "Reflection, annotation", "Reflection, annotations", ["reflection-annotation-va-annotation-processor"]),
    ],
  },
  {
    id: "database",
    title: { vi: "4. Database", en: "4. Databases" },
    goal: { vi: "Thiết kế schema và viết truy vấn chạy nhanh, đúng khi đồng thời", en: "Design schemas and write queries that are fast and correct under concurrency" },
    level: "mid",
    nodes: [
      node("sql", "SQL, JOIN, GROUP BY", "SQL, joins, GROUP BY", ["database", "database-erd-join-group-by", "cte-de-quy-window-function-va-bang-tam", "stored-procedure-function-va-trigger", "bai-tap-sql-join-group-by", "bai-tap-sql-e-learning"]),
      node("schema-design", "Chuẩn hoá, thiết kế schema", "Normalization, schema design", ["database-phan-2", "database-bai-tap-thu-vien", "quy-trinh-data-modeling-va-table-template", "json-ddl-online-kieu-du-lieu-va-view", "thiet-ke-database-dat-ve-may-bay", "dat-ve-may-bay-booking-ledger-lich-su", "data-modeling-case-study-da-ngon-ngu-sap-xep-lich"]),
      node("index-performance", "Index, EXPLAIN, phân trang", "Indexes, EXPLAIN, pagination", ["database-phan-3", "index-ben-trong-b-tree-clustered-heap", "cac-loai-index-gin-gist-lsm-bitmap", "sql-chay-the-nao-va-execution-plan", "explain-analyze-postgres-thuc-hanh"]),
      node("transaction-locking", "Transaction, isolation, locking", "Transactions, isolation, locking", ["transaction-isolation-locking", "transaction-ben-trong-mvcc-undo-log", "transaction-gay-hai-va-cach-tim", "connection-pool-hikaricp", "innodb-lock-va-data-locks", "optimistic-va-pessimistic-locking", "dat-ve-may-bay-giu-ghe-dong-thoi"]),
      node("orm", "ORM, JPA, Hibernate", "ORM, JPA, Hibernate", ["orm-va-jpa", "jpa-quan-he-va-persistence-context", "jpa-anh-xa-e-learning-va-json", "jpa-persistence-context-va-n-plus-1", "orm-va-jpa-phan-2"]),
      node("redis-nosql", "Redis, NoSQL", "Redis, NoSQL", ["redis-ben-trong-vi-sao-nhanh", "redis-persistence-replication-cluster", "redis-cau-truc-du-lieu-thuc-te"]),
    ],
  },
  {
    id: "spring",
    title: { vi: "5. Backend với Spring", en: "5. Backend with Spring" },
    goal: { vi: "Làm ra API chạy được trên production", en: "Ship APIs that hold up in production" },
    level: "mid",
    nodes: [
      node("spring-boot-core", "Spring Boot: auto-config, cấu hình, vòng đời", "Spring Boot: auto-config, configuration, lifecycle", ["spring-boot-auto-configuration-va-vong-doi"]),
      node("spring-mvc", "Spring MVC, form, upload, phân trang", "Spring MVC, forms, uploads, pagination", ["spring-mvc-dispatcherservlet-va-view", "form-binding-va-validation-spring-mvc", "upload-file-spring-mvc", "phan-trang-va-loc-dong-jpa-specification"]),
      node("http-rest", "HTTP, REST, thiết kế API", "HTTP, REST, API design", ["web-va-rest-api", "thiet-ke-rest-api-spring-boot", "thiet-ke-rest-api-nang-cao", "rest-api-async-job-va-idempotency-key", "dto-response-va-validation-rest-spring"]),
      node("ioc-di", "IoC, DI, Spring container", "IoC, DI, the Spring container", ["ioc-va-dependency-injection", "spring-aop-proxy-advice-va-bean-post-processor"]),
      node("error-handling", "Spring Boot, xử lý lỗi toàn cục", "Spring Boot, global error handling", ["xu-ly-loi-spring-boot", "loi-thuong-gap-spring-boot-va-cach-debug"]),
      node("transactional", "@Transactional", "@Transactional", ["orm-va-jpa-phan-2"]),
      node("scheduling", "Cron job, @Scheduled", "Cron jobs, @Scheduled", ["cron-job", "lap-lich-job-phan-tan-quartz-cluster", "xoa-du-lieu-cu-an-toan"]),
      node("security", "Mật mã, xác thực, phân quyền", "Cryptography, authentication, authorization", ["ma-hoa-hash-va-chu-ky-so", "luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan", "xac-thuc-session-cookie-va-jwt", "phan-quyen-rbac-sso-va-oauth2", "spring-security-form-login", "spring-session-va-remember-me", "spring-security-rest-jwt-resource-server", "refresh-token-xoay-vong-va-phan-quyen-spring"]),
      node("testing", "Test: unit, slice, integration", "Testing: unit, slice, integration", ["unit-test-junit-5-va-mockito", "test-spring-boot-slice-va-testcontainers"]),
      node("practice", "Dự án thực hành", "Practice project", ["du-an-miniwallet-vi-dien-tu", "pet-project-thuc-hanh", "pet-project-api-va-trien-khai", "pet-project-thuc-hanh-phan-2", "gio-hang-va-dat-hang-spring"]),
    ],
  },
  {
    id: "production",
    title: { vi: "6. Đưa lên production", en: "6. Going to production" },
    goal: { vi: "Build, deploy và theo dõi được hệ thống", en: "Build, deploy and observe the system" },
    level: "mid",
    nodes: [
      node("build-tools", "Maven, Gradle", "Maven, Gradle", ["maven-va-cau-truc-du-an-spring-boot"]),
      node("os-io", "Hệ điều hành, I/O, Linux", "Operating systems, I/O, Linux", ["he-dieu-hanh-kernel-process-thread", "io-model-epoll-va-file-descriptor", "linux-file-system-va-shell", "mang-may-tinh-cho-backend-tcp-dns-tls"]),
      node("docker", "Docker", "Docker", ["docker-cho-spring-boot"]),
      node("ci-cd", "CI/CD", "CI/CD", ["ci-cd-pipeline-cho-backend"]),
      node("deployment", "Chiến lược deploy, Kubernetes", "Deployment strategies, Kubernetes", ["chien-luoc-deploy-rolling-blue-green-canary", "kubernetes-cho-backend-dev"]),
      node("aws", "AWS cơ bản: IAM, VPC, EC2, S3, RDS", "AWS basics: IAM, VPC, EC2, S3, RDS", ["aws-iam-user-role-policy", "aws-vpc-subnet-security-group", "aws-ec2-load-balancer-auto-scaling", "aws-s3-va-cloudfront", "aws-rds-aurora-va-dynamodb", "aws-trien-khai-spring-boot-ecs-lambda-sqs"]),
      node("performance-testing", "Performance test", "Performance testing", ["performance-test-load-stress-soak"]),
      node("reverse-proxy", "Reverse proxy, Nginx", "Reverse proxy, Nginx", ["reverse-proxy-nginx-routing"]),
      node("twelve-factor", "Ứng dụng 12-factor", "Twelve-factor apps", ["twelve-factor-app"]),
      node("observability", "Log, metric, tracing", "Logging, metrics, tracing", ["logging-tap-trung-elk-va-structured-log", "spring-boot-actuator-va-giam-sat-production", "distributed-tracing-opentelemetry"]),
      node("owasp", "OWASP Top 10", "OWASP Top 10", ["tan-cong-web-va-owasp-top-10"]),
    ],
  },
  {
    id: "system-design",
    title: { vi: "7. System design", en: "7. System design" },
    goal: { vi: "Thiết kế hệ thống chịu tải, chịu lỗi, và giải thích được trade-off", en: "Design for load and failure, and explain the trade-offs" },
    level: "senior",
    nodes: [
      node("sd-interview", "Quy trình phỏng vấn system design, ước lượng", "System design interview process, estimation", ["phong-van-system-design-quy-trinh-va-yeu-cau", "uoc-luong-back-of-the-envelope"]),
      node("sd-principles", "Nguyên tắc: CAP, scalability, availability", "Principles: CAP, scalability, availability", ["nguyen-tac-scalability-performance-availability", "kien-truc-phan-mem-thuc-dung-architectural-driver"]),
      node("database-selection", "Chọn database: SQL, NoSQL, NewSQL", "Choosing a database: SQL, NoSQL, NewSQL", ["chon-database-sql-nosql-newsql"]),
      node("cache", "Cache: cache-aside, sự cố, distributed lock", "Caching: cache-aside, failures, distributed locks", ["cache-aside-va-invalidation", "su-co-cache-avalanche-breakdown-penetration", "redis-distributed-lock-review", "cache-nhieu-tang-va-bo-dem-quy-mo-lon"]),
      node("queues", "Message broker, Kafka", "Message brokers, Kafka", ["message-broker-va-cach-chon", "kafka-vi-sao-nhanh-va-ben", "cau-hinh-kafka-theo-muc-tieu", "kafka-producer-ben-trong", "kafka-serialization-va-schema-registry", "kafka-consumer-group-rebalance-va-liveness", "kafka-request-reply-case-study", "kafka-so-partition-lag-va-tac-vu-dai", "kafka-dual-write-exactly-once-va-thu-tu", "phat-hien-gian-lan-voi-kafka-redis", "on-thi-ccdak", "luyen-tap-ccdak-phan-2"]),
      node("consistency", "CAP, consistency, idempotency", "CAP, consistency, idempotency", ["idempotency-trong-he-thong-phan-tan", "idempotency-kafka-va-ipn-thanh-toan", "distributed-transaction-saga-2pc-outbox"]),
      node("scaling-data", "JOIN, partition, replication, sharding", "Joins, partitioning, replication, sharding", ["join-algorithm-va-partition", "replication-primary-replica-va-tach-doc-ghi", "sharding-chon-shard-key-va-resharding"]),
      node("payments", "Thanh toán, cổng thanh toán, ledger", "Payments, gateways, ledgers", ["tich-hop-cong-thanh-toan-vnpay", "thanh-toan-ipn-muon-va-doi-soat"]),
      node("search", "Tìm kiếm full-text, Elasticsearch", "Full-text search, Elasticsearch", ["elasticsearch-indexing-co-ban"]),
      node("integrations", "Tích hợp bên thứ ba, resilience", "Third-party integration, resilience", ["tich-hop-api-ben-thu-ba", "timeout-retry-va-circuit-breaker"]),
      node("rate-limiting", "Rate limiting", "Rate limiting", ["rate-limiting-thuat-toan-va-redis"]),
      node("microservices", "Microservices, resilience pattern", "Microservices, resilience patterns", ["microservices-ranh-gioi-service", "spring-cloud-config-discovery-gateway", "distributed-transaction-saga-2pc-outbox"]),
      node("api-protocols", "Giao tiếp: REST, gRPC, WebSocket, MQTT", "Communication: REST, gRPC, WebSocket, MQTT", ["giao-tiep-dong-bo-rest-grpc-http2", "giao-tiep-realtime-va-message-broker"]),
      node("sd-case-studies", "Case study system design", "System design case studies", ["thiet-ke-url-shortener", "thiet-ke-news-feed-threads", "thiet-ke-he-thong-chat-discord", "thiet-ke-he-thong-thong-bao", "thiet-ke-he-thong-liveness-heartbeat", "he-thong-liveness-timing-wheel-va-disruptor"]),
    ],
  },
  {
    id: "senior-skills",
    title: { vi: "8. Kỹ năng senior", en: "8. Senior skills" },
    goal: { vi: "Không chỉ code: dẫn dắt kỹ thuật và chịu trách nhiệm kết quả", en: "Beyond code: lead technically and own the outcome" },
    level: "senior",
    nodes: [
      node("codebase-architecture", "Kiến trúc codebase, DDD", "Codebase architecture, DDD", ["kien-truc-layered-hexagonal-clean", "ddd-va-cau-truc-package", "kham-pha-domain-event-storming-domain-storytelling"]),
      node("design-docs", "Viết design doc, RFC", "Writing design docs, RFCs", ["tai-lieu-kien-truc-c4-arc42-adr", "adr-va-quality-requirement"]),
      node("code-review", "Code review", "Code review", ["code-review-hieu-qua", "code-review-bat-dong-va-review-mau"]),
      node("incidents", "Xử lý sự cố, postmortem", "Incidents, postmortems", ["xu-ly-su-co-va-postmortem"]),
      node("estimation", "Ước lượng, chia việc", "Estimating, breaking down work", ["uoc-luong-va-chia-viec"]),
      node("ai-assisted-dev", "Làm việc với AI coding agent", "Working with AI coding agents", ["lam-viec-voi-ai-coding-agent-cho-backend"]),
      node("mentoring", "Mentoring", "Mentoring", ["mentoring-cho-senior-engineer"]),
      node("problem-solving", "Giải quyết vấn đề", "Problem solving", ["giai-quyet-van-de-va-trade-off"]),
      node("interview-tradeoffs", "Phân tích và nói về trade-off", "Analysing and talking trade-offs", ["phan-tich-trade-off-nhu-senior"]),
    ],
  },
];

export const roadmapNodes = stages.flatMap((stage) => stage.nodes);

// "Lõi phỏng vấn": khoảng 30 bài gần như chắc chắn bị hỏi khi phỏng vấn senior Java backend, mỗi chủ đề 1–2 bài.
// Học chắc phần này trước, phần còn lại để tra khi cần. Trang Tóm tắt mặc định chỉ hiện các bài này.
export const coreSlugs = new Set([
  "ke-thua-dong-goi-va-da-hinh", "bat-bien-equals-hashcode-va-final", "exception-trong-java", "java-collections-ben-trong-jdk", "generics-wildcard-va-pecs",
  "executorservice-va-virtual-thread", "race-condition-volatile-deadlock",
  "database-phan-3", "sql-chay-the-nao-va-execution-plan", "transaction-isolation-locking", "optimistic-va-pessimistic-locking", "connection-pool-hikaricp",
  "jpa-persistence-context-va-n-plus-1", "orm-va-jpa-phan-2",
  "thiet-ke-rest-api-spring-boot", "ioc-va-dependency-injection", "xac-thuc-session-cookie-va-jwt", "unit-test-junit-5-va-mockito",
  "phong-van-system-design-quy-trinh-va-yeu-cau", "uoc-luong-back-of-the-envelope", "nguyen-tac-scalability-performance-availability",
  "cache-aside-va-invalidation", "su-co-cache-avalanche-breakdown-penetration", "message-broker-va-cach-chon", "kafka-vi-sao-nhanh-va-ben",
  "idempotency-trong-he-thong-phan-tan", "distributed-transaction-saga-2pc-outbox", "sharding-chon-shard-key-va-resharding", "rate-limiting-thuat-toan-va-redis",
  "microservices-ranh-gioi-service", "thiet-ke-url-shortener", "phan-tich-trade-off-nhu-senior",
]);

export const isCoreNode = (roadmapNode: RoadmapNode) => roadmapNode.posts.some((slug) => coreSlugs.has(slug));

export function nodesForPost(slug: string) {
  return roadmapNodes.filter((roadmapNode) => roadmapNode.posts.includes(slug));
}

// Bài tiếp theo trên roadmap: bài kế sau lần xuất hiện cuối của bài này, đi theo thứ tự chặng → chủ đề → bài.
// Nhờ vậy các phần của một cụm bài nối nhau trước khi sang chủ đề khác.
export function nextPostOnRoadmap(slug: string) {
  const order = stages.flatMap((stage) => stage.nodes.flatMap((roadmapNode) => roadmapNode.posts.map((post) => ({ post, stage }))));
  const lastIndex = order.findLastIndex((entry) => entry.post === slug);
  if (lastIndex === -1) return undefined;
  const next = order.slice(lastIndex + 1).find((entry) => entry.post !== slug);
  return next && { slug: next.post, stage: next.stage };
}

// Mọi bài theo đúng thứ tự học (chặng → chủ đề → bài), mỗi bài một lần ở chỗ xuất hiện đầu tiên.
export const orderedPosts = [...new Set(roadmapNodes.flatMap((roadmapNode) => roadmapNode.posts))];
