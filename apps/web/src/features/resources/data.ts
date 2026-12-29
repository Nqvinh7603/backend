import type { Locale } from "@/lib/i18n";

// Kho tài nguyên (/resources): bốn bước cho người học Java backend. Thêm mục = thêm một dòng vào `items` của bước.
// Chỉ link nguồn chính thức / công khai. `href` là URL https (mở tab mới) hoặc đường dẫn nội bộ "/…/" (không có /en, tự thêm theo ngôn ngữ).
// Khách thấy GUEST_LIMIT mục đầu của mỗi bước, nên đặt mục đáng giá nhất lên đầu.

export type Text = Record<Locale, string>;

export const RESOURCE_TAGS = ["steelreed", "java", "spring", "data", "messaging", "devops", "security", "ai", "skill", "mcp", "testing", "tooling", "interview"] as const;
export type ResourceTag = (typeof RESOURCE_TAGS)[number];

// free: dùng miễn phí; oss: mã nguồn mở.
export type ResourceBadge = "free" | "oss";

export type Resource = {
  id: string;
  title: string | Text;
  why: Text;
  href: string;
  tag: ResourceTag;
  badge?: ResourceBadge;
  // Khoá logo trong features/posts/tech-logos.ts.
  logo?: string;
};

export type ResourceStep = { id: string; title: Text; intro: Text; note?: Text; items: Resource[] };

export const GUEST_LIMIT = 4;

