// Khối có loại trong bài: `:::tradeoff[Tiêu đề]{level=senior}` ... `:::`.
// Dùng chung cho plugin Markdown (hiển thị trong bài) và các trang gom khối theo loại,
// nên id phải tính giống nhau ở cả hai chỗ.
import { defineMdastPlugin, markdownToHtml } from "satteri";

export const CALLOUT_KINDS = ["tradeoff", "pitfall", "til", "interview"];
export const LEVELS = ["junior", "mid", "senior"];
// Khối bố cục, không đưa vào trang ôn tập: `:::summary` (Nhớ nhanh, đầu bài) và `::::deep[Tiêu đề]` (Đào sâu, gập sẵn).
// `deep` mở bằng bốn dấu hai chấm để chứa được khối `:::` bên trong.
// `::::sheet` là nội dung viết tay cho "Tóm tắt 1 trang" (lib/sheet.ts đọc từ Markdown gốc); trong bài thì không hiện.
// `::::lab` là bài "Tự tay làm" viết tay (lib/sheet.ts đọc từ Markdown gốc, hiện ở cuối trang tóm tắt); trong bài thì không hiện.
export const LAYOUT_KINDS = ["summary", "deep", "sheet", "lab"];

export function slugify(text) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function calloutId(kind, title) {
  return `${kind}-${slugify(title)}`;
}

function plainText(nodes) {
  return nodes.map((node) => node.value ?? (node.type === "textDirective" ? directiveSource(node, ":") : plainText(node.children ?? []))).join("");
}

// Bật `directive` thì "10:15" hay "id:name" cũng thành text directive. Blog chỉ dùng khối `:::`,
// nên trả các directive dạng chữ và dạng dòng về đúng chữ gốc.
function directiveSource(node, marker) {
  const label = node.children?.length ? `[${plainText(node.children)}]` : "";
  const attributes = Object.entries(node.attributes ?? {}).map(([key, value]) => (value ? `${key}="${value}"` : key));
  return `${marker}${node.name}${label}${attributes.length ? `{${attributes.join(" ")}}` : ""}`;
}

export const calloutsPlugin = defineMdastPlugin({
  name: "callouts",
  textDirective(node, ctx) {
    ctx.replaceNode(node, { type: "text", value: directiveSource(node, ":") });
  },
  leafDirective(node, ctx) {
    ctx.replaceNode(node, { type: "paragraph", children: [{ type: "text", value: directiveSource(node, "::") }] });
  },
  containerDirective(node, ctx) {
    if (node.name === "sheet" || node.name === "lab") {
      ctx.replaceNode(node, { type: "html", value: "" });
      return;
    }
    if (LAYOUT_KINDS.includes(node.name)) {
      const [head, ...others] = node.children;
      const labelled = head?.data?.directiveLabel === true;
      const isDeep = node.name === "deep";
      ctx.replaceNode(node, {
        ...node,
        data: { hName: isDeep ? "details" : "aside", hProperties: { className: [isDeep ? "deep" : "summary-box"] } },
        children: [
          { type: "paragraph", data: { hName: isDeep ? "summary" : "p", hProperties: { className: ["layout-title"] } }, children: labelled ? head.children : [] },
          { type: "blockquote", data: { hName: "div", hProperties: { className: ["layout-body"] } }, children: labelled ? others : node.children },
        ],
      });
      return;
    }
    if (!CALLOUT_KINDS.includes(node.name)) return;
    const [first, ...rest] = node.children;
    const hasLabel = first?.data?.directiveLabel === true;
    const titleNodes = hasLabel ? first.children : [{ type: "text", value: node.name }];
    const body = hasLabel ? rest : node.children;
    // Câu hỏi phỏng vấn gập sẵn để tự kiểm tra; các loại khác mở sẵn để đọc lướt.
    const isInterview = node.name === "interview";
    ctx.replaceNode(node, {
      ...node,
      data: {
        hName: isInterview ? "details" : "aside",
        hProperties: {
          className: ["callout"],
          id: calloutId(node.name, plainText(titleNodes)),
          dataKind: node.name,
          dataLevel: node.attributes?.level ?? undefined,
        },
      },
      children: [
        { type: "paragraph", data: { hName: isInterview ? "summary" : "p", hProperties: { className: ["callout-title"], dataLevel: node.attributes?.level ?? undefined } }, children: titleNodes },
        { type: "blockquote", data: { hName: "div", hProperties: { className: ["callout-body"] } }, children: body },
      ],
    });
  },
});

const OPEN = /^:::([a-z]+)\[(.+)\](?:\{([^}]*)\})?\s*$/;

// Tách các khối có loại từ Markdown gốc của một bài. Khối không lồng nhau, đóng bằng dòng `:::`.
export function extractCallouts(markdown) {
  const callouts = [];
  const lines = markdown.split("\n");
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^(```|~~~)/.test(line)) fence = fence ? null : line.slice(0, 3);
    if (fence) continue;
    const open = OPEN.exec(line);
    if (!open || !CALLOUT_KINDS.includes(open[1])) continue;
    const [, kind, title, attributes = ""] = open;
    const level = /level=(junior|mid|senior)/.exec(attributes)?.[1];
    const body = [];
    let inner = null;
    for (i++; i < lines.length; i++) {
      if (/^(```|~~~)/.test(lines[i])) inner = inner ? null : lines[i].slice(0, 3);
      if (!inner && lines[i].trim() === ":::") break;
      body.push(lines[i]);
    }
    const plainTitle = title.replace(/`|\*\*/g, "");
    callouts.push({ kind, level, title: plainTitle, id: calloutId(kind, plainTitle), markdown: body.join("\n").trim() });
  }
  return callouts;
}

export function renderCalloutBody(markdown) {
  return markdownToHtml(markdown, { features: { directive: true } }).html;
}
