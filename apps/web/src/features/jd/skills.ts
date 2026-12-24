// Từ điển kỹ năng của "Dán JD, ra lịch ôn" (/jd/, 23/12/2026). Thêm một kỹ năng: thêm một mục ở SKILLS rồi chạy
//   node scripts/build-jd-questions.mjs
// File thuần, không import gì: script đó chạy bằng Node, đọc thẳng file này.
//
//   id         có trong link chia sẻ (?k=…): đã đặt thì không đổi
//   name       tên trên ô kỹ năng khi JD không gọi đích danh sản phẩm nào ở `faces`
//   faces      tên sản phẩm: JD ghi tên nào thì ô hiện đúng tên và logo đó ("Oracle", không phải "PostgreSQL"). tag: câu riêng của sản phẩm
//              mang tag này, chỉ vào lịch khi JD gọi đích danh nó
//   words      mọi cách viết còn lại, tiếng Việt lẫn tiếng Anh, mỗi mục là một mẩu biểu thức chính quy (không phân biệt hoa thường)
//   exact      như words nhưng đúng chữ hoa ("REST" khác "the rest of the team")
//   questions  câu thuộc một trong topics hoặc có một trong tags; without: trừ câu có tag này
// Thứ tự trong danh sách là thứ tự học: nền trước, thứ dựa trên nó sau. Lịch ôn xếp theo đúng thứ tự này.

export type SkillIcon = "boxes" | "list-tree" | "workflow" | "cpu" | "shield-check" | "database" | "database-zap" | "table" | "search" | "globe" | "arrow-left-right" | "network" | "layers" | "check-check" | "route" | "blocks" | "terminal" | "activity" | "messages" | "bot" | "cloud";

export type Face = { name: string; words: string[]; logo?: string; color?: string; tag?: string };

export type SkillRules = { topics?: string[]; tags?: string[]; without?: string[] };

export type Skill = {
  id: string;
  name: { vi: string; en: string };
  // public/icons/logos/<logo>.svg; không có thì vẽ hình nét `icon`.
  logo?: string;
  icon: SkillIcon;
  // Màu hãng, pha rất nhạt làm nền ô (như ô chủ đề ở trang Phỏng vấn).
  color: string;
  faces?: Face[];
  words: string[];
  exact?: string[];
  questions: SkillRules;
};

const BRAND = "#1e40af";
const STEEL = "#475569";

// Phần mở đầu và tình huống: buổi phỏng vấn nào cũng có nên lịch nào cũng kèm vài câu, dù JD không nhắc.
export const SOFT_SKILLS = "soft-skills";

