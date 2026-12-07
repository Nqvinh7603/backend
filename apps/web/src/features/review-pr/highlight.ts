import { javaLanguage } from "@codemirror/lang-java";
import { classHighlighter, highlightCode } from "@lezer/highlight";

// Tô màu cú pháp cho diff: Java qua parser Lezer (đã có trong bundle vì trình soạn code dùng), YAML bằng vài regex.
// Cả khối dòng hiện ra của một file được parse một lần (khối Javadoc nhiều dòng mới tô đúng), rồi cắt lại theo dòng.
// Class tok-* của classHighlighter, màu ở globals.css (.diff-code).
export type Token = { text: string; className: string };

export function highlightLines(lines: string[], language: string): Token[][] {
  if (language === "java") return highlightJava(lines);
  if (language === "yaml") return lines.map(highlightYamlLine);
  return lines.map((text) => [{ text, className: "" }]);
}

function highlightJava(lines: string[]): Token[][] {
  const code = lines.join("\n");
  const out: Token[][] = [[]];
  try {
    highlightCode(
      code,
      javaLanguage.parser.parse(code),
      classHighlighter,
      (text, className) => out[out.length - 1].push({ text, className }),
      () => out.push([]),
    );
  } catch {
    return lines.map((text) => [{ text, className: "" }]);
  }
  while (out.length < lines.length) out.push([]);
  return out;
}

function highlightYamlLine(text: string): Token[] {
  const comment = text.indexOf(" #");
  const body = comment >= 0 ? text.slice(0, comment) : text;
  const tail = comment >= 0 ? [{ text: text.slice(comment), className: "tok-comment" }] : [];
  const key = body.match(/^(\s*)([\w.-]+)(:)(.*)$/);
  if (!key) return [{ text: body, className: "" }, ...tail];
  return [{ text: key[1], className: "" }, { text: key[2], className: "tok-propertyName" }, { text: key[3], className: "" }, { text: key[4], className: "tok-string" }, ...tail];
}
