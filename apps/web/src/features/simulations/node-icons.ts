import { Box, CalendarClock, CreditCard, FileTerminal, Landmark, Monitor, Repeat, Server, ShieldAlert, SquareTerminal, User, Webhook, type LucideIcon } from "lucide-react";
import type { ArchNode } from "@shared/data/architecture";
import { logoByKey, type TechLogo } from "@/features/posts/tech-logos";

// Khối nào là công nghệ có thật (Redis, PostgreSQL, Kafka, Nginx, Spring) thì in logo Simple Icons;
// còn lại (người dùng, ngân hàng, job…) dùng một icon nét đơn giản.
// Thứ tự có nghĩa: "ReplicaSet" phải đứng trước luật /replica/ của PostgreSQL; Ingress controller (sub "nginx") lấy logo Nginx.
export type NodeIcon = { logo: TechLogo } | { Icon: LucideIcon };

const logoRules: [RegExp, string][] = [
  [/replicaset/i, "kubernetes"],
  [/redis/i, "redis"],
  [/postgres|primary|replica/i, "postgresql"],
  [/kafka/i, "kafka"],
  [/exchange|queue|rabbitmq/i, "rabbitmq"],
  [/nginx/i, "nginx"],
  [/^service$|api server|controller|scheduler|kubelet/i, "kubernetes"],
  [/^app (blue|green)$/i, "docker"],
  [/github actions/i, "githubactions"],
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
  [/kubectl/i, SquareTerminal],
  [/script/i, FileTerminal],
  [/^pods?\b/i, Box],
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