export const SKILLS: readonly Skill[] = [
  // Nền Java
  { id: "java", name: { vi: "Java core", en: "Java core" }, logo: "java", icon: "blocks", color: "#e76f00", words: ["java(?:\\s?(?:core|se|ee|\\d{1,2}))?\\+?", "core java", "jdk(?:\\s?\\d{1,2})?", "collections? framework", "stream api"], questions: { topics: ["java-core", "collections-dsa"], without: ["dynamic-programming", "dijkstra", "topological-sort", "external-sort"] } },
  { id: "oop", name: { vi: "OOP, SOLID, design pattern", en: "OOP, SOLID, design patterns" }, icon: "boxes", color: BRAND, words: ["oops?", "hướng đối tượng", "object[\\s-]oriented(?: programming| design)?", "solid principles?", "design[\\s-]patterns?", "mẫu thiết kế", "clean (?:code|architecture)", "refactor(?:ing)?", "ddd", "domain[\\s-]driven(?: design)?"], exact: ["SOLID"], questions: { topics: ["oop-design"] } },
  { id: "dsa", name: { vi: "Cấu trúc dữ liệu, giải thuật", en: "Data structures, algorithms" }, icon: "list-tree", color: BRAND, words: ["data structures?(?: (?:and|&) algorithms?)?", "algorithms?", "cấu trúc dữ liệu(?: và (?:giải thuật|thuật toán))?", "giải thuật", "thuật toán", "leetcode", "dsa"], questions: { topics: ["collections-dsa"] } },
  { id: "concurrency", name: { vi: "Đa luồng, bất đồng bộ", en: "Concurrency, async" }, icon: "workflow", color: BRAND, words: ["multi[\\s-]?thread(?:ing|ed|s)?", "concurren(?:cy|t programming)", "đa luồng", "bất đồng bộ", "asynchronous(?: programming)?", "virtual threads?", "completablefuture"], questions: { topics: ["concurrency"] } },
  { id: "jvm", name: { vi: "JVM và bộ nhớ", en: "JVM and memory" }, icon: "cpu", color: "#e76f00", words: ["jvm(?: tuning| internals)?", "garbage collect(?:ion|or)", "memory leaks?", "memory management", "heap dumps?", "jvm profiling", "profiling", "performance tuning"], questions: { topics: ["jvm"] } },

  // Spring và API
  { id: "rest", name: { vi: "REST API, HTTP", en: "REST API, HTTP" }, icon: "globe", color: BRAND, words: ["restful(?:\\s?(?:api|web services?|services?))?s?", "rest[\\s-]?(?:api|services?|endpoints?|web services?)s?", "web ?services?", "apis?", "http(?:/2|s)?", "soap(?: api)?", "swagger", "open ?api", "graphql", "web ?sockets?", "third[\\s-]party integrations?", "webhooks?"], exact: ["REST"], questions: { topics: ["web-api"], without: ["grpc", "protobuf"] } },
  { id: "spring-boot", name: { vi: "Spring Boot", en: "Spring Boot" }, logo: "spring-icon", icon: "blocks", color: "#5fa62f", words: ["spr?ing\\s?boot(?:\\s?\\d(?:\\.\\w+)?)?", "spr?ing(?: framework| mvc| core| ioc| aop| webflux| batch)?", "web ?flux"], questions: { topics: ["spring-boot"] } },
  { id: "jpa", name: { vi: "JPA, Hibernate", en: "JPA, Hibernate" }, logo: "hibernate", icon: "database", color: "#59666c", words: ["(?:spring data )?jpa", "hibernate", "spring data", "orms?", "jdbc"], questions: { topics: ["jpa-hibernate"], without: ["mybatis"] } },
  { id: "mybatis", name: { vi: "MyBatis", en: "MyBatis" }, icon: "database", color: STEEL, words: ["my ?batis", "ibatis"], questions: { tags: ["mybatis"] } },
  { id: "security", name: { vi: "Bảo mật, JWT, OAuth2", en: "Security, JWT, OAuth2" }, icon: "shield-check", color: "#5fa62f", words: ["spring security", "jwt", "o[\\s-]?auth(?:\\s?2(?:\\.0)?)?", "oidc", "openid(?: connect)?", "sso", "keycloak", "owasp", "bảo mật(?! thông tin)", "(?:web|application|api|software|data) security", "secure coding", "authentication", "authorization", "phân quyền", "xác thực"], questions: { topics: ["security"] } },
  { id: "testing", name: { vi: "Unit test, integration test", en: "Unit and integration tests" }, icon: "check-check", color: BRAND, words: ["unit[\\s-]?test(?:s|ing)?", "unit\\s?/\\s?integration(?:\\s?/\\s?\\w+)?[\\s-]tests?", "integration[\\s-]?test(?:s|ing)?", "automated tests?", "junit\\s?\\d?", "mockito", "testcontainers", "tdd", "test[\\s-]driven development", "test coverage", "kiểm thử đơn vị"], questions: { topics: ["testing"] } },

  // Dữ liệu
  {
    id: "sql",
    name: { vi: "SQL, index, transaction", en: "SQL, indexes, transactions" },
    logo: "postgresql",
    icon: "database",
    color: "#336791",
    faces: [
      { name: "PostgreSQL", words: ["postgre(?:s|sql)?", "postgresql"], logo: "postgresql", color: "#336791" },
      { name: "MySQL", words: ["mysql", "mariadb"], logo: "mysql-icon", color: "#336791" },
      { name: "Oracle", words: ["oracle(?: db| database)?", "pl/?sql"], color: STEEL, tag: "oracle" },
      { name: "SQL Server", words: ["(?:ms\\s?|microsoft )?sql[\\s-]?server", "mssql", "t-sql"], color: STEEL },
    ],
    words: ["sql", "rdbms", "relational databases?", "databases?", "cơ sở dữ liệu(?: quan hệ)?", "csdl", "query optimi[sz]ation", "tối ưu (?:câu )?(?:truy vấn|query|sql)", "stored procedures?", "indexing", "transactions? management", "acid"],
    questions: { topics: ["sql-queries", "transactions"] },
  },
  { id: "data-modeling", name: { vi: "Thiết kế dữ liệu", en: "Data modeling" }, icon: "table", color: "#336791", words: ["(?:database|db|schema) design", "design(?:ing)? (?:databases?|schemas?)", "thiết kế (?:cơ sở dữ liệu|csdl|database|db|bảng|dữ liệu)", "data model(?:l?ing|s)?", "sharding", "partition(?:ing|s)?", "replication"], questions: { topics: ["data-modeling"] } },
  { id: "nosql", name: { vi: "NoSQL", en: "NoSQL" }, logo: "mongodb-icon", icon: "database", color: "#5fa62f", faces: [{ name: "MongoDB", words: ["mongo\\s?(?:db)?"], logo: "mongodb-icon", color: "#5fa62f" }, { name: "Cassandra", words: ["cassandra", "scylla(?:db)?"], color: STEEL }, { name: "DynamoDB", words: ["dynamo\\s?db"], color: STEEL }], words: ["no[\\s-]?sql"], questions: { tags: ["mongodb", "nosql", "cassandra", "dynamodb", "denormalization", "cap"] } },
  { id: "elasticsearch", name: { vi: "Elasticsearch", en: "Elasticsearch" }, logo: "elasticsearch", icon: "search", color: "#0f766e", words: ["elastic\\s?search", "opensearch", "solr", "lucene", "full[\\s-]text search"], questions: { tags: ["elasticsearch", "full-text-search"] } },
  { id: "redis", name: { vi: "Redis, caching", en: "Redis, caching" }, logo: "redis", icon: "database-zap", color: STEEL, words: ["redis", "cach(?:e|es|ing)", "memcached?", "hazelcast", "caffeine", "bộ nhớ đệm"], questions: { topics: ["caching-redis"] } },

  // Hệ thống phân tán
  {
    id: "messaging",
    name: { vi: "Kafka, message queue", en: "Kafka, message queues" },
    logo: "kafka-icon",
    icon: "arrow-left-right",
    color: STEEL,
    faces: [
      { name: "Kafka", words: ["(?:apache )?kafka(?: streams?)?"], logo: "kafka-icon", color: STEEL },
      { name: "RabbitMQ", words: ["rabbit\\s?mq"], logo: "rabbitmq-icon", color: "#e76f00" },
      { name: "ActiveMQ", words: ["active\\s?mq"], color: STEEL },
    ],
    words: ["message (?:queues?|brokers?)", "messaging(?: systems?)?", "event[\\s-]streaming", "hàng đợi", "amqp", "jms", "sqs"],
    exact: ["MQ"],
    questions: { topics: ["messaging-kafka"] },
  },
  { id: "microservices", name: { vi: "Microservices", en: "Microservices" }, icon: "network", color: BRAND, words: ["micro[\\s-]?services?(?: architecture)?", "spring cloud(?: gateway)?", "service mesh", "istio", "api gateway", "distributed (?:systems?|transactions?)", "hệ thống phân tán", "saga(?: pattern)?", "event[\\s-]driven(?: architecture)?", "cqrs", "eureka", "circuit breaker", "resilience4j", "kiến trúc vi dịch vụ"], questions: { topics: ["microservices"] } },
  { id: "grpc", name: { vi: "gRPC", en: "gRPC" }, logo: "grpc", icon: "arrow-left-right", color: "#0f766e", words: ["grpc", "protobuf", "protocol buffers?"], questions: { tags: ["grpc", "protobuf"] } },
  { id: "system-design", name: { vi: "System design, chịu tải", en: "System design, high load" }, icon: "layers", color: STEEL, words: ["system (?:design|architecture)", "thiết kế (?:kiến trúc )?hệ thống", "high[\\s-](?:load|traffic|availability|throughput|concurrency|performance)", "scalab(?:le|ility)", "scaling", "chịu tải(?: cao)?", "tải (?:cao|lớn)", "lưu lượng lớn", "large[\\s-]scale", "low[\\s-]latency", "kiến trúc (?:hệ thống|phần mềm)", "software architecture", "solution architecture"], questions: { topics: ["system-design"] } },

  // Vận hành
  { id: "git", name: { vi: "Git", en: "Git" }, logo: "git-icon", icon: "workflow", color: "#e76f00", words: ["git(?:\\s?flow)?", "github", "gitlab", "bitbucket", "svn", "version control", "source control", "quản lý (?:mã nguồn|source code)"], questions: { tags: ["git"] } },
  { id: "linux", name: { vi: "Linux", en: "Linux" }, icon: "terminal", color: STEEL, words: ["linux", "unix", "ubuntu", "centos", "red ?hat", "shell(?: script(?:s|ing)?)?", "bash(?: script(?:s|ing)?)?"], questions: { tags: ["linux"] } },
  { id: "network", name: { vi: "Nginx, mạng", en: "Nginx, networking" }, logo: "nginx", icon: "network", color: "#5fa62f", words: ["nginx", "haproxy", "load[\\s-]?balanc(?:er|ers|ing)", "cân bằng tải", "reverse proxy", "tcp(?:/ip)?", "dns", "network(?:ing)? (?:protocols?|fundamentals|concepts)", "mạng máy tính", "vpc", "firewalls?"], questions: { tags: ["nginx", "networking", "network", "load-balancer", "tcp", "dns"] } },
  { id: "docker", name: { vi: "Docker", en: "Docker" }, logo: "docker-icon", icon: "boxes", color: "#2396ed", words: ["docker(?:[\\s-]?compose|file|iz\\w+)?", "container(?:s|i[sz]ed|i[sz]ation)?", "podman"], questions: { tags: ["docker", "docker-compose", "container", "dockerfile"] } },
  { id: "kubernetes", name: { vi: "Kubernetes", en: "Kubernetes" }, logo: "kubernetes", icon: "boxes", color: "#326ce5", words: ["kubernetes", "k8s", "helm(?: charts?)?", "openshift", "rancher", "eks", "gke", "aks"], questions: { tags: ["kubernetes", "helm"] } },
  {
    id: "cicd",
    name: { vi: "CI/CD", en: "CI/CD" },
    logo: "github-actions",
    icon: "route",
    color: "#2396ed",
    faces: [
      { name: "Jenkins", words: ["jenkins"], color: STEEL },
      { name: "GitLab CI", words: ["gitlab[\\s-]ci(?:\\s?/\\s?cd)?"], color: "#e76f00" },
      { name: "GitHub Actions", words: ["github actions?"], logo: "github-actions", color: "#2396ed" },
      { name: "Argo CD", words: ["argo\\s?cd"], color: "#e76f00" },
    ],
    words: ["ci\\s?[/&-]?\\s?cd", "continuous (?:integration|delivery|deployment)(?:[\\s/,&-]+(?:and )?(?:continuous )?(?:integration|delivery|deployment))?", "(?:ci|build|deploy(?:ment)?|release) pipelines?", "gitops", "devops(?: practices?| culture)?", "sonar\\s?qube"],
    questions: { tags: ["ci-cd", "gitlab-ci", "github-actions", "jenkins", "gitops", "pipeline"] },
  },
  {
    id: "cloud",
    name: { vi: "Cloud", en: "Cloud" },
    logo: "aws",
    icon: "cloud",
    color: "#e08a00",
    faces: [
      { name: "AWS", words: ["aws", "amazon web services", "ec2", "s3", "rds", "ecs", "cloudwatch", "aws lambda"], logo: "aws", color: "#e08a00" },
      { name: "Google Cloud", words: ["gcp", "google cloud(?: platform)?"], color: "#326ce5" },
      { name: "Azure", words: ["(?:microsoft )?azure"], color: "#326ce5" },
    ],
    words: ["cloud(?:[\\s-](?:native|platforms?|services?|computing|infrastructure))?", "điện toán đám mây", "serverless"],
    questions: { tags: ["aws", "s3", "ec2", "alb"] },
  },
  { id: "terraform", name: { vi: "Terraform, IaC", en: "Terraform, IaC" }, icon: "layers", color: STEEL, words: ["terraform", "infrastructure[\\s-]as[\\s-]code", "iac", "ansible", "cloudformation", "pulumi"], questions: { tags: ["terraform", "iac"] } },
  { id: "observability", name: { vi: "Giám sát, log, trace", en: "Monitoring, logs, traces" }, logo: "grafana", icon: "activity", color: "#e76f00", words: ["prometheus", "grafana", "monitoring", "observability", "giám sát(?: hệ thống)?", "open ?telemetry", "(?:distributed )?tracing", "logging", "elk(?: stack)?", "kibana", "datadog", "new relic", "splunk", "zipkin", "jaeger"], questions: { tags: ["observability", "prometheus", "logging", "tracing", "alerting", "monitoring"] } },

  // Tester, AI, con người
  { id: "automation-testing", name: { vi: "Automation test", en: "Test automation" }, logo: "selenium", icon: "check-check", color: "#2cb134", words: ["selenium(?: webdriver)?", "appium", "playwright", "cypress", "testng", "cucumber", "automation test(?:ing|er)?", "test automation", "manual test(?:ing|er)?", "test cases?", "thiết kế test case", "kiểm thử (?:tự động|phần mềm)"], questions: { topics: ["automation-testing"] } },
  { id: "ai", name: { vi: "Làm việc với AI", en: "Working with AI" }, icon: "bot", color: STEEL, words: ["llms?", "rag", "spring ai", "lang\\s?chain4?j?", "gen(?:erative)?[\\s-]?ai", "openai", "chat\\s?gpt", "(?:github )?copilot", "claude(?: code)?", "ai[\\s-](?:tools?|agents?|assistants?|coding|powered|assisted)(?: tools?)?", "công cụ ai", "ai[\\s-]dlc", "(?:áp dụng|ứng dụng|sử dụng|tích hợp|về|using|leverag(?:e|ing)) ai", "prompt engineering", "vector (?:databases?|db|stores?)"], questions: { topics: ["ai-llm"] } },
  { id: SOFT_SKILLS, name: { vi: "Giới thiệu, tình huống", en: "Introduction, situations" }, icon: "messages", color: BRAND, words: ["communication(?: skills?)?", "team[\\s-]?work", "giao tiếp", "làm việc nhóm", "problem[\\s-]solving", "giải quyết vấn đề", "leadership", "mentor(?:ing|s)?", "thuyết trình", "ownership", "proactive", "chủ động", "stakeholders?", "agile", "scrum", "kanban"], questions: { topics: ["behavioral"] } },
];

