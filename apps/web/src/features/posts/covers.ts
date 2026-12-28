// Ảnh bìa từng bài: chọn biểu tượng, màu chặng và chữ trên bìa. Module thuần (không React, không server-only),
// dùng chung cho scripts/build-post-covers.mjs (vẽ SVG/PNG) và cho test. Đổi luật ở đây rồi chạy lại script.

// Màu nền theo chặng: đậm đủ để chữ trắng đạt ≥ 4.5:1, mỗi chặng một sắc khác nhau (không tím, theo DESIGN.md).
export type CoverMotif = "code" | "tree" | "rings" | "table" | "pipeline" | "network" | "layers" | "checks" | "regions" | "loop";
// accent: màu nét hoạ tiết, ô nhãn và bóng ô logo (họ Cloud: cam trên nền mực). Không có thì nét trắng mờ.
export type CoverTheme = { bg: string; motif: CoverMotif; accent?: string };

export const STAGE_THEMES: Record<string, CoverTheme> = {
  "java-basics": { bg: "#c2410c", motif: "code" },
  dsa: { bg: "#0f766e", motif: "tree" },
  "advanced-java": { bg: "#b91c1c", motif: "rings" },
  database: { bg: "#0369a1", motif: "table" },
  spring: { bg: "#3f6212", motif: "layers" },
  production: { bg: "#1f2937", motif: "pipeline" },
  "system-design": { bg: "#1e3a8a", motif: "network" },
  "senior-skills": { bg: "#9d174d", motif: "rings" },
};

// Bài ngoài lộ trình.
export const DEFAULT_THEME: CoverTheme = { bg: "#334155", motif: "network" };

export function coverTheme(stageId: string | undefined): CoverTheme {
  return (stageId && STAGE_THEMES[stageId]) || DEFAULT_THEME;
}

// Khu vực có bìa riêng, thắng màu chặng: bài Message Broker nằm ở chặng System Design trên lộ trình,
// nhưng là một khu vực riêng trong thư viện, nên bìa ghi tên khu vực và dùng màu riêng (cyan đậm, chữ trắng ≈ 7:1).
export const AREA_THEMES: Record<string, CoverTheme> = {
  messaging: { bg: "#155e75", motif: "pipeline" },
};

// Họ chủ đề cho bài ngoài lộ trình (không có chặng): mỗi họ một sắc nền + hoạ tiết sơ đồ riêng + nhãn, để không bài nào
// rơi về nền xám "Bài viết". Dò từ khoá trong slug rồi tag; thứ tự là độ ưu tiên. Chữ trắng trên mọi nền ≥ 4.5:1.
export type CoverFamily = { id: string; theme: CoverTheme; label: { vi: string; en: string } };
const FAMILIES: [RegExp, CoverFamily][] = [
  [/automation-test|selenium|flaky|testng|playwright|cypress|cucumber|rest-assured/, { id: "testing", theme: { bg: "#166534", motif: "checks", accent: "#86efac" }, label: { vi: "Automation Test", en: "Automation Test" } }],
  [/(^|[\s-])aws([\s-]|$)|(^|[\s-])ec2([\s-]|$)|(^|[\s-])s3([\s-]|$)|terraform|disaster-recovery/, { id: "cloud", theme: { bg: "#232f3e", motif: "regions", accent: "#ff9900" }, label: { vi: "AWS & Cloud", en: "AWS & Cloud" } }],
  [/postgres|mysql|backup/, { id: "database", theme: { ...STAGE_THEMES.database }, label: { vi: "Database", en: "Database" } }],
];
// Khu vực → họ khi slug/tag không khớp họ nào ở trên.
const AREA_FAMILIES: Record<string, CoverFamily> = {
  "devops-tooling": { id: "devops", theme: { bg: "#334e7a", motif: "loop", accent: "#93c5fd" }, label: { vi: "DevOps", en: "DevOps" } },
  work: { id: "work", theme: { ...STAGE_THEMES["java-basics"] }, label: { vi: "Đi làm", en: "At work" } },
  spring: { id: "spring", theme: { ...STAGE_THEMES.spring }, label: { vi: "Spring", en: "Spring" } },
  "system-design": { id: "system-design", theme: { ...STAGE_THEMES["system-design"] }, label: { vi: "System Design", en: "System Design" } },
  database: { id: "database", theme: { ...STAGE_THEMES.database }, label: { vi: "Database", en: "Database" } },
  "java-core": { id: "java", theme: { ...STAGE_THEMES["advanced-java"] }, label: { vi: "Java", en: "Java" } },
  concurrency: { id: "java", theme: { ...STAGE_THEMES["advanced-java"] }, label: { vi: "Concurrency", en: "Concurrency" } },
  "oop-design": { id: "design", theme: { ...STAGE_THEMES["java-basics"] }, label: { vi: "OOP & Thiết kế", en: "OOP & Design" } },
  dsa: { id: "dsa", theme: { ...STAGE_THEMES.dsa }, label: { vi: "Thuật toán", en: "Algorithms" } },
  "api-web": { id: "api", theme: { ...STAGE_THEMES.spring }, label: { vi: "Web & API", en: "Web & API" } },
  security: { id: "security", theme: { ...STAGE_THEMES["senior-skills"] }, label: { vi: "Security", en: "Security" } },
};

