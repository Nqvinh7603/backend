import type { CSSProperties } from "react";

// Logo thật của công nghệ, một logo lớn cho mỗi chủ đề. File vẽ sẵn ở public/icons/logos (scripts/build-group-logos.mjs đọc bảng này).
// Phiến trắng bo góc phía sau chỉ hiện trên nền tối (tile-surface.css), vì vài logo màu đen hoặc xanh sẫm.
// Chủ đề không gắn với công nghệ nào (OOP, thuật toán, đa luồng) không có ở đây: chúng dùng hình vẽ màu thương hiệu.
export const TECH_LOGOS = {
  java: "java",
  spring: "spring-icon",
  database: "postgresql",
  distributed: "kafka-icon",
  devops: "docker-icon",
  qa: "selenium",
  ai: "claude-icon",
  api: "swagger",
  shield: "oauth",
  git: "git-icon",
  kubernetes: "kubernetes",
  monitor: "grafana",
  network: "claude-icon",
  cloud: "aws-ec2",
  queue: "rabbitmq-icon",
  memory: "redis",
  hibernate: "hibernate",
  jwt: "jwt-icon",
  nginx: "nginx",
  actions: "github-actions",
  metrics: "prometheus",
  aws: "aws",
} as const satisfies Record<string, string>;

export type TechArtId = keyof typeof TECH_LOGOS;
export const isTechArt = (art: string): art is TechArtId => Object.hasOwn(TECH_LOGOS, art);

// Màu hãng cho nền ô, số và vạch (--tech, tile-surface.css) khi hình không theo màu của nhóm; hình vẽ dùng xanh thương hiệu.
const COLORS: Record<TechArtId, string> = {
  java: "#e76f00",
  spring: "#5fa62f",
  database: "#336791",
  distributed: "#475569",
  devops: "#2396ed",
  qa: "#2cb134",
  ai: "#d97757",
  api: "#5fa62f",
  shield: "#475569",
  git: "#de4c36",
  kubernetes: "#326de6",
  monitor: "#f05a28",
  network: "#d97757",
  cloud: "#e58a00",
  queue: "#f26a1b",
  memory: "#c6302b",
  hibernate: "#59666c",
  jwt: "#475569",
  nginx: "#009639",
  actions: "#2088ff",
  metrics: "#e6522c",
  aws: "#e58a00",
};
export const techStyle = (art: string) => ({ "--tech": isTechArt(art) ? COLORS[art] : "#1d4ed8" }) as CSSProperties;

// Chỉ có logo, cho ô vuông nhỏ.
export function TechMark({ art, className }: { art: TechArtId; className?: string }) {
  return (
    <svg viewBox="0 0 102 102" className={className} aria-hidden="true" focusable="false">
      <image href={`/icons/logos/${TECH_LOGOS[art]}.svg`} width="102" height="102" />
    </svg>
  );
}

// Khung 200×160, đáy nằm trên y = 150 như mọi hình khác.
export function TechLogo({ art, className }: { art: TechArtId; className?: string }) {
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden="true" focusable="false">
      <rect x="62" y="20" width="130" height="130" rx="30" className="tech-plate" />
      <image href={`/icons/logos/${TECH_LOGOS[art]}.svg`} x="76" y="34" width="102" height="102" />
    </svg>
  );
}
