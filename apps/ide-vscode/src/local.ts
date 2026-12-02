// Local "Run": compile and run the user's own Main.java on the examples with the JDK on this machine, so trying a
// solution costs the SteelReed server nothing and has no queue. Submit (hidden tests, scoring) always stays on the
// server. Mirrors the server sandbox (apps/sandbox, apps/api Grader): same javac flags, same output normalisation,
// same diagnostics rule. No `vscode` import, so it runs (and is tested) in plain Node.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Diagnostic, GradedRun, GradedTest, RunResponse, Verdict } from "./api";

/** The server grades with Java 25; older local JDKs may reject newer syntax. */
export const SERVER_JAVA = 25;
/** Below this we do not even try locally. */
export const MIN_LOCAL_JAVA = 21;
export const COMPILE_TIMEOUT_MS = 30_000;
export const OUTPUT_CAP = 64 * 1024;
export const STDERR_CAP = 2 * 1024;
const COMPILE_OUTPUT_CAP = 8 * 1024;

/** Same rule as the server Grader: CRLF/CR → LF, trailing spaces of each line and trailing blank lines do not count. */
export function normalize(output: string | null | undefined) {
  if (!output) return "";
  const lines = output.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  return lines
    .map((line) => line.replace(/\s+$/u, ""))
    .join("\n")
    .replace(/\n+$/, "");
}

const DIAGNOSTIC = /^(?:.*[/\\])?Main\.java:(\d+): (error|warning): (.*)$/gm;

/** javac lines `…/Main.java:12: error: message` → diagnostics (max 30, like the server). */
export function parseDiagnostics(compileOutput: string): Diagnostic[] {
  const list: Diagnostic[] = [];
  for (const match of compileOutput.matchAll(DIAGNOSTIC)) {
    list.push({ line: Number(match[1]), severity: match[2], message: match[3].trim() });
    if (list.length >= 30) break;
  }
  return list;
}

/** Major version from `java -version` output: `openjdk version "25.0.4"`, `java version "1.8.0_492"`, `"21"`. */
export function parseJavaMajor(versionOutput: string): number | null {
  const match = versionOutput.match(/version "(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  const first = Number(match[1]);
  return first === 1 && match[2] ? Number(match[2]) : first;
}

export type Jdk = { java: string; javac: string; major: number; source: "setting" | "JAVA_HOME" | "PATH" };
export type JdkLookup = { kind: "found"; jdk: Jdk } | { kind: "none" } | { kind: "old"; major: number; java: string };

export type JdkEnv = {
  setting?: string | null;
  javaHome?: string | null;
  pathEnv?: string | null;
  platform?: NodeJS.Platform;
  exists?: (file: string) => boolean;
  /** Returns the combined output of `<java> -version`, or null when it cannot run. */
  probe?: (java: string) => string | null;
};

function defaultProbe(java: string) {
  const result = spawnSync(java, ["-version"], { encoding: "utf8", timeout: 10_000, windowsHide: true });
  if (result.error) return null;
  return `${result.stderr ?? ""}${result.stdout ?? ""}`;
}

/** Order: setting `steelreed.javaHome` → JAVA_HOME → `javac` on PATH. Only a JDK counts (javac must exist). */
export function findJdk(env: JdkEnv = {}): JdkLookup {
  const platform = env.platform ?? process.platform;
  const exists = env.exists ?? existsSync;
  const probe = env.probe ?? defaultProbe;
  const exe = (name: string) => (platform === "win32" ? `${name}.exe` : name);
  const sep = platform === "win32" ? ";" : ":";
  const join = platform === "win32" ? path.win32.join : path.posix.join;

  const candidates: { bin: string; source: Jdk["source"] }[] = [];
  const home = (value: string | null | undefined, source: Jdk["source"]) => {
    if (value && value.trim()) candidates.push({ bin: join(value.trim(), "bin"), source });
  };
  home(env.setting, "setting");
  home(env.javaHome === undefined ? process.env.JAVA_HOME : env.javaHome, "JAVA_HOME");
  const pathEnv = env.pathEnv === undefined ? process.env.PATH : env.pathEnv;
  for (const dir of (pathEnv ?? "").split(sep).filter(Boolean)) candidates.push({ bin: dir, source: "PATH" });

  let old: JdkLookup | null = null;
  for (const { bin, source } of candidates) {
    const javac = join(bin, exe("javac"));
    const java = join(bin, exe("java"));
    if (!exists(javac) || !exists(java)) continue;
    const output = probe(java);
    const major = output ? parseJavaMajor(output) : null;
    if (major === null) continue;
    if (major < MIN_LOCAL_JAVA) {
      old ??= { kind: "old", major, java };
      continue;
    }
    return { kind: "found", jdk: { java, javac, major, source } };
  }
  return old ?? { kind: "none" };
}

type Exec = { code: number | null; stdout: string; stderr: string; timedOut: boolean; overflow: boolean; timeMs: number };

function killTree(pid: number | undefined) {
  if (!pid) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true });
    else process.kill(-pid, "SIGKILL");
  } catch {
    // already gone
  }
}