// Có trong JD, nhận ra được, nhưng ngân hàng chưa có câu hỏi: nói thẳng thay vì im lặng. Mỗi thứ một mục, để trang chỉ nhắc đúng tên có trong tin.
export const OTHERS: readonly { name: string; words: string[]; exact?: string[] }[] = [
  { name: "JavaScript", words: ["java ?script", "es6"] },
  { name: "TypeScript", words: ["typescript"] },
  { name: "jQuery", words: ["jquery"] },
  { name: "React", words: ["react(?:\\.?js| native)?"] },
  { name: "Next.js", words: ["next\\.?js"] },
  { name: "Angular", words: ["angular(?:\\.?js)?"] },
  { name: "Vue", words: ["vue(?:\\.?js)?", "nuxt"] },
  { name: "HTML", words: ["html\\s?5?"] },
  { name: "CSS", words: ["css\\s?3?"] },
  { name: "Node.js", words: ["node\\.?\\s?js", "nest\\.?js", "express\\.?js"] },
  { name: "Python", words: ["python", "django", "fastapi"] },
  { name: "Go", words: ["golang"] },
  { name: "C#, .NET", words: ["c#", "(?:asp)?\\.net(?: core)?"] },
  { name: "PHP", words: ["php", "laravel"] },
  { name: "Kotlin", words: ["kotlin"] },
  { name: "Scala", words: ["scala"] },
  { name: "C/C++", words: ["c\\+\\+", "c/c\\+\\+"] },
  { name: "Android", words: ["android"] },
  { name: "iOS", words: ["ios", "swift"] },
  { name: "Flutter", words: ["flutter"] },
  { name: "JSP", words: ["jsp", "jsf"] },
  { name: "Servlet", words: ["servlets?"] },
  { name: "Struts", words: ["struts"] },
  { name: "Thymeleaf", words: ["thymeleaf"] },
  { name: "BPM", words: ["bpmn?"] },
  { name: "Camunda", words: ["camunda"] },
  { name: "Activiti", words: ["activiti"] },
  { name: "Spark", words: ["(?:apache )?spark"] },
  { name: "Hadoop", words: ["hadoop"] },
  { name: "Airflow", words: ["airflow"] },
  { name: "Flink", words: ["(?:apache )?flink"] },
];

export const ENGLISH_WORDS = ["english", "tiếng anh", "toeic", "ielts"];

// Biên của một từ tính theo chữ cái Unicode: \b của JavaScript chỉ hiểu ASCII nên bỏ sót "đa luồng", "ưu tiên".
export function wordPattern(sources: readonly string[], flags = "giu"): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${sources.join("|")})(?![\\p{L}\\p{N}_])`, flags);
}

const BY_ID = new Map(SKILLS.map((skill) => [skill.id, skill]));

export function skillById(id: string): Skill | undefined {
  return BY_ID.get(id);
}

// Tag câu riêng của sản phẩm được gọi tên (`names` theo Face.name). Mỗi kỹ năng nhiều nhất một sản phẩm.
export function productNamed(id: string, names: readonly string[]): string | undefined {
  return BY_ID.get(id)?.faces?.find((face) => face.tag && names.includes(face.name))?.tag;
}

// Vị trí trong thứ tự học; mã lạ xếp cuối.
export function skillRank(id: string): number {
  const skill = BY_ID.get(id);
  return skill ? SKILLS.indexOf(skill) : SKILLS.length;
}
