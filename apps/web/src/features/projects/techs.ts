// Danh mục công nghệ của "Hồ sơ dự án" (07/12/2026): mỗi công nghệ một mã cố định (lưu trong hồ sơ), tên, nhóm, logo,
// quy tắc nhận ra trong file (detect.ts) và quy tắc chọn câu phỏng vấn (scripts/build-project-questions.mjs đọc file này).
// File thuần, không import alias "@/": script chạy bằng Node đọc thẳng được.
//
// Quy tắc nhận ra, mẫu dạng glob ("*" khớp mọi chuỗi):
//   lib     toạ độ Maven/Gradle "group:artifact" hoặc chỉ "artifact" (khớp mọi group); plugin Gradle viết "plugin:<id>"
//   npm     tên gói trong package.json
//   image   tên image trong docker-compose.yml, đã bỏ registry và tag ("postgres", "confluentinc/cp-kafka")
//   readme  biểu thức chính quy tìm trong README (chỉ tên riêng, tránh từ thông dụng)
// Quy tắc câu hỏi: câu thuộc một trong `topics` (thư mục chủ đề) hoặc có một trong `tags` ở frontmatter. Không có
// `questions` thì công nghệ vẫn vào stack nhưng nằm ở dòng "Không có câu hỏi riêng".

export type TechGroup = "framework" | "data" | "messaging" | "security" | "test" | "infra" | "observability" | "ai" | "frontend";

export type TechRules = { lib?: string[]; npm?: string[]; image?: string[]; readme?: RegExp };

export type Tech = {
  id: string;
  name: string;
  group: TechGroup;
  // Iconify "logos" (vẽ sẵn ra public/icons/logos/<logo>.svg) hoặc hình nét lucide khi không có logo thương hiệu.
  logo?: string;
  icon?: "layers" | "shield-check" | "flask-conical" | "list-checks" | "copy" | "activity" | "life-buoy" | "radio" | "boxes" | "calendar-clock" | "bot" | "braces" | "code" | "arrow-left-right" | "database" | "database-zap" | "check-check";
  detect: TechRules;
  questions?: { topics?: string[]; tags?: string[] };
};

export const GROUP_ORDER: TechGroup[] = ["framework", "data", "messaging", "security", "test", "infra", "observability", "ai", "frontend"];

