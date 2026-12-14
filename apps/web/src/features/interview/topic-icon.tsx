import { Boxes, Braces, BrainCircuit, ClipboardCheck, Coffee, Cpu, Database, DatabaseZap, Globe, Layers, Leaf, ListTree, MessagesSquare, MousePointerClick, Network, Repeat2, ShieldCheck, Workflow, type LucideIcon } from "lucide-react";
import { coverTheme } from "@/features/posts/covers";
import { groupLogoSrc, groupVisual } from "./group-visual";
import { logoByKey } from "@/features/posts/tech-logos";
import { cn } from "@/lib/utils";

// Icon của chủ đề phỏng vấn, cùng ngôn ngữ với bìa bài viết: ô vuông trắng có bóng cứng lệch màu chặng lộ trình,
// bên trong là logo công nghệ (Simple Icons, màu thương hiệu) hoặc hình nét lucide màu chặng.
// Ô luôn trắng kể cả nền tối (như bìa), nên logo tối màu vẫn đọc được. Chủ đề lạ dùng icon và màu mặc định.
const STAGE: Record<string, string> = {
  "java-core": "java-basics",
  "oop-design": "java-basics",
  "collections-dsa": "dsa",
  concurrency: "advanced-java",
  jvm: "advanced-java",
  "spring-boot": "spring",
  testing: "spring",
  "automation-testing": "spring",
  "web-api": "spring",
  security: "spring",
  "sql-queries": "database",
  "data-modeling": "database",
  "jpa-hibernate": "database",
  transactions: "database",
  "caching-redis": "database",
  "messaging-kafka": "production",
  devops: "production",
  microservices: "system-design",
  "system-design": "system-design",
  "ai-llm": "system-design",
  behavioral: "senior-skills",
};

const BRAND: Record<string, string> = {
  "spring-boot": "springboot",
  "sql-queries": "postgresql",
  "jpa-hibernate": "hibernate",
  "caching-redis": "redis",
  "messaging-kafka": "kafka",
  devops: "docker",
  testing: "junit",
  security: "owasp",
  jvm: "openjdk",
};

const LINE: Record<string, LucideIcon> = {
  "java-core": Braces,
  "oop-design": Boxes,
  "collections-dsa": ListTree,
  concurrency: Workflow,
  "web-api": Globe,
  "data-modeling": DatabaseZap,
  transactions: Repeat2,
  microservices: Network,
  "system-design": Layers,
  "ai-llm": BrainCircuit,
  "automation-testing": MousePointerClick,
  behavioral: MessagesSquare,
};

export function topicColor(topic: string) {
  return coverTheme(STAGE[topic]).bg;
}

export function TopicIcon({ topic, className }: { topic: string; className?: string }) {
  const logo = BRAND[topic] ? logoByKey(BRAND[topic]) : undefined;
  const Line = LINE[topic] ?? Cpu;
  const color = topicColor(topic);
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center border border-[#d9dde5] bg-white [&_svg]:size-6", className)} style={{ boxShadow: `4px 4px 0 ${color}` }} aria-hidden="true">
      {logo?.path ? (
        <svg viewBox="0 0 24 24" fill={brandFill(logo.hex)}>
          <path d={logo.path} />
        </svg>
      ) : (
        <Line style={{ color }} strokeWidth={1.75} />
      )}
    </span>
  );
}

// Trên nền trắng: logo quá sáng (vàng nhạt, trắng) hay quá tối vẫn rõ; quá sáng thì vẽ bằng màu chữ đậm như bìa.
function brandFill(hex: string) {
  const value = Number.parseInt(hex, 16);
  const lum = 0.2126 * ((value >> 16) & 255) + 0.7152 * ((value >> 8) & 255) + 0.0722 * (value & 255);
  return lum > 185 ? "#131a2b" : `#${hex}`;
}

// Icon của nhóm (groups.ts): ô trắng bóng cứng, hình nét lucide màu chặng (khi nhóm không có logo hợp).
const GROUP: Record<string, LucideIcon> = {
  java: Coffee,
  oop: Boxes,
  spring: Leaf,
  qa: ClipboardCheck,
  database: Database,
  distributed: Network,
  "devops-security": ShieldCheck,
  "ai-soft-skills": BrainCircuit,
};

function GroupIcon({ group, className }: { group: string; className?: string }) {
  const Line = GROUP[group] ?? Cpu;
  const { color } = groupVisual(group);
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center border border-[#d9dde5] bg-white [&_svg]:size-6", className)} style={{ boxShadow: `4px 4px 0 ${color}` }} aria-hidden="true">
      <Line style={{ color }} strokeWidth={1.75} />
    </span>
  );
}

// Ô logo của nhóm (trang chủ): ô trắng bóng cứng màu chặng, bên trong logo công nghệ màu thương hiệu (file tĩnh,
// scripts/build-group-logos.mjs); nhóm không có logo thì hình nét lucide (GROUP).
// flat + logoSize: ô nhỏ không bóng (nhãn chủ đề trên thẻ chốt mẫu).
export function GroupLogoTile({ group, flat, logoSize = 24, className }: { group: string; flat?: boolean; logoSize?: number; className?: string }) {
  const { color, logos } = groupVisual(group);
  if (!logos[0]) return <GroupIcon group={group} className={className} />;
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center border border-[#d9dde5] bg-white", className)} style={flat ? undefined : { boxShadow: `4px 4px 0 ${color}` }} aria-hidden="true">
      <LogoImage logo={logos[0]} size={logoSize} />
    </span>
  );
}

// Ô icon gọn của thẻ nhóm (14/12/2026, thay bìa màu cao 144px): nền ngả màu chặng 12%, logo đầu tiên trên ô trắng nhỏ
// (logo tối vẫn đọc được ở nền tối), hay hình nét màu chặng. Thẻ đặt màu chặng vào --tone (lớp .tone, globals.css).
export function GroupChip({ group, className }: { group: string; className?: string }) {
  const { logos } = groupVisual(group);
  const Line = GROUP[group] ?? Cpu;
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center bg-[color-mix(in_srgb,var(--kind)_14%,transparent)]", className)} aria-hidden="true">
      {logos[0] ? (
        <span className="grid size-7 place-items-center bg-white">
          <LogoImage logo={logos[0]} size={18} />
        </span>
      ) : (
        <Line className="size-[18px] text-(--kind)" strokeWidth={1.75} />
      )}
    </span>
  );
}

function LogoImage({ logo, size }: { logo: string; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh nhỏ, trình duyệt giữ lâu; không cần bộ tối ưu ảnh
  return <img src={groupLogoSrc(logo)} alt="" width={size} height={size} loading="lazy" decoding="async" className="object-contain" style={{ width: size, height: size }} />;
}
