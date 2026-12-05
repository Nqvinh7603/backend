// Ảnh bìa từng bài: chọn biểu tượng, màu chặng và chữ trên bìa. Module thuần (không React, không server-only),
// dùng chung cho scripts/build-post-covers.mjs (vẽ SVG/PNG) và cho test. Đổi luật ở đây rồi chạy lại script.

// Màu nền theo chặng: đậm đủ để chữ trắng đạt ≥ 4.5:1, mỗi chặng một sắc khác nhau (không tím, theo DESIGN.md).
export type CoverMotif = "code" | "tree" | "rings" | "table" | "pipeline" | "network" | "layers";
export type CoverTheme = { bg: string; motif: CoverMotif };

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
