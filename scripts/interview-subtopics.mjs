// Chủ đề con của bộ câu hỏi phỏng vấn (29/11/2026). Mỗi chủ đề chia thành các "bộ câu" nhỏ theo thứ tự một buổi phỏng vấn
// thật đi qua: nền tảng → bên trong → sự cố production → bài thiết kế. Thứ tự câu trong mảng `q` là thứ tự học.
// Thứ tự (30/11/2026, chủ dự án: "phải đi từ từ"): bộ nền tảng trước, khó dần về sau; trong một bộ luôn Junior → Middle → Senior
// (apply() kiểm, sai thì dừng). Thêm câu mới thì đặt slug đúng chỗ theo cấp của nó.
// Chạy `node scripts/interview-subtopics.mjs` để ghi `subtopic:` + `order:` vào frontmatter từng câu (vi và en)
// và danh sách `subtopics:` vào _index.md của từng chủ đề. Chạy lại an toàn (ghi đè cùng giá trị).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const S = (id, vi, en, viDesc, enDesc, q) => ({ id, vi, en, viDesc, enDesc, q });

export const SUBTOPICS = {
  "java-core": [
    S("how-java-runs", "Java chạy thế nào", "How Java runs", "Từ source tới JVM, stack và heap, chọn bản Java.", "From source to the JVM, stack and heap, picking a Java version.", ["jdk-jre-jvm-and-how-java-runs", "java-stack-vs-heap-memory", "java-lts-versions-and-distributions"]),
    S("types-operators", "Kiểu dữ liệu và toán tử", "Types and operators", "Kiểu nguyên thuỷ, ép kiểu, autoboxing, tràn số, tiền tệ và mảng.", "Primitives, casting, autoboxing, overflow, money and arrays.", ["java-primitive-types-and-default-values", "java-type-casting-widening-narrowing", "java-arithmetic-operators-pitfalls", "java-loops-break-continue-return", "java-pass-by-value", "java-wrapper-autoboxing-integer-cache", "java-arrays-length-compare-copy", "java-integer-overflow", "bigdecimal-money-floating-point"]),
    S("strings-equality", "String và so sánh", "Strings and equality", "== với equals, String pool, StringBuilder, hợp đồng equals/hashCode.", "== vs equals, the string pool, StringBuilder, the equals/hashCode contract.", ["java-double-equals-vs-equals", "java-string-immutability-string-pool", "string-vs-stringbuilder-vs-stringbuffer", "equals-hashcode-contract"]),
    S("classes-enums-records", "Class, enum và record", "Classes, enums and records", "final, nested class, record, class bất biến và sealed.", "final, nested classes, records, immutability and sealed types.", ["java-final-finally-finalize", "java-enum-basics", "java-nested-inner-anonymous-classes", "java-record-vs-class", "java-immutable-class-design", "sealed-interface-pattern-matching-switch", "sealed-interface-vs-enum"]),
    S("exceptions", "Exception", "Exceptions", "Checked/unchecked, try-with-resources và chi phí của exception.", "Checked vs unchecked, try-with-resources and what exceptions cost.", ["java-checked-vs-unchecked-exceptions", "try-with-resources-suppressed-exceptions", "java-exception-performance-cost"]),
    S("generics", "Generics", "Generics", "Generic class và method, PECS, type erasure.", "Generic classes and methods, PECS, type erasure.", ["java-generics-purpose-and-generic-methods", "generics-wildcards-pecs", "java-type-erasure-limitations"]),
    S("lambda-streams", "Lambda và Stream", "Lambdas and streams", "Functional interface, Stream, Optional, Collectors và parallel stream.", "Functional interfaces, streams, Optional, collectors, parallel streams.", ["functional-interface-lambda-method-reference", "java-stream-pipeline-lazy-map-flatmap", "lambda-this-and-effectively-final", "java-optional-best-practices", "stream-groupingby-partitioningby", "java-stream-collectors-tomap-reduce"]),
    S("date-time", "Ngày giờ với java.time", "Dates and times with java.time", "Instant, LocalDate, ZoneId và quy ước thời gian giữa các service.", "Instant, LocalDate, ZoneId and time conventions across services.", ["java-time-vs-legacy-date", "unix-timestamp-instant-vs-localdate", "zoneid-vs-offset-dst", "time-conventions-multi-service-system"]),
    S("reflection-annotations", "Reflection và annotation", "Reflection and annotations", "Framework dùng reflection thế nào, annotation processor khác gì.", "How frameworks use reflection, and what annotation processors do instead.", ["java-reflection-uses-and-costs", "java-annotations-retention-and-processing"]),
    S("performance-upgrades", "Hiệu năng và nâng cấp Java", "Performance and Java upgrades", "Nâng Java 8 lên bản LTS mới, stream có chậm hơn vòng for không.", "Moving from Java 8 to a newer LTS, and whether streams are slower than loops.", ["java-8-to-21-upgrade", "parallel-stream-and-stream-performance"]),
  ],
  jvm: [
    S("jvm-internals", "Bộ nhớ, class loading, GC và JIT", "Memory, class loading, GC and JIT", "Các vùng nhớ, nạp class, GC tìm rác thế nào, JIT, G1 và ZGC.", "Memory areas, class loading, how GC finds garbage, JIT, G1 vs ZGC.", ["jvm-runtime-memory-areas", "jvm-class-loading-parent-delegation", "java-gc-reachability-generations-references", "g1-vs-zgc-gc-tuning", "jit-compilation-and-jvm-warmup"]),
    S("os-under-jvm", "Hệ điều hành bên dưới JVM", "The OS under the JVM", "Bộ nhớ ảo, file descriptor và mô hình I/O.", "Virtual memory, file descriptors and I/O models.", ["virtual-memory-page-cache-linux", "file-descriptor-too-many-open-files", "io-models-blocking-epoll-virtual-threads"]),
    S("production-troubleshooting", "Gỡ sự cố JVM trên production", "Troubleshooting the JVM in production", "OutOfMemoryError, RSS trên Kubernetes, CPU 100% và giới hạn của Tomcat.", "OutOfMemoryError, RSS on Kubernetes, 100% CPU and Tomcat limits.", ["java-outofmemoryerror-types-memory-leak", "inner-class-lambda-memory-leak", "jvm-rss-vs-xmx-kubernetes-memory", "java-high-cpu-hang-troubleshooting"]),
  ],
  "collections-dsa": [
    S("choose-collection", "Chọn đúng collection", "Choosing the right collection", "List, Set, Map, Queue: mỗi loại hợp với việc gì.", "List, Set, Map, Queue: what each one is for.", ["java-collections-framework-overview", "array-vs-arraylist", "arraylist-vs-linkedlist", "stack-queue-arraydeque", "hash-linked-tree-set-map-choice"]),
    S("sorting-comparing", "Sắp xếp và so sánh", "Sorting and comparing", "Comparable, Comparator, TimSort, merge sort và quicksort.", "Comparable, Comparator, TimSort, merge sort and quicksort.", ["comparable-vs-comparator", "merge-sort-vs-quicksort", "comparator-contract-pitfalls", "java-arrays-sort-timsort"]),
    S("hashmap-inside", "Bên trong HashMap", "Inside HashMap", "Bucket, treeify, các method compute/merge và key bị sửa.", "Buckets, treeification, compute/merge and mutated keys.", ["hashmap-internals", "map-compute-merge-methods", "mutable-key-hashmap-treeset"]),
    S("concurrent-collections", "Collection khi đa luồng", "Collections across threads", "Fail-fast iterator, các map thread-safe và bên trong ConcurrentHashMap.", "Fail-fast iterators, thread-safe maps and ConcurrentHashMap internals.", ["fail-fast-iterator-cme", "thread-safe-collections-java", "concurrenthashmap-internals"]),
    S("algorithms", "Thuật toán hay gặp", "Common algorithms", "Big-O, đệ quy, binary search, cây, đồ thị, heap và quy hoạch động.", "Big-O, recursion, binary search, trees, graphs, heaps and DP.", ["big-o-complexity", "recursion-base-case-stack-overflow", "binary-search-conditions-pitfalls", "tree-traversal-dfs-bfs-bst", "heap-priorityqueue-top-k", "graph-bfs-dfs-shortest-path", "graph-cycle-detection-topological-sort", "dynamic-programming-memoization-tabulation"]),
    S("design-problems", "Bài toán thiết kế", "Design problems", "LRU cache và sắp xếp file lớn hơn RAM.", "An LRU cache and sorting a file bigger than RAM.", ["lru-cache-linkedhashmap", "external-sort-large-file"]),
  ],
  concurrency: [
    S("thread-basics", "Thread cơ bản", "Thread basics", "Process và thread, vòng đời thread, xử lý interrupt.", "Processes and threads, thread states, handling interrupts.", ["process-vs-thread-java", "java-thread-lifecycle-states", "interruptedexception-handling"]),
    S("shared-state", "Khoá và dữ liệu dùng chung", "Locks and shared state", "Race condition, synchronized, volatile, CAS, lock, deadlock và false sharing.", "Race conditions, synchronized, volatile, CAS, locks, deadlock and false sharing.", ["java-race-condition", "synchronized-how-it-works", "java-cas-atomic-classes", "synchronized-vs-reentrantlock", "java-deadlock-livelock-starvation", "volatile-happens-before", "false-sharing-cache-coherence-volatile"]),
    S("thread-pools", "Thread pool và đồng bộ hoá", "Thread pools and coordination", "Executor, latch/semaphore, chọn kích thước pool, exception ở thread khác, ThreadLocal.", "Executors, latches/semaphores, pool sizing, exceptions on other threads, ThreadLocal.", ["executorservice-thread-pool-basics", "countdownlatch-cyclicbarrier-semaphore", "thread-pool-sizing", "exception-in-executor-and-async-thread", "threadlocal-leak-context-propagation"]),
    S("async-virtual-threads", "Bất đồng bộ và virtual thread", "Async code and virtual threads", "CompletableFuture, @Async, gọi song song có timeout, virtual thread.", "CompletableFuture, @Async, parallel calls with timeouts, virtual threads.", ["completablefuture-vs-future", "spring-async-pitfalls", "completablefuture-parallel-calls-timeout", "java-virtual-threads"]),
  ],
  "oop-design": [
    S("oop-basics", "Nền tảng OOP", "OOP fundamentals", "Class, access modifier, bốn tính chất, overriding, interface và composition.", "Classes, access modifiers, the four pillars, overriding, interfaces, composition.", ["java-class-object-constructor", "oop-four-pillars-java", "java-access-modifiers-protected", "java-static-vs-instance-members", "overloading-vs-overriding-dispatch", "abstract-class-vs-interface", "java-object-initialization-order", "composition-over-inheritance"]),
    S("solid", "SOLID", "SOLID", "Năm nguyên lý và cách nhận ra code vi phạm.", "The five principles and how to spot code that breaks them.", ["solid-principles-overview", "srp-and-interface-segregation", "open-closed-principle", "liskov-substitution-principle", "dependency-inversion-vs-injection"]),
    S("creational-patterns", "Pattern khởi tạo", "Creational patterns", "Static factory, Builder, Factory, Singleton, Prototype.", "Static factories, Builder, Factory, Singleton, Prototype.", ["prototype-pattern-shallow-deep-copy", "singleton-pattern-java-spring", "factory-method-vs-abstract-factory", "static-factory-vs-builder", "java-clone-finalize-serialization"]),
    S("structural-patterns", "Pattern cấu trúc", "Structural patterns", "Facade, Adapter, Proxy và Decorator, Composite, Flyweight.", "Facade, Adapter, Proxy and Decorator, Composite, Flyweight.", ["facade-pattern", "adapter-pattern-vs-facade-decorator", "proxy-vs-decorator-pattern", "composite-pattern-tree", "flyweight-pattern-integer-cache"]),
    S("behavioral-patterns", "Pattern hành vi", "Behavioral patterns", "Strategy, Template Method, State, Chain of Responsibility, Command, Observer và pattern trong Spring.", "Strategy, Template Method, State, Chain of Responsibility, Command, Observer, and patterns in Spring.", ["strategy-pattern-spring", "template-method-vs-strategy", "state-pattern-vs-strategy", "chain-of-responsibility-filters", "command-pattern", "observer-pattern-pitfalls", "design-patterns-in-spring-and-overuse"]),
    S("clean-code", "Clean code và refactor", "Clean code and refactoring", "Đặt tên, độ phức tạp, xử lý lỗi nghiệp vụ và refactor code cũ.", "Naming, complexity, business errors and refactoring legacy code.", ["clean-code-naming-and-functions", "code-complexity-and-dry", "clean-exception-handling-business-errors", "refactoring-legacy-code-safely"]),
    S("architecture", "Kiến trúc ứng dụng", "Application architecture", "Layered, hexagonal, domain model và giữ quy tắc kiến trúc.", "Layered, hexagonal, domain models and enforcing architecture rules.", ["layered-architecture-entity-dto", "hexagonal-ports-and-adapters", "domain-model-vs-jpa-entity", "architecture-rules-enforcement"]),
    S("ddd", "DDD", "DDD", "Entity, value object, aggregate, bounded context và khi nào đừng dùng.", "Entities, value objects, aggregates, bounded contexts, and when not to.", ["ddd-entity-value-object-aggregate", "ddd-application-vs-domain-service", "ddd-bounded-context-integration", "avoid-overengineering-ddd-clean"]),
  ],
  "spring-boot": [
    S("ioc-beans", "IoC và bean", "IoC and beans", "DI, stereotype, component scan, inject, scope và vòng đời bean.", "DI, stereotypes, component scan, injection, scopes and the bean lifecycle.", ["ioc-vs-dependency-injection-spring", "spring-component-vs-bean-annotation", "spring-component-scan-base-package", "spring-constructor-injection-circular-dependency", "spring-multiple-beans-qualifier-primary", "spring-bean-scopes-singleton-thread-safety", "spring-bean-lifecycle-beanpostprocessor"]),
    S("boot-config", "Auto-configuration và cấu hình", "Auto-configuration and config", "Starter, auto-configuration, thứ tự property và lỗi khởi động.", "Starters, auto-configuration, property precedence and startup failures.", ["springbootapplication-and-starters", "spring-boot-auto-configuration-how-it-works", "spring-boot-property-precedence-configurationproperties", "spring-boot-startup-errors-debugging", "custom-spring-boot-starter-auto-configuration"]),
    S("web-mvc", "Spring MVC và xử lý lỗi", "Spring MVC and error handling", "Controller, mapping, @RestControllerAdvice, đường đi request, filter và upload file.", "Controllers, mappings, @RestControllerAdvice, the request path, filters, file upload.", ["spring-controller-vs-restcontroller", "spring-request-mapping-path-variable-request-param", "spring-responseentity-vs-responsestatus", "spring-restcontrolleradvice-exception-handling", "spring-mvc-dispatcherservlet-request-flow", "servlet-filter-vs-handlerinterceptor", "spring-file-upload-download-multipart"]),
    S("aop-proxy", "AOP, proxy và event", "AOP, proxies and events", "Advice chạy theo thứ tự nào, JDK proxy và CGLIB, event gắn với transaction.", "Advice ordering, JDK proxies and CGLIB, transaction-bound events.", ["spring-aop-concepts-advice-order", "spring-jdk-dynamic-proxy-vs-cglib", "spring-eventlistener-vs-transactional"]),
    S("jobs-ops", "Job nền và vận hành", "Scheduled jobs and operations", "@Scheduled, Actuator và metric với Micrometer.", "@Scheduled, Actuator and Micrometer metrics.", ["spring-scheduled-cron-fixedrate-fixeddelay", "spring-boot-actuator-endpoints-security", "spring-scheduled-pitfalls-thread-pool", "micrometer-metrics-cardinality-alerting"]),
  ],
  "jpa-hibernate": [
    S("setup-mapping", "Chọn công cụ và mapping cơ bản", "Choosing a tool and basic mapping", "JPA, JDBC hay MyBatis, khoá chính, quản lý schema và lưu enum.", "JPA, JDBC or MyBatis, primary keys, schema management and storing enums.", ["jpa-vs-hibernate-vs-jdbc-mybatis", "jpa-entity-id-generatedvalue-strategies", "jpa-ddl-auto-schema-migration", "enum-persistence-db-api"]),
    S("persistence-context", "Persistence context", "The persistence context", "First-level cache, trạng thái entity, dirty checking, flush và equals của entity.", "First-level cache, entity states, dirty checking, flush and entity equality.", ["jpa-persistence-context-first-level-cache", "jpa-entity-states-persist-merge", "jpa-dirty-checking-flush-commit", "jpa-entity-equals-hashcode"]),
    S("relationships", "Quan hệ giữa entity", "Entity relationships", "Owning side, cascade, many-to-many và kế thừa.", "Owning side, cascades, many-to-many and inheritance.", ["jpa-owning-side-mappedby", "jpa-cascade-remove-vs-orphan-removal", "jpa-many-to-many-vs-join-entity", "jpa-inheritance-strategies"]),
    S("spring-data-queries", "Spring Data: phân trang, DTO và truy vấn", "Spring Data: paging, DTOs and queries", "Pageable, trả DTO thay entity, derived query, JPQL và Specification.", "Pageable, DTOs instead of entities, derived queries, JPQL and Specifications.", ["spring-data-pagination-pageable", "jpa-entity-vs-dto-api-response", "spring-data-jpa-derived-query-jpql-modifying", "jpa-specification-dynamic-filtering"]),
    S("queries-performance", "Fetch và hiệu năng", "Fetching and performance", "LAZY/EAGER, N+1, open-session-in-view, JOIN FETCH và batch insert.", "LAZY vs EAGER, N+1, open-session-in-view, JOIN FETCH and batch inserts.", ["jpa-fetch-type-lazy-vs-eager", "jpa-n-plus-one-problem", "jpa-lazyinitializationexception-osiv", "jpa-entitygraph-vs-join-fetch", "jpa-batch-insert-identity-generation"]),
    S("mybatis", "MyBatis", "MyBatis", "Mapper, dynamic SQL, resultMap, N+1, batch insert, phân trang, transaction và cache.", "Mappers, dynamic SQL, resultMap, N+1, batch inserts, paging, transactions and caching.", ["mybatis-mapper-interface-proxy", "mybatis-dynamic-sql-xml-vs-annotation", "mybatis-resulttype-vs-resultmap", "mybatis-n-plus-one-nested-select", "mybatis-generated-keys-batch-insert", "mybatis-pagination-pagehelper-keyset", "mybatis-typehandler-enum-json", "mybatis-spring-transaction-sqlsessiontemplate", "mybatis-cursor-large-result-export", "mybatis-first-second-level-cache"]),
  ],
  "web-api": [
    S("http-network", "HTTP và TLS", "HTTP and TLS", "Một request HTTPS đi thế nào, TLS, HTTP cache, CORS, HTTP/2 và HTTP/3.", "How an HTTPS call travels, TLS, HTTP caching, CORS, HTTP/2 and HTTP/3.", ["what-happens-when-calling-https-url", "http-vs-https-tls-handshake", "http-caching-cache-control-etag", "cors-browser-vs-postman", "http2-http3-vs-http1"]),
    S("rest-design", "Thiết kế REST API", "REST API design", "Method, status code, idempotency key, URL, validate, version, job dài và lỗi API.", "Methods, status codes, idempotency keys, URLs, validation, versions, long jobs, API errors.", ["http-methods-get-post-put-delete", "http-status-codes-rest-api", "safe-vs-idempotent-http-methods", "put-vs-patch-rest-api", "idempotency-key-rest-api", "rest-resource-design-stateless", "bean-validation-request-dto", "rest-api-versioning-breaking-changes", "async-job-202-accepted-rest", "spring-api-error-response-design"]),
    S("protocols", "WebSocket, SSE, gRPC và GraphQL", "WebSocket, SSE, gRPC and GraphQL", "Đẩy realtime, gRPC và khi nào bỏ REST.", "Realtime push, gRPC, and when to leave REST.", ["http-vs-websocket", "realtime-push-websocket-sse", "grpc-how-it-works", "rest-vs-grpc-vs-graphql"]),
    S("failure-handling", "Mạng, timeout và quá tải", "Networking, timeouts and overload", "TCP, load balancer L4/L7, timeout theo chuỗi gọi, kết nối chết, 502/503/504 và Tomcat.", "TCP, L4/L7 load balancers, timeout budgets, stale connections, 502/503/504 and Tomcat.", ["tcp-time-wait-connection-reset", "l4-vs-l7-load-balancer", "timeout-budget-sync-service-calls", "stale-tcp-connections-after-db-failover", "server-overload-502-503-504", "tomcat-threads-connections-limits"]),
  ],
  testing: [
    S("unit-tests", "Unit test và mock", "Unit tests and mocks", "Test pyramid, test tốt trông thế nào, mock/stub/spy và coverage.", "The test pyramid, good tests, mocks/stubs/spies and coverage.", ["test-pyramid-what-to-unit-test", "unit-test-aaa-junit5", "mock-stub-spy-mockito", "test-coverage-vs-test-quality"]),
    S("integration-tests", "Test với Spring và database", "Testing with Spring and a database", "Slice test, Testcontainers và bộ test chạy chậm.", "Slice tests, Testcontainers and slow test suites.", ["spring-boot-slice-tests", "testcontainers-vs-h2-integration-tests", "slow-spring-boot-test-suite"]),
    S("performance-tests", "Test hiệu năng", "Performance testing", "Load, stress, soak test và tìm điểm nghẽn throughput.", "Load, stress and soak tests, and finding the throughput bottleneck.", ["load-stress-soak-test-types", "throughput-bottleneck-investigation"]),
  ],
  "sql-queries": [
    S("sql-basics", "SQL cơ bản", "SQL basics", "DDL/DML, khoá, thứ tự thực thi, GROUP BY, UNION và view.", "DDL/DML, keys, execution order, GROUP BY, UNION and views.", ["sql-ddl-dml-delete-truncate-drop", "primary-key-vs-unique-key", "sql-logical-query-processing-order", "where-vs-having-group-by", "sql-union-vs-union-all", "sql-view-vs-materialized-view"]),
    S("joins-subqueries", "JOIN, NULL và subquery", "JOINs, NULLs and subqueries", "Các loại JOIN, ON với WHERE, fan-out, bẫy NULL, EXISTS và IN.", "JOIN types, ON vs WHERE, fan-out, NULL traps, EXISTS vs IN.", ["sql-join-types-inner-left-self", "count-star-vs-count-column", "sql-subquery-types-correlated", "left-join-filter-on-vs-where", "join-fan-out-aggregation-wrong-sum", "sql-null-pitfalls-not-in-avg", "exists-vs-in-vs-join-subquery"]),
    S("window-cte-classics", "Window function, CTE và bài kinh điển", "Window functions, CTEs and classic queries", "ROW_NUMBER, CTE, lương cao thứ N, top-N mỗi nhóm, dòng trùng, cây.", "ROW_NUMBER, CTEs, Nth salary, top-N per group, duplicates, trees.", ["window-function-vs-group-by", "cte-vs-subquery-materialization", "sql-second-highest-salary", "sql-top-n-per-group", "sql-find-delete-duplicate-rows", "recursive-cte-tree-hierarchy"]),
    S("indexes", "Index", "Indexes", "B+tree, sargable, composite, covering, clustered và thêm index lên bảng lớn.", "B+trees, sargability, composite, covering, clustered, indexing big tables.", ["how-database-index-works-btree", "why-index-not-used-sargable-query", "composite-index-leftmost-prefix", "covering-index-and-scan-types", "clustered-index-vs-heap-table", "how-to-choose-indexes", "postgresql-index-types-gin-gist-brin", "add-index-on-large-production-table"]),
    S("query-tuning", "Đọc plan và tối ưu truy vấn", "Reading plans and tuning queries", "EXPLAIN, ước lượng dòng, thuật toán join, phân trang, query chậm và tìm kiếm trên bảng lớn.", "EXPLAIN, row estimates, join algorithms, paging, slow queries and search on big tables.", ["explain-vs-explain-analyze", "planner-row-estimate-statistics", "join-algorithms-nested-loop-hash-merge", "offset-vs-keyset-pagination", "slow-query-investigation-sql", "slow-search-pagination-large-table", "query-fast-in-psql-slow-in-java"]),
    S("connection-pool", "Connection pool", "Connection pools", "HikariCP, cạn pool và chọn kích thước pool.", "HikariCP, pool exhaustion and pool sizing.", ["connection-pool-why-hikaricp", "hikaricp-connection-timeout-pool-exhaustion", "hikaricp-pool-sizing"]),
  ],
  "data-modeling": [
    S("schema-basics", "Thiết kế schema", "Schema design", "Quy trình, chuẩn hoá, khoá ngoại, ràng buộc, kiểu dữ liệu, khoá chính.", "Process, normalization, foreign keys, constraints, types, primary keys.", ["database-normalization-1nf-2nf-3nf", "sql-data-types-money-int-varchar", "foreign-keys-and-relationship-tables", "database-constraints-vs-app-validation", "uuid-vs-auto-increment-primary-key", "data-modeling-process-new-feature"]),
    S("schema-patterns", "Mẫu schema và đổi schema", "Schema patterns and changes", "Audit, soft delete, đa ngôn ngữ, phi chuẩn hoá, cột JSON, ALTER online và xoá hàng triệu dòng.", "Audit, soft delete, translations, denormalizing, JSON columns, online ALTER, deleting millions of rows.", ["multi-language-content-schema", "audit-columns-soft-delete-triggers", "when-to-denormalize-sql-schema", "json-column-vs-relational-columns", "online-ddl-schema-migration-production", "delete-millions-rows-safely-production"]),
    S("time-data", "Lưu ngày giờ", "Storing dates and times", "timestamptz, Jackson/JDBC lệch giờ và lịch hẹn lặp lại.", "timestamptz, Jackson/JDBC time bugs and recurring appointments.", ["timestamp-vs-datetime-timestamptz", "java-time-api-serialization-jackson", "future-appointments-timezone-recurring"]),
    S("domain-cases", "Bài thiết kế theo nghiệp vụ", "Domain design cases", "Bộ đếm, đặt phòng, đặt vé máy bay, sổ cái ghi kép và multi-tenant.", "Counters, room and flight booking, double-entry ledgers and multi-tenancy.", ["atomic-counters-and-aggregated-metrics", "homestay-booking-prevent-double-booking", "flight-booking-schema-seat-inventory", "booking-system-data-model", "multi-tenant-database-isolation-models", "double-entry-ledger-design"]),
    S("replication-ha", "Replica, failover và backup", "Replicas, failover and backups", "Replication lag, read-your-writes, failover và PITR.", "Replication lag, read-your-writes, failover and PITR.", ["primary-replica-replication-lag", "read-your-writes-replica-routing-spring", "database-failover-backup-pitr"]),
    S("partition-sharding", "Partition và sharding", "Partitioning and sharding", "Partition bảng, khi nào shard, chọn shard key và resharding.", "Table partitioning, when to shard, shard keys and resharding.", ["partition-vs-sharding", "table-partitioning-pitfalls", "shard-key-selection-cross-shard-queries", "db-sharding-consistent-hashing-resharding"]),
    S("choose-database", "Chọn loại database", "Choosing a database", "SQL hay NoSQL, ACID/BASE/CAP, B-tree, LSM và columnar.", "SQL or NoSQL, ACID/BASE/CAP, B-trees, LSM and columnar.", ["sql-vs-nosql-vs-newsql-choice", "acid-vs-base-cap-database", "btree-lsm-columnar-storage-engines"]),
    S("elasticsearch", "Elasticsearch", "Elasticsearch", "Inverted index, truy vấn bool, đồng bộ từ DB và reindex.", "Inverted indexes, bool queries, syncing from the DB, reindexing.", ["elasticsearch-inverted-index-text-keyword", "elasticsearch-bool-filter-nested-refresh", "sync-database-to-elasticsearch", "elasticsearch-reindex-analyzer-shard-count"]),
  ],
  transactions: [
    S("acid-isolation", "ACID và isolation", "ACID and isolation", "ACID, isolation level, MVCC, lost update và write skew.", "ACID, isolation levels, MVCC, lost updates and write skew.", ["acid-transaction-properties", "isolation-levels-read-anomalies", "mvcc-read-view-innodb-postgresql", "lost-update-write-skew-serializable"]),
    S("database-locks", "Khoá trong database", "Database locks", "Shared/exclusive, gap lock, deadlock và SKIP LOCKED.", "Shared/exclusive locks, gap locks, deadlocks and SKIP LOCKED.", ["innodb-shared-exclusive-intention-locks", "innodb-gap-lock-next-key-lock", "database-deadlock-prevention", "select-for-update-skip-locked"]),
    S("concurrency-control", "Chống tranh chấp dữ liệu", "Handling concurrent writes", "Check-then-act, optimistic/pessimistic lock, version và chống bán trùng ghế.", "Check-then-act, optimistic vs pessimistic locks, versions and no double-selling.", ["check-then-act-race-get-or-create", "optimistic-vs-pessimistic-locking", "optimistic-locking-version-column", "jpa-lock-mode-types-pessimistic-write", "concurrent-seat-booking-no-double-sell"]),
    S("spring-transactional", "@Transactional và transaction dài", "@Transactional and long transactions", "Self-invocation, propagation và transaction dài làm chậm cả DB.", "Self-invocation, propagation and long transactions that stall the DB.", ["transactional-self-invocation-rollback-rules", "long-transaction-harm-idle-in-transaction", "transactional-propagation-requires-new-nested", "long-transaction-incident-timeouts"]),
  ],
  "system-design": [
    S("approach", "Cách đi một vòng system design", "Running a system design round", "Hỏi lại đề, NFR, phân tích đánh đổi và bảo vệ thiết kế.", "Clarifying, NFRs, trade-off analysis and defending the design.", ["system-design-interview-first-10-minutes", "functional-vs-non-functional-requirements", "prioritize-nfr-wallet-vs-social-network", "trade-off-analysis-like-senior", "defend-design-trade-offs-in-interview"]),
    S("building-blocks", "Thành phần hạ tầng", "Building blocks", "Load balancer, CDN, API gateway và khi nào không cache.", "Load balancers, CDNs, API gateways and when not to cache.", ["load-balancer-how-it-works", "cdn-how-it-works", "api-gateway-vs-load-balancer", "when-not-to-use-cache"]),
    S("estimation", "Ước lượng capacity", "Capacity estimation", "QPS, downtime, Little's Law và từ con số ra quyết định.", "QPS, downtime, Little's Law, and turning numbers into decisions.", ["back-of-envelope-qps-and-downtime", "littles-law-capacity-estimation", "estimation-to-design-decisions"]),
    S("scale-reliability", "Scale, độ trễ và availability", "Scale, latency and availability", "Scale up/out, p99, CAP, tối ưu service chậm và chống quá tải.", "Scaling up or out, p99, CAP, fixing slow services, overload protection.", ["scale-up-vs-scale-out", "p99-latency-vs-average", "cap-theorem-in-system-design", "slow-service-optimization-order", "availability-99-5-to-99-95", "overload-protection-traffic-spike"]),
    S("classic-designs", "Bài thiết kế kinh điển", "Classic design problems", "URL shortener, chat, news feed, thông báo và chuyển tiền ví điện tử.", "URL shortener, chat, news feed, notifications and wallet transfers.", ["design-url-shortener", "chat-websocket-vs-polling", "news-feed-fan-out-on-write-vs-read", "url-shortener-unguessable-unique-codes", "design-chat-system-discord", "news-feed-celebrity-and-read-path", "design-notification-system", "design-e-wallet-money-transfer"]),
  ],
  microservices: [
    S("boundaries", "Tách service", "Drawing service boundaries", "Khi nào tách, nguyên tắc thiết kế, database riêng và tách dần monolith.", "When to split, design principles, database per service, strangler fig.", ["monolith-vs-microservices-tradeoffs", "microservice-design-principles", "microservice-boundaries-database-per-service", "strangler-fig-monolith-migration"]),
    S("communication", "Giao tiếp giữa service", "Service communication", "Sync hay async, event-driven, CQRS, discovery, gateway, config và auth.", "Sync or async, event-driven, CQRS, discovery, gateway, config and auth.", ["sync-vs-async-service-communication", "service-discovery-eureka-vs-kubernetes", "api-gateway-spring-cloud-gateway", "spring-cloud-config-runtime-refresh", "event-driven-architecture-pros-cons", "cqrs-pattern-when-to-use", "microservices-authentication-authorization"]),
    S("resilience", "Chịu lỗi", "Resilience", "Timeout, retry, circuit breaker, bulkhead và idempotency.", "Timeouts, retries, circuit breakers, bulkheads and idempotency.", ["timeout-retry-backoff-jitter", "idempotency-distributed-systems", "circuit-breaker-bulkhead-cascading-failure", "idempotency-key-external-call-timeout"]),
    S("distributed-transactions", "Transaction phân tán", "Distributed transactions", "2PC, saga và TCC.", "2PC, sagas and TCC.", ["two-phase-commit-drawbacks", "saga-orchestration-vs-choreography", "saga-isolation-semantic-lock-tcc"]),
    S("integrations", "Tích hợp bên thứ ba và thanh toán", "Third-party and payment integrations", "Adapter, webhook, IPN và đối soát thanh toán.", "Adapters, webhooks, IPN and payment reconciliation.", ["third-party-api-integration-adapter", "webhook-handler-security-ordering", "payment-ipn-vs-return-url", "payment-reconciliation-late-ipn"]),
    S("distributed-jobs", "Job chạy trên nhiều instance", "Jobs across many instances", "ShedLock, Quartz, lease và fencing token.", "ShedLock, Quartz, leases and fencing tokens.", ["distributed-scheduled-jobs-quartz-shedlock", "distributed-batch-job-lease-fencing"]),
  ],
  "caching-redis": [
    S("cache-basics", "Cache cơ bản", "Caching basics", "Cache ở đâu, cache-aside, @Cacheable, TTL, chiến lược ghi và cache nhiều tầng.", "Where to cache, cache-aside, @Cacheable, TTLs, write strategies, multi-level caches.", ["what-is-cache-where-to-cache", "cache-aside-pattern", "cache-ttl-too-short-too-long", "spring-cache-cacheable-redis", "cache-write-strategies", "multi-level-cache-local-redis"]),
    S("redis-core", "Redis bên trong", "Redis internals", "Kiểu dữ liệu, đơn luồng, TTL và eviction, persistence, pipeline và Lua.", "Data types, single thread, TTL and eviction, persistence, pipelines, Lua.", ["redis-use-cases-data-structures", "why-redis-single-threaded-fast", "redis-vs-memcached", "redis-ttl-expiration-eviction", "redis-persistence-rdb-aof", "redis-pipeline-transaction-lua"]),
    S("cache-failures", "Nhất quán và sự cố cache", "Consistency and cache failures", "Xoá hay update cache, race với DB, avalanche, breakdown, penetration.", "Delete or update, races with the DB, avalanche, breakdown, penetration.", ["cache-invalidation-delete-vs-update", "cache-avalanche-breakdown", "cache-penetration-bloom-filter", "cache-db-consistency-race"]),
    S("redis-patterns", "Lock, đếm, rate limit và hàng đợi", "Locks, counters, rate limits and queues", "Distributed lock, fencing token, rate limiter, bộ đếm và Redis làm queue.", "Distributed locks, fencing tokens, rate limiters, counters, Redis as a queue.", ["redis-distributed-lock-basics", "rate-limiting-algorithms", "redis-queue-streams-vs-kafka", "redis-lock-fencing-token", "redis-distributed-rate-limiter", "redis-counters-at-scale"]),
    S("redis-ops", "Vận hành Redis", "Running Redis", "Sentinel, Cluster, hot key và big key.", "Sentinel, Cluster, hot keys and big keys.", ["redis-replication-sentinel-cluster", "redis-latency-hot-key-big-key"]),
  ],
  "messaging-kafka": [
    S("messaging-basics", "Message broker cơ bản", "Message broker basics", "Vì sao cần broker, queue và pub/sub, delivery semantics, Kafka hay RabbitMQ.", "Why a broker, queues vs pub/sub, delivery semantics, Kafka or RabbitMQ.", ["why-message-broker", "queue-vs-pubsub-push-pull", "messaging-delivery-semantics", "kafka-vs-rabbitmq-choosing-broker"]),
    S("kafka-core", "Topic, partition và consumer group", "Topics, partitions and consumer groups", "Offset, key và partition, consumer group, vì sao Kafka nhanh, số partition.", "Offsets, keys and partitions, consumer groups, speed, partition count.", ["kafka-topic-partition-offset", "kafka-message-key-partitioning", "kafka-consumer-group-basics", "why-kafka-is-fast", "kafka-partition-count-sizing"]),
    S("producer", "Producer không mất tin", "Producers that don't lose messages", "send() bên trong, acks và idempotent producer, ISR và high watermark.", "Inside send(), acks and idempotent producers, ISR and the high watermark.", ["kafka-producer-send-batching", "kafka-producer-no-message-loss-config", "kafka-isr-high-watermark-durability"]),
    S("consumer", "Consumer, offset và rebalance", "Consumers, offsets and rebalances", "Commit offset, max.poll, thứ tự, consumer lag và rebalance.", "Offset commits, max.poll, ordering, consumer lag and rebalancing.", ["kafka-offset-commit-strategies", "kafka-consumer-liveness-max-poll", "kafka-ordering-guarantees", "kafka-consumer-lag-scaling", "kafka-rebalance-protocols"]),
    S("reliable-processing", "Xử lý tin an toàn", "Processing messages safely", "Retry và DLQ, outbox, consumer idempotent và exactly-once.", "Retries and DLQs, the outbox, idempotent consumers and exactly-once.", ["idempotent-kafka-consumer", "kafka-dual-write-outbox", "kafka-poison-pill-retry-dlq", "kafka-transactions-exactly-once"]),
  ],
  devops: [
    S("git", "Git", "Git", "Commit và branch bên trong, pull, merge, rebase, hoàn tác và chiến lược nhánh.", "Commits and branches inside, pull, merge, rebase, undo, branching strategy.", ["git-object-model-commit-branch", "git-clone-fetch-pull-rebase", "git-push-rejected-fix", "git-reset-revert-reflog-undo", "git-cherry-pick-usage", "git-merge-vs-rebase", "git-branching-strategy-trunk-vs-gitflow"]),
    S("docker", "Docker", "Docker", "Container, image, lệnh hằng ngày, Dockerfile, network, port, volume, Compose.", "Containers, images, daily commands, Dockerfiles, networks, ports, volumes, Compose.", ["container-vs-virtual-machine", "docker-image-container-registry", "docker-common-commands", "dockerfile-basics-instructions", "docker-network-drivers-dns", "docker-port-mapping-publish", "docker-volumes-bind-mounts", "docker-compose-when-to-use", "dockerfile-spring-boot-best-practices"]),
    S("proxy", "Proxy và Nginx", "Proxies and Nginx", "Reverse proxy và vì sao đặt Nginx trước Spring Boot.", "Reverse proxies and why Nginx sits in front of Spring Boot.", ["reverse-proxy-vs-forward-proxy", "nginx-in-front-of-spring-boot"]),
    S("kubernetes", "Kubernetes", "Kubernetes", "Pod, Service, probe, DNS, requests/limits và pod bị OOMKilled.", "Pods, Services, probes, DNS, requests/limits and OOMKilled pods.", ["kubernetes-pod-deployment-service", "kubernetes-readiness-liveness-probes", "kubernetes-service-discovery-dns", "kubernetes-requests-limits-jvm-hpa", "jvm-container-crashloop-oomkilled-debug"]),
    S("observability", "Log, metric và trace", "Logs, metrics and traces", "Log level, traceId, distributed tracing, log tập trung, OpenTelemetry và gỡ API chậm.", "Log levels, trace IDs, distributed tracing, central logging, OpenTelemetry, slow APIs.", ["logging-levels-stdout-structured", "traceid-mdc-request-logging", "distributed-tracing-trace-span-propagation", "centralized-logging-elk-architecture", "logs-metrics-traces-incident-debug", "opentelemetry-sampling-and-async-propagation"]),
    S("delivery", "CI/CD và deploy", "CI/CD and deployment", "Pipeline, 12-factor, canary, deploy không downtime, migration và secret.", "Pipelines, 12-factor, canary, zero-downtime deploys, migrations, secrets.", ["ci-cd-pipeline-stages-spring-boot", "twelve-factor-app-spring-boot", "blue-green-vs-canary-deployment", "zero-downtime-rolling-update-graceful-shutdown", "db-migration-during-rolling-deploy", "secrets-management-ci-kubernetes"]),
  ],
  security: [
    S("foundations", "Nền tảng bảo mật", "Security foundations", "401/403, hash, mã hoá, chữ ký, lưu mật khẩu và mã hoá cột PII.", "401 vs 403, hashing, encryption, signing, passwords, encrypting PII.", ["authentication-vs-authorization-401-403", "encoding-hashing-encryption-signing", "password-storage-bcrypt-argon2", "hmac-vs-digital-signature", "aes-gcm-encrypt-pii-column"]),
    S("web-attacks", "Lỗ hổng web", "Web vulnerabilities", "SQL injection, XSS, CSRF và OWASP Top 10.", "SQL injection, XSS, CSRF and the OWASP Top 10.", ["sql-injection-prevention-java", "xss-vs-csrf-and-csp", "csrf-protection-when-to-disable", "owasp-top-10-spring-boot"]),
    S("sessions-tokens", "Session, cookie và JWT", "Sessions, cookies and JWTs", "Session hay JWT, lưu token ở SPA, refresh token và thu hồi JWT.", "Sessions or JWTs, SPA token storage, refresh tokens, revoking JWTs.", ["cookie-session-token-differences", "jwt-structure-resource-server", "session-vs-jwt-authentication", "spa-token-storage-cookie-flags", "refresh-token-rotation-reuse-detection", "jwt-revocation-logout-all-devices"]),
    S("spring-security-oauth", "Spring Security, OAuth2 và SSO", "Spring Security, OAuth2 and SSO", "Filter chain, đăng nhập JWT, kiểm JWT ở resource server, OAuth2/OIDC và SSO.", "The filter chain, JWT login, resource-server checks, OAuth2/OIDC and SSO.", ["spring-security-filter-chain-jwt-filter", "spring-security-jwt-login-end-to-end", "oauth2-vs-oidc-authorization-code-pkce", "resource-server-jwt-validation-checklist", "sso-logout-account-linking"]),
    S("authorization", "Phân quyền", "Authorization", "RBAC, permission và lỗi IDOR.", "RBAC, permissions and IDOR.", ["rbac-abac-permission-checks", "idor-object-level-authorization"]),
    S("service-to-service", "Service gọi service", "Service-to-service security", "mTLS, ký request, chống replay và xoay secret.", "mTLS, request signing, replay protection and secret rotation.", ["mtls-service-to-service-authentication", "webhook-replay-protection-secret-rotation"]),
  ],
  "ai-llm": [
    S("basics", "LLM cơ bản cho backend", "LLM basics for backend developers", "Function calling, RAG, prompt injection và ước lượng chi phí token.", "Function calling, RAG, prompt injection and estimating token cost.", ["function-calling-who-executes-tools", "what-is-rag-and-when-pgvector-is-enough", "prompt-injection-what-and-why", "llm-cost-estimation-tokens"]),
    S("llm-calls", "Gọi LLM trong production", "Calling LLMs in production", "Timeout, streaming, provider sập và giảm p99.", "Timeouts, streaming, provider outages and cutting p99.", ["llm-streaming-sse-vs-async-job", "llm-call-timeout-retry-deadline", "llm-reduce-latency-p99", "llm-provider-outage-fallback"]),
    S("cost-observability", "Chi phí và đo đạc", "Cost and observability", "Đo gì, prompt caching, hoá đơn tăng vọt và PII trong log.", "What to measure, prompt caching, bill spikes, PII in logs.", ["llm-call-what-to-measure", "prompt-caching-prefix-cache-miss", "llm-cost-spike-investigation", "llm-prompt-content-logging-pii"]),
    S("agents-tools", "Tool của agent", "Agent tools", "Tool idempotent và phân quyền tool theo least privilege.", "Idempotent tools and least-privilege tool permissions.", ["agent-tool-idempotency-double-refund", "agent-tool-authorization-least-privilege"]),
    S("rag-search", "Tìm kiếm cho RAG", "Search for RAG", "Hybrid search, PostgreSQL hay Elasticsearch, lọc quyền trong truy vấn.", "Hybrid search, PostgreSQL or Elasticsearch, permission filtering in the query.", ["hybrid-search-and-reciprocal-rank-fusion", "hybrid-search-postgres-or-elasticsearch", "rag-permission-filtering-in-query"]),
    S("testing-llm", "Kiểm thử tính năng LLM", "Testing LLM features", "Test output tự do, LLM-as-judge và chặn hồi quy prompt trong CI.", "Testing free-form output, LLM-as-judge and prompt regression gates.", ["how-to-test-llm-output", "llm-as-judge-trust-and-calibration", "prompt-regression-ci-gate-and-model-alias"]),
    S("ai-written-code", "Làm việc với code AI viết", "Working with AI-written code", "Duyệt PR của agent, test AI viết, refactor sai và quy ước cho agent.", "Reviewing agent PRs, AI-written tests, broken refactors, agent conventions.", ["ai-written-tests-mutation-testing", "ai-refactor-lost-transaction", "reviewing-ai-generated-pr", "where-to-enforce-conventions-for-agents", "agent-disables-flaky-tests"]),
  ],
  behavioral: [
    S("new-work", "Bắt đầu việc mới", "Starting something new", "Làm quen codebase có sẵn và nhận tính năng chưa biết làm.", "Ramping up on a codebase and taking on an unfamiliar feature.", ["unfamiliar-feature-how-to-start", "ramp-up-on-existing-codebase"]),
    S("project-stories", "Kể về dự án", "Project stories", "Giới thiệu dự án, vai trò, khó khăn lớn nhất, quy mô và nếu làm lại.", "Introducing a project, your role, the hardest problem, scale and hindsight.", ["introduce-your-recent-project", "your-role-in-the-project", "pet-project-end-to-end-wallet", "biggest-technical-challenge-star", "memorable-bug-debugging-story", "system-scale-users-rps-data", "what-would-you-change-in-hindsight"]),
    S("code-review", "Code review", "Code review", "Chuẩn bị PR, review nhìn gì và để review không thành nút cổ chai.", "Preparing a PR, what to look for, keeping review from becoming a bottleneck.", ["code-review-purpose-pr-preparation", "code-review-what-to-look-for", "code-review-bottleneck-automation"]),
    S("incidents", "Sự cố production", "Production incidents", "15 phút đầu của sự cố và postmortem.", "The first 15 minutes of an incident and the postmortem.", ["blameless-postmortem-action-items", "incident-response-first-15-minutes"]),
    S("estimation", "Ước lượng, deadline và đánh đổi", "Estimates, deadlines and trade-offs", "Ước lượng khi còn ẩn số, deadline với PM, bảo vệ kiến trúc trước business.", "Estimating under uncertainty, deadlines with a PM, defending architecture to the business.", ["estimating-feature-work", "deadline-pressure-estimate-communication", "architecture-tradeoffs-with-business"]),
    S("people", "Làm việc với người", "Working with people", "Bất đồng thiết kế, góp ý thẳng, onboard và mentor.", "Design disagreements, hard feedback, onboarding and mentoring.", ["giving-critical-feedback-engineer", "onboarding-new-developer", "handling-technical-disagreement", "mentoring-story-star"]),
  ],
};

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/content/interview");

