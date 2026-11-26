import type { Element, ElementContent, Root } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import { visit } from "unist-util-visit";

// Khối code thành một "cửa sổ": thanh trên có ba chấm, tên ngôn ngữ (hoặc tên file từ ```lang title="…"),
// nút Chép bên phải; thân là <pre> của rehype-pretty-code (giữ hai theme sáng/tối), dòng dài cuộn ngang trong thân.
// Chữ của nút có cả hai thứ tiếng, CSS hiện theo :lang của trang; bấm chép do components/code-copy.tsx xử lý.
// Sơ đồ mermaid đã thành SVG (remarkMermaid) trước rehype-pretty-code nên không thành cửa sổ.

const LANGUAGE_NAMES: Record<string, string> = {
  js: "JS", javascript: "JS", jsx: "JSX", ts: "TS", typescript: "TS", tsx: "TSX",
  sh: "BASH", shell: "BASH", bash: "BASH", zsh: "BASH", console: "BASH", shellscript: "BASH",
  yml: "YAML", yaml: "YAML", json: "JSON", jsonc: "JSON", xml: "XML", html: "HTML", css: "CSS",
  java: "JAVA", kotlin: "KOTLIN", kt: "KOTLIN", groovy: "GROOVY", gradle: "GRADLE", go: "GO", python: "PYTHON", py: "PYTHON",
  sql: "SQL", plsql: "SQL", postgres: "SQL", postgresql: "SQL", mysql: "SQL",
  nginx: "NGINX", conf: "CONF", ini: "INI", properties: "PROPERTIES", toml: "TOML", dockerfile: "DOCKERFILE", docker: "DOCKERFILE",
  http: "HTTP", graphql: "GRAPHQL", proto: "PROTOBUF", protobuf: "PROTOBUF", diff: "DIFF", md: "MARKDOWN", markdown: "MARKDOWN",
  hcl: "HCL", terraform: "TERRAFORM", lua: "LUA", c: "C", cpp: "C++", rust: "RUST",
};

export function languageName(language: string | undefined) {
  if (!language || language === "plaintext" || language === "text" || language === "txt") return "";
  return LANGUAGE_NAMES[language.toLowerCase()] ?? language.toUpperCase();
}

const el = (tagName: string, className: string[], children: ElementContent[] = [], extra: Record<string, unknown> = {}): Element => ({ type: "element", tagName, properties: { className, ...extra }, children });
const text = (value: string): ElementContent => ({ type: "text", value });

// Icon copy và check của lucide, vẽ sẵn trong HTML tĩnh.
const icon = (paths: string[], className: string): Element => ({
  type: "element",
  tagName: "svg",
  properties: { className: ["code-copy-icon", className], viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", ariaHidden: "true" },
  children: paths.map((d) => ({ type: "element", tagName: "path", properties: { d }, children: [] })),
});

// Tên đọc cho trình đọc màn hình: một thẻ ẩn duy nhất mỗi trang, đúng ngôn ngữ trang (<CodeCopy label>), để HTML bài
// không phụ thuộc ngôn ngữ (renderMarkdown dùng chung bộ nhớ đệm cho mọi trang).
export const CODE_COPY_LABEL_ID = "code-copy-label";

export function rehypeCodeWindow() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      // rehype-pretty-code ghi thuộc tính dạng "data-…" thô, không đổi sang camelCase.
      const has = (element: Element, name: string) => `data-${name}` in (element.properties ?? {});
      if (node.tagName !== "figure" || !has(node, "rehype-pretty-code-figure")) return;
      const pre = node.children.find((child): child is Element => child.type === "element" && child.tagName === "pre");
      if (!pre) return;
      const titleNode = node.children.find((child): child is Element => child.type === "element" && has(child, "rehype-pretty-code-title"));
      const language = languageName(String(pre.properties?.["data-language"] ?? pre.properties?.dataLanguage ?? ""));
      const title = titleNode ? hastToString(titleNode).trim() : "";

      const label: ElementContent[] = [];
      if (title) label.push(el("span", ["code-title"], [text(title)]));
      if (language) label.push(el("span", ["code-lang"], [text(language)]));

      const button = el(
        "button",
        ["code-copy"],
        [
          icon(["M8 4h10a2 2 0 0 1 2 2v12", "M4 8h10a2 2 0 0 1 2 2v10H6a2 2 0 0 1-2-2z"], "code-copy-idle"),
          icon(["M20 6 9 17l-5-5"], "code-copy-done"),
          // Chữ nút do CSS vẽ theo :lang (prose.css): HTML không chứa chữ của ngôn ngữ kia, máy tìm kiếm không đọc nhầm.
          el("span", ["code-copy-text", "code-copy-idle"], []),
          el("span", ["code-copy-text", "code-copy-done"], []),
        ],
        { type: "button", dataCodeCopy: "", ariaLabelledBy: CODE_COPY_LABEL_ID },
      );

      const bar = el("div", ["code-bar"], [el("span", ["code-dots"], [el("span", []), el("span", []), el("span", [])], { ariaHidden: "true" }), el("span", ["code-label"], label), button]);
      const classes = Array.isArray(node.properties.className) ? node.properties.className : [];
      node.properties.className = [...classes, "code-window"];
      node.children = [bar, ...node.children.filter((child) => child !== titleNode)];
    });
  };
}
