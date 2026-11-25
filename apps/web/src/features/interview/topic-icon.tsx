import { Boxes, Braces, Cpu, Globe, Layers, ListTree, MessagesSquare, Network, Repeat2, Workflow, type LucideIcon } from "lucide-react";
import { isDarkBrand, logoByKey } from "@/features/posts/tech-logos";
import { cn } from "@/lib/utils";

// Icon của chủ đề phỏng vấn: logo công nghệ (Simple Icons) nếu chủ đề gắn với một công nghệ, không thì icon nét lucide.
// Chủ đề lạ (thêm thư mục mới mà chưa khai báo) dùng icon mặc định.
const BRAND: Record<string, string> = {
  "spring-boot": "springboot",
  "database-sql": "postgresql",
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
  transactions: Repeat2,
  microservices: Network,
  "system-design": Layers,
  behavioral: MessagesSquare,
};

export function TopicIcon({ topic, className }: { topic: string; className?: string }) {
  const logo = BRAND[topic] ? logoByKey(BRAND[topic]) : undefined;
  const Line = LINE[topic] ?? Cpu;
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center border border-border bg-background", className)} aria-hidden="true">
      {logo?.path ? (
        <svg viewBox="0 0 24 24" className={cn("size-6", isDarkBrand(logo.hex) && "text-foreground")} fill={isDarkBrand(logo.hex) ? "currentColor" : `#${logo.hex}`}>
          <path d={logo.path} />
        </svg>
      ) : (
        <Line className="size-6 text-primary" strokeWidth={1.75} />
      )}
    </span>
  );
}