export function coverFamily(slug: string, tags: string[], area: string | undefined): CoverFamily | undefined {
  for (const haystack of [slug, tags.join(" ")]) for (const [pattern, family] of FAMILIES) if (pattern.test(haystack)) return family;
  return area ? AREA_FAMILIES[area] : undefined;
}

export function postCoverTheme(stageId: string | undefined, area: string | undefined): CoverTheme {
  return (area && AREA_THEMES[area]) || coverTheme(stageId);
}

// Biểu tượng: "si:<slug>" là logo Simple Icons (CC0), "lucide:<tên>" là hình nét Lucide (ISC) cho khái niệm không có logo.
// Từ khoá dò trong slug, rồi trong tag; thứ tự là độ ưu tiên (cụ thể trước, chung chung sau).
const KEYWORD_ICONS: [RegExp, string][] = [
  [/kafka/, "si:apachekafka"],
  [/rabbitmq|message-broker|giao-tiep-realtime/, "si:rabbitmq"],
  [/elasticsearch/, "si:elasticsearch"],
  [/elk|logging|structured-log/, "si:elastic"],
  [/selenium|automation-test|flaky/, "si:selenium"],
  [/terraform/, "si:terraform"],
  [/gitlab/, "si:gitlab"],
  [/gitops|argo/, "si:argo"],
  [/kubernetes|k8s|chien-luoc-deploy|twelve-factor/, "si:kubernetes"],
  [/docker/, "si:docker"],
  [/ci-cd|github-actions/, "si:githubactions"],
  [/nginx|reverse-proxy/, "si:nginx"],
  [/opentelemetry|distributed-tracing/, "si:opentelemetry"],
  [/actuator|prometheus|grafana/, "si:prometheus"],
  [/performance-test|load-test|soak/, "si:apachejmeter"],
  [/garbage|classloader|jvm-vung-nho|bo-nho-ao/, "si:openjdk"],
  [/redis|cache|rate-limit/, "si:redis"],
  [/spring-security|refresh-token/, "si:springsecurity"],
  [/(^|[\s-])jwt([\s-]|$)|xac-thuc/, "si:jsonwebtokens"],
  [/oauth|(^|[\s-])sso([\s-]|$)|rbac/, "si:openid"],
  [/owasp|tan-cong|ma-hoa|mat-khau/, "lucide:shield-check"],
  [/hibernate|(^|[\s-])jpa([\s-]|$)|(^|[\s-])orm([\s-]|$)/, "si:hibernate"],
  [/innodb|mysql/, "si:mysql"],
  [/mongodb|nosql/, "si:mongodb"],
  [/postgres|explain|(^|[\s-])sql([\s-]|$)|index|transaction|mvcc|database|locking|replication|sharding|join|data-modeling|hikaricp|connection-pool/, "si:postgresql"],
  [/junit|mockito|unit-test|testcontainers|test-spring/, "si:junit5"],
  [/(^|[\s-])git([\s-]|$)/, "si:git"],
  [/linux|kernel|he-dieu-hanh|epoll|io-model/, "si:linux"],
  [/mang-may-tinh|(^|[\s-])tcp([\s-]|$)|(^|[\s-])dns([\s-]|$)/, "lucide:globe"],
  [/thanh-toan|vnpay|payment|(^|[\s-])ipn([\s-]|$)/, "lucide:credit-card"],
  [/he-thong-chat|discord|websocket/, "lucide:messages-square"],
  [/news-feed/, "lucide:rss"],
  [/thong-bao|notification/, "lucide:bell"],
  [/url-shortener/, "lucide:link"],
  [/dat-ve-may-bay|booking/, "lucide:plane"],
  [/code-review/, "lucide:git-pull-request"],
  [/mentoring/, "lucide:users"],
  [/uoc-luong|back-of-the-envelope/, "lucide:calculator"],
  [/postmortem|xu-ly-su-co/, "lucide:siren"],
  [/clean-code/, "lucide:code-xml"],
  [/trade-off|giai-quyet-van-de/, "lucide:scale"],
  [/microservices|spring-cloud/, "lucide:boxes"],
  [/kien-truc|ddd|hexagonal/, "lucide:layers"],
  [/idempotency/, "lucide:repeat"],
  [/saga|distributed-transaction/, "lucide:git-merge"],
  [/design-pattern|observer|template-method|adapter|solid/, "lucide:puzzle"],
  [/thread|concurrency|completablefuture|executorservice|race-condition|virtual-thread/, "lucide:cpu"],
  [/cron|quartz|lap-lich|xoa-du-lieu/, "lucide:calendar-clock"],
  [/datetime|ngay-gio|timezone/, "lucide:clock"],
  [/rest-api|web-va-rest|openapi|(^|[\s-])dto([\s-]|$)/, "si:openapiinitiative"],
  [/spring|(^|[\s-])ioc([\s-]|$)|(^|[\s-])aop([\s-]|$)/, "si:springboot"],
  [/cay-va-heap|do-thi/, "lucide:network"],
  [/generics|lambda|stream|reflection|annotation|record|sealed/, "lucide:braces"],
  // AWS không có trong Simple Icons (gỡ theo yêu cầu thương hiệu), nên dùng hình nét; họ Cloud mang màu cam.
  [/(^|[\s-])ec2([\s-]|$)/, "lucide:server"],
  [/(^|[\s-])aws([\s-]|$)|disaster-recovery|(^|[\s-])s3([\s-]|$)/, "lucide:cloud"],
];

