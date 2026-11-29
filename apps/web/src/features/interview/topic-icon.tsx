import { Boxes, Braces, BrainCircuit, Coffee, Cpu, Database, DatabaseZap, Globe, Layers, Leaf, ListTree, MessagesSquare, Network, Repeat2, ShieldCheck, Workflow, type LucideIcon } from "lucide-react";
import { coverTheme } from "@/features/posts/covers";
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

// Icon của nhóm (groups.ts): cùng ô trắng bóng cứng như chủ đề, hình nét lucide màu chặng lộ trình gần nhất.
const GROUP: Record<string, { icon: LucideIcon; stage: string }> = {
  java: { icon: Coffee, stage: "advanced-java" },
  oop: { icon: Boxes, stage: "java-basics" },
  spring: { icon: Leaf, stage: "spring" },
  database: { icon: Database, stage: "database" },
  distributed: { icon: Network, stage: "system-design" },
  "devops-security": { icon: ShieldCheck, stage: "production" },
  "ai-soft-skills": { icon: BrainCircuit, stage: "senior-skills" },
};

export function GroupIcon({ group, className }: { group: string; className?: string }) {
  const { icon: Line, stage } = GROUP[group] ?? { icon: Cpu, stage: "" };
  const color = coverTheme(stage).bg;
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center border border-[#d9dde5] bg-white [&_svg]:size-6", className)} style={{ boxShadow: `4px 4px 0 ${color}` }} aria-hidden="true">
      <Line style={{ color }} strokeWidth={1.75} />
    </span>
  );
}
