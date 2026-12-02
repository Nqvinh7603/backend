import { existsSync, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findJdk, localTimeLimit, normalize, parseDiagnostics, parseJavaMajor, runLocally } from "../src/local";
import { identity as t, resultBody } from "../src/format";

// Same vectors as the server Grader.normalize (apps/api …/coderun/domain/Grader.java).
describe("normalize (parity with the server grader)", () => {
  it.each([
    ["CRLF and CR become LF", "a\r\nb\rc", "a\nb\nc"],
    ["trailing spaces of each line do not count", "1 2  \n3\t\n", "1 2\n3"],
    ["trailing blank lines do not count", "x\n\n\n", "x"],
    ["inner blank lines are kept", "a\n\nb", "a\n\nb"],
    ["leading spaces are kept", "  a\n b", "  a\n b"],
    ["empty and null", "", ""],
  ])("%s", (_, input, expected) => {
    expect(normalize(input)).toBe(expected);
  });
  it("null is empty", () => expect(normalize(null)).toBe(""));
});

describe("parseDiagnostics", () => {
  it("reads relative, absolute and Windows paths, errors and warnings", () => {
    const out = [
      "Main.java:3: error: ';' expected",
      "/tmp/steelreed-run-x/Main.java:7: warning: [removal] something",
      "C:\\Users\\me\\AppData\\Local\\Temp\\steelreed-run-y\\Main.java:12: error: cannot find symbol",
      "    int x = 1",
      "Other.java:1: error: not ours",
      "1 error",
    ].join("\n");
    expect(parseDiagnostics(out)).toEqual([
      { line: 3, severity: "error", message: "';' expected" },
      { line: 7, severity: "warning", message: "[removal] something" },
      { line: 12, severity: "error", message: "cannot find symbol" },
    ]);
  });
  it("keeps at most 30 like the server", () => {
    const out = Array.from({ length: 40 }, (_, i) => `Main.java:${i + 1}: error: e${i}`).join("\n");
    expect(parseDiagnostics(out)).toHaveLength(30);
  });
});

describe("parseJavaMajor", () => {
  it.each([
    ['openjdk version "25.0.4" 2026-10-20', 25],
    ['openjdk version "21" 2023-09-19', 21],
    ['java version "1.8.0_492"', 8],
    ['openjdk version "17.0.12" 2024-07-16 LTS', 17],
  ])("%s → %d", (output, major) => expect(parseJavaMajor(output)).toBe(major));
  it("unknown output → null", () => expect(parseJavaMajor("nope")).toBeNull());
});

describe("findJdk", () => {
  const files = (list: string[]) => (file: string) => list.includes(file);
  const versions: Record<string, string> = {
    "/jdk25/bin/java": 'openjdk version "25.0.4"',
    "/jdk17/bin/java": 'openjdk version "17.0.12"',
    "/usr/bin/java": 'openjdk version "21.0.5"',
  };
  const probe = (java: string) => versions[java] ?? null;

  it("prefers the setting, then JAVA_HOME, then PATH", () => {
    const exists = files(["/jdk25/bin/java", "/jdk25/bin/javac", "/usr/bin/java", "/usr/bin/javac"]);
    expect(findJdk({ setting: "/jdk25", javaHome: null, pathEnv: "/usr/bin", platform: "linux", exists, probe })).toEqual({ kind: "found", jdk: { java: "/jdk25/bin/java", javac: "/jdk25/bin/javac", major: 25, source: "setting" } });
    expect(findJdk({ setting: "", javaHome: "/jdk25", pathEnv: "/usr/bin", platform: "linux", exists, probe })).toMatchObject({ kind: "found", jdk: { source: "JAVA_HOME", major: 25 } });
    expect(findJdk({ setting: null, javaHome: null, pathEnv: "/nothing:/usr/bin", platform: "linux", exists, probe })).toMatchObject({ kind: "found", jdk: { source: "PATH", java: "/usr/bin/java", major: 21 } });
  });

  it("a JRE (no javac) does not count", () => {
    expect(findJdk({ setting: "/jdk25", javaHome: null, pathEnv: "", platform: "linux", exists: files(["/jdk25/bin/java"]), probe })).toEqual({ kind: "none" });
  });

  it("only an old JDK → 'old' with its version; a newer one later on wins", () => {
    const exists = files(["/jdk17/bin/java", "/jdk17/bin/javac", "/usr/bin/java", "/usr/bin/javac"]);
    expect(findJdk({ javaHome: "/jdk17", pathEnv: "", platform: "linux", exists, probe })).toEqual({ kind: "old", major: 17, java: "/jdk17/bin/java" });
    expect(findJdk({ javaHome: "/jdk17", pathEnv: "/usr/bin", platform: "linux", exists, probe })).toMatchObject({ kind: "found", jdk: { major: 21 } });
  });

  it("nothing anywhere → none (the extension then runs on the server)", () => {
    expect(findJdk({ setting: null, javaHome: null, pathEnv: "", platform: "linux", exists: () => false, probe })).toEqual({ kind: "none" });
  });

  it("Windows uses .exe and ; in PATH", () => {
    const exists = files(["C:\\jdk\\bin\\java.exe", "C:\\jdk\\bin\\javac.exe"]);
    const result = findJdk({ javaHome: null, pathEnv: "C:\\x;C:\\jdk\\bin", platform: "win32", exists, probe: () => 'openjdk version "25"' });
    expect(result).toMatchObject({ kind: "found", jdk: { java: "C:\\jdk\\bin\\java.exe", major: 25 } });
  });
});