export const TECHS: Tech[] = [
  // Framework
  { id: "spring-boot", name: "Spring Boot", group: "framework", logo: "spring-icon", detect: { lib: ["spring-boot-starter*", "org.springframework.boot:*", "plugin:org.springframework.boot"], readme: /\bspring boot\b/i }, questions: { topics: ["spring-boot"], tags: ["spring-boot"] } },
  { id: "spring-web", name: "Spring Web MVC", group: "framework", logo: "spring-icon", detect: { lib: ["spring-boot-starter-web", "spring-boot-starter-webmvc", "spring-webmvc"] }, questions: { tags: ["spring-mvc", "rest", "api-design"] } },
  { id: "spring-webflux", name: "Spring WebFlux", group: "framework", logo: "spring-icon", detect: { lib: ["spring-boot-starter-webflux", "spring-webflux"], readme: /\bwebflux\b/i }, questions: { tags: ["webflux", "reactive"] } },
  { id: "spring-cloud", name: "Spring Cloud", group: "framework", logo: "spring-icon", detect: { lib: ["org.springframework.cloud:*", "spring-cloud-*"], readme: /\bspring cloud\b/i }, questions: { topics: ["microservices"], tags: ["spring-cloud", "service-discovery", "api-gateway"] } },
  { id: "spring-batch", name: "Spring Batch", group: "framework", icon: "boxes", detect: { lib: ["spring-boot-starter-batch", "spring-batch-*"] }, questions: { tags: ["batch"] } },
  { id: "scheduling", name: "Quartz / ShedLock", group: "framework", icon: "calendar-clock", detect: { lib: ["spring-boot-starter-quartz", "quartz", "shedlock-*"] }, questions: { tags: ["scheduling"] } },
  { id: "websocket", name: "WebSocket", group: "framework", icon: "radio", detect: { lib: ["spring-boot-starter-websocket"], npm: ["socket.io", "ws"] }, questions: { tags: ["websocket", "sse", "realtime"] } },
  { id: "grpc", name: "gRPC", group: "framework", logo: "grpc", detect: { lib: ["io.grpc:*", "grpc-*", "protobuf-java"], npm: ["@grpc/grpc-js"], readme: /\bgrpc\b/i }, questions: { tags: ["grpc", "protobuf"] } },
  { id: "validation", name: "Bean Validation", group: "framework", icon: "check-check", detect: { lib: ["spring-boot-starter-validation", "hibernate-validator"] }, questions: { tags: ["validation"] } },
  { id: "jackson", name: "Jackson", group: "framework", icon: "braces", detect: { lib: ["com.fasterxml.jackson*:*", "tools.jackson*:*", "jackson-*"] }, questions: { tags: ["jackson"] } },
  { id: "kotlin", name: "Kotlin", group: "framework", logo: "kotlin-icon", detect: { lib: ["kotlin-stdlib*", "plugin:org.jetbrains.kotlin*", "plugin:kotlin*"] } },
  { id: "lombok", name: "Lombok", group: "framework", icon: "code", detect: { lib: ["lombok", "org.projectlombok:*", "plugin:io.freefair.lombok"] } },
  { id: "mapstruct", name: "MapStruct", group: "framework", icon: "arrow-left-right", detect: { lib: ["org.mapstruct:*", "mapstruct*"] } },
  { id: "openapi", name: "springdoc-openapi", group: "framework", logo: "swagger", detect: { lib: ["springdoc-openapi*", "springfox*", "io.swagger*:*"], npm: ["swagger-ui-express"] } },
  { id: "nodejs", name: "Node.js", group: "framework", logo: "nodejs-icon", detect: { npm: ["@types/node"] } },
  { id: "express", name: "Express", group: "framework", logo: "express", detect: { npm: ["express"] } },
  { id: "nestjs", name: "NestJS", group: "framework", logo: "nestjs", detect: { npm: ["@nestjs/core"] } },

  // Dữ liệu
  { id: "spring-data-jpa", name: "Spring Data JPA", group: "data", logo: "hibernate", detect: { lib: ["spring-boot-starter-data-jpa", "spring-data-jpa", "org.hibernate*:hibernate-core", "hibernate-core"], readme: /\bhibernate\b|\bspring data jpa\b/i }, questions: { topics: ["jpa-hibernate"] } },
  { id: "mybatis", name: "MyBatis", group: "data", icon: "database", detect: { lib: ["org.mybatis*:*", "mybatis*"], readme: /\bmybatis\b/i }, questions: { tags: ["mybatis"] } },
  { id: "postgresql", name: "PostgreSQL", group: "data", logo: "postgresql", detect: { lib: ["org.postgresql:*", "postgresql", "r2dbc-postgresql"], npm: ["pg", "postgres"], image: ["postgres", "postgis/postgis", "pgvector/pgvector", "bitnami/postgresql"], readme: /\bpostgres(ql)?\b/i }, questions: { topics: ["sql-queries"], tags: ["postgresql"] } },
  { id: "mysql", name: "MySQL", group: "data", logo: "mysql-icon", detect: { lib: ["com.mysql:*", "mysql:*", "mysql-connector-*", "mariadb-java-client"], npm: ["mysql", "mysql2"], image: ["mysql", "mariadb", "bitnami/mysql"], readme: /\bmysql\b|\bmariadb\b/i }, questions: { topics: ["sql-queries"], tags: ["mysql", "innodb"] } },
  { id: "mongodb", name: "MongoDB", group: "data", logo: "mongodb-icon", detect: { lib: ["spring-boot-starter-data-mongodb*", "org.mongodb:*"], npm: ["mongodb", "mongoose"], image: ["mongo", "bitnami/mongodb"], readme: /\bmongo(db)?\b/i }, questions: { tags: ["mongodb", "nosql"] } },
  { id: "redis", name: "Redis", group: "data", logo: "redis", detect: { lib: ["spring-boot-starter-data-redis*", "redis.clients:*", "jedis", "lettuce-core", "org.redisson:*", "redisson*"], npm: ["redis", "ioredis"], image: ["redis", "redis/redis-stack*", "bitnami/redis", "valkey/valkey"], readme: /\bredis\b|\bvalkey\b/i }, questions: { topics: ["caching-redis"], tags: ["redis"] } },
  { id: "spring-cache", name: "Spring Cache", group: "data", icon: "database-zap", detect: { lib: ["spring-boot-starter-cache", "com.github.ben-manes.caffeine:*", "caffeine"] }, questions: { tags: ["cache", "caching", "cache-aside"] } },
  { id: "elasticsearch", name: "Elasticsearch", group: "data", logo: "elasticsearch", detect: { lib: ["spring-boot-starter-data-elasticsearch", "co.elastic.clients:*", "org.elasticsearch*:*", "opensearch-*"], image: ["elasticsearch", "elasticsearch/elasticsearch", "opensearchproject/opensearch"], readme: /\belasticsearch\b|\bopensearch\b/i }, questions: { tags: ["elasticsearch", "full-text-search"] } },
  { id: "flyway", name: "Flyway", group: "data", icon: "layers", detect: { lib: ["org.flywaydb:*", "flyway-*", "spring-boot-starter-flyway", "plugin:org.flywaydb.flyway"], image: ["flyway/flyway"], readme: /\bflyway\b/i }, questions: { tags: ["flyway"] } },
  { id: "liquibase", name: "Liquibase", group: "data", icon: "layers", detect: { lib: ["org.liquibase:*", "liquibase-core", "spring-boot-starter-liquibase"], readme: /\bliquibase\b/i }, questions: { tags: ["migration"] } },

  // Messaging
  { id: "kafka", name: "Kafka", group: "messaging", logo: "kafka-icon", detect: { lib: ["org.springframework.kafka:*", "spring-kafka*", "spring-boot-starter-kafka*", "org.apache.kafka:*", "kafka-clients", "spring-cloud-stream-binder-kafka*"], npm: ["kafkajs"], image: ["apache/kafka*", "confluentinc/cp-kafka", "bitnami/kafka", "redpandadata/redpanda", "redpanda"], readme: /\bkafka\b|\bredpanda\b/i }, questions: { topics: ["messaging-kafka"], tags: ["kafka", "outbox", "cdc"] } },
  { id: "rabbitmq", name: "RabbitMQ", group: "messaging", logo: "rabbitmq-icon", detect: { lib: ["spring-boot-starter-amqp", "spring-boot-starter-rabbitmq", "org.springframework.amqp:*", "spring-rabbit*", "com.rabbitmq:*", "amqp-client"], npm: ["amqplib"], image: ["rabbitmq", "bitnami/rabbitmq"], readme: /\brabbitmq\b/i }, questions: { tags: ["rabbitmq"] } },

  // Bảo mật
  { id: "spring-security", name: "Spring Security", group: "security", icon: "shield-check", detect: { lib: ["spring-boot-starter-security*", "org.springframework.security:*", "spring-security-*"], readme: /\bspring security\b/i }, questions: { topics: ["security"], tags: ["spring-security"] } },
  { id: "jwt", name: "JWT", group: "security", logo: "jwt-icon", detect: { lib: ["io.jsonwebtoken:*", "jjwt*", "com.auth0:java-jwt", "java-jwt", "com.nimbusds:*", "nimbus-jose-jwt"], npm: ["jsonwebtoken", "jose"], readme: /\bjwt\b/i }, questions: { tags: ["jwt"] } },
  { id: "oauth2", name: "OAuth2 / OIDC", group: "security", logo: "oauth", detect: { lib: ["spring-boot-starter-oauth2-*", "spring-boot-starter-security-oauth2-*", "spring-security-oauth2-*"], image: ["keycloak/keycloak"], readme: /\boauth ?2\b|\bkeycloak\b/i }, questions: { tags: ["oauth2", "oidc"] } },

  // Test
  { id: "junit", name: "JUnit", group: "test", icon: "list-checks", detect: { lib: ["org.junit*:*", "junit-jupiter*", "junit:junit", "junit", "spring-boot-starter-test", "spring-boot-starter-*-test"] }, questions: { topics: ["testing"], tags: ["unit-test"] } },
  { id: "mockito", name: "Mockito", group: "test", icon: "copy", detect: { lib: ["org.mockito:*", "mockito-*", "spring-boot-starter-test", "spring-boot-starter-*-test"] }, questions: { tags: ["mockito"] } },
  { id: "testcontainers", name: "Testcontainers", group: "test", icon: "flask-conical", detect: { lib: ["org.testcontainers:*", "testcontainers*", "spring-boot-testcontainers"], npm: ["testcontainers", "@testcontainers/*"], readme: /\btestcontainers\b/i }, questions: { tags: ["testcontainers"] } },

  // Hạ tầng
  { id: "docker", name: "Docker Compose", group: "infra", logo: "docker-icon", detect: { lib: ["spring-boot-docker-compose", "com.google.cloud.tools:jib-*", "jib-maven-plugin", "plugin:com.google.cloud.tools.jib"], readme: /\bdocker\b/i }, questions: { tags: ["docker", "docker-compose", "container"] } },
  { id: "kubernetes", name: "Kubernetes", group: "infra", logo: "kubernetes", detect: { lib: ["spring-cloud-kubernetes*"], readme: /\bkubernetes\b|\bk8s\b|\bhelm\b/i }, questions: { tags: ["kubernetes"] } },
  { id: "nginx", name: "Nginx", group: "infra", logo: "nginx", detect: { image: ["nginx", "nginxinc/*", "bitnami/nginx"], readme: /\bnginx\b/i }, questions: { tags: ["nginx", "reverse-proxy", "load-balancer"] } },
  { id: "aws", name: "AWS", group: "infra", logo: "aws", detect: { lib: ["software.amazon.awssdk:*", "com.amazonaws:*", "aws-java-sdk*", "io.awspring.cloud:*", "spring-cloud-aws*"], npm: ["@aws-sdk/*", "aws-sdk"], image: ["localstack/localstack"], readme: /\baws\b|\bamazon s3\b/i }, questions: { tags: ["aws", "s3"] } },

  // Quan sát
  { id: "actuator", name: "Actuator + Micrometer", group: "observability", icon: "activity", detect: { lib: ["spring-boot-starter-actuator", "io.micrometer:micrometer-core", "micrometer-core"] }, questions: { tags: ["observability", "metrics", "actuator", "monitoring"] } },
  { id: "prometheus", name: "Prometheus", group: "observability", logo: "prometheus", detect: { lib: ["micrometer-registry-prometheus*"], image: ["prom/prometheus"], readme: /\bprometheus\b/i }, questions: { tags: ["prometheus", "metrics"] } },
  { id: "grafana", name: "Grafana", group: "observability", logo: "grafana", detect: { image: ["grafana/grafana*", "grafana/loki", "grafana/tempo"], readme: /\bgrafana\b/i } },
  { id: "opentelemetry", name: "OpenTelemetry", group: "observability", logo: "opentelemetry-icon", detect: { lib: ["io.opentelemetry*:*", "opentelemetry-*", "micrometer-tracing*", "spring-boot-starter-opentelemetry"], npm: ["@opentelemetry/*"], image: ["otel/opentelemetry-collector*", "jaegertracing/*", "openzipkin/zipkin"], readme: /\bopentelemetry\b|\bjaeger\b|\bzipkin\b/i }, questions: { tags: ["opentelemetry", "tracing"] } },
  { id: "resilience4j", name: "Resilience4j", group: "observability", icon: "life-buoy", detect: { lib: ["io.github.resilience4j:*", "resilience4j-*", "spring-cloud-starter-circuitbreaker-*"] }, questions: { tags: ["resilience", "circuit-breaker", "bulkhead"] } },

  // AI
  { id: "spring-ai", name: "Spring AI / LLM", group: "ai", icon: "bot", detect: { lib: ["org.springframework.ai:*", "spring-ai-*", "dev.langchain4j:*", "langchain4j*", "com.openai:*"], npm: ["openai", "@anthropic-ai/sdk", "langchain", "@langchain/*"], image: ["ollama/ollama"], readme: /\bspring ai\b|\blangchain4?j?\b|\bopenai\b|\bllm\b/i }, questions: { topics: ["ai-llm"] } },

  // Frontend
  { id: "react", name: "React", group: "frontend", logo: "react", detect: { npm: ["react"] } },
  { id: "nextjs", name: "Next.js", group: "frontend", logo: "nextjs-icon", detect: { npm: ["next"] } },
  { id: "vue", name: "Vue", group: "frontend", logo: "vue", detect: { npm: ["vue"] } },
  { id: "angular", name: "Angular", group: "frontend", logo: "angular-icon", detect: { npm: ["@angular/core"] } },
  { id: "typescript", name: "TypeScript", group: "frontend", logo: "typescript-icon", detect: { npm: ["typescript"] } },
];

const BY_ID = new Map(TECHS.map((tech) => [tech.id, tech]));

export function techById(id: string): Tech | undefined {
  return BY_ID.get(id);
}

// Thứ tự hiển thị: theo nhóm, rồi theo vị trí trong danh mục.
export function techRank(id: string): number {
  const tech = BY_ID.get(id);
  if (!tech) return Number.MAX_SAFE_INTEGER;
  return GROUP_ORDER.indexOf(tech.group) * 1000 + TECHS.indexOf(tech);
}

export function hasQuestions(id: string): boolean {
  const rules = BY_ID.get(id)?.questions;
  return Boolean(rules && ((rules.topics?.length ?? 0) > 0 || (rules.tags?.length ?? 0) > 0));
}

// Mẫu glob → RegExp (khớp cả chuỗi, không phân biệt hoa thường).
export function globToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`, "i");
}
