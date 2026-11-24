// Họa tiết nền của ảnh bìa, mỗi loại gắn với chủ đề: cây (thuật toán), lưới bảng (database), pipeline (DevOps),
// mạng nút (system design), dòng code (Java, Spring), vòng đồng tâm (JVM, kỹ năng senior). Vẽ bằng nét màu của chặng.
export type Motif = "tree" | "table" | "pipeline" | "network" | "code" | "rings";

export const stageMotif: Record<string, Motif> = {
  "java-basics": "code",
  dsa: "tree",
  "advanced-java": "rings",
  database: "table",
  spring: "code",
  production: "pipeline",
  "system-design": "network",
  "senior-skills": "rings",
};

export function CoverMotif({ motif, color }: { motif: Motif; color: string }) {
  return (
    <svg className="absolute inset-0 size-full" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ color }}>
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.28">
        {MOTIFS[motif]}
      </g>
    </svg>
  );
}

const node = (x: number, y: number, r = 5) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="currentColor" fillOpacity="0.35" />;

const MOTIFS: Record<Motif, React.ReactNode> = {
  tree: (
    <>
      <path d="M262 22 L232 58 M262 22 L292 58 M232 58 L216 96 M232 58 L248 96 M292 58 L306 96 M216 96 L206 134 M216 96 L226 134" />
      {[node(262, 22), node(232, 58), node(292, 58), node(216, 96), node(248, 96), node(306, 96), node(206, 134), node(226, 134)]}
      <path d="M44 128 L24 160 M44 128 L64 160" />
      {[node(44, 128), node(24, 160, 4), node(64, 160, 4)]}
    </>
  ),
  table: (
    <>
      <rect x="214" y="18" width="92" height="64" rx="6" />
      <path d="M214 34 H306 M214 50 H306 M214 66 H306 M244 18 V82 M276 18 V82" />
      <rect x="14" y="110" width="70" height="52" rx="6" />
      <path d="M14 124 H84 M14 138 H84 M14 152 H84 M40 110 V162" />
      <path d="M84 136 C130 136 170 60 214 50" strokeDasharray="4 5" />
    </>
  ),
  pipeline: (
    <>
      <path d="M10 148 H70 M90 148 H150 M170 148 H230 M250 148 H310" />
      <path d="M64 142 L70 148 L64 154 M144 142 L150 148 L144 154 M224 142 L230 148 L224 154" />
      {[node(80, 148, 7), node(160, 148, 7), node(240, 148, 7)]}
      <path d="M232 24 h60 a10 10 0 0 1 10 10 v20 a10 10 0 0 1 -10 10 h-60 a10 10 0 0 1 -10 -10 v-20 a10 10 0 0 1 10 -10 z" />
      <path d="M236 36 h18 M236 46 h30" />
    </>
  ),
  network: (
    <>
      <path d="M30 40 L96 24 L150 52 L96 92 Z M150 52 L240 30 L296 70 L240 110 L150 52 M240 110 L286 150 M96 92 L60 150 L150 160 L240 110" />
      {[node(30, 40), node(96, 24), node(150, 52), node(96, 92), node(240, 30), node(296, 70), node(240, 110), node(286, 150), node(60, 150), node(150, 160)]}
    </>
  ),
  code: (
    <>
      <path d="M220 26 H300 M236 42 H292 M236 58 H276 M220 74 H264 M236 90 H300" strokeWidth="5" opacity="0.7" />
      <path d="M22 116 l-12 18 l12 18 M58 116 l12 18 l-12 18" strokeWidth="2.5" />
      <path d="M84 128 H150 M84 142 H128" strokeWidth="5" opacity="0.7" />
    </>
  ),
  rings: (
    <>
      <circle cx="270" cy="40" r="22" />
      <circle cx="270" cy="40" r="40" />
      <circle cx="270" cy="40" r="58" strokeDasharray="3 6" />
      <circle cx="40" cy="150" r="16" />
      <circle cx="40" cy="150" r="30" strokeDasharray="3 6" />
    </>
  ),
};
