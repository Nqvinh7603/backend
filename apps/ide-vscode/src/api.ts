// HTTP client for the SteelReed code-exercise API (/api/code/**), authenticated with a personal token.
// No `vscode` import here, so it runs (and is tested) in plain Node.

export type Locale = "vi" | "en";
export type Access = "free" | "pro" | "pro_only";
export type RunMode = "RUN" | "SUBMIT";
export type RunStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED";
export type Verdict = "PASSED" | "WRONG_ANSWER" | "TIME_LIMIT" | "MEMORY_LIMIT" | "OUTPUT_LIMIT" | "RUNTIME_ERROR" | "NOT_RUN";

export type Session = { name: string; pro: boolean };

export type Progress = {
  solved: boolean;
  attempted: boolean;
  runs: number;
  submits: number;
  failedSubmits: number;
  failedSubmitsToUnlock: number;
  solutionUnlocked: boolean;
};

export type ExerciseSummary = {
  slug: string;
  title: string;
  kind: string;
  difficulty: string;
  minutes: number;
  topic: string;
  access: Access;
  lab: string | null;
  solved: boolean;
  progress: Progress;
};

export type Exercise = ExerciseSummary & {
  statement: string;
  starter: string;
  examples: { input: string; output: string }[];
  hiddenTests: number;
  timeLimitMs: number;
  memoryMb: number;
  aiClaim: string | null;
  hints: string[];
  canRun: boolean;
};

// A `pro_only` exercise opened without Pro: the server sends its name and numbers only, no statement and no starter.
export const isLocked = (exercise: Pick<Exercise, "access" | "canRun" | "starter">) => exercise.access === "pro_only" && !exercise.canRun && !exercise.starter;

export type Diagnostic = { line: number; severity: string; message: string };

export type GradedTest = {
  index: number;
  hidden: boolean;
  verdict: Verdict;
  timeMs: number;
  memoryKb: number;
  input: string | null;
  expected: string | null;
  stdout: string | null;
  stderr: string | null;
};

export type GradedRun = {
  compiled: boolean;
  diagnostics: Diagnostic[];
  compileOutput: string | null;
  tests: GradedTest[];
  passed: number;
  total: number;
  accepted: boolean;
};

export type RunResponse = {
  id: string;
  exercise: string;
  mode: RunMode;
  status: RunStatus;
  queuePosition: number;
  error: string | null;
  result: GradedRun | null;
};

export const TOKEN_PATTERN = /^sr_[A-Za-z0-9_-]{43}$/;

// A refusal from the API (problem+json whose `error` field holds the machine code), or a network failure
// (status 0, code "network").
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfterSec: number | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class RunTimeoutError extends Error {
  constructor(readonly runId: string) {
    super(`Run ${runId} did not finish in time`);
    this.name = "RunTimeoutError";
  }
}

type FetchLike = typeof fetch;

export type WaitOptions = {
  intervalMs?: number;
  timeoutMs?: number;
  onProgress?: (run: RunResponse) => void;
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class SteelReedClient {
  private readonly baseUrl: string;

  constructor(
    baseUrl: string,
    private readonly token: string,
    private readonly doFetch: FetchLike = fetch,
    private readonly userAgent = "steelreed-vscode",
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  session() {
    return this.request<Session>("GET", "/api/code/session");
  }

  exercises(locale: Locale) {
    return this.request<ExerciseSummary[]>("GET", `/api/code/exercises?locale=${locale}`);
  }

  exercise(slug: string, locale: Locale) {
    return this.request<Exercise>("GET", `/api/code/exercises/${encodeURIComponent(slug)}?locale=${locale}`);
  }

  solution(slug: string) {
    return this.request<{ slug: string; source: string }>("GET", `/api/code/exercises/${encodeURIComponent(slug)}/solution`);
  }

  startRun(exercise: string, mode: RunMode, source: string) {
    return this.request<RunResponse>("POST", "/api/code/runs", { exercise, mode, source });
  }

  run(id: string) {
    return this.request<RunResponse>("GET", `/api/code/runs/${encodeURIComponent(id)}`);
  }

  // Queues a run and polls until it is DONE or FAILED (or the time limit passes).
  async runAndWait(exercise: string, mode: RunMode, source: string, options: WaitOptions = {}): Promise<RunResponse> {
    const { intervalMs = 1000, timeoutMs = 60_000, onProgress, signal, sleep = defaultSleep } = options;
    let current = await this.startRun(exercise, mode, source);
    const started = Date.now();
    while (!isFinished(current.status)) {
      onProgress?.(current);
      if (signal?.aborted) throw new ApiError(0, "cancelled", "Cancelled");
      if (Date.now() - started > timeoutMs) throw new RunTimeoutError(current.id);
      await sleep(intervalMs);
      current = await this.run(current.id);
    }
    onProgress?.(current);
    return current;
  }

  private async request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/json",
      "User-Agent": this.userAgent,
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    let response: Response;
    try {
      response = await this.doFetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(20_000),
      });
    } catch (cause) {
      throw new ApiError(0, "network", cause instanceof Error ? cause.message : String(cause));
    }
    if (response.ok) return (await response.json()) as T;
    // problem+json: the machine code is in `error` (e.g. "pro_required"); `code` is read as a fallback.
    const problem = (await response.json().catch(() => null)) as { error?: unknown; code?: unknown; detail?: unknown } | null;
    const code = typeof problem?.error === "string" ? problem.error : typeof problem?.code === "string" ? problem.code : `http_${response.status}`;
    const detail = typeof problem?.detail === "string" ? problem.detail : response.statusText;
    throw new ApiError(response.status, code, detail, parseRetryAfter(response.headers.get("retry-after")));
  }
}

export function isFinished(status: RunStatus) {
  return status === "DONE" || status === "FAILED";
}

export function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, Math.ceil((date - Date.now()) / 1000));
}