const STAGE_ICONS: Record<string, string> = {
  "java-basics": "lucide:coffee",
  dsa: "lucide:binary",
  "advanced-java": "si:openjdk",
  database: "si:postgresql",
  spring: "si:springboot",
  production: "si:docker",
  "system-design": "lucide:network",
  "senior-skills": "lucide:compass",
};

export function stageCoverIcon(stageId: string | undefined): string {
  return (stageId && STAGE_ICONS[stageId]) || "lucide:book-open";
}

// `coverIcon` trong frontmatter thắng mọi luật: "kafka" hay "si:apachekafka" (Simple Icons slug), "lucide:plane".
export function pickCoverIcon(slug: string, tags: string[], stageId: string | undefined, override?: string): string {
  if (override) return override.includes(":") ? override : `si:${override}`;
  // Slug nói bài viết về gì; tag chỉ là chi tiết (bài news feed có tag kafka), nên dò slug trước rồi mới tới tag.
  for (const haystack of [slug, tags.join(" ")]) {
    for (const [pattern, icon] of KEYWORD_ICONS) if (pattern.test(haystack)) return icon;
  }
  return stageCoverIcon(stageId);
}

// Logo phụ (ô nhỏ dưới ô chính): tag → Simple Icons slug. Chỉ logo thật, tối đa 2, khác logo chính.
const TAG_LOGOS: Record<string, string> = {
  java: "openjdk", jvm: "openjdk", selenium: "selenium", junit: "junit5", "junit-5": "junit5", junit5: "junit5", mockito: "junit5", cucumber: "cucumber", jenkins: "jenkins",
  docker: "docker", "docker-compose": "docker", kubernetes: "kubernetes", helm: "helm", "gitlab-ci": "gitlab", "argo-cd": "argo", terraform: "terraform",
  "github-actions": "githubactions", nginx: "nginx", linux: "linux", git: "git", prometheus: "prometheus", grafana: "grafana", opentelemetry: "opentelemetry",
  "spring-boot": "springboot", spring: "springboot", "spring-security": "springsecurity", hibernate: "hibernate", jpa: "hibernate",
  postgresql: "postgresql", postgres: "postgresql", mysql: "mysql", mongodb: "mongodb", redis: "redis", elasticsearch: "elasticsearch",
  kafka: "apachekafka", rabbitmq: "rabbitmq", jwt: "jsonwebtokens", openapi: "openapiinitiative", swagger: "swagger", postman: "postman", gradle: "gradle", jmeter: "apachejmeter",
};

export function coverLogos(tags: string[], mainIcon: string, max = 2): string[] {
  const out: string[] = [];
  for (const tag of tags) {
    const key = tag.toLowerCase();
    // hasOwn: tag "constructor" không được trúng Object.prototype.
    const slug = Object.hasOwn(TAG_LOGOS, key) ? TAG_LOGOS[key] : undefined;
    if (slug && `si:${slug}` !== mainIcon && !out.includes(`si:${slug}`)) out.push(`si:${slug}`);
    if (out.length >= max) break;
  }
  return out;
}