describe("localTimeLimit", () => {
  it("is 3× the server limit, at least 2 s", () => {
    expect(localTimeLimit(2000)).toBe(6000);
    expect(localTimeLimit(300)).toBe(2000);
  });
});

describe("result panel notes", () => {
  it("shows the local badge and escapes it", () => {
    const html = resultBody({ id: "local", exercise: "x", mode: "RUN", status: "DONE", queuePosition: 0, error: null, result: { compiled: true, diagnostics: [], compileOutput: null, tests: [{ index: 0, hidden: false, verdict: "PASSED", timeMs: 40, memoryKb: 0, input: "1", expected: "1", stdout: "1", stderr: null }], passed: 1, total: 1, accepted: false } }, "Sum", t, ["Ran on your machine · JDK 25 · not a submission"]);
    expect(html).toContain('<p class="note">Ran on your machine · JDK 25 · not a submission</p>');
    expect(html).toContain("40 ms</span>");
    expect(html).not.toContain("0 MB");
  });
});

// Real runs with the JDK on this machine (JDK 25 by default; override with STEELREED_TEST_JDK).
const jdkHome = process.env.STEELREED_TEST_JDK ?? "/Users/nguyenquangvinh/Library/Java/JavaVirtualMachines/jdk-25.0.4.1+1/Contents/Home";
const hasJdk = existsSync(path.join(jdkHome, "bin", "javac"));
const jdk = { java: path.join(jdkHome, "bin", "java"), javac: path.join(jdkHome, "bin", "javac") };
const sum = { examples: [{ input: "1 2\n", output: "3\n" }, { input: "10 -4\n", output: "6" }], timeLimitMs: 500, memoryMb: 64 };
const program = (body: string) => `import java.util.*;\npublic class Main {\n  public static void main(String[] args) {\n${body}\n  }\n}\n`;

describe.skipIf(!hasJdk)("runLocally with a real JDK", () => {
  it("passes every example (trailing spaces / CRLF ignored)", async () => {
    const run = await runLocally(jdk, program('    Scanner in = new Scanner(System.in);\n    System.out.print((in.nextInt() + in.nextInt()) + "  \\r\\n");'), sum);
    expect(run.mode).toBe("RUN");
    expect(run.result).toMatchObject({ compiled: true, passed: 2, total: 2, accepted: false });
    expect(run.result!.tests.every((test) => !test.hidden && test.memoryKb === 0)).toBe(true);
  }, 60_000);

  it("wrong answer shows input, expected and the user's output", async () => {
    const run = await runLocally(jdk, program('    Scanner in = new Scanner(System.in);\n    System.out.println(in.nextInt() - in.nextInt());'), sum);
    expect(run.result!.tests[0]).toMatchObject({ verdict: "WRONG_ANSWER", input: "1 2\n", expected: "3\n", stdout: "-1\n" });
    expect(run.result!.passed).toBe(0);
  }, 60_000);

  it("compile error → diagnostics on the right line, no tests run", async () => {
    const run = await runLocally(jdk, program("    int x = 1\n    System.out.println(x);"), sum);
    expect(run.result!.compiled).toBe(false);
    expect(run.result!.tests).toHaveLength(0);
    expect(run.result!.diagnostics[0]).toMatchObject({ line: 4, severity: "error" });
    expect(run.result!.compileOutput).not.toContain(os.tmpdir());
  }, 60_000);

  it("infinite loop → TIME_LIMIT and the process is killed", async () => {
    const started = Date.now();
    const run = await runLocally(jdk, program("    while (true) {}"), { ...sum, examples: [sum.examples[0]], timeLimitMs: 300 });
    expect(run.result!.tests[0].verdict).toBe("TIME_LIMIT");
    expect(Date.now() - started).toBeLessThan(20_000);
  }, 60_000);

  it("System.exit(1) → RUNTIME_ERROR with stderr", async () => {
    const run = await runLocally(jdk, program('    System.err.println("boom");\n    System.exit(1);'), { ...sum, examples: [sum.examples[0]] });
    expect(run.result!.tests[0]).toMatchObject({ verdict: "RUNTIME_ERROR" });
    expect(run.result!.tests[0].stderr).toContain("boom");
  }, 60_000);

  it("huge output → OUTPUT_LIMIT, capped", async () => {
    const run = await runLocally(jdk, program('    while (true) System.out.println("xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");'), { ...sum, examples: [sum.examples[0]], timeLimitMs: 2000 });
    expect(run.result!.tests[0].verdict).toBe("OUTPUT_LIMIT");
    expect(run.result!.tests[0].stdout!.length).toBeLessThanOrEqual(64 * 1024);
  }, 60_000);

  it("removes its temp dir", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "sr-test-"));
    await runLocally(jdk, program('    System.out.println(3);'), { ...sum, examples: [sum.examples[0]] }, root);
    expect(await fs.readdir(root)).toEqual([]);
    await fs.rm(root, { recursive: true, force: true });
  }, 60_000);
});
