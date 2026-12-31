// Đối chiếu dữ liệu gợi ý Java (src/features/coderun/completion/java-library.ts) với JDK thật: lớp, tên phương thức, số tham số,
// static hay không, kiểu trả về (chỉ báo khi khác hẳn). Chạy tay sau khi sửa file đó, cần JDK 25: node scripts/check-java-library.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const text = fs.readFileSync(path.join(root, "src/features/coderun/completion/java-library.ts"), "utf8");
const lines = text.slice(text.indexOf("`") + 1, text.lastIndexOf("`")).split("\n").map((line) => line.trim()).filter(Boolean);
const work = fs.mkdtempSync(path.join(os.tmpdir(), "java-lib-"));
fs.writeFileSync(path.join(work, "lib.txt"), lines.map((line) => line.split("|")[0].trim() + "\t" + (line.split("|")[1] ?? "").trim()).join("\n"));
fs.writeFileSync(
  path.join(work, "Check.java"),
  `import java.lang.reflect.*; import java.nio.file.*; import java.util.*;
void main() throws Exception {
  Class<?> c = null; int classes = 0, methods = 0, bad = 0;
  for (String raw : Files.readAllLines(Path.of("${path.join(work, "lib.txt")}"))) {
    String[] parts = raw.split("\\t", -1); String line = parts[0];
    if (line.startsWith("# ")) {
      String[] t = line.substring(2).split(" ", 2); String name = t[1].replaceAll("[<:].*", "").trim();
      try { c = Class.forName(t[0] + "." + name.replace('.', '$')); classes++; } catch (ClassNotFoundException e) { c = null; bad++; IO.println("no class " + line); continue; }
      boolean canNew = !c.isInterface() && !Modifier.isAbstract(c.getModifiers()) && c.getConstructors().length > 0;
      if (parts[1].equals("c") && !canNew || parts[1].equals("i") != c.isInterface() || parts[1].equals("e") != c.isEnum()) { bad++; IO.println("wrong kind " + line); }
      if (line.contains(" : ")) { String parent = line.replaceAll(".* : ", "").trim(); Class<?> s = c; boolean ok = false; var seen = new ArrayDeque<Class<?>>(List.of(c)); while (!seen.isEmpty()) { s = seen.poll(); if (s.getSimpleName().equals(parent)) ok = true; if (s.getSuperclass() != null) seen.add(s.getSuperclass()); seen.addAll(List.of(s.getInterfaces())); } if (!ok) { bad++; IO.println("wrong parent " + line); } }
      continue;
    }
    if (c == null) continue;
    boolean isStatic = line.startsWith("static "); String body = isStatic ? line.substring(7) : line;
    String name = body.substring(0, body.indexOf('(')); String args = body.substring(body.indexOf('(') + 1, body.indexOf(')')).trim();
    String ret = body.substring(body.indexOf(')') + 1).trim().replaceAll("<.*>", ""); int n = args.isEmpty() ? 0 : args.split(",").length;
    var found = new ArrayList<Method>();
    for (Method m : c.getMethods()) if (m.getName().equals(name) && (m.getParameterCount() == n || m.isVarArgs() && n >= m.getParameterCount() - 1) && Modifier.isStatic(m.getModifiers()) == isStatic) found.add(m);
    methods++;
    if (found.isEmpty()) { bad++; IO.println("no method " + c.getSimpleName() + "." + line); continue; }
    if (ret.length() > 1 && !ret.equals("T[]") && !ret.equals("Object") && found.stream().noneMatch(m -> m.getReturnType().getSimpleName().equals(ret.replaceAll(".*\\\\.", "")) || ret.matches("Exception|ReentrantLock|Map"))) { bad++; IO.println("return type " + c.getSimpleName() + "." + line + " is " + found.getFirst().getReturnType().getSimpleName()); }
  }
  IO.println(classes + " classes, " + methods + " methods, " + bad + " wrong");
  if (bad > 0) System.exit(1);
}
`,
);
try {
  process.stdout.write(execFileSync(process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, "bin/java") : "java", [path.join(work, "Check.java")]));
} catch (error) {
  process.stdout.write(String(error.stdout ?? error));
  process.exitCode = 1;
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
