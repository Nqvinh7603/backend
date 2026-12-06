// Thêm logo / icon vào sơ đồ Mermaid lúc vẽ sẵn (scripts/build-diagrams.mjs), không sửa nội dung bài.
// Chỉ flowchart; chỉ ô có nhãn BẮT ĐẦU bằng tên một công nghệ hay vai trò quen thuộc ("Kafka", "Redis cache",
// "Client") mới thành ô có icon. Ô là một bước ("Ghi vào Redis") giữ hình hộp để sơ đồ quy trình không rối.
// Khoá SVG vẫn tính từ mã nguồn gốc (diagram-key.ts): đổi bảng này thì vẽ lại bằng --force.

type Rule = { match: RegExp; icon: string };

// Thứ tự quan trọng: tên dài / cụ thể trước (Spring Boot trước Spring, GitHub Actions trước GitHub).
const RULES: Rule[] = [
  // AWS
  { match: /^(amazon |aws )?s3\b/i, icon: "logos:aws-s3" },
  { match: /^(amazon |aws )?rds\b|^aurora\b/i, icon: "logos:aws-rds" },
  { match: /^(amazon |aws )?ec2\b|^auto scaling/i, icon: "logos:aws-ec2" },
  { match: /^(amazon |aws )?(ecs|fargate)\b/i, icon: "logos:aws-ecs" },
  { match: /^(amazon |aws )?eks\b/i, icon: "logos:aws-eks" },
  { match: /^(aws )?lambda\b/i, icon: "logos:aws-lambda" },
  { match: /^(amazon |aws )?sqs\b/i, icon: "logos:aws-sqs" },
  { match: /^(amazon |aws )?sns\b/i, icon: "logos:aws-sns" },
  { match: /^(amazon |aws )?msk\b/i, icon: "logos:aws-msk" },
  { match: /^(amazon |aws )?cloudwatch\b/i, icon: "logos:aws-cloudwatch" },
  { match: /^(amazon |aws )?cloudfront\b/i, icon: "logos:aws-cloudfront" },
  { match: /^(aws )?iam\b/i, icon: "logos:aws-iam" },
  { match: /^(amazon |aws )?(alb|elb|nlb)\b/i, icon: "logos:aws-elb" },
  { match: /^(amazon |aws )?dynamodb\b/i, icon: "logos:aws-dynamodb" },
  { match: /^(amazon |aws )?route ?53\b/i, icon: "logos:aws-route53" },
  { match: /^(aws )?secrets manager\b/i, icon: "logos:aws-secrets-manager" },
  { match: /^(amazon |aws )?ecr\b/i, icon: "logos:aws-ecs" },
  { match: /^(aws )?vpc\b|^internet gateway\b/i, icon: "logos:aws-vpc" },
  // Data, messaging
  { match: /^kafka\b|^(kafka )?broker\b/i, icon: "logos:kafka-icon" },
  { match: /^rabbitmq\b/i, icon: "logos:rabbitmq-icon" },
  { match: /^redis\b/i, icon: "logos:redis" },
  { match: /^postgres(ql)?\b/i, icon: "logos:postgresql" },
  { match: /^mysql\b|^innodb\b/i, icon: "logos:mysql-icon" },
  { match: /^mongo(db)?\b/i, icon: "logos:mongodb-icon" },
  { match: /^elasticsearch\b|^opensearch\b/i, icon: "logos:elasticsearch" },
  // Runtime, platform
  { match: /^spring boot\b|^spring\b/i, icon: "logos:spring-icon" },
  { match: /^(java|jvm)\b/i, icon: "logos:java" },
  { match: /^docker\b/i, icon: "logos:docker-icon" },
  { match: /^(kubernetes|k8s)\b/i, icon: "logos:kubernetes" },
  { match: /^nginx\b/i, icon: "logos:nginx" },
  { match: /^terraform\b/i, icon: "logos:terraform-icon" },
  { match: /^github actions\b/i, icon: "logos:github-actions" },
  { match: /^github\b/i, icon: "logos:github-icon" },
  { match: /^git\b/i, icon: "logos:git-icon" },
  { match: /^jenkins\b/i, icon: "logos:jenkins" },
  { match: /^prometheus\b/i, icon: "logos:prometheus" },
  { match: /^grafana\b/i, icon: "logos:grafana" },
  { match: /^cloudflare\b/i, icon: "logos:cloudflare-icon" },
  // Vai trò chung: icon nét mảnh
  { match: /^(client|browser|trình duyệt|frontend)\b/i, icon: "lucide:monitor-smartphone" },
  { match: /^(mobile app|app di động|điện thoại)\b/i, icon: "lucide:smartphone" },
  { match: /^(user|người dùng|khách hàng|khách)\b/i, icon: "lucide:user" },
  { match: /^(internet)$/i, icon: "lucide:globe" },
  { match: /^(database|db|cơ sở dữ liệu)\b/i, icon: "lucide:database" },
  { match: /^cache\b/i, icon: "lucide:zap" },
  { match: /^api gateway\b/i, icon: "lucide:door-open" },
  { match: /^(llm|openai|claude|gpt)\b/i, icon: "lucide:sparkles" },
  { match: /^(email|mail|smtp)\b/i, icon: "lucide:mail" },
  { match: /^(cron|scheduler)\b/i, icon: "lucide:clock" },
];

export function iconFor(label: string): string | undefined {
  const text = label.replace(/<br\s*\/?>/gi, " ").replace(/[*_`]/g, "").trim();
  // Nhãn dài là một câu / một bước, không phải tên thành phần.
  if (text.length > 40) return undefined;
  return RULES.find((rule) => rule.match.test(text))?.icon;
}

// Định nghĩa ô: ID["nhãn"], ID[nhãn], ID[("nhãn")] (hình trụ), ID("nhãn"), ID(["nhãn"]).
const NODE = /(^|[\s;&>|-])([A-Za-z][\w]*)(\[\(|\(\[|\[|\()("?)([^"\[\]()\n]+?)\4(\)\]|\]\)|\]|\))(?=[\s;&]|-|$)/gm;

// Trả mã nguồn đã thay ô khớp thành ô icon (Mermaid ≥ 11.3: ID@{ icon, label }); sơ đồ khác flowchart giữ nguyên.
export function withIcons(source: string, height = 30): string {
  if (!/^\s*(flowchart|graph)\b/.test(source)) return source;
  const done = new Set<string>();
  const header = source.split("\n")[0];
  const body = source.slice(header.length);
  const next = body.replace(NODE, (whole, lead: string, id: string, _open: string, _q: string, label: string, _close: string, offset: number, all: string) => {
    // Tiêu đề subgraph ("subgraph B["Broker"]") không phải ô.
    if (/subgraph\s*$/.test(all.slice(Math.max(0, offset - 12), offset + lead.length))) return whole;
    if (done.has(id) || /^(subgraph|end|class|classDef|style|click|linkStyle)$/.test(id)) return whole;
    const icon = iconFor(label);
    if (!icon) return whole;
    done.add(id);
    const safe = label.replace(/"/g, "'").replace(/<br\s*\/?>/gi, " ").trim();
    return `${lead}${id}@{ icon: "${icon}", form: "rounded", label: "${safe}", pos: "b", h: ${height} }`;
  });
  return header + next;
}