// Thay hoặc chèn một dòng `key: value` trong frontmatter (sau dòng `after` nếu chưa có).
function setField(front, key, value, after) {
  const line = `${key}: ${value}`;
  const re = new RegExp(`^${key}:.*$`, "m");
  if (re.test(front)) return front.replace(re, line);
  const anchor = new RegExp(`^${after}:.*$`, "m");
  if (!anchor.test(front)) throw new Error(`no ${after}: in frontmatter`);
  return front.replace(anchor, (match) => `${match}\n${line}`);
}

function rewrite(file, edit) {
  const text = fs.readFileSync(file, "utf8");
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) throw new Error(`no frontmatter: ${file}`);
  fs.writeFileSync(file, `---\n${edit(match[1])}\n---\n${text.slice(match[0].length)}`);
}

const yamlString = (value) => JSON.stringify(value);

function apply() {
  const errors = [];
  for (const locale of ["vi", "en"]) {
    for (const topic of fs.readdirSync(path.join(ROOT, locale))) {
      const dir = path.join(ROOT, locale, topic);
      if (!fs.statSync(dir).isDirectory()) continue;
      const subtopics = SUBTOPICS[topic];
      if (!subtopics) {
        errors.push(`${locale}/${topic}: chưa có chủ đề con`);
        continue;
      }
      const files = fs.readdirSync(dir).filter((file) => file.endsWith(".md") && file !== "_index.md").map((file) => file.slice(0, -3));
      const assigned = subtopics.flatMap((sub) => sub.q);
      const dupes = assigned.filter((slug, index) => assigned.indexOf(slug) !== index);
      const missing = files.filter((slug) => !assigned.includes(slug));
      const unknown = assigned.filter((slug) => !files.includes(slug));
      const LEVEL = { junior: 0, mid: 1, senior: 2 };
      const levelOf = (slug) => LEVEL[fs.readFileSync(path.join(dir, `${slug}.md`), "utf8").match(/^level:\s*(\w+)/m)?.[1]] ?? 1;
      for (const sub of subtopics) {
        const levels = sub.q.filter((slug) => files.includes(slug)).map(levelOf);
        if (levels.some((level, index) => index > 0 && level < levels[index - 1])) errors.push(`${locale}/${topic}/${sub.id}: chưa đi từ Junior → Middle → Senior`);
      }
      if (dupes.length || missing.length || unknown.length) {
        errors.push(`${locale}/${topic}: trùng [${dupes}] thiếu [${missing}] không tồn tại [${unknown}]`);
        continue;
      }
      subtopics.forEach((sub, si) =>
        sub.q.forEach((slug, qi) =>
          rewrite(path.join(dir, `${slug}.md`), (front) => setField(setField(front, "order", (si + 1) * 100 + (qi + 1) * 10, "level"), "subtopic", sub.id, "order")),
        ),
      );
      rewrite(path.join(dir, "_index.md"), (front) => {
        const kept = front.replace(/\nsubtopics:[\s\S]*$/, "");
        const list = subtopics.map((sub) => `  - id: ${sub.id}\n    title: ${yamlString(sub[locale])}\n    description: ${yamlString(locale === "vi" ? sub.viDesc : sub.enDesc)}`).join("\n");
        return `${kept}\nsubtopics:\n${list}`;
      });
    }
  }
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  console.log("ok");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) apply();
