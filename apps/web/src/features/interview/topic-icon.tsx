import { Boxes, Braces, BrainCircuit, Coffee, Cpu, Database, DatabaseZap, Globe, Layers, Leaf, ListTree, MessagesSquare, Network, Repeat2, ShieldCheck, Workflow, type LucideIcon } from "lucide-react";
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

// Icon của nhóm (groups.ts): cùng ô trắng bóng cứng như chủ đề, hình nét lucide màu chặng lộ trình (group-visual.ts).
const GROUP: Record<string, LucideIcon> = {
  java: Coffee,
  oop: Boxes,
  spring: Leaf,
  database: Database,
  distributed: Network,
  "devops-security": ShieldCheck,
  "ai-soft-skills": BrainCircuit,
};

export function GroupIcon({ group, className }: { group: string; className?: string }) {
  const Line = GROUP[group] ?? Cpu;
  const { color } = groupVisual(group);
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center border border-[#d9dde5] bg-white [&_svg]:size-6", className)} style={{ boxShadow: `4px 4px 0 ${color}` }} aria-hidden="true">
      <Line style={{ color }} strokeWidth={1.75} />
    </span>
  );
}

// Ô logo của nhóm (trang chủ): ô trắng bóng cứng màu chặng, bên trong logo công nghệ màu thương hiệu (file tĩnh,
// scripts/build-group-logos.mjs); nhóm không có logo thì hình nét lucide như GroupIcon.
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

// Bìa thẻ nhóm (trang Phỏng vấn), cùng ngôn ngữ với bìa bài viết: nền màu chặng đặc, ô trắng logo chính và các logo phụ,
// góc phải số chủ đề con. Không ảnh nền, không gradient.
export function GroupCover({ group, label, className }: { group: string; label?: string; className?: string }) {
  const { color, logos } = groupVisual(group);
  const Line = GROUP[group] ?? Cpu;
  return (
    <div className={cn("relative flex h-28 items-center gap-3 overflow-hidden px-5", className)} style={{ backgroundColor: color }} aria-hidden="true">
      <span className="grid size-14 shrink-0 place-items-center border border-white/40 bg-white">
        {logos[0] ? <LogoImage logo={logos[0]} size={32} /> : <Line className="size-7 text-[#131a2b]" strokeWidth={1.75} />}
      </span>
      {logos.slice(1).map((logo) => (
        <span key={logo} className="grid size-10 shrink-0 place-items-center border border-white/40 bg-white">
          <LogoImage logo={logo} size={22} />
        </span>
      ))}
      {label && <span className="absolute top-3 right-4 text-meta font-semibold text-white/90 tabular-nums">{label}</span>}
    </div>
  );
}

function LogoImage({ logo, size }: { logo: string; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh nhỏ, trình duyệt giữ lâu; không cần bộ tối ưu ảnh
  return <img src={groupLogoSrc(logo)} alt="" width={size} height={size} loading="lazy" decoding="async" className="object-contain" style={{ width: size, height: size }} />;
}
