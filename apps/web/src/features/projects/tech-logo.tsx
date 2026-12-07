import { Activity, ArrowLeftRight, Bot, Boxes, Braces, CalendarClock, CheckCheck, Code, Copy, Database, DatabaseZap, FlaskConical, Layers, LifeBuoy, ListChecks, Radio, ShieldCheck, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { techById, type Tech } from "./techs";

const ICONS: Record<NonNullable<Tech["icon"]>, LucideIcon> = {
  layers: Layers,
  "shield-check": ShieldCheck,
  "flask-conical": FlaskConical,
  "list-checks": ListChecks,
  copy: Copy,
  activity: Activity,
  "life-buoy": LifeBuoy,
  radio: Radio,
  boxes: Boxes,
  "calendar-clock": CalendarClock,
  bot: Bot,
  braces: Braces,
  code: Code,
  "arrow-left-right": ArrowLeftRight,
  database: Database,
  "database-zap": DatabaseZap,
  "check-check": CheckCheck,
};

// Logo màu đen gần hết: đảo màu ở nền tối để còn thấy.
const DARK_INVERT = new Set(["kafka-icon", "mysql-icon", "nextjs-icon", "express", "aws"]);

// Logo thương hiệu (SVG tĩnh /icons/logos, vẽ sẵn bằng scripts/build-group-logos.mjs) hoặc hình nét lucide màu chữ.
export function TechLogo({ id, size = 16, className }: { id: string; size?: number; className?: string }) {
  const tech = techById(id);
  if (tech?.logo) {
    // eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh nhỏ, không cần tối ưu ảnh
    return <img src={`/icons/logos/${tech.logo}.svg`} alt="" width={size} height={size} className={cn("shrink-0 object-contain", DARK_INVERT.has(tech.logo) && "dark:invert", className)} style={{ width: size, height: size }} />;
  }
  const Icon = (tech?.icon && ICONS[tech.icon]) || Code;
  return <Icon aria-hidden="true" className={cn("shrink-0 text-foreground", className)} style={{ width: size, height: size }} />;
}

export function techName(id: string) {
  return techById(id)?.name ?? id;
}
