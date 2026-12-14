import { archFlows, type ArchCategory, type ArchFlow, type ArchNode, type ArchStep } from "@shared/data/architecture";

// Toạ độ sơ đồ: mỗi khối là một ô vuông có logo, tên in bên dưới (giống mô phỏng ở trang chủ).
// Lưới tối đa 4 cột x 3 hàng; bề rộng sơ đồ co theo số cột thật của luồng để không chừa khoảng trống.
export const COL_W = 184;
export const ROW_H = 122;
export const NODE = 52;
const TOP = 40;
const GAP = 8; // khoảng hở giữa mũi tên và mép ô
// Chữ trong sơ đồ (tên ô, dòng phụ, số bước) 13px theo toạ độ SVG; SVG không co dưới MIN_SCALE nên chữ thật luôn ≥ 12px.
// Màn hẹp hơn thì sơ đồ cuộn ngang trong khung (simulator.tsx).
export const SIM_TEXT = 13;
export const MIN_SCALE = 12 / SIM_TEXT;
export const LABEL_Y = NODE + 18; // đường chân chữ của tên ô
export const SUB_Y = LABEL_Y + 17; // đường chân chữ của dòng phụ

export type Tone = "ok" | "fail" | "async";
export const TONE_COLOR: Record<Tone, string> = { ok: "#22c55e", fail: "#f59e0b", async: "#3b82f6" };
export const toneOf = (step: ArchStep): Tone => step.kind ?? "ok";

export type PlacedNode = ArchNode & { x: number; y: number };
export type Edge = { key: string; x1: number; y1: number; x2: number; y2: number };

// Thứ tự học từ dễ tới khó (chủ dự án 24/11/2026): một máy chủ, một cache, rồi tới nhiều service và tiền đi qua bên thứ ba.
// 05/12/2026 thêm sáu luồng (index, connection pool, WebSocket, distributed lock, CDC, CQRS) vào đúng chỗ theo độ khó.
// 14/12/2026 thêm nhóm Docker và Kubernetes: blue-green trên một VPS trước, rồi đường request, vòng tự chữa, rolling update.
const DIFFICULTY = [
  "load-balancer", "cache-aside", "db-index-lookup", "read-replica", "db-connection-pool", "api-gateway", "rate-limit", "jwt", "websocket-fanout",
  "blue-green-nginx-vps", "k8s-request-path", "k8s-self-healing", "k8s-rolling-update",
  "rabbitmq-routing", "kafka-consumer-group", "idempotency", "distributed-lock", "circuit-breaker", "kafka-replication", "rabbitmq-dlx-retry",
  "outbox", "cdc-debezium", "cqrs-read-model", "topup-saga", "payment-webhook", "ipn-reconcile",
];
const rank = (id: string) => (DIFFICULTY.indexOf(id) + 1 || DIFFICULTY.length + 1);
export const orderedFlows: ArchFlow[] = [...archFlows].sort((a, b) => rank(a.id) - rank(b.id));

// Luồng mô phỏng gắn với các bài này (bài chính hoặc bài trong `also`), tối đa `limit` luồng, theo thứ tự học.
export function flowsForPosts(slugs: string[], limit = 2): ArchFlow[] {
  const wanted = new Set(slugs);
  return orderedFlows.filter((flow) => [flow.post, ...(flow.also ?? [])].some((slug) => wanted.has(slug))).slice(0, limit);
}

// Số bước nằm trên mỗi mũi tên (để số trong danh sách bước khớp số trên sơ đồ), và trên mỗi ô với bước xử lý tại chỗ.
export function stepNumbers(flow: ArchFlow) {
  const byEdge = new Map<string, number[]>();
  const byNode = new Map<string, number[]>();
  flow.steps.forEach((step, index) => {
    const map = step.from === step.to ? byNode : byEdge;
    const key = step.from === step.to ? step.from : edgeKey(step);
    map.set(key, [...(map.get(key) ?? []), index + 1]);
  });
  return { byEdge, byNode };
}

export function placeFlow(flow: ArchFlow) {
  const maxCol = Math.max(...flow.nodes.map((node) => node.col));
  const maxRow = Math.max(...flow.nodes.map((node) => node.row));
  const nodes: PlacedNode[] = flow.nodes.map((node) => ({ ...node, x: COL_W / 2 + node.col * COL_W, y: TOP + NODE / 2 + node.row * ROW_H }));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const keys = [...new Set(flow.steps.filter((step) => step.from !== step.to).map((step) => `${step.from}>${step.to}`))];
  // Mũi tên đi từ mép ô này tới mép ô kia; có cả chiều ngược lại thì tách hai đường ra hai bên cho khỏi đè.
  const edges = new Map<string, Edge>(
    keys.map((key) => {
      const [from, to] = key.split(">");
      const a = byId.get(from)!;
      const b = byId.get(to)!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      const shift = keys.includes(`${to}>${from}`) ? 7 : 0;
      const ox = (-dy / length) * shift;
      const oy = (dx / length) * shift;
      const [x1, y1] = exit(a, dx / length, dy / length);
      const [x2, y2] = exit(b, -dx / length, -dy / length);
      return [key, { key, x1: x1 + ox, y1: y1 + oy, x2: x2 + ox, y2: y2 + oy }];
    }),
  );
  return { nodes, byId, edges, width: (maxCol + 1) * COL_W, height: TOP + NODE + maxRow * ROW_H + 56 };
}

