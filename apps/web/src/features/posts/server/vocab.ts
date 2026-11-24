import type { Heading, Root, RootContent } from "mdast";

// Mục "Từ vựng tiếng Anh" / "Useful phrases for interviews" cuối mỗi bài sẽ có menu riêng; trong bài thì bỏ hẳn
// (không render, không vào mục lục). Không sửa file Markdown: cắt ngay trên cây mdast lúc render.
// Cắt từ tiêu đề H2 đó tới H2 (hoặc H1) kế tiếp, tới vạch ngang `---` (dòng ghi nguồn cuối bài giữ lại) hoặc hết bài.
export const VOCAB_HEADING = /^(từ vựng tiếng anh|useful phrases for interviews)\s*$/i;

function headingText(node: Heading): string {
  const walk = (nodes: RootContent[]): string => nodes.map((child) => ("value" in child ? String(child.value) : "children" in child ? walk(child.children as RootContent[]) : "")).join("");
  return walk(node.children as RootContent[]).trim();
}

export function isVocabHeading(node: RootContent) {
  return node.type === "heading" && node.depth === 2 && VOCAB_HEADING.test(headingText(node));
}

export function stripVocabSections(tree: Root) {
  const kept: RootContent[] = [];
  let isSkipping = false;
  for (const node of tree.children) {
    if (isVocabHeading(node)) {
      isSkipping = true;
      continue;
    }
    if (isSkipping && ((node.type === "heading" && node.depth <= 2) || node.type === "thematicBreak")) isSkipping = false;
    if (!isSkipping) kept.push(node);
  }
  tree.children = kept;
  return tree;
}

// Plugin unified: dùng trong renderMarkdown.
export function remarkStripVocab() {
  return (tree: Root) => {
    stripVocabSections(tree);
  };
}

// Bản cho chuỗi Markdown thô (đếm phút đọc, tìm kiếm): bỏ các dòng của mục từ vựng, bỏ qua dòng trong khối code.
export function stripVocabMarkdown(markdown: string) {
  const lines = markdown.split("\n");
  const kept: string[] = [];
  let fence: string | null = null;
  let isSkipping = false;
  for (const line of lines) {
    if (!fence && /^(```|~~~)/.test(line)) fence = line.slice(0, 3);
    else if (fence && line.startsWith(fence)) fence = null;
    if (!fence) {
      if (/^##\s/.test(line) && VOCAB_HEADING.test(line.replace(/^##\s+/, "").trim())) {
        isSkipping = true;
        continue;
      }
      if (isSkipping && (/^#{1,2}\s/.test(line) || /^(---|\*\*\*|___)\s*$/.test(line))) isSkipping = false;
    }
    if (!isSkipping) kept.push(line);
  }
  return kept.join("\n");
}
