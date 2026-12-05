import {
  siApachekafka,
  siCaddy,
  siFastapi,
  siReact,
  siVault,
  siApachemaven,
  siDocker,
  siElasticsearch,
  siGit,
  siGithub,
  siGithubactions,
  siHibernate,
  siJsonwebtokens,
  siJunit5,
  siKubernetes,
  siLeetcode,
  siLinux,
  siMongodb,
  siMysql,
  siNginx,
  siOpenjdk,
  siOpentelemetry,
  siOwasp,
  siPostgresql,
  siPrometheus,
  siRabbitmq,
  siRedis,
  siSpring,
  siSpringboot,
  type SimpleIcon,
} from "simple-icons";

// Logo công nghệ (Simple Icons, CC0) dùng ở trang tác giả và nút của mô phỏng.
// "java" không có trong bộ (thương hiệu Oracle).
export type TechLogo = { key: string; title: string; path?: string; hex: string };

const fromIcon = (key: string, icon: SimpleIcon, title = icon.title): TechLogo => ({ key, title, path: icon.path, hex: icon.hex });

export const JAVA: TechLogo = { key: "java", title: "Java", hex: "E76F00" };

const logos = {
  java: JAVA,
  openjdk: fromIcon("openjdk", siOpenjdk, "JVM"),
  spring: fromIcon("spring", siSpring),
  springboot: fromIcon("springboot", siSpringboot, "Spring Boot"),
  hibernate: fromIcon("hibernate", siHibernate),
  postgresql: fromIcon("postgresql", siPostgresql),
  mysql: fromIcon("mysql", siMysql),
  redis: fromIcon("redis", siRedis),
  kafka: fromIcon("kafka", siApachekafka, "Kafka"),
  rabbitmq: fromIcon("rabbitmq", siRabbitmq),
  docker: fromIcon("docker", siDocker),
  kubernetes: fromIcon("kubernetes", siKubernetes),
  githubactions: fromIcon("githubactions", siGithubactions, "CI/CD"),
  nginx: fromIcon("nginx", siNginx),
  elasticsearch: fromIcon("elasticsearch", siElasticsearch),
  git: fromIcon("git", siGit),
  github: fromIcon("github", siGithub),
  junit: fromIcon("junit", siJunit5, "JUnit 5"),
  opentelemetry: fromIcon("opentelemetry", siOpentelemetry),
  prometheus: fromIcon("prometheus", siPrometheus),
  jwt: fromIcon("jwt", siJsonwebtokens, "JWT"),
  owasp: fromIcon("owasp", siOwasp),
  mongodb: fromIcon("mongodb", siMongodb),
  maven: fromIcon("maven", siApachemaven, "Maven"),
  linux: fromIcon("linux", siLinux),
  leetcode: fromIcon("leetcode", siLeetcode, "Algorithms"),
  vault: fromIcon("vault", siVault, "Vault"),
  caddy: fromIcon("caddy", siCaddy),
  react: fromIcon("react", siReact),
  fastapi: fromIcon("fastapi", siFastapi, "FastAPI"),
} satisfies Record<string, TechLogo>;

type LogoKey = keyof typeof logos;

// Từ khoá trong slug và tag của bài → logo. Thứ tự là độ ưu tiên.
const keywordLogos: [RegExp, LogoKey][] = [
  [/kafka/, "kafka"],
  [/redis/, "redis"],
  [/rabbitmq|message-broker/, "rabbitmq"],
  [/elasticsearch/, "elasticsearch"],
  [/kubernetes|k8s/, "kubernetes"],
  [/docker|container/, "docker"],
  [/ci-cd|github-actions|pipeline/, "githubactions"],
  [/nginx|reverse-proxy|load-balanc/, "nginx"],
  [/tracing|opentelemetry/, "opentelemetry"],
  [/prometheus|grafana|metric|actuator|monitor/, "prometheus"],
  [/jwt|oauth|refresh-token/, "jwt"],
  [/owasp|security|ma-hoa|mat-khau|tan-cong/, "owasp"],
  // Simple Icons không có MyBatis: bài MyBatis dùng họ ảnh của database.
  [/mybatis/, "postgresql"],
  [/spring-boot|spring/, "springboot"],
  [/jpa|hibernate|orm/, "hibernate"],
  [/innodb|mysql/, "mysql"],
  [/postgres|sql|index|transaction|mvcc|database|locking|replication|sharding|join/, "postgresql"],
  [/mongodb|nosql/, "mongodb"],
  [/junit|mockito|unit-test|testcontainers/, "junit"],
  [/maven|gradle/, "maven"],
  [/git/, "git"],
  [/linux|kernel|he-dieu-hanh|io-model|epoll/, "linux"],
  [/jvm|garbage|classloader|bo-nho/, "openjdk"],
];

export function logoByKey(key: string): TechLogo | undefined {
  return (logos as Record<string, TechLogo>)[key];
}

// Màu thương hiệu quá tối (đen, xanh than) thì vẽ bằng màu chữ để còn thấy trên nền tối.
export function isDarkBrand(hex: string) {
  const value = Number.parseInt(hex, 16);
  const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 60;
}

// Ảnh bìa theo họ (public/covers/families/<họ>.webp, scripts/build-covers.mjs): nay chỉ còn dùng cho ảnh trong email bản tin.
// Ảnh bìa từng bài trên web: covers.ts + scripts/build-post-covers.mjs.
// Họ chọn theo logo đầu tiên khớp từ khoá của bài; không khớp thì lấy họ của chặng.
export type CoverFamily =
  | "java" | "dsa" | "jvm" | "postgres" | "mysql" | "redis" | "kafka" | "rabbitmq" | "elasticsearch" | "kubernetes" | "docker" | "cicd"
  | "nginx" | "observability" | "security" | "spring" | "hibernate" | "mongodb" | "testing" | "git" | "linux" | "maven" | "system-design" | "senior";

const familyByLogo: Partial<Record<LogoKey, CoverFamily>> = {
  kafka: "kafka", redis: "redis", rabbitmq: "rabbitmq", elasticsearch: "elasticsearch", kubernetes: "kubernetes", docker: "docker",
  githubactions: "cicd", nginx: "nginx", opentelemetry: "observability", prometheus: "observability", jwt: "security", owasp: "security",
  springboot: "spring", hibernate: "hibernate", mysql: "mysql", postgresql: "postgres", mongodb: "mongodb", junit: "testing",
  maven: "maven", git: "git", linux: "linux", openjdk: "jvm",
};

const familyByStage: Record<string, CoverFamily> = {
  "java-basics": "java", dsa: "dsa", "advanced-java": "jvm", database: "postgres", spring: "spring", production: "docker", "system-design": "system-design", "senior-skills": "senior",
};

export function stageCoverFamily(stageId: string | undefined): CoverFamily {
  return (stageId && familyByStage[stageId]) || "java";
}

export function postCoverFamily(slug: string, tags: string[], stageId: string | undefined): CoverFamily {
  const haystack = [slug, ...tags].join(" ");
  for (const [pattern, key] of keywordLogos) {
    const family = familyByLogo[key];
    if (family && pattern.test(haystack)) return family;
  }
  return stageCoverFamily(stageId);
}