export const resourceSteps: ResourceStep[] = [
  {
    id: "foundations",
    title: { vi: "Nắm nền tảng", en: "Learn the foundations" },
    intro: { vi: "Tài liệu gốc của từng công nghệ. Khi blog và tài liệu chính thức nói khác nhau, tin tài liệu chính thức.", en: "The source docs for each technology. When a blog and the official docs disagree, trust the docs." },
    items: [
      { id: "dev-java", title: "dev.java", why: { vi: "Trang học Java chính thức của Oracle: cú pháp, collections, stream, concurrency, có ví dụ chạy được.", en: "Oracle's official Java learning site: syntax, collections, streams and concurrency with runnable examples." }, href: "https://dev.java/learn/", tag: "java", badge: "free", logo: "java" },
      { id: "spring-boot-docs", title: "Spring Boot Reference", why: { vi: "Auto-configuration, cấu hình, Actuator, đóng gói. Đọc khi muốn biết Boot làm gì sau lưng bạn.", en: "Auto-configuration, properties, Actuator and packaging. Read it to see what Boot does behind your back." }, href: "https://docs.spring.io/spring-boot/index.html", tag: "spring", badge: "oss", logo: "springboot" },
      { id: "postgresql-docs", title: "PostgreSQL Documentation", why: { vi: "Index, transaction, MVCC, EXPLAIN. Phần hay bị hỏi nhất khi phỏng vấn về database.", en: "Indexes, transactions, MVCC and EXPLAIN: the database topics interviewers ask about most." }, href: "https://www.postgresql.org/docs/current/", tag: "data", badge: "oss", logo: "postgresql" },
      { id: "steelreed-learn", title: { vi: "SteelReed: Học từ số 0", en: "SteelReed: Learn from zero" }, why: { vi: "Bảy chặng từ dòng code đầu tiên tới API chạy trên mạng, mỗi bài một ý và có bài tự làm.", en: "Seven stages from your first line of code to an API online, one idea per lesson with something to build." }, href: "/roadmap/", tag: "steelreed" },
      { id: "steelreed-roadmap", title: { vi: "SteelReed: Lộ trình ôn phỏng vấn", en: "SteelReed: Interview roadmap" }, why: { vi: "Thứ tự ôn câu hỏi phỏng vấn từ Java cơ bản tới senior, mỗi bước một bộ câu kèm bài nền.", en: "A study order for interview questions from Java basics to senior, one question set per step with background posts." }, href: "/roadmap/interview/", tag: "steelreed" },
      { id: "java-specs", title: "Java Language & JVM Specifications", why: { vi: "JLS và JVMS: câu trả lời gốc cho mọi tranh cãi về ngữ nghĩa ngôn ngữ và bộ nhớ.", en: "JLS and JVMS: the final word on language semantics and the memory model." }, href: "https://docs.oracle.com/javase/specs/", tag: "java", badge: "free", logo: "openjdk" },
      { id: "spring-framework-docs", title: "Spring Framework Reference", why: { vi: "IoC container, AOP, transaction, Web MVC: phần lõi mà Spring Boot dựng lên trên.", en: "IoC container, AOP, transactions and Web MVC: the core that Spring Boot builds on." }, href: "https://docs.spring.io/spring-framework/reference/", tag: "spring", badge: "oss", logo: "spring" },
      { id: "spring-data-jpa-docs", title: "Spring Data JPA", why: { vi: "Repository, query method, projection, auditing. Biết nó sinh SQL gì trước khi dùng.", en: "Repositories, query methods, projections and auditing. Know what SQL it generates before you rely on it." }, href: "https://docs.spring.io/spring-data/jpa/reference/", tag: "spring", badge: "oss", logo: "spring" },
      { id: "hibernate-docs", title: "Hibernate ORM", why: { vi: "Persistence context, fetch strategy, N+1, cache cấp hai. Gốc của phần lớn lỗi hiệu năng JPA.", en: "Persistence context, fetch strategies, N+1 and second-level cache: the root of most JPA performance bugs." }, href: "https://hibernate.org/orm/documentation/", tag: "data", badge: "oss", logo: "hibernate" },
      { id: "mybatis-docs", title: "MyBatis 3", why: { vi: "Mapper XML, dynamic SQL, resultMap, cache, TypeHandler. Tài liệu gốc khi dự án viết SQL tay.", en: "Mapper XML, dynamic SQL, result maps, caching and type handlers: the reference when a project writes SQL by hand." }, href: "https://mybatis.org/mybatis-3/", tag: "data", badge: "oss" },
      { id: "mybatis-spring-boot-docs", title: "MyBatis Spring Boot Starter", why: { vi: "Các thuộc tính mybatis.* trong application.yml, quét @Mapper và test với @MybatisTest.", en: "The mybatis.* properties in application.yml, @Mapper scanning and @MybatisTest slices." }, href: "https://mybatis.org/spring-boot-starter/mybatis-spring-boot-autoconfigure/", tag: "spring", badge: "oss", logo: "spring" },
      { id: "redis-docs", title: "Redis Docs", why: { vi: "Kiểu dữ liệu, TTL, persistence, cluster. Đủ để dùng làm cache, rate limit, khoá phân tán.", en: "Data types, TTL, persistence and clustering: enough for caching, rate limits and distributed locks." }, href: "https://redis.io/docs/latest/", tag: "data", logo: "redis" },
      { id: "kafka-docs", title: "Apache Kafka Documentation", why: { vi: "Topic, partition, consumer group, delivery semantics. Đọc phần Design trước phần API.", en: "Topics, partitions, consumer groups and delivery semantics. Read the Design section before the APIs." }, href: "https://kafka.apache.org/documentation/", tag: "messaging", badge: "oss", logo: "kafka" },
      { id: "rabbitmq-tutorials", title: "RabbitMQ Tutorials", why: { vi: "Sáu bài ngắn: queue, pub/sub, routing, RPC. Có mã Java cho từng bài.", en: "Short tutorials on queues, pub/sub, routing and RPC, each with Java code." }, href: "https://www.rabbitmq.com/tutorials", tag: "messaging", badge: "oss", logo: "rabbitmq" },
      { id: "docker-docs", title: "Docker Docs", why: { vi: "Image, layer, volume, network, Compose. Đủ để chạy app và database cục bộ.", en: "Images, layers, volumes, networks and Compose: enough to run your app and database locally." }, href: "https://docs.docker.com/get-started/", tag: "devops", logo: "docker" },
      { id: "kubernetes-concepts", title: "Kubernetes Concepts", why: { vi: "Pod, Deployment, Service, probe, autoscaling. Phần khái niệm, chưa cần thao tác cụm.", en: "Pods, Deployments, Services, probes and autoscaling. The concepts, before you touch a cluster." }, href: "https://kubernetes.io/docs/concepts/", tag: "devops", badge: "oss", logo: "kubernetes" },
      { id: "opentelemetry-java", title: "OpenTelemetry for Java", why: { vi: "Trace, metric, log theo chuẩn chung; Java agent gắn vào app không cần sửa code.", en: "Traces, metrics and logs on one standard; the Java agent instruments your app without code changes." }, href: "https://opentelemetry.io/docs/languages/java/", tag: "devops", badge: "oss", logo: "opentelemetry" },
      { id: "owasp-top-10", title: "OWASP Top 10", why: { vi: "Mười nhóm lỗ hổng web phổ biến nhất và cách phòng. Câu hỏi bảo mật quen thuộc khi phỏng vấn.", en: "The ten most common web vulnerability classes and their defenses. A frequent interview topic." }, href: "https://owasp.org/www-project-top-ten/", tag: "security", badge: "free", logo: "owasp" },
      { id: "mdn-http", title: "MDN: HTTP", why: { vi: "Method, status code, header, cache, CORS, cookie. Nền của mọi REST API.", en: "Methods, status codes, headers, caching, CORS and cookies: the base of every REST API." }, href: "https://developer.mozilla.org/en-US/docs/Web/HTTP", tag: "devops", badge: "free" },
      { id: "steelreed-posts", title: { vi: "SteelReed: Bài viết", en: "SteelReed: Posts" }, why: { vi: "Bài ngắn song ngữ về từng chủ đề backend, có sơ đồ và câu hỏi ôn cuối bài.", en: "Short bilingual posts on each backend topic, with diagrams and review questions." }, href: "/posts/", tag: "steelreed" },
      { id: "steelreed-simulations", title: { vi: "SteelReed: Mô phỏng", en: "SteelReed: Simulations" }, why: { vi: "Chạy từng bước các luồng hay gặp: cache, queue, retry, saga. Nhìn request đi qua hệ thống.", en: "Step through common flows like caching, queues, retries and sagas, and watch each request move." }, href: "/architecture/", tag: "steelreed" },
    ],
  },
  {
    id: "ai",
    title: { vi: "Làm việc với AI", en: "Work with AI" },
    intro: { vi: "Dùng agent để viết, review và kiểm thử code backend. Bắt đầu từ tài liệu gốc, rồi thêm skill và MCP server khi cần.", en: "Use coding agents to write, review and test backend code. Start with the docs, then add skills and MCP servers as needed." },
    note: { vi: "Đọc SKILL.md trước khi cài; chỉ cài từ nguồn tin cậy.", en: "Read SKILL.md before installing; only install from sources you trust." },
    items: [
      { id: "claude-code-docs", title: "Claude Code Docs", why: { vi: "Cài đặt, quy trình làm việc, CLAUDE.md, quyền và hook. Điểm bắt đầu khi dùng agent trong repo.", en: "Setup, workflows, CLAUDE.md, permissions and hooks. The starting point for using an agent in your repo." }, href: "https://code.claude.com/docs/en/overview", tag: "ai" },
      { id: "claude-skills-docs", title: "Agent Skills", why: { vi: "Skill là thư mục có SKILL.md: hướng dẫn và script agent tự nạp khi gặp việc phù hợp.", en: "A skill is a folder with a SKILL.md: instructions and scripts the agent loads when a task matches." }, href: "https://code.claude.com/docs/en/skills", tag: "ai" },
      { id: "claude-subagents-docs", title: "Subagents", why: { vi: "Tách việc cho agent con có ngữ cảnh và quyền riêng, ví dụ một agent chỉ để review.", en: "Hand work to subagents with their own context and tools, such as a review-only agent." }, href: "https://code.claude.com/docs/en/sub-agents", tag: "ai" },
      { id: "claude-mcp-docs", title: "MCP in Claude Code", why: { vi: "Nối agent với công cụ ngoài (database, trình duyệt, GitHub) qua Model Context Protocol.", en: "Connect the agent to outside tools such as databases, browsers and GitHub via the Model Context Protocol." }, href: "https://code.claude.com/docs/en/mcp", tag: "ai" },
      { id: "anthropics-skills", title: "anthropics/skills", why: { vi: "Bộ skill mẫu chính thức, kèm cách viết skill của riêng bạn.", en: "The official example skills, plus how to write your own." }, href: "https://github.com/anthropics/skills", tag: "skill", badge: "oss" },
      { id: "mattpocock-skills", title: "mattpocock/skills", why: { vi: "tdd viết test trước, grill-me để agent đặt câu hỏi phản biện về thiết kế, handoff để bàn giao giữa phiên.", en: "tdd for test-first work, grill-me to have the agent challenge your design, handoff between sessions." }, href: "https://github.com/mattpocock/skills", tag: "skill", badge: "oss" },
      { id: "obra-superpowers", title: "obra/superpowers", why: { vi: "writing-plans chia việc thành bước nhỏ; verification-before-completion bắt agent chạy kiểm tra trước khi báo xong.", en: "writing-plans breaks work into small steps; verification-before-completion makes the agent check before claiming done." }, href: "https://github.com/obra/superpowers", tag: "skill", badge: "oss" },
      { id: "getsentry-skills", title: "getsentry/skills", why: { vi: "Có skill security-review: rà diff tìm lỗ hổng trước khi mở PR.", en: "Includes security-review: scan a diff for vulnerabilities before opening a PR." }, href: "https://github.com/getsentry/skills", tag: "skill", badge: "oss" },
      { id: "cloudflare-security-audit", title: "cloudflare/security-audit-skill", why: { vi: "Skill kiểm tra bảo mật toàn repo: auth, secret, injection, cấu hình.", en: "A repo-wide security audit skill covering auth, secrets, injection and configuration." }, href: "https://github.com/cloudflare/security-audit-skill", tag: "skill", badge: "oss" },
      { id: "addyosmani-agent-skills", title: "addyosmani/agent-skills", why: { vi: "Skill cho quy trình kỹ thuật: lập spec, chia nhỏ việc, review, kiểm thử.", en: "Engineering workflow skills: specs, task breakdown, review and testing." }, href: "https://github.com/addyosmani/agent-skills", tag: "skill", badge: "oss" },
      { id: "supabase-agent-skills", title: "supabase/agent-skills", why: { vi: "Quy tắc Postgres tốt: index, RLS, query, migration, để agent viết SQL đỡ sai.", en: "Postgres best practices for indexes, RLS, queries and migrations, so the agent writes better SQL." }, href: "https://github.com/supabase/agent-skills", tag: "skill", badge: "oss" },
      { id: "diagram-design", title: "cathrynlavery/diagram-design", why: { vi: "Skill vẽ sơ đồ kiến trúc, luồng, sequence rõ ràng để đưa vào tài liệu.", en: "A skill for clean architecture, flow and sequence diagrams for your docs." }, href: "https://github.com/cathrynlavery/diagram-design", tag: "skill", badge: "oss" },
      { id: "playwright-mcp", title: "Playwright MCP", why: { vi: "Agent điều khiển trình duyệt thật: mở trang, bấm, chụp màn hình để tự kiểm tra UI.", en: "Lets the agent drive a real browser: open pages, click and take screenshots to check the UI." }, href: "https://github.com/microsoft/playwright-mcp", tag: "mcp", badge: "oss" },
      { id: "github-mcp", title: "GitHub MCP Server", why: { vi: "Đọc issue, PR, CI ngay trong phiên agent, không phải chép qua lại.", en: "Read issues, PRs and CI runs inside the agent session without copy-pasting." }, href: "https://github.com/github/github-mcp-server", tag: "mcp", badge: "oss" },
      { id: "context7", title: "Context7", why: { vi: "Đưa tài liệu thư viện đúng phiên bản vào ngữ cảnh, giảm code dùng API đã cũ.", en: "Feeds version-correct library docs into context, so the agent stops using outdated APIs." }, href: "https://github.com/upstash/context7", tag: "mcp", badge: "oss" },
      { id: "postgres-mcp", title: "Postgres MCP Pro", why: { vi: "Agent đọc schema, chạy EXPLAIN, gợi ý index trên database Postgres của bạn.", en: "Lets the agent read your schema, run EXPLAIN and suggest indexes on your Postgres database." }, href: "https://github.com/crystaldba/postgres-mcp", tag: "mcp", badge: "oss", logo: "postgresql" },
    ],
  },
  {
    id: "tools",
    title: { vi: "Dự án mẫu & công cụ", en: "Starter projects & tools" },
    intro: { vi: "Bộ công cụ một dự án Spring Boot thật hay dùng: tạo dự án, migration, kiểm thử, đo tải.", en: "The toolkit a real Spring Boot project uses: scaffolding, migrations, testing and load tests." },
    items: [
      { id: "spring-initializr", title: "Spring Initializr", why: { vi: "Tạo khung dự án Spring Boot trong một phút, chọn sẵn dependency.", en: "Generate a Spring Boot project skeleton in a minute with your dependencies picked." }, href: "https://start.spring.io/", tag: "spring", badge: "free", logo: "springboot" },
      { id: "testcontainers", title: "Testcontainers", why: { vi: "Integration test với Postgres, Kafka, Redis thật trong Docker thay cho mock.", en: "Integration tests against real Postgres, Kafka and Redis in Docker instead of mocks." }, href: "https://java.testcontainers.org/", tag: "testing", badge: "oss", logo: "docker" },
      { id: "junit", title: "JUnit", why: { vi: "Framework test chuẩn của Java: lifecycle, parameterized test, extension.", en: "Java's standard test framework: lifecycle, parameterized tests and extensions." }, href: "https://junit.org/", tag: "testing", badge: "oss", logo: "junit" },
      { id: "steelreed-ide", title: "SteelReed for IntelliJ", why: { vi: "Plugin JetBrains: luyện câu hỏi phỏng vấn ngay trong IDE, tiến độ đồng bộ với tài khoản.", en: "JetBrains plugin: practice interview questions inside the IDE, synced with your account." }, href: "https://plugins.jetbrains.com/plugin/36668-steelreed-java-interview-practice", tag: "steelreed", badge: "free" },
      { id: "steelreed-vscode", title: "SteelReed for VS Code", why: { vi: "Extension VS Code: cùng bộ câu hỏi và tiến độ như trên web.", en: "VS Code extension with the same questions and progress as the website." }, href: "https://marketplace.visualstudio.com/items?itemName=steelreed.steelreed", tag: "steelreed", badge: "free" },
      { id: "flyway", title: "Flyway", why: { vi: "Migration database theo phiên bản, chạy cùng lúc khởi động app.", en: "Versioned database migrations that run when the app starts." }, href: "https://github.com/flyway/flyway", tag: "data", badge: "oss" },
      { id: "mockito", title: "Mockito", why: { vi: "Mock phụ thuộc trong unit test; biết khi nào không nên mock cũng quan trọng.", en: "Mock dependencies in unit tests; knowing when not to mock matters just as much." }, href: "https://site.mockito.org/", tag: "testing", badge: "oss" },
      { id: "assertj", title: "AssertJ", why: { vi: "Assertion đọc như câu văn, thông báo lỗi rõ hơn assertEquals.", en: "Fluent assertions that read like sentences, with clearer failure messages than assertEquals." }, href: "https://assertj.github.io/doc/", tag: "testing", badge: "oss" },
      { id: "archunit", title: "ArchUnit", why: { vi: "Viết luật kiến trúc thành test: tầng nào được gọi tầng nào, package nào không phụ thuộc nhau.", en: "Turn architecture rules into tests: which layers may call which, which packages stay independent." }, href: "https://www.archunit.org/", tag: "testing", badge: "oss" },
      { id: "lombok", title: "Project Lombok", why: { vi: "Bớt getter, builder, constructor viết tay. Hiểu mã nó sinh ra để tránh bẫy equals/hashCode.", en: "Less hand-written getters, builders and constructors. Know what it generates to avoid equals/hashCode traps." }, href: "https://projectlombok.org/", tag: "tooling", badge: "oss" },
      { id: "mapstruct", title: "MapStruct", why: { vi: "Map entity sang DTO lúc biên dịch, không reflection, sai kiểu là báo lỗi ngay.", en: "Compile-time entity-to-DTO mapping without reflection; type mismatches fail the build." }, href: "https://mapstruct.org/", tag: "tooling", badge: "oss" },
      { id: "spring-modulith", title: "Spring Modulith", why: { vi: "Chia monolith thành module rõ ranh giới, có test kiểm tra phụ thuộc và event giữa module.", en: "Split a monolith into well-bounded modules, with tests for dependencies and events between them." }, href: "https://docs.spring.io/spring-modulith/reference/", tag: "spring", badge: "oss", logo: "spring" },
      { id: "resilience4j", title: "Resilience4j", why: { vi: "Retry, circuit breaker, rate limiter, bulkhead cho lời gọi sang dịch vụ khác.", en: "Retry, circuit breaker, rate limiter and bulkhead for calls to other services." }, href: "https://resilience4j.readme.io/docs", tag: "tooling", badge: "oss" },
      { id: "k6", title: "Grafana k6", why: { vi: "Viết kịch bản load test bằng JavaScript, đo p95 và lỗi khi tăng tải.", en: "Write load tests in JavaScript and measure p95 latency and errors as load grows." }, href: "https://grafana.com/docs/k6/latest/", tag: "testing", badge: "oss" },
      { id: "bruno", title: "Bruno", why: { vi: "Gọi thử API, lưu collection thành file trong repo để cả nhóm dùng chung.", en: "Try out APIs and keep collections as files in your repo for the whole team." }, href: "https://github.com/usebruno/bruno", tag: "tooling", badge: "oss" },
      { id: "intellij-idea", title: "IntelliJ IDEA", why: { vi: "IDE phổ biến nhất cho Java và Spring: debug, profiler, hỗ trợ Spring sẵn.", en: "The most popular IDE for Java and Spring, with debugger, profiler and Spring support built in." }, href: "https://www.jetbrains.com/idea/", tag: "tooling" },
    ],
  },
  {
    id: "interview",
    title: { vi: "Đi phỏng vấn", en: "Go to interviews" },
    intro: { vi: "Luyện nói câu trả lời, ôn lại chỗ hay quên, rồi đọc thêm về thiết kế hệ thống.", en: "Practice saying your answers, review what you forget, then read up on system design." },
    items: [
      { id: "steelreed-interview", title: { vi: "SteelReed: Câu hỏi phỏng vấn", en: "SteelReed: Interview questions" }, why: { vi: "Câu hỏi theo chủ đề, từ Junior tới Senior, có đáp án mẫu và điểm cần nói.", en: "Questions by topic from Junior to Senior, with model answers and key points." }, href: "/interview/", tag: "steelreed" },
      { id: "steelreed-mock", title: { vi: "SteelReed: Phỏng vấn thử", en: "SteelReed: Mock interview" }, why: { vi: "Bốc câu ngẫu nhiên, tự trả lời có giờ, rồi so với đáp án.", en: "Random questions, timed answers, then compare with the model answer." }, href: "/interview/mock/", tag: "steelreed" },
      { id: "steelreed-review", title: { vi: "SteelReed: Ôn lại", en: "SteelReed: Review" }, why: { vi: "Lặp lại ngắt quãng: câu bạn hay quên sẽ quay lại sớm hơn.", en: "Spaced repetition: the questions you forget come back sooner." }, href: "/interview/review/", tag: "steelreed" },
      { id: "system-design-primer", title: "donnemartin/system-design-primer", why: { vi: "Tổng hợp kinh điển về thiết kế hệ thống: scale, cache, database, kèm bài tập mẫu.", en: "The classic system design guide: scaling, caching, databases and worked exercises." }, href: "https://github.com/donnemartin/system-design-primer", tag: "interview", badge: "oss" },
      { id: "steelreed-quiz", title: { vi: "SteelReed: Trắc nghiệm", en: "SteelReed: Quiz" }, why: { vi: "Mười câu nhanh để biết mình đang hổng chủ đề nào.", en: "Ten quick questions to find which topics you are weak on." }, href: "/interview/quiz/", tag: "steelreed" },
      { id: "steelreed-pro", title: "SteelReed Pro", why: { vi: "Mở toàn bộ đáp án chi tiết và câu hỏi Senior.", en: "Unlock every detailed answer and the Senior questions." }, href: "/pro/", tag: "steelreed" },
      { id: "openjdk-jeps", title: "OpenJDK JEP Index", why: { vi: "Danh sách tính năng theo từng phiên bản Java: record, virtual thread, pattern matching.", en: "Features by Java release: records, virtual threads, pattern matching." }, href: "https://openjdk.org/jeps/0", tag: "java", badge: "free", logo: "openjdk" },
      { id: "java-gc-tuning", title: "Java GC Tuning Guide", why: { vi: "Hướng dẫn chính thức về G1, ZGC và cách đọc log GC, câu hỏi JVM hay gặp.", en: "The official guide to G1, ZGC and reading GC logs, a common JVM interview area." }, href: "https://docs.oracle.com/en/java/javase/21/gctuning/", tag: "java", badge: "free", logo: "openjdk" },
      { id: "postgres-mvcc", title: "PostgreSQL: Concurrency Control", why: { vi: "Isolation level, MVCC, lock. Đọc chương này trước câu hỏi về transaction.", en: "Isolation levels, MVCC and locks. Read this chapter before any transaction question." }, href: "https://www.postgresql.org/docs/current/mvcc.html", tag: "interview", badge: "free", logo: "postgresql" },
      { id: "google-sre-books", title: "Google SRE Books", why: { vi: "Sách SRE đọc miễn phí: SLO, giám sát, xử lý sự cố. Hợp với câu hỏi Senior về vận hành.", en: "Free SRE books on SLOs, monitoring and incident response, for Senior operations questions." }, href: "https://sre.google/books/", tag: "interview", badge: "free" },
    ],
  },
];

export const totalResources = resourceSteps.reduce((sum, step) => sum + step.items.length, 0);

// Mục nội bộ: đường dẫn trên SteelReed (không phải URL ngoài).
export function resourceTitle(item: Resource, locale: Locale) {
  return typeof item.title === "string" ? item.title : item.title[locale];
}

export function isInternal(href: string) {
  return href.startsWith("/");
}

// Lọc theo tag và từ khoá (không dấu, không phân biệt hoa thường) trên tên, lý do và tag.
export function fold(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

export function filterItems(items: Resource[], locale: Locale, tag: ResourceTag | null, query: string) {
  const needle = fold(query.trim());
  return items.filter((item) => (!tag || item.tag === tag) && (!needle || fold(`${resourceTitle(item, locale)} ${item.why[locale]} ${item.tag}`).includes(needle)));
}
