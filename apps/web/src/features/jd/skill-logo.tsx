import { Activity, ArrowLeftRight, Blocks, Bot, Boxes, CheckCheck, Cloud, Cpu, Database, DatabaseZap, Globe, Layers, ListTree, MessagesSquare, Network, Route, Search, ShieldCheck, Table2, Terminal, Workflow, type LucideIcon } from "lucide-react";
import type { SkillIcon } from "./skills";

const ICONS: Record<SkillIcon, LucideIcon> = { boxes: Boxes, "list-tree": ListTree, workflow: Workflow, cpu: Cpu, "shield-check": ShieldCheck, database: Database, "database-zap": DatabaseZap, table: Table2, search: Search, globe: Globe, "arrow-left-right": ArrowLeftRight, network: Network, layers: Layers, "check-check": CheckCheck, route: Route, blocks: Blocks, terminal: Terminal, activity: Activity, messages: MessagesSquare, bot: Bot, cloud: Cloud };

// Logo thật của công nghệ, hoặc hình nét xanh thương hiệu. Nền tối: logo đứng trên phiến trắng (jd.css) vì vài logo màu đen.
export function SkillLogo({ logo, icon, size = "md" }: { logo?: string; icon: SkillIcon; size?: "sm" | "md" }) {
  const Icon = ICONS[icon];
  return (
    <span className="jd-logo" data-size={size} data-plate={Boolean(logo) || undefined} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh nhỏ, không cần tối ưu ảnh */}
      {logo ? <img src={`/icons/logos/${logo}.svg`} alt="" loading="lazy" decoding="async" /> : <Icon strokeWidth={1.75} />}
    </span>
  );
}
