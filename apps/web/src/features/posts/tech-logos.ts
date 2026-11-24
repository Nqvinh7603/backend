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

// Logo công nghệ in trên ảnh bìa (Simple Icons, CC0). "java" không có trong bộ (thương hiệu Oracle):
// dùng tách cà phê màu cam Java, vẽ ở components/tech-cover.tsx.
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

// Logo mặc định của từng chặng lộ trình.
const stageLogos: Record<string, LogoKey[]> = {
  "java-basics": ["java", "openjdk"],
  dsa: ["leetcode", "java"],
  "advanced-java": ["openjdk", "java"],
  database: ["postgresql", "mysql", "redis"],
  spring: ["springboot", "hibernate", "spring"],
  production: ["docker", "kubernetes", "githubactions"],
  "system-design": ["kafka", "redis", "nginx"],
  "senior-skills": ["git", "github"],
};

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

export function stageCoverLogos(stageId: string | undefined): TechLogo[] {
  return (stageId ? stageLogos[stageId] : undefined)?.map((key) => logos[key]) ?? [logos.java];
}

// Logo cho một bài: khớp từ khoá trước (tối đa ba), thiếu thì bù bằng logo của chặng.
export function postCoverLogos(slug: string, tags: string[], stageId: string | undefined): TechLogo[] {
  const haystack = [slug, ...tags].join(" ");
  const picked: LogoKey[] = [];
  for (const [pattern, key] of keywordLogos) {
    if (picked.length === 3) break;
    if (pattern.test(haystack) && !picked.includes(key)) picked.push(key);
  }
  const fallback = stageId ? stageLogos[stageId] : ["java" as LogoKey];
  for (const key of fallback) {
    if (picked.length >= 2) break;
    if (!picked.includes(key)) picked.push(key);
  }
  return picked.map((key) => logos[key]);
}

// Màu thương hiệu quá tối (đen, xanh than) thì vẽ bằng màu chữ để còn thấy trên nền tối.
export function isDarkBrand(hex: string) {
  const value = Number.parseInt(hex, 16);
  const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 60;
}
