import type { Element, ElementContent, Root } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import { visit } from "unist-util-visit";

// Khối code thành một "cửa sổ": thanh trên có tên ngôn ngữ (hoặc tên file từ ```lang title="…"),
// nút Chép bên phải; thân là <pre> của rehype-pretty-code (giữ hai theme sáng/tối), dòng dài cuộn ngang trong thân.
// Chữ của nút có cả hai thứ tiếng, CSS hiện theo :lang của trang; bấm chép do components/code-copy.tsx xử lý.
// Sơ đồ mermaid đã thành SVG (remarkMermaid) trước rehype-pretty-code nên không thành cửa sổ.

const LANGUAGE_NAMES: Record<string, string> = {
  js: "JavaScript", javascript: "JavaScript", jsx: "JSX", ts: "TypeScript", typescript: "TypeScript", tsx: "TSX",
  sh: "Terminal", shell: "Terminal", bash: "Terminal", zsh: "Terminal", console: "Terminal", shellscript: "Terminal",
  yml: "YAML", yaml: "YAML", json: "JSON", jsonc: "JSON", xml: "XML", html: "HTML", css: "CSS",
  java: "Java", kotlin: "Kotlin", kt: "Kotlin", groovy: "Groovy", gradle: "Gradle", go: "Go", python: "Python", py: "Python",
  sql: "SQL", plsql: "SQL", postgres: "SQL", postgresql: "SQL", mysql: "SQL",
  nginx: "nginx", conf: "CONF", ini: "INI", properties: "Properties", toml: "TOML", dockerfile: "Dockerfile", docker: "Dockerfile",
  http: "HTTP", graphql: "GraphQL", proto: "Protobuf", protobuf: "Protobuf", diff: "Diff", md: "Markdown", markdown: "Markdown",
  hcl: "HCL", terraform: "Terraform", lua: "Lua", c: "C", cpp: "C++", rust: "Rust",
};

export function languageName(language: string | undefined) {
  if (!language || language === "plaintext" || language === "text" || language === "txt") return "";
  return LANGUAGE_NAMES[language.toLowerCase()] ?? language.charAt(0).toUpperCase() + language.slice(1);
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

      const bar = el("div", ["code-bar"], [el("span", ["code-label"], label), button]);
      const classes = Array.isArray(node.properties.className) ? node.properties.className : [];
      node.properties.className = [...classes, "code-window"];
      node.children = [bar, ...node.children.filter((child) => child !== titleNode)];
    });
  };
}
