import { CalendarClock, CreditCard, Landmark, Monitor, Repeat, Server, ShieldAlert, User, Webhook, type LucideIcon } from "lucide-react";
import type { ArchNode } from "@shared/data/architecture";
import { logoByKey, type TechLogo } from "@/features/posts/tech-logos";

// Khối nào là công nghệ có thật (Redis, PostgreSQL, Kafka, Nginx, Spring) thì in logo Simple Icons;
// còn lại (người dùng, ngân hàng, job…) dùng một icon nét đơn giản.
export type NodeIcon = { logo: TechLogo } | { Icon: LucideIcon };

const logoRules: [RegExp, string][] = [
  [/redis/i, "redis"],
  [/postgres|primary|replica/i, "postgresql"],
  [/kafka/i, "kafka"],
  [/exchange|queue|rabbitmq/i, "rabbitmq"],
  [/nginx/i, "nginx"],
  [/spring cloud gateway|^gateway$/i, "spring"],
  [/-service$|^app #/i, "springboot"],
];

const iconRules: [RegExp, LucideIcon][] = [
  [/client|browser/i, Monitor],
  [/user|buyer/i, User],
  [/payment gateway/i, CreditCard],
  [/bank/i, Landmark],
  [/circuit breaker/i, ShieldAlert],
  [/relay/i, Repeat],
  [/job/i, CalendarClock],
  [/hub/i, Webhook],
];

export function nodeIcon(node: ArchNode): NodeIcon {
  const haystack = [node.label.en, node.sub ?? ""];
  for (const [pattern, key] of logoRules) {
    const logo = logoByKey(key);
    if (logo?.path && haystack.some((text) => pattern.test(text))) return { logo };
  }
  for (const [pattern, Icon] of iconRules) if (pattern.test(node.label.en)) return { Icon };
  return { Icon: Server };
}
