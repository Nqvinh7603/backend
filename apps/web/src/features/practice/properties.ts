// exercise.properties là file Java properties (UTF-8): đọc đủ phần bài tập dùng: `key=value` hoặc `key: value`,
// dòng `#` / `!` là chú thích, `\` cuối dòng nối dòng sau, và các escape \n \t \\ \uXXXX.
export function parseProperties(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].replace(/^\s+/, "");
    if (!line || line.startsWith("#") || line.startsWith("!")) continue;
    while (/(^|[^\\])(\\\\)*\\$/.test(line) && i + 1 < lines.length) line = line.slice(0, -1) + lines[++i].replace(/^\s+/, "");
    const match = /^((?:\\.|[^=:\s\\])+)\s*[=:\s]\s*(.*)$/.exec(line);
    const key = unescape(match ? match[1] : line);
    out[key] = match ? unescape(match[2]) : "";
  }
  return out;
}

function unescape(value: string) {
  return value.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, code: string) => {
    if (code.length === 5) return String.fromCharCode(parseInt(code.slice(1), 16));
    return ({ n: "\n", t: "\t", r: "\r", f: "\f" } as Record<string, string>)[code] ?? code;
  });
}