// Điểm mũi tên rời (hoặc chạm) một ô theo hướng (ux, uy). Phía dưới ô có tên và dòng phụ nên chừa thêm chỗ.
function exit(node: PlacedNode, ux: number, uy: number): [number, number] {
  const halfX = NODE / 2 + GAP;
  const halfY = uy > 0 ? NODE / 2 + (node.sub ? SUB_Y - NODE + 8 : LABEL_Y - NODE + 8) + GAP : NODE / 2 + GAP;
  const t = Math.min(halfX / Math.abs(ux || 1e-9), halfY / Math.abs(uy || 1e-9));
  return [node.x + ux * t, node.y + uy * t];
}

export const edgeKey = (step: ArchStep) => `${step.from}>${step.to}`;

// Nhóm theo chủ đề cho trang Mô phỏng: nhóm xếp theo luồng dễ nhất của nó, trong nhóm giữ thứ tự học.
export function flowGroups(flows: ArchFlow[] = orderedFlows): { category: ArchCategory; flows: ArchFlow[] }[] {
  const groups = new Map<ArchCategory, ArchFlow[]>();
  for (const flow of flows) groups.set(flow.category, [...(groups.get(flow.category) ?? []), flow]);
  return [...groups].map(([category, items]) => ({ category, flows: items }));
}

// Ảnh thu nhỏ của sơ đồ (thẻ ở trang Mô phỏng): cùng lưới 4 x 3 như sơ đồ thật nhưng không có tên ô, nên ô sát nhau hơn
// và mũi tên chạm thẳng mép ô. Khung cố định cho mọi luồng (cùng tỉ lệ trên mọi thẻ), sơ đồ nằm giữa khung.
export const THUMB = { col: 92, row: 50, node: 34, pad: 8 };
export const THUMB_W = THUMB.pad * 2 + THUMB.node + 3 * THUMB.col;
export const THUMB_H = THUMB.pad * 2 + THUMB.node + 2 * THUMB.row;

export function thumbFlow(flow: ArchFlow) {
  const maxCol = Math.max(...flow.nodes.map((node) => node.col));
  const minRow = Math.min(...flow.nodes.map((node) => node.row));
  const maxRow = Math.max(...flow.nodes.map((node) => node.row));
  const offsetX = ((3 - maxCol) * THUMB.col) / 2;
  const offsetY = ((2 - (maxRow - minRow)) * THUMB.row) / 2 - minRow * THUMB.row;
  const half = THUMB.node / 2;
  const nodes = flow.nodes.map((node) => ({ ...node, x: THUMB.pad + half + node.col * THUMB.col + offsetX, y: THUMB.pad + half + node.row * THUMB.row + offsetY }));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const asyncKeys = new Set(flow.steps.filter((step) => step.kind === "async").map(edgeKey));
  const keys = [...new Set(flow.steps.filter((step) => step.from !== step.to).map(edgeKey))];
  const edges = keys.map((key) => {
    const [from, to] = key.split(">");
    const a = byId.get(from)!;
    const b = byId.get(to)!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / length;
    const uy = (b.y - a.y) / length;
    const shift = keys.includes(`${to}>${from}`) ? 4 : 0;
    const reach = Math.min((half + 3) / Math.abs(ux || 1e-9), (half + 3) / Math.abs(uy || 1e-9));
    return { key, x1: a.x + ux * reach - uy * shift, y1: a.y + uy * reach + ux * shift, x2: b.x - ux * reach - uy * shift, y2: b.y - uy * reach + ux * shift, isAsync: asyncKeys.has(key) };
  });
  return { nodes, edges };
}

// Sơ đồ tĩnh đã đặt chỗ, chỉ khối và mũi tên (không chữ của bước): bản xem trước cho khách và sơ đồ ở đầu trang Mô phỏng.
// labelEn: tên tiếng Anh của khối, chỉ để chọn logo / icon (node-icons.ts).
export function flowDiagram(flow: ArchFlow, locale: "vi" | "en") {
  const layout = placeFlow(flow);
  const asyncEdges = new Set(flow.steps.filter((step) => step.kind === "async").map(edgeKey));
  return {
    width: layout.width,
    height: layout.height,
    nodes: layout.nodes.map((node) => ({ id: node.id, label: node.label[locale], labelEn: node.label.en, sub: node.sub, x: node.x, y: node.y })),
    edges: [...layout.edges.values()].map((edge) => ({ ...edge, isAsync: asyncEdges.has(edge.key) })),
  };
}
