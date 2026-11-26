import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Thang chữ SteelReed (DESIGN.md, "Thang chữ"): cỡ chữ đi qua token `text-*` trong globals.css, không viết px tay.
// Lối thoát có chủ ý (cỡ lẻ thật sự cần, ghi lý do): `// eslint-disable-next-line steelreed/no-arbitrary-text-size -- <lý do>`.
const ARBITRARY_TEXT_SIZE = /(?:^|[\s"'`:!])text-\[\d+(?:\.\d+)?px\]/;
const noArbitraryTextSize = {
  meta: { type: "problem", messages: { px: "Cỡ chữ viết tay \"{{match}}\": dùng token của thang (text-ui, text-desc, text-lead, text-subhead…), xem DESIGN.md." }, schema: [] },
  create(context) {
    const check = (node, text) => {
      const match = typeof text === "string" && text.match(ARBITRARY_TEXT_SIZE);
      if (match) context.report({ node, messageId: "px", data: { match: match[0].trim().replace(/^["'`:!]/, "") } });
    };
    return {
      Literal: (node) => check(node, node.value),
      TemplateElement: (node) => check(node, node.value.raw),
      JSXText: (node) => check(node, node.value),
    };
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx,js,jsx,mjs}"],
    plugins: { steelreed: { rules: { "no-arbitrary-text-size": noArbitraryTextSize } } },
    rules: { "steelreed/no-arbitrary-text-size": "error" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
