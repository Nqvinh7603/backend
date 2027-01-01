import type { Code, Root, RootContent } from "mdast";
import type { ContainerDirective } from "mdast-util-directive";
import { visit } from "unist-util-visit";

// Khối SQL chạy được trong bài:
//   :::sql{title="Tên"}
//   ```sql setup   (không bắt buộc, chạy trước câu truy vấn)
//   ```sql         (câu truy vấn)
//   :::
// Ở đây chỉ dựng HTML đọc được như khối code thường. Nút Chạy, ô soạn và kết quả do sql-runner.tsx gắn vào hai chỗ chừa sẵn
// (data-sql-editor, data-sql-tools) sau khi trang chạy script.
const SETUP_LABEL = "Dữ liệu thêm, chạy trước câu trên";

const isSql = (node: RootContent): node is Code => node.type === "code" && node.lang === "sql";
const isSetup = (node: RootContent): node is Code => isSql(node) && /(^|\s)setup(\s|$)/.test(node.meta ?? "");

export type SqlBlock = { title: string; setup: string; query: string; rest: RootContent[] };

// null: khối không có câu truy vấn nào, để nguyên như viết. rest: chữ hay code khác viết trong khối, giữ lại bên dưới.
export function parseSqlBlock(directive: ContainerDirective): SqlBlock | null {
  const children = directive.children as RootContent[];
  const query = children.find((node) => isSql(node) && !isSetup(node)) as Code | undefined;
  if (!query?.value.trim()) return null;
  const setups = children.filter(isSetup);
  return {
    title: directive.attributes?.title?.trim() || "SQL",
    setup: setups.map((node) => node.value).join("\n;\n"),
    query: query.value,
    rest: children.filter((node) => node !== query && !isSetup(node)),
  };
}

const slot = (name: string): RootContent => ({ type: "paragraph", data: { hName: "div", hProperties: { [name]: "" } }, children: [] }) as RootContent;
const code = (value: string, meta: string | null): RootContent => ({ type: "code", lang: "sql", meta, value });

export function remarkSqlBlocks() {
  return (tree: Root) => {
    visit(tree, "containerDirective", (directive) => {
      if (directive.name !== "sql") return;
      const block = parseSqlBlock(directive);
      if (!block) return;
      const { title, setup, query, rest } = block;
      directive.data = { hName: "div", hProperties: { className: ["sql-block"], dataSqlBlock: "", dataTitle: title, dataQuery: query, dataSetup: setup } };
      directive.children = [
        code(query, `title="${title.replaceAll('"', "'")}"`),
        slot("dataSqlEditor"),
        slot("dataSqlTools"),
        ...(setup
          ? [{ type: "blockquote", data: { hName: "details", hProperties: { className: ["sql-setup"] } }, children: [{ type: "paragraph", data: { hName: "summary" }, children: [{ type: "text", value: SETUP_LABEL }] }, code(setup, null)] }]
          : []),
        ...rest,
      ] as never;
    });
  };
}
