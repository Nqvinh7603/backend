import type { Art, T, TreeNode } from "./types";

// Mọi chữ nằm trong một hình (test dùng để kiểm hai ngôn ngữ và kiểm bản xem trước không lộ chữ của khối khoá).
export const treeNodes = (node: TreeNode): TreeNode[] => [node, ...(node.children ?? []).flatMap(treeNodes)];

export function artTexts(value: Art): T[] {
  if (value.kind === "table") return [...value.head.filter((cell) => cell !== ""), ...value.rows.flat()];
  if (value.kind === "code") return value.lines.flatMap((line) => (line.note === undefined ? [] : [line.note]));
  if (value.kind === "flow") return value.steps;
  if (value.kind === "compare") return value.sides.flatMap((side) => [side.name, ...side.items]);
  if (value.kind === "tree") return treeNodes(value.root).flatMap((node) => [node.label, ...(node.note === undefined ? [] : [node.note])]);
  if (value.kind === "lanes") return [...value.lanes, ...value.steps.map((step) => step.text)];
  if (value.kind === "slots") return value.rows.flatMap((row) => [row.label, ...row.items]);
  if (value.kind === "bars") return value.bars.flatMap((bar) => [bar.label, bar.show]);
  return value.items.flatMap((item) => [item.label, ...(item.note === undefined ? [] : [item.note])]);
}
