import {
  ArrowDownUp,
  ArrowLeftRight,
  Atom,
  BookOpen,
  Bot,
  Boxes,
  Bug,
  Building2,
  Cable,
  Calculator,
  CalendarClock,
  CheckCheck,
  ClipboardCheck,
  Coins,
  Component,
  Copy,
  Database,
  FileCode,
  FlaskConical,
  Gauge,
  GitPullRequest,
  Globe,
  Hash,
  Hexagon,
  Inbox,
  KeyRound,
  Layers,
  LayoutList,
  Lightbulb,
  ListChecks,
  Lock,
  MemoryStick,
  MousePointerClick,
  Network,
  Puzzle,
  Quote,
  Repeat,
  Rocket,
  Route,
  Ruler,
  ScanSearch,
  Scale,
  Send,
  Server,
  ServerCrash,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Siren,
  Sigma,
  Split,
  Table,
  TestTube,
  Timer,
  TriangleAlert,
  UserCheck,
  Users,
  Variable,
  Waves,
  Webhook,
  Workflow,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { logoByKey } from "@/features/posts/tech-logos";
import { cn } from "@/lib/utils";
import { topicColor } from "./topic-icon";

// Icon của từng bộ câu (chủ đề con, 30/11/2026: thẻ bộ toàn chữ "nhìn chán"). Cùng ô trắng bóng cứng màu chặng như TopicIcon:
// bộ gắn với một công nghệ cụ thể dùng logo thương hiệu (Simple Icons), bộ khái niệm dùng hình nét lucide màu chặng.
// Khoá "<chủ đề>/<id bộ>"; bộ chưa có trong bảng dùng icon của chủ đề (Cpu nếu không có).
const LOGO: Record<string, string> = {
  "java-core/how-java-runs": "openjdk",
  "jvm/jvm-internals": "openjdk",
  "jvm/os-under-jvm": "linux",
  "spring-boot/ioc-beans": "spring",
  "spring-boot/boot-config": "springboot",
  "jpa-hibernate/setup-mapping": "hibernate",
  "jpa-hibernate/spring-data-queries": "spring",
  "sql-queries/sql-basics": "postgresql",
  "data-modeling/replication-ha": "mysql",
  "data-modeling/elasticsearch": "elasticsearch",
  "caching-redis/redis-core": "redis",
  "caching-redis/redis-ops": "redis",
  "messaging-kafka/messaging-basics": "rabbitmq",
  "messaging-kafka/kafka-core": "kafka",
  "devops/git": "git",
  "devops/docker": "docker",
  "devops/proxy": "nginx",
  "devops/kubernetes": "kubernetes",
  "devops/observability": "opentelemetry",
  "devops/delivery": "githubactions",
  "testing/unit-tests": "junit",
  "security/web-attacks": "owasp",
  "security/sessions-tokens": "jwt",
};

const LINE: Record<string, LucideIcon> = {
  "java-core/types-operators": Variable,
  "java-core/strings-equality": Quote,
  "java-core/classes-enums-records": Boxes,
  "java-core/exceptions": TriangleAlert,
  "java-core/generics": Hash,
  "java-core/lambda-streams": Waves,
  "java-core/date-time": CalendarClock,
  "java-core/reflection-annotations": ScanSearch,
  "java-core/performance-upgrades": Rocket,
  "jvm/production-troubleshooting": Siren,
  "collections-dsa/choose-collection": LayoutList,
  "collections-dsa/sorting-comparing": ArrowDownUp,
  "collections-dsa/hashmap-inside": Hash,
  "collections-dsa/concurrent-collections": Shuffle,
  "collections-dsa/algorithms": Sigma,
  "collections-dsa/design-problems": Puzzle,
  "concurrency/thread-basics": Workflow,
  "concurrency/shared-state": Lock,
  "concurrency/thread-pools": Server,
  "concurrency/async-virtual-threads": Zap,
  "oop-design/oop-basics": Boxes,
  "oop-design/solid": Ruler,
  "oop-design/creational-patterns": Component,
  "oop-design/structural-behavioral-patterns": Puzzle,
  "oop-design/clean-code": Wrench,
  "oop-design/architecture": Layers,
  "oop-design/ddd": Hexagon,
  "spring-boot/web-mvc": Route,
  "spring-boot/aop-proxy": Atom,
  "spring-boot/jobs-ops": Gauge,
  "jpa-hibernate/persistence-context": MemoryStick,
  "jpa-hibernate/relationships": Network,
  "jpa-hibernate/queries-performance": Gauge,
  "jpa-hibernate/mybatis": FileCode,
  "web-api/http-network": Globe,
  "web-api/rest-design": Route,
  "web-api/protocols": ArrowLeftRight,
  "web-api/failure-handling": ServerCrash,
  "testing/integration-tests": FlaskConical,
  "testing/performance-tests": Gauge,
  "automation-testing/manual-basics": ClipboardCheck,
  "automation-testing/test-design": Table,
  "automation-testing/selenium-basics": MousePointerClick,
  "automation-testing/framework-basics": Layers,
  "automation-testing/flaky-ci": Bug,
  "automation-testing/strategy": Route,
  "sql-queries/joins-subqueries": Table,
  "sql-queries/window-cte-classics": LayoutList,
  "sql-queries/indexes": BookOpen,
  "sql-queries/query-tuning": ScanSearch,
  "sql-queries/connection-pool": Cable,
  "data-modeling/schema-basics": Table,
  "data-modeling/schema-patterns": Copy,
  "data-modeling/time-data": CalendarClock,
  "data-modeling/domain-cases": Building2,
  "data-modeling/partition-sharding": Split,
  "data-modeling/choose-database": Database,
  "transactions/acid-isolation": ShieldCheck,
  "transactions/database-locks": Lock,
  "transactions/concurrency-control": Shuffle,
  "transactions/spring-transactional": Repeat,
  "system-design/approach": Lightbulb,
  "system-design/building-blocks": Layers,
  "system-design/estimation": Calculator,
  "system-design/scale-reliability": Scale,
  "system-design/classic-designs": Building2,
  "microservices/boundaries": Split,
  "microservices/communication": Send,
  "microservices/resilience": ShieldCheck,
  "microservices/distributed-transactions": Repeat,
  "microservices/integrations": Webhook,
  "microservices/distributed-jobs": Timer,
  "caching-redis/cache-basics": Zap,
  "caching-redis/cache-failures": TriangleAlert,
  "caching-redis/redis-patterns": KeyRound,
  "messaging-kafka/producer": Send,
  "messaging-kafka/consumer": Inbox,
  "messaging-kafka/reliable-processing": CheckCheck,
  "security/foundations": KeyRound,
  "security/spring-security-oauth": UserCheck,
  "security/authorization": ShieldCheck,
  "security/service-to-service": ShieldAlert,
  "ai-llm/basics": Bot,
  "ai-llm/llm-calls": Timer,
  "ai-llm/cost-observability": Coins,
  "ai-llm/agents-tools": Wrench,
  "ai-llm/rag-search": ScanSearch,
  "ai-llm/testing-llm": TestTube,
  "ai-llm/ai-written-code": GitPullRequest,
  "behavioral/new-work": Rocket,
  "behavioral/project-stories": BookOpen,
  "behavioral/code-review": GitPullRequest,
  "behavioral/incidents": Bug,
  "behavioral/estimation": Calculator,
  "behavioral/people": Users,
};

// plain: ô nền nhạt theo màu chủ đề, không viền, không bóng (dùng trên thẻ bộ câu để thẻ bớt đường kẻ).
export function SetIcon({ topic, set, className, plain }: { topic: string; set: string; className?: string; plain?: boolean }) {
  const key = `${topic}/${set}`;
  const logo = LOGO[key] ? logoByKey(LOGO[key]) : undefined;
  const Line = LINE[key] ?? ListChecks;
  const color = topicColor(topic);
  return (
    <span
      className={cn("grid size-12 shrink-0 place-items-center [&_svg]:size-6", plain ? "" : "border border-[#d9dde5] bg-white", className)}
      style={plain ? { backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)` } : { boxShadow: `4px 4px 0 ${color}` }}
      aria-hidden="true"
    >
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

// Logo quá sáng (vàng nhạt, trắng) vẽ bằng màu chữ đậm như bìa, để ô trắng vẫn đọc được.
function brandFill(hex: string) {
  const value = Number.parseInt(hex, 16);
  const lum = 0.2126 * ((value >> 16) & 255) + 0.7152 * ((value >> 8) & 255) + 0.0722 * (value & 255);
  return lum > 185 ? "#131a2b" : `#${hex}`;
}

