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
      node("jvm", "JDK, JRE, JVM", "JDK, JRE, JVM", ["java-co-ban"]),
      node("types-control", "Kiểu dữ liệu, toán tử, điều kiện", "Types, operators, conditions", ["java-co-ban"]),
      node("loops-methods-io", "Vòng lặp, hàm, mảng, file", "Loops, methods, arrays, files", ["java-co-ban-phan-2"]),
      node("oop-pillars", "OOP: 4 tính chất", "OOP: the four pillars", ["lap-trinh-huong-doi-tuong"]),
      node("class-design", "Thiết kế class, UML", "Class design, UML", ["lap-trinh-huong-doi-tuong-phan-2"]),
      node("enum-nested", "Enum, nested class", "Enums, nested classes", ["enum-va-nested-class"]),
      node("exceptions", "Exception", "Exceptions", ["exception-trong-java"]),
      node("git", "Git", "Git", ["git"]),
    ],
  },
  {
    id: "dsa",
    title: { vi: "2. Cấu trúc dữ liệu & thuật toán", en: "2. Data structures & algorithms" },
    goal: { vi: "Chọn đúng cấu trúc, ước lượng được độ phức tạp", en: "Pick the right structure and estimate complexity" },
    level: "junior",
    nodes: [
      node("big-o", "Big-O", "Big-O", ["thuat-toan-co-ban"]),
      node("linear-structures", "Array, List, Stack, Queue, Map", "Arrays, lists, stacks, queues, maps", ["cau-truc-du-lieu"]),
      node("sorting-searching", "Sắp xếp, tìm kiếm, đệ quy", "Sorting, searching, recursion", ["thuat-toan-co-ban", "thuat-toan-co-ban-phan-2"]),
      node("trees-heaps", "Cây, heap", "Trees, heaps"),
      node("graphs-dp", "Đồ thị, quy hoạch động", "Graphs, dynamic programming"),
    ],
  },
  {
    id: "advanced-java",
    title: { vi: "3. Java nâng cao", en: "3. Advanced Java" },
    goal: { vi: "Viết Java hiện đại, hiểu chuyện gì xảy ra trong JVM", en: "Write modern Java and understand what the JVM does" },
    level: "mid",
    nodes: [
      node("generics", "Generics", "Generics", ["generics-trong-java"]),
      node("lambda-stream", "Lambda, Stream API", "Lambdas, Stream API"),
      node("modern-java", "Java 17–21: record, sealed, pattern matching", "Java 17–21: records, sealed types, pattern matching"),
      node("threads", "Thread, ExecutorService", "Threads, ExecutorService", ["thread-va-concurrency-co-ban"]),
      node("jmm-locks", "Lock, volatile, Java Memory Model", "Locks, volatile, the Java Memory Model"),
      node("async", "CompletableFuture, virtual thread", "CompletableFuture, virtual threads"),
      node("jvm-gc", "Bộ nhớ JVM, GC", "JVM memory, GC"),
    ],
  },
  {
    id: "database",
    title: { vi: "4. Database", en: "4. Databases" },
    goal: { vi: "Thiết kế schema và viết truy vấn chạy nhanh, đúng khi đồng thời", en: "Design schemas and write queries that are fast and correct under concurrency" },
    level: "mid",
    nodes: [
      node("sql", "SQL, JOIN, GROUP BY", "SQL, joins, GROUP BY", ["database"]),
      node("schema-design", "Chuẩn hoá, thiết kế schema", "Normalization, schema design", ["database-phan-2"]),
      node("index-transaction", "Index, transaction, isolation", "Indexes, transactions, isolation", ["database-phan-3"]),
      node("orm", "ORM, JPA, Hibernate", "ORM, JPA, Hibernate", ["orm-va-jpa", "orm-va-jpa-phan-2"]),
      node("redis-nosql", "Redis, NoSQL", "Redis, NoSQL"),
    ],
  },
  {
    id: "spring",
    title: { vi: "5. Backend với Spring", en: "5. Backend with Spring" },
    goal: { vi: "Làm ra API chạy được trên production", en: "Ship APIs that hold up in production" },
    level: "mid",
    nodes: [
      node("http-rest", "HTTP, REST, thiết kế API", "HTTP, REST, API design", ["web-va-rest-api"]),
      node("ioc-di", "IoC, DI, Spring container", "IoC, DI, the Spring container", ["ioc-va-dependency-injection"]),
      node("error-handling", "Spring Boot, xử lý lỗi toàn cục", "Spring Boot, global error handling", ["exception-trong-java"]),
      node("transactional", "@Transactional", "@Transactional", ["orm-va-jpa-phan-2"]),
      node("scheduling", "Cron job, @Scheduled", "Cron jobs, @Scheduled", ["cron-job"]),
      node("security", "Spring Security, JWT, OAuth2", "Spring Security, JWT, OAuth2"),
      node("testing", "Test: unit, slice, integration", "Testing: unit, slice, integration"),
      node("practice", "Dự án thực hành", "Practice project", ["pet-project-thuc-hanh", "pet-project-thuc-hanh-phan-2"]),
    ],
  },
  {
    id: "production",
    title: { vi: "6. Đưa lên production", en: "6. Going to production" },
    goal: { vi: "Build, deploy và theo dõi được hệ thống", en: "Build, deploy and observe the system" },
    level: "mid",
    nodes: [
      node("build-tools", "Maven, Gradle", "Maven, Gradle"),
      node("docker", "Docker", "Docker"),
      node("ci-cd", "CI/CD", "CI/CD"),
      node("observability", "Log, metric, tracing", "Logging, metrics, tracing"),
      node("owasp", "OWASP Top 10", "OWASP Top 10"),
    ],
  },
  {
    id: "system-design",
    title: { vi: "7. System design", en: "7. System design" },
    goal: { vi: "Thiết kế hệ thống chịu tải, chịu lỗi, và giải thích được trade-off", en: "Design for load and failure, and explain the trade-offs" },
    level: "senior",
    nodes: [
      node("cache", "Cache", "Caching"),
      node("queues", "Message queue, Kafka", "Message queues, Kafka"),
      node("consistency", "CAP, consistency, idempotency", "CAP, consistency, idempotency"),
      node("scaling-data", "Replication, sharding", "Replication, sharding"),
      node("microservices", "Microservices, resilience pattern", "Microservices, resilience patterns"),
      node("api-protocols", "gRPC, GraphQL", "gRPC, GraphQL"),
    ],
  },
  {
    id: "senior-skills",
    title: { vi: "8. Kỹ năng senior", en: "8. Senior skills" },
    goal: { vi: "Không chỉ code: dẫn dắt kỹ thuật và chịu trách nhiệm kết quả", en: "Beyond code: lead technically and own the outcome" },
    level: "senior",
    nodes: [
      node("design-docs", "Viết design doc, RFC", "Writing design docs, RFCs"),
      node("code-review", "Code review", "Code review"),
      node("incidents", "Xử lý sự cố, postmortem", "Incidents, postmortems"),
      node("estimation", "Ước lượng, chia việc", "Estimating, breaking down work"),
      node("mentoring", "Mentoring", "Mentoring"),
      node("interview-tradeoffs", "Nói về trade-off trong phỏng vấn", "Talking trade-offs in interviews"),
    ],
  },
];

export const roadmapNodes = stages.flatMap((stage) => stage.nodes);

export function nodesForPost(slug: string) {
  return roadmapNodes.filter((roadmapNode) => roadmapNode.posts.includes(slug));
}

// Bài tiếp theo trên roadmap: bài đầu tiên của chủ đề kế sau chủ đề cuối cùng có bài này.
export function nextPostOnRoadmap(slug: string) {
  const lastIndex = roadmapNodes.findLastIndex((roadmapNode) => roadmapNode.posts.includes(slug));
  if (lastIndex === -1) return undefined;
  for (const roadmapNode of roadmapNodes.slice(lastIndex + 1)) {
    const next = roadmapNode.posts.find((post) => post !== slug);
    if (next) return { slug: next, stage: stages.find((stage) => stage.nodes.includes(roadmapNode))! };
  }
  return undefined;
}
