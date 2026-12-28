// Lộ trình "Học từ số 0" (/roadmap/ và /learn/<slug>/): thứ tự chặng và bài. Nội dung từng bài: src/content/learn/{vi,en}/<slug>.md
// (tên bài, mục tiêu, số phút nằm ở frontmatter). Người học chỉ biết những gì các bài phía trên đã dạy, nên đổi thứ tự thì đọc lại bài.
//   exercise   bài Java có máy chấm (apps/api/src/main/resources/exercises/<slug>)
//   sql        bài SQL chạy trong trình duyệt (src/content/sql-practice/exercises/<slug>.md)
//   questions  câu phỏng vấn cùng ý, dạng "chủ đề/slug", hiện ở cuối bài
//   posts      bài viết sâu hơn, đọc thêm sau
import type { Locale } from "../lib/i18n";

export type LearnLesson = { slug: string; exercise?: string; sql?: string; questions?: string[]; posts?: string[] };
export type LearnStage = {
  id: string;
  title: Record<Locale, string>;
  // Học xong tự làm được gì: một việc kiểm được bằng mắt.
  outcome: Record<Locale, string>;
  // Vì sao chặng này đứng ở đây.
  why: Record<Locale, string>;
  hours: number;
  lessons: LearnLesson[];
};

export const learnStages: LearnStage[] = [
  {
    id: "java-co-ban",
    title: { vi: "Java cơ bản", en: "Java basics" },
    outcome: { vi: "Tự viết trò đoán số: nhập, tính, rẽ nhánh, lặp", en: "Write a number guessing game: input, maths, choices, loops" },
    why: { vi: "Mọi thứ phía sau đều là biến, điều kiện, vòng lặp và hàm ghép lại.", en: "Everything later is built from variables, conditions, loops and methods." },
    hours: 12,
    lessons: [
      { slug: "chuong-trinh-dau-tien", exercise: "hoc-in-loi-chao", questions: ["java-core/jdk-jre-jvm-and-how-java-runs"] },
      { slug: "bien-va-kieu-du-lieu", exercise: "hoc-bien-hoa-don", questions: ["java-core/java-primitive-types-and-default-values"], posts: ["bien-va-kieu-du-lieu-java"] },
      { slug: "nhap-va-tinh", exercise: "hoc-chia-tien-an", questions: ["java-core/java-arithmetic-operators-pitfalls", "java-core/java-integer-overflow"], posts: ["toan-tu-va-re-nhanh-java"] },
      { slug: "re-nhanh-if", exercise: "hoc-gia-ve-xe" },
      { slug: "chon-voi-switch", exercise: "hoc-so-ngay-trong-thang" },
      { slug: "vong-lap-for", exercise: "hoc-bang-cuu-chuong" },
      { slug: "vong-lap-while", exercise: "hoc-gui-tiet-kiem", questions: ["java-core/java-loops-break-continue-return"] },
      { slug: "ham", exercise: "hoc-ham-phi-ship", questions: ["java-core/java-pass-by-value", "java-core/java-stack-vs-heap-memory"], posts: ["java-co-ban-phan-2"] },
      { slug: "mang", exercise: "hoc-diem-cao-nhat", questions: ["java-core/java-arrays-length-compare-copy"], posts: ["mang-va-chuoi-java"] },
      { slug: "chuoi", exercise: "hoc-che-so-dien-thoai", questions: ["java-core/java-double-equals-vs-equals", "java-core/java-string-immutability-string-pool"] },
      { slug: "doc-loi-va-debug", exercise: "hoc-sua-ba-loi" },
      { slug: "cai-may", posts: ["java-co-ban"], questions: ["java-core/java-lts-versions-and-distributions"] },
      { slug: "du-an-doan-so", exercise: "hoc-du-an-doan-so" },
      { slug: "so-on-java-co-ban" },
    ],
  },
  {
    id: "oop",
    title: { vi: "Object và thư viện Java", en: "Objects and the Java library" },
    outcome: { vi: "Tự viết Sổ chi tiêu chạy trên máy, lưu ra file, báo lỗi rõ ràng", en: "Write an expense tracker that runs on your machine, saves to a file and reports errors clearly" },
    why: { vi: "Spring Boot toàn là object gọi object. Chưa chắc phần này thì Spring trông như phép thuật.", en: "Spring Boot is objects calling objects. Without this part it looks like magic." },
    hours: 22,
    lessons: [
      { slug: "class-va-object", exercise: "hoc-class-khoan-chi", questions: ["oop-design/java-class-object-constructor"], posts: ["lap-trinh-huong-doi-tuong"] },
      { slug: "constructor-va-this", exercise: "hoc-constructor-the-thu-vien", questions: ["oop-design/java-object-initialization-order"] },
      { slug: "tham-chieu-va-null", exercise: "hoc-hai-bien-mot-object", questions: ["java-core/java-pass-by-value", "java-core/java-stack-vs-heap-memory"] },
      { slug: "dong-goi", exercise: "hoc-dong-goi-vi-tien", questions: ["oop-design/java-access-modifiers-protected"], posts: ["ke-thua-dong-goi-va-da-hinh"] },
      { slug: "static-va-final", exercise: "hoc-static-ma-don", questions: ["oop-design/java-static-vs-instance-members"] },
      { slug: "record-va-enum", exercise: "hoc-record-nhom-chi", questions: ["java-core/java-record-vs-class", "java-core/java-enum-basics"], posts: ["java-17-21-record-sealed-pattern-matching"] },
      { slug: "interface-va-da-hinh", exercise: "hoc-interface-giam-gia", questions: ["oop-design/abstract-class-vs-interface", "oop-design/oop-four-pillars-java"], posts: ["abstract-class-va-interface"] },
      { slug: "ke-thua", exercise: "hoc-ke-thua-nhan-vien", questions: ["oop-design/composition-over-inheritance"] },
      { slug: "exception", exercise: "hoc-exception-doc-so-tien", questions: ["java-core/java-checked-vs-unchecked-exceptions"], posts: ["exception-trong-java"] },
      { slug: "list", exercise: "hoc-list-loc-khoan-chi", posts: ["java-collections-list-set-map"] },
      { slug: "map-va-set", exercise: "hoc-map-tong-theo-nhom", questions: ["collections-dsa/hashmap-internals", "java-core/equals-hashcode-contract"], posts: ["bat-bien-equals-hashcode-va-final"] },
      { slug: "generics", exercise: "hoc-generics-hop", questions: ["java-core/java-generics-purpose-and-generic-methods"], posts: ["generics-trong-java"] },
      { slug: "lambda", exercise: "hoc-lambda-loc-don", questions: ["java-core/functional-interface-lambda-method-reference"], posts: ["nested-class-va-lambda"] },
      { slug: "stream-va-optional", exercise: "hoc-stream-top-chi", questions: ["java-core/java-stream-pipeline-lazy-map-flatmap", "java-core/java-optional-best-practices"], posts: ["lambda-va-stream-api"] },
      { slug: "tien-va-ngay-gio", exercise: "hoc-tien-va-ngay", questions: ["java-core/bigdecimal-money-floating-point", "java-core/java-time-vs-legacy-date"], posts: ["wrapper-bigdecimal-va-string"] },
      { slug: "doc-ghi-file", questions: ["java-core/try-with-resources-suppressed-exceptions"] },
      { slug: "du-an-so-chi-tieu", exercise: "hoc-du-an-so-chi-tieu" },
      { slug: "so-on-oop" },
    ],
  },
  {
    id: "sql-va-git",
    title: { vi: "SQL và Git", en: "SQL and Git" },
    outcome: { vi: "Tạo bảng cho Sổ chi tiêu, viết câu JOIN và GROUP BY, đưa code lên GitHub", en: "Create the expense tracker's tables, write JOIN and GROUP BY queries, put your code on GitHub" },
    why: { vi: "File không chịu được nhiều người ghi cùng lúc. Database sinh ra cho việc đó, còn Git giữ lại mọi lần sửa code.", en: "A file cannot take many writers at once; a database can. Git keeps every change you make." },
    hours: 18,
    lessons: [
      { slug: "database-la-gi", sql: "learn-select-columns", posts: ["database"] },
      { slug: "loc-va-sap-xep", sql: "learn-where-order-limit", questions: ["sql-queries/sql-logical-query-processing-order"] },
      { slug: "tao-bang", sql: "learn-insert-category", questions: ["data-modeling/uuid-vs-auto-increment-primary-key", "data-modeling/sql-data-types-money-int-varchar"] },
      { slug: "them-sua-xoa", sql: "learn-update-price", questions: ["sql-queries/sql-ddl-dml-delete-truncate-drop"] },
      { slug: "noi-bang-join", sql: "learn-inner-join", questions: ["sql-queries/sql-join-types-inner-left-self"], posts: ["database-erd-join-group-by"] },
      { slug: "left-join-va-null", sql: "learn-left-join-null", questions: ["sql-queries/left-join-filter-on-vs-where", "sql-queries/sql-null-pitfalls-not-in-avg"] },
      { slug: "gom-nhom-group-by", sql: "learn-group-by-status", questions: ["sql-queries/where-vs-having-group-by"] },
      { slug: "thiet-ke-bang", questions: ["data-modeling/database-normalization-1nf-2nf-3nf", "data-modeling/foreign-keys-and-relationship-tables"], posts: ["quy-trinh-data-modeling-va-table-template"] },
      { slug: "index", questions: ["sql-queries/how-database-index-works-btree", "sql-queries/how-to-choose-indexes"], posts: ["index-ben-trong-b-tree-clustered-heap"] },
      { slug: "transaction", questions: ["transactions/acid-transaction-properties"], posts: ["transaction-isolation-locking"] },
      { slug: "git-luu-lich-su", questions: ["devops/git-object-model-commit-branch", "devops/git-reset-revert-reflog-undo"], posts: ["git"] },
      { slug: "git-nhanh", questions: ["devops/git-merge-vs-rebase", "devops/merge-conflict-resolution"], posts: ["git-branching-merge-rebase"] },
      { slug: "github-va-pull-request", questions: ["devops/feature-branch-flow-commit-messages", "behavioral/code-review-purpose-pr-preparation"], posts: ["code-review-hieu-qua"] },
      { slug: "so-on-sql-va-git" },
    ],
  },
  {
    id: "web-spring",
    title: { vi: "Web và Spring Boot", en: "The web and Spring Boot" },
    outcome: { vi: "API Sổ chi tiêu có đăng nhập, lưu PostgreSQL, trả lỗi đúng chuẩn", en: "An expense tracker API with login, PostgreSQL storage and proper error responses" },
    why: { vi: "Đã có Java, có SQL. Giờ cho hai thứ nói chuyện với trình duyệt qua HTTP.", en: "You have Java and SQL. Now let them talk to a browser over HTTP." },
    hours: 34,
    lessons: [
      { slug: "web-chay-the-nao", exercise: "hoc-doc-request-http", questions: ["web-api/what-happens-when-calling-https-url", "web-api/http-methods-get-post-put-delete"], posts: ["web-va-rest-api"] },
      { slug: "json-va-rest", questions: ["web-api/rest-resource-design-stateless", "web-api/http-status-codes-rest-api"], posts: ["thiet-ke-rest-api-spring-boot"] },
      { slug: "maven" },
      { slug: "spring-boot-dau-tien", questions: ["spring-boot/spring-vs-spring-boot-difference", "spring-boot/spring-boot-auto-configuration-how-it-works"], posts: ["spring-boot-auto-configuration-va-vong-doi"] },
      { slug: "nhan-du-lieu-tu-request", exercise: "hoc-tim-ham-theo-duong-dan", questions: ["spring-boot/spring-request-mapping-path-variable-request-param", "spring-boot/spring-controller-vs-restcontroller"] },
      { slug: "dependency-injection", questions: ["spring-boot/ioc-vs-dependency-injection-spring", "spring-boot/spring-constructor-injection-circular-dependency"], posts: ["ioc-va-dependency-injection"] },
      { slug: "ba-lop", questions: ["oop-design/layered-architecture-entity-dto"], posts: ["kien-truc-layered-hexagonal-clean"] },
      { slug: "noi-postgresql" },
      { slug: "flyway", questions: ["jpa-hibernate/jpa-ddl-auto-schema-migration"] },
      { slug: "jpa-entity-va-repository", questions: ["jpa-hibernate/jpa-vs-hibernate-vs-jdbc-mybatis", "jpa-hibernate/jpa-persistence-context-first-level-cache"], posts: ["orm-va-jpa"] },
      { slug: "dto-va-validation", questions: ["jpa-hibernate/jpa-entity-vs-dto-api-response"], posts: ["dto-response-va-validation-rest-spring"] },
      { slug: "tra-loi-dung-chuan", questions: ["spring-boot/spring-restcontrolleradvice-exception-handling", "spring-boot/spring-responseentity-vs-responsestatus"], posts: ["xu-ly-loi-spring-boot"] },
      { slug: "quan-he-va-n-plus-1", questions: ["jpa-hibernate/jpa-n-plus-one-problem", "jpa-hibernate/jpa-fetch-type-lazy-vs-eager"], posts: ["jpa-persistence-context-va-n-plus-1"] },
      { slug: "transactional", questions: ["transactions/transactional-self-invocation-rollback-rules"], posts: ["phong-van-bi-hoi-transactional-khong-chay"] },
      { slug: "phan-trang", exercise: "hoc-chia-trang", questions: ["jpa-hibernate/spring-data-pagination-pageable"], posts: ["phan-trang-va-loc-dong-jpa-specification"] },
      { slug: "dang-ky-va-mat-khau", questions: ["security/password-storage-bcrypt-argon2", "security/encoding-hashing-encryption-signing"], posts: ["luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan"] },
      { slug: "dang-nhap-bang-jwt", questions: ["security/session-vs-jwt-authentication", "security/spring-security-jwt-login-end-to-end"], posts: ["spring-security-rest-jwt-resource-server"] },
      { slug: "du-lieu-cua-ai-nguoi-nay-xem", questions: ["security/idor-object-level-authorization", "security/authentication-vs-authorization-401-403"] },
      { slug: "du-an-api-so-chi-tieu" },
      { slug: "so-on-web-spring" },
    ],
  },
  {
    id: "len-mang",
    title: { vi: "Test, Docker và lên mạng", en: "Tests, Docker and going live" },
    outcome: { vi: "API chạy trên server thật, có HTTPS, tự test và tự deploy khi bạn push code", en: "Your API on a real server with HTTPS, tested and deployed every time you push" },
    why: { vi: "Chạy trên máy mình mới là một nửa. Nhà tuyển dụng muốn mở được link.", en: "Running on your own machine is half of the job. Employers want a link that opens." },
    hours: 24,
    lessons: [
      { slug: "unit-test", questions: ["testing/unit-test-aaa-junit5", "testing/test-pyramid-what-to-unit-test"], posts: ["unit-test-junit-5-va-mockito"] },
      { slug: "test-api", questions: ["testing/spring-boot-slice-tests", "testing/mock-stub-spy-mockito"], posts: ["test-spring-boot-slice-va-testcontainers"] },
      { slug: "test-voi-database-that", questions: ["testing/testcontainers-vs-h2-integration-tests"] },
      { slug: "log-va-tim-loi", questions: ["spring-boot/spring-boot-logging-logback-levels-per-package", "spring-boot/spring-boot-startup-errors-debugging"], posts: ["loi-thuong-gap-spring-boot-va-cach-debug"] },
      { slug: "cau-hinh-va-bi-mat", questions: ["spring-boot/spring-boot-property-precedence-configurationproperties", "spring-boot/spring-profiles-environment-config"], posts: ["twelve-factor-app"] },
      { slug: "docker-la-gi", questions: ["devops/container-vs-virtual-machine", "devops/docker-image-container-registry"], posts: ["docker-cho-spring-boot"] },
      { slug: "dockerfile-cho-spring-boot", questions: ["devops/dockerfile-spring-boot-best-practices"] },
      { slug: "docker-compose", questions: ["devops/docker-compose-when-to-use", "devops/docker-volumes-bind-mounts"], posts: ["docker-compose-production-mot-vps"] },
      { slug: "github-actions", questions: ["devops/github-actions-spring-boot-pipeline", "devops/ci-cd-pipeline-stages-spring-boot"], posts: ["ci-cd-pipeline-cho-backend"] },
      { slug: "thue-server-va-ssh", questions: ["devops/ssh-hardening-ufw-fail2ban"] },
      { slug: "len-server-voi-https", questions: ["devops/nginx-caddy-https-lets-encrypt"] },
      { slug: "sao-luu-va-khoi-phuc", questions: ["devops/backup-3-2-1-restore-drill"], posts: ["backup-restore-postgresql-khoi-phuc-duoc"] },
      { slug: "lam-viec-voi-ai", posts: ["duyet-code-ai-viet"] },
      { slug: "so-on-len-mang" },
    ],
  },
  {
    id: "phong-van",
    title: { vi: "Tự tin đi phỏng vấn", en: "Ready for interviews" },
    outcome: { vi: "Kể được dự án của mình, trả lời được câu \"vì sao\", giải được bài code trước mặt người khác", en: "Tell the story of your project, answer the \"why\" questions, solve a coding task in front of someone" },
    why: { vi: "Tới đây bạn đã tự làm ra một sản phẩm. Phần còn lại là nói ra cho người khác hiểu.", en: "By now you have built something yourself. What is left is explaining it." },
    hours: 20,
    lessons: [
      { slug: "cv-va-du-an", questions: ["behavioral/junior-repo-and-cv-evidence"] },
      { slug: "ke-ve-du-an", questions: ["behavioral/introduce-your-recent-project", "behavioral/your-role-in-the-project", "behavioral/memorable-bug-debugging-story"] },
      { slug: "tra-loi-cau-vi-sao", questions: ["jpa-hibernate/jpa-entity-vs-dto-api-response", "security/session-vs-jwt-authentication", "data-modeling/sql-vs-nosql-vs-newsql-choice"] },
      { slug: "on-java", questions: ["java-core/equals-hashcode-contract", "java-core/java-immutable-class-design", "collections-dsa/hash-linked-tree-set-map-choice"] },
      { slug: "on-sql-va-database", questions: ["sql-queries/slow-query-investigation-sql", "sql-queries/why-index-not-used-sargable-query"] },
      { slug: "on-spring-va-web", questions: ["spring-boot/spring-mvc-dispatcherservlet-request-flow", "spring-boot/spring-bean-scopes-singleton-thread-safety", "web-api/safe-vs-idempotent-http-methods"] },
      { slug: "giai-bai-code-truoc-mat-nguoi-khac", exercise: "hoc-ma-bi-trung", questions: ["collections-dsa/big-o-complexity"], posts: ["giai-quyet-van-de-va-trade-off"] },
      { slug: "phong-van-thu", questions: ["behavioral/unfamiliar-feature-how-to-start", "behavioral/receiving-code-review-feedback"], posts: ["tra-loi-cau-luong-mong-muon"] },
      { slug: "hoc-tiep-gi", questions: ["concurrency/java-race-condition", "caching-redis/what-is-cache-where-to-cache", "messaging-kafka/why-message-broker"] },
    ],
  },
];

export const learnLessons: LearnLesson[] = learnStages.flatMap((stage) => stage.lessons);