// Hạt giống theo slug (FNV-1a): biến thể hoạ tiết và độ đậm nền, để các bài cùng họ trên lưới không như bản sao.
export function coverSeed(slug: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) hash = Math.imul(hash ^ slug.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

// Mọi quyết định bìa của một bài, một chỗ: script vẽ theo nó, test bắt bài rơi về bìa chung (nền xám + sách mở + "Bài viết").
export type PostCoverSpec = { theme: CoverTheme; family?: CoverFamily; icon: string; logos: string[]; seed: number; fallback: boolean };
export function resolvePostCover(input: { slug: string; tags?: string[]; stageId?: string; area?: string; coverIcon?: string }): PostCoverSpec {
  const tags = input.tags ?? [];
  const areaTheme = input.area ? AREA_THEMES[input.area] : undefined;
  const family = !areaTheme && !input.stageId ? coverFamily(input.slug, tags, input.area) : undefined;
  const theme = areaTheme ?? (input.stageId ? STAGE_THEMES[input.stageId] : undefined) ?? family?.theme ?? DEFAULT_THEME;
  const icon = pickCoverIcon(input.slug, tags, input.stageId, input.coverIcon);
  const fallback = theme === DEFAULT_THEME || icon === "lucide:book-open";
  return { theme, family, icon, logos: coverLogos(tags, icon), seed: coverSeed(input.slug), fallback };
}

// Chữ trên bìa. Tiêu đề bài thường là "Đầu: phần sau". Đầu dùng chung cho nhiều bài ("Java cơ bản", "ORM và JPA")
// thì thành dòng nhỏ phía trên, phần sau là chữ lớn; đầu riêng của bài thì là chữ lớn, phần sau thành dòng phụ.
export type CoverText = { kicker?: string; main: string; sub?: string };

const headKey = (head: string) =>
  head
    .toLowerCase()
    .replace(/\(\d+\)|,?\s*(phần|part)\s*\d+/g, "")
    .replace(/\s+/g, " ")
    .trim();

function splitHead(title: string): [string, string | undefined] {
  const index = title.indexOf(": ");
  return index > 0 ? [title.slice(0, index).trim(), title.slice(index + 2).trim()] : [title.trim(), undefined];
}

// Đầu tiêu đề xuất hiện ở ≥ 2 bài cùng ngôn ngữ.
export function sharedHeads(titles: string[]): Set<string> {
  const counts = new Map<string, number>();
  for (const title of titles) {
    const [head, tail] = splitHead(title);
    if (tail) counts.set(headKey(head), (counts.get(headKey(head)) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, count]) => count >= 2).map(([key]) => key));
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

export function coverText(title: string, shared: Set<string>): CoverText {
  const [head, tail] = splitHead(title);
  if (!tail) return { main: head };
  if (shared.has(headKey(head))) return { kicker: head, main: capitalize(tail) };
  return { main: head, sub: capitalize(tail) };
}

// Ngắt dòng cân: ít dòng nhất có thể, rồi thu hẹp bề ngang để các dòng dài gần bằng nhau.
// measure trả bề rộng một chuỗi; trả undefined nếu không vừa maxLines dòng.
export function balanceLines(text: string, maxWidth: number, maxLines: number, measure: (value: string) => number): string[] | undefined {
  const words = text.split(/\s+/).filter(Boolean);
  const greedy = (width: number) => {
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (current && measure(next) > width) {
        lines.push(current);
        current = word;
      } else current = next;
    }
    if (current) lines.push(current);
    return lines;
  };
  const first = greedy(maxWidth);
  if (first.length > maxLines || first.some((line) => measure(line) > maxWidth)) return undefined;
  let low = 0;
  let high = maxWidth;
  let best = first;
  while (high - low > 2) {
    const mid = (low + high) / 2;
    const lines = greedy(mid);
    if (lines.length <= first.length && lines.every((line) => measure(line) <= mid)) {
      best = lines;
      high = mid;
    } else low = mid;
  }
  return best;
}

// Rút gọn khi chữ quá dài: bỏ dần mệnh đề cuối (sau dấu phẩy hoặc "và"/"and"), cuối cùng mới cắt từ và thêm "…".
export function shortenCandidates(text: string): string[] {
  const out = [text];
  const clauses = text.split(/,\s+|\s+(?:và|and)\s+/);
  for (let count = clauses.length - 1; count >= 1; count--) out.push(clauses.slice(0, count).join(", "));
  const words = text.split(/\s+/);
  for (let count = words.length - 1; count >= 2; count--) out.push(`${words.slice(0, count).join(" ").replace(/[,:;–—-]+$/, "")}…`);
  return [...new Set(out)];
}
