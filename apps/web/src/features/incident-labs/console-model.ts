// Phần thuần của bàn trực sự cố (không React): đồng hồ, điểm dự kiến, cây file, bản nháp code, diff lời giải.
// Test: console-model.test.ts.
import type { Attempt, LabFile } from "./types";

// ---- Đồng hồ ----

// Giây đã trôi tính theo giờ server (attempt.now) cộng thời gian đã qua ở trình duyệt kể từ lúc nhận (receivedAt / clientNow
// là Date.now() của trình duyệt), nên giờ máy người xem lệch cũng không sao. Lượt đã xong: đóng băng ở finishedAt.
export function elapsedSeconds(attempt: Pick<Attempt, "startedAt" | "now" | "finishedAt">, receivedAt: number, clientNow: number) {
  const start = Date.parse(attempt.startedAt);
  if (attempt.finishedAt) return Math.max(0, Math.floor((Date.parse(attempt.finishedAt) - start) / 1000));
  const serverNow = Date.parse(attempt.now) + Math.max(0, clientNow - receivedAt);
  return Math.max(0, Math.floor((serverNow - start) / 1000));
}

// mm:ss, từ một giờ thì h:mm:ss.
export function formatClock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(s / 3600);
  return hours > 0 ? `${hours}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`;
}

// ---- Điểm (cùng công thức với API, Scoring.java): nguyên nhân gốc 30 + đã sửa 40 + thời gian 20 + gợi ý 10 ----

export const SCORE_MAX = { rootCause: 30, fix: 40, time: 20, hints: 10 } as const;
const HINT_COSTS = [3, 3, 4];

// Đủ 20 trong số phút của bài, giảm tuyến tính về 0 ở 3 lần số phút.
export function timePoints(seconds: number, minutes: number) {
  const budget = minutes * 60;
  if (seconds <= budget) return SCORE_MAX.time;
  if (seconds >= 3 * budget) return 0;
  return Math.round((SCORE_MAX.time * (3 * budget - seconds)) / (2 * budget));
}

export function hintPoints(hintsUsed: number) {
  return SCORE_MAX.hints - HINT_COSTS.slice(0, Math.max(0, hintsUsed)).reduce((sum, cost) => sum + cost, 0);
}

// Điểm mà gợi ý kế tiếp sẽ trừ (0 khi đã mở hết).
export const nextHintCost = (hintsUsed: number) => HINT_COSTS[hintsUsed] ?? 0;

// ---- Cây file ----

export type TreeNode = { kind: "dir"; name: string; path: string; children: TreeNode[] } | { kind: "file"; name: string; path: string; file: LabFile };

// Bỏ mọi thư mục chung của tất cả file (src/main/java/com/shop/) và gộp thư mục chỉ có một thư mục con (com/shop → "com/shop", kiểu IDE).
// Thư mục trước file, mỗi nhóm theo tên.
export function buildTree(files: readonly LabFile[]): TreeNode[] {
  const split = files.map((file) => file.path.split("/"));
  let common = 0;
  while (split.length && split.every((parts) => parts.length - 1 > common && parts[common] === split[0][common])) common++;
  const root: TreeNode & { kind: "dir" } = { kind: "dir", name: "", path: split[0]?.slice(0, common).join("/") ?? "", children: [] };
  files.forEach((file, index) => {
    const parts = split[index].slice(common);
    let node = root;
    parts.slice(0, -1).forEach((part, depth) => {
      const path = [...split[index].slice(0, common), ...parts.slice(0, depth + 1)].join("/");
      let next = node.children.find((child): child is TreeNode & { kind: "dir" } => child.kind === "dir" && child.path === path);
      if (!next) {
        next = { kind: "dir", name: part, path, children: [] };
        node.children.push(next);
      }
      node = next;
    });
    node.children.push({ kind: "file", name: parts[parts.length - 1], path: file.path, file });
  });
  const tidy = (node: TreeNode & { kind: "dir" }): TreeNode[] =>
    node.children
      .map((child): TreeNode => {
        if (child.kind === "file") return child;
        let dir = child;
        while (dir.children.length === 1 && dir.children[0].kind === "dir") {
          const only = dir.children[0];
          dir = { ...only, name: `${dir.name}/${only.name}` };
        }
        return { ...dir, children: tidy(dir) };
      })
      .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "dir" ? -1 : 1));
  return tidy(root);
}

// ---- Bản nháp code (localStorage, theo lượt) ----

export const draftKey = (attemptId: string) => `sr.incident-draft.${attemptId}`;

// Chỉ nhận file sửa được của bài và nội dung là chuỗi: dữ liệu hỏng hay cũ bị bỏ qua.
export function parseDraft(raw: string | null, files: readonly LabFile[]): Record<string, string> {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== "object") return {};
    const editable = new Set(files.filter((file) => file.editable).map((file) => file.path));
    return Object.fromEntries(Object.entries(data as Record<string, unknown>).filter((entry): entry is [string, string] => editable.has(entry[0]) && typeof entry[1] === "string"));
  } catch {
    return {};
  }
}

// Chỉ giữ file đã khác bản gốc, để "về bản gốc" xoá luôn khỏi nháp.
export function draftToSave(edits: Record<string, string>, files: readonly LabFile[]) {
  return Object.fromEntries(Object.entries(edits).filter(([path, content]) => files.find((file) => file.path === path)?.content !== content));
}

// Thân của lệnh verify: mọi file sửa được (bản đang sửa, không thì bản gốc).
export function verifyFiles(files: readonly LabFile[], edits: Record<string, string>) {
  return files.filter((file) => file.editable).map((file) => ({ path: file.path, content: edits[file.path] ?? file.content }));
}

// ---- Diff lời giải với code ban đầu (LCS theo dòng; file vài trăm dòng nên O(n·m) là đủ) ----

export type DiffRow = { kind: "same" | "add" | "del"; text: string; oldLine: number | null; newLine: number | null };

export function lineDiff(before: string, after: string): DiffRow[] {
  const a = before.replace(/\r\n/g, "\n").split("\n");
  const b = after.replace(/\r\n/g, "\n").split("\n");
  const n = a.length;
  const m = b.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      rows.push({ kind: "same", text: a[i], oldLine: i + 1, newLine: j + 1 });
      i++;
      j++;
    } else if (j < m && (i >= n || lcs[i][j + 1] >= lcs[i + 1][j])) {
      rows.push({ kind: "add", text: b[j], oldLine: null, newLine: j + 1 });
      j++;
    } else {
      rows.push({ kind: "del", text: a[i], oldLine: i + 1, newLine: null });
      i++;
    }
  }
  return rows;
}

// Gọn diff: dòng giống nhau xa chỗ đổi hơn `context` dòng gộp thành một dòng "n dòng không đổi".
export type DiffChunk = { kind: "rows"; rows: DiffRow[] } | { kind: "gap"; count: number };

export function collapseDiff(rows: readonly DiffRow[], context = 3): DiffChunk[] {
  const near = rows.map(() => false);
  rows.forEach((row, index) => {
    if (row.kind === "same") return;
    for (let k = Math.max(0, index - context); k <= Math.min(rows.length - 1, index + context); k++) near[k] = true;
  });
  const chunks: DiffChunk[] = [];
  let index = 0;
  while (index < rows.length) {
    if (near[index]) {
      const start = index;
      while (index < rows.length && near[index]) index++;
      chunks.push({ kind: "rows", rows: rows.slice(start, index) });
    } else {
      const start = index;
      while (index < rows.length && !near[index]) index++;
      chunks.push({ kind: "gap", count: index - start });
    }
  }
  return chunks;
}
