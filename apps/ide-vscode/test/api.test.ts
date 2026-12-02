import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError, parseRetryAfter, RunTimeoutError, SteelReedClient, TOKEN_PATTERN, type RunResponse } from "../src/api";

const TOKEN = `sr_${"a".repeat(43)}`;
type Seen = { method: string; url: string; auth?: string; accept?: string; body: string };
const seen: Seen[] = [];
let polls = 0;
let baseUrl = "";

const done = (status: RunResponse["status"]): RunResponse => ({
  id: "run-1",
  exercise: "sum",
  mode: "RUN",
  status,
  queuePosition: status === "QUEUED" ? 2 : 0,
  error: null,
  result: status === "DONE" ? { compiled: true, diagnostics: [], compileOutput: null, tests: [], passed: 1, total: 1, accepted: false } : null,
});

const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    seen.push({ method: req.method!, url: req.url!, auth: req.headers.authorization, accept: req.headers.accept, body });
    const json = (status: number, value: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { "Content-Type": status >= 400 ? "application/problem+json" : "application/json", ...headers }).end(JSON.stringify(value));
    };
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(401, { status: 401, detail: "Sign in required", error: "unauthenticated" });
    if (req.url === "/api/code/session") return json(200, { name: "Vinh", pro: false });
    if (req.url === "/api/code/exercises?locale=vi") return json(200, [{ slug: "sum", title: "Tổng", topic: "java", access: "free" }]);
    if (req.url === "/api/code/exercises/pro-one/solution") return json(403, { status: 403, detail: "locked", error: "solution_locked" });
    if (req.url === "/api/code/runs" && req.method === "POST") {
      const parsed = JSON.parse(body) as { exercise: string };
      if (parsed.exercise === "pro-one") return json(403, { status: 403, detail: "Pro", error: "pro_required" });
      if (parsed.exercise === "busy") return json(429, { status: 429, detail: "busy", error: "queue_full" }, { "Retry-After": "7" });
      polls = 0;
      return json(202, done("QUEUED"));
    }
    if (req.url === "/api/code/runs/run-1") {
      polls += 1;
      return json(200, done(polls < 2 ? "RUNNING" : "DONE"));
    }
    if (req.url === "/api/code/runs/stuck") return json(200, { ...done("RUNNING"), id: "stuck" });
    return json(404, { status: 404, detail: "nope", error: "not_found" });
  });
});

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe("SteelReedClient", () => {
  it("Given a valid token, When asking the session, Then it sends Bearer + Accept and returns the user", async () => {
    const client = new SteelReedClient(baseUrl, TOKEN);
    await expect(client.session()).resolves.toEqual({ name: "Vinh", pro: false });
    const last = seen.at(-1)!;
    expect(last.auth).toBe(`Bearer ${TOKEN}`);
    expect(last.accept).toBe("application/json");
  });

  it("Given a trailing slash in the base URL, When listing exercises, Then the path is joined once and the locale is passed", async () => {
    const list = await new SteelReedClient(baseUrl, TOKEN).exercises("vi");
    expect(list[0].slug).toBe("sum");
    expect(seen.at(-1)!.url).toBe("/api/code/exercises?locale=vi");
  });

  it("Given a wrong token, When calling, Then ApiError 401 with code from the `error` field", async () => {
    const error = await new SteelReedClient(baseUrl, "sr_wrong").session().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: "unauthenticated" });
  });

  it("Given a Pro exercise, When a member runs it, Then 403 pro_required", async () => {
    await expect(new SteelReedClient(baseUrl, TOKEN).startRun("pro-one", "RUN", "x")).rejects.toMatchObject({ status: 403, code: "pro_required" });
  });

  it("Given a full queue, When starting a run, Then 429 with Retry-After seconds", async () => {
    await expect(new SteelReedClient(baseUrl, TOKEN).startRun("busy", "RUN", "x")).rejects.toMatchObject({ status: 429, code: "queue_full", retryAfterSec: 7 });
  });

  it("Given a locked solution, When asking for it, Then 403 solution_locked", async () => {
    await expect(new SteelReedClient(baseUrl, TOKEN).solution("pro-one")).rejects.toMatchObject({ code: "solution_locked" });
  });

  it("Given a queued run, When waiting, Then it polls until DONE and reports progress", async () => {
    const statuses: string[] = [];
    const client = new SteelReedClient(baseUrl, TOKEN);
    const result = await client.runAndWait("sum", "RUN", "class Main {}", { intervalMs: 1, sleep: async () => {}, onProgress: (run) => statuses.push(run.status) });
    expect(result.status).toBe("DONE");
    expect(statuses).toEqual(["QUEUED", "RUNNING", "DONE"]);
    const post = seen.find((s) => s.method === "POST" && s.url === "/api/code/runs" && s.body.includes('"sum"'))!;
    expect(JSON.parse(post.body)).toEqual({ exercise: "sum", mode: "RUN", source: "class Main {}" });
  });

  it("Given a run that never finishes, When waiting past the limit, Then RunTimeoutError", async () => {
    const client = new SteelReedClient(baseUrl, TOKEN);
    const original = client.startRun.bind(client);
    client.startRun = async (...args) => ({ ...(await original(...args)), id: "stuck" });
    await expect(client.runAndWait("sum", "RUN", "x", { timeoutMs: 0, sleep: async () => {} })).rejects.toBeInstanceOf(RunTimeoutError);
  });

  it("Given the server is down, When calling, Then ApiError status 0 code network", async () => {
    await expect(new SteelReedClient("http://127.0.0.1:1", TOKEN).session()).rejects.toMatchObject({ status: 0, code: "network" });
  });
});

describe("helpers", () => {
  it("parseRetryAfter reads seconds and HTTP dates, ignores junk", () => {
    expect(parseRetryAfter("5")).toBe(5);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
    expect(parseRetryAfter(new Date(Date.now() + 3000).toUTCString())).toBeGreaterThanOrEqual(1);
  });

  it("TOKEN_PATTERN accepts sr_ + 43 base64url chars only", () => {
    expect(TOKEN_PATTERN.test(TOKEN)).toBe(true);
    expect(TOKEN_PATTERN.test(`sr_${"a".repeat(42)}`)).toBe(false);
    expect(TOKEN_PATTERN.test(`xx_${"a".repeat(43)}`)).toBe(false);
    expect(TOKEN_PATTERN.test(`sr_${"a".repeat(42)}+`)).toBe(false);
  });
});