function exec(command: string, args: string[], options: { cwd: string; input?: string; timeoutMs: number; outputCap: number }): Promise<Exec> {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(command, args, { cwd: options.cwd, detached: process.platform !== "win32", windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let overflow = false;
    let timedOut = false;
    let settled = false;
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child.pid);
    }, options.timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      if (overflow) return;
      stdout += chunk;
      if (Buffer.byteLength(stdout) > options.outputCap) {
        overflow = true;
        stdout = stdout.slice(0, options.outputCap);
        killTree(child.pid);
      }
    });
    child.stderr.on("data", (chunk: string) => {
      if (stderr.length < 64 * 1024) stderr += chunk;
    });
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut, overflow, timeMs: Date.now() - started });
    };
    child.on("error", (error) => {
      stderr += String(error.message);
      finish(-1);
    });
    child.on("close", (code) => finish(code));
    child.stdin.on("error", () => {
      // the program may exit without reading stdin
    });
    child.stdin.end(options.input ?? "");
  });
}

export type LocalExercise = { examples: { input: string; output: string }[]; timeLimitMs: number; memoryMb: number };

export function localTimeLimit(timeLimitMs: number) {
  return Math.max(timeLimitMs * 3, 2000);
}

function verdictOf(run: Exec, expected: string): Verdict {
  if (run.overflow) return "OUTPUT_LIMIT";
  if (run.timedOut) return "TIME_LIMIT";
  if (/java\.lang\.OutOfMemoryError/.test(run.stderr)) return "MEMORY_LIMIT";
  if (run.code !== 0) return "RUNTIME_ERROR";
  return normalize(run.stdout) === normalize(expected) ? "PASSED" : "WRONG_ANSWER";
}

/**
 * Compiles `source` as Main.java in a fresh temp dir and runs every example. Returns a RunResponse shaped like the
 * server's (mode RUN, status DONE) so the same results panel renders it. The temp dir is always removed.
 */
export async function runLocally(jdk: Pick<Jdk, "java" | "javac">, source: string, exercise: LocalExercise, tmpRoot = os.tmpdir()): Promise<RunResponse> {
  const dir = await fs.mkdtemp(path.join(tmpRoot, "steelreed-run-"));
  try {
    const out = path.join(dir, "out");
    await fs.mkdir(out);
    await fs.writeFile(path.join(dir, "Main.java"), source, "utf8");
    const compile = await exec(
      jdk.javac,
      ["-J-Xmx256m", "-encoding", "UTF-8", "-proc:none", "-implicit:none", "-Xmaxerrs", "30", "-Xdiags:compact", "-g:none", "-d", out, "Main.java"],
      { cwd: dir, timeoutMs: COMPILE_TIMEOUT_MS, outputCap: COMPILE_OUTPUT_CAP },
    );
    const compileOutput = `${compile.stdout}${compile.stderr}`.split(dir + path.sep).join("").slice(0, COMPILE_OUTPUT_CAP);
    if (compile.code !== 0 || compile.timedOut) {
      const result: GradedRun = { compiled: false, diagnostics: parseDiagnostics(compileOutput), compileOutput: compile.timedOut ? "javac timed out" : compileOutput, tests: [], passed: 0, total: exercise.examples.length, accepted: false };
      return response(result);
    }
    const limit = localTimeLimit(exercise.timeLimitMs);
    const tests: GradedTest[] = [];
    for (const [index, example] of exercise.examples.entries()) {
      const run = await exec(jdk.java, [`-Xmx${exercise.memoryMb}m`, "-Xms8m", "-Xss4m", "-XX:+UseSerialGC", "-cp", out, "Main"], { cwd: dir, input: example.input, timeoutMs: limit, outputCap: OUTPUT_CAP });
      const verdict = verdictOf(run, example.output);
      tests.push({ index, hidden: false, verdict, timeMs: run.timeMs, memoryKb: 0, input: example.input, expected: example.output, stdout: run.stdout, stderr: run.stderr ? run.stderr.slice(0, STDERR_CAP) : null });
    }
    const passed = tests.filter((test) => test.verdict === "PASSED").length;
    return response({ compiled: true, diagnostics: parseDiagnostics(compileOutput), compileOutput: compileOutput || null, tests, passed, total: tests.length, accepted: false });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

function response(result: GradedRun): RunResponse {
  return { id: "local", exercise: "", mode: "RUN", status: "DONE", queuePosition: 0, error: null, result };
}
