import { MAX_MARK_LINES, MAX_SUMMARY, type DiffLine, type GradedIssue, type GradedReview, type IssueLocation, type Localized, type Mark, type ReviewCategory, type ReviewDecision, type ReviewFile, type Severity } from "./types";

// Phần thuần của màn review (không React): dòng nào bấm được, đi j/k, nhận xét nào nằm ở dòng nào, gói bài nộp,
// đoạn văn kiểu Markdown tối giản của mô tả PR và lời giải.

export type LineTarget = { file: string; line: number };

// Dòng nhận xét được: có số dòng của bản mới (thêm hoặc giữ nguyên). Dòng bị xoá không còn trong bản mới.
export function lineTargets(files: ReviewFile[]): LineTarget[] {
  return files.flatMap((file) => file.lines.filter((l) => l.kind !== "DEL" && l.kind !== "GAP" && l.newLine != null).map((l) => ({ file: file.path, line: l.newLine! })));
}

export function targetKey(target: LineTarget) {
  return `${target.file}:${target.line}`;
}

// j / k: dòng kế / trước (dừng ở hai đầu). Chưa có dòng nào thì j vào dòng đầu, k vào dòng cuối.
export function stepTarget(targets: LineTarget[], current: LineTarget | null, delta: 1 | -1): LineTarget | null {
  if (!targets.length) return null;
  if (!current) return delta === 1 ? targets[0] : targets[targets.length - 1];
  const index = targets.findIndex((t) => t.file === current.file && t.line === current.line);
  if (index < 0) return targets[0];
  return targets[Math.min(targets.length - 1, Math.max(0, index + delta))];
}

// Shift + bấm: khoảng từ dòng neo tới dòng bấm, chỉ trong cùng một file (khác file thì bắt đầu lại từ dòng bấm), tối đa
// MAX_MARK_LINES dòng tính từ dòng neo: nhận xét chỉ vào một lỗi, không phủ cả file (API từ chối khoảng rộng hơn).
export function selectRange(anchor: LineTarget | null, clicked: LineTarget, extend: boolean): { file: string; from: number; to: number } {
  if (!extend || !anchor || anchor.file !== clicked.file) return { file: clicked.file, from: clicked.line, to: clicked.line };
  const span = MAX_MARK_LINES - 1;
  if (clicked.line >= anchor.line) return { file: clicked.file, from: anchor.line, to: Math.min(clicked.line, anchor.line + span) };
  return { file: clicked.file, from: Math.max(clicked.line, anchor.line - span), to: anchor.line };
}

export function marksEndingAt(marks: Mark[], file: string, line: number) {
  return marks.filter((m) => m.file === file && m.to === line);
}

export function isMarked(marks: Mark[], file: string, line: number) {
  return marks.some((m) => m.file === file && line >= m.from && line <= m.to);
}

// Bản nộp: ghi chú rỗng thì bỏ, thứ tự giữ như người học thêm (kết quả chấm trả verdict theo chỉ số này). Quyết định
// (Approve / Request changes) và tóm tắt đi kèm như nút "Submit review" của GitHub; tóm tắt rỗng thì bỏ.
export function toSubmission(marks: Mark[], decision?: ReviewDecision, summary = "") {
  const trimmed = summary.trim().slice(0, MAX_SUMMARY);
  return {
    marks: marks.map(({ file, from, to, category, note }) => ({ file, from, to, category, note: note.trim() || undefined })),
    ...(decision ? { decision } : {}),
    ...(trimmed ? { summary: trimmed } : {}),
  };
}

// Số 1–5 trên bàn phím → loại lỗi theo thứ tự hiện trên màn.
export function categoryForKey(key: string, order: readonly ReviewCategory[]): ReviewCategory | null {
  const n = Number(key);
  return Number.isInteger(n) && n >= 1 && n <= order.length ? order[n - 1] : null;
}

// Dòng thuộc một lỗi (sau khi chấm): tô nền ở diff.
export function issueLines(result: GradedReview | null, file: string): Set<number> {
  const lines = new Set<number>();
  for (const issue of result?.issues ?? []) {
    for (const loc of issue.locations) {
      if (loc.file !== file) continue;
      for (let l = loc.from; l <= loc.to; l++) lines.add(l);
    }
  }
  return lines;
}

// Markdown tối giản cho mô tả PR và lời giải: đoạn văn, danh sách gạch đầu dòng, **đậm**, `code`. Không HTML.
export type Inline = { kind: "text" | "code" | "strong"; text: string };
export type Block = { kind: "p"; inline: Inline[] } | { kind: "ul"; items: Inline[][] };

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index! > last) out.push({ kind: "text", text: text.slice(last, match.index) });
    const token = match[0];
    out.push(token.startsWith("`") ? { kind: "code", text: token.slice(1, -1) } : { kind: "strong", text: token.slice(2, -2) });
    last = match.index! + token.length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

export function parseBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of markdown.trim().split(/\n{2,}/)) {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    const items = lines.filter((l) => l.startsWith("- "));
    if (items.length && items.length === lines.length) {
      blocks.push({ kind: "ul", items: items.map((l) => parseInline(l.slice(2))) });
      continue;
    }
    // Một nhãn đậm đứng riêng rồi danh sách ngay dưới (mô tả PR: "**Thay đổi**" + gạch đầu dòng): tách làm hai khối.
    const firstItem = lines.findIndex((l) => l.startsWith("- "));
    if (firstItem > 0 && lines.slice(firstItem).every((l) => l.startsWith("- "))) {
      blocks.push({ kind: "p", inline: parseInline(lines.slice(0, firstItem).join(" ")) });
      blocks.push({ kind: "ul", items: lines.slice(firstItem).map((l) => parseInline(l.slice(2))) });
      continue;
    }
    blocks.push({ kind: "p", inline: parseInline(lines.join(" ")) });
  }
  return blocks;
}

// Cuộn trang theo chiều dọc để thấy phần tử, không bao giờ cuộn ngang khung diff (scrollIntoView kéo cả khung cuộn ngang
// khi dòng code rộng hơn màn hình). `top`: chừa header dính; `bottom`: chừa thanh nộp + thanh menu ở điện thoại.
export function revealVertically(element: Element | null, { center = false, top = 72, bottom = 150, smooth = true } = {}) {
  if (!element) return;
  const rect = element.getBoundingClientRect();
  const limit = window.innerHeight - (window.innerWidth >= 1024 ? 24 : bottom);
  let delta = 0;
  if (center) delta = rect.top - (window.innerHeight - rect.height) / 2;
  else if (rect.top < top) delta = rect.top - top;
  else if (rect.bottom > limit) delta = Math.min(rect.bottom - limit, rect.top - top);
  if (delta) window.scrollBy({ top: delta, behavior: smooth ? "smooth" : "auto" });
}

// Nháp review giữ trong trình duyệt (tải lại trang không mất nhận xét). Chỉ là tiện ích: lỗi storage thì bỏ qua.
const DRAFT_PREFIX = "sr_review_pr:";

export function loadDraft(slug: string): Mark[] {
  try {
    const raw = window.localStorage.getItem(DRAFT_PREFIX + slug);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(parsed) ? (parsed.filter((m) => m && typeof m.file === "string" && Number.isInteger(m.from) && Number.isInteger(m.to) && typeof m.category === "string") as Mark[]) : [];
  } catch {
    return [];
  }
}

export function saveDraft(slug: string, marks: Mark[]) {
  try {
    if (marks.length) window.localStorage.setItem(DRAFT_PREFIX + slug, JSON.stringify(marks));
    else window.localStorage.removeItem(DRAFT_PREFIX + slug);
  } catch {
    // Chế độ riêng tư hay bị chặn lưu: review vẫn làm được, chỉ không giữ qua lần tải lại.
  }
}

// Split view như GitHub: dòng giữ nguyên nằm cả hai bên; trong một khối thay đổi, dòng xoá thứ i đứng cạnh dòng thêm thứ i
// (khối lệch thì bên ngắn hơn để trống). GAP chiếm cả hàng.
export type SplitRow = { kind: "gap"; skipped: number } | { kind: "pair"; left: DiffLine | null; right: DiffLine | null };

export function splitRows(lines: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let dels: DiffLine[] = [];
  let adds: DiffLine[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(dels.length, adds.length); i++) rows.push({ kind: "pair", left: dels[i] ?? null, right: adds[i] ?? null });
    dels = [];
    adds = [];
  };
  for (const line of lines) {
    if (line.kind === "DEL") {
      // Dòng xoá sau dòng thêm là khối mới (git in xoá trước thêm trong cùng một thay đổi).
      if (adds.length) flush();
      dels.push(line);
    } else if (line.kind === "ADD") adds.push(line);
    else {
      flush();
      rows.push(line.kind === "GAP" ? { kind: "gap", skipped: line.skipped ?? 0 } : { kind: "pair", left: line, right: line });
    }
  }
  flush();
  return rows;
}

// Cây file kiểu GitHub: gom theo thư mục, bỏ phần thư mục chung của mọi file (src/main/java/com/example/…) cho gọn.
export type TreeGroup = { dir: string; files: { path: string; name: string }[] };

export function fileTree(paths: string[]): { root: string; groups: TreeGroup[] } {
  const dirOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
  const dirs = paths.map(dirOf);
  let root = dirs[0] ?? "";
  for (const dir of dirs) {
    while (root && dir !== root && !dir.startsWith(`${root}/`)) root = root.includes("/") ? root.slice(0, root.lastIndexOf("/")) : "";
  }
  const groups: TreeGroup[] = [];
  for (const path of paths) {
    const dir = dirOf(path);
    const rel = root ? dir.slice(root.length).replace(/^\//, "") : dir;
    let group = groups.find((g) => g.dir === rel);
    if (!group) {
      group = { dir: rel, files: [] };
      groups.push(group);
    }
    group.files.push({ path, name: path.slice(dir ? dir.length + 1 : 0) });
  }
  return { root, groups };
}

// ] / [: file kế / trước (vòng lại ở hai đầu).
export function stepFile(paths: string[], current: string | null, delta: 1 | -1): string | null {
  if (!paths.length) return null;
  const index = current ? paths.indexOf(current) : -1;
  if (index < 0) return delta === 1 ? paths[0] : paths[paths.length - 1];
  return paths[(index + delta + paths.length) % paths.length];
}

// Nhận xét kiểu "senior" gắn vào dòng cuối của mỗi vị trí lỗi (một lỗi ở hai chỗ thì hiện ở cả hai).
export function issuesEndingAt(result: GradedReview | null, file: string, line: number): GradedIssue[] {
  return (result?.issues ?? []).filter((issue) => issue.locations.some((l) => l.file === file && l.to === line));
}

// Báo nhầm thì sai ở đâu: bài có ghi lý do cho đoạn đó (`fine`), hoặc lỗi thật nằm sát ngay đó (`near`), hoặc không có gì riêng để nói.
export const NEAR_LINES = 4;
export type FalseAlarm = { kind: "fine"; why: Localized } | { kind: "near"; from: number; to: number } | { kind: "plain" };
export function falseAlarm(result: GradedReview | null, marks: Mark[], mark: Mark): FalseAlarm | null {
  const graded = result?.marks.find((m) => m.index === marks.indexOf(mark));
  if (!result || graded?.verdict !== "FALSE_POSITIVE") return null;
  if (graded.why) return { kind: "fine", why: graded.why };
  const distance = (l: IssueLocation) => Math.max(l.from - mark.to, mark.from - l.to);
  const near = result.issues
    .flatMap((issue) => issue.locations)
    .filter((l) => l.file === mark.file && distance(l) <= NEAR_LINES)
    .sort((a, b) => distance(a) - distance(b))[0];
  return near ? { kind: "near", from: near.from, to: near.to } : { kind: "plain" };
}

// Nhận xét được tính cho một lỗi mà nhận xét mẫu nằm ở chỗ khác (lỗi ở câu query, bạn chỉ vào lời gọi): trả về lỗi đó để dẫn tới.
export function issueElsewhere(result: GradedReview | null, marks: Mark[], mark: Mark): GradedIssue | null {
  const id = result?.marks.find((m) => m.index === marks.indexOf(mark))?.issueId;
  const issue = id ? result?.issues.find((i) => i.id === id) : undefined;
  if (!issue || issue.locations.some((l) => l.file === mark.file && l.from <= mark.to + NEAR_LINES && l.to >= mark.from - NEAR_LINES)) return null;
  return issue;
}

// Mỗi file: bao nhiêu nhận xét của mình; sau khi chấm, bao nhiêu lỗi nằm trong file và bao nhiêu bị bỏ sót.
export function fileSummary(path: string, marks: Mark[], result: GradedReview | null) {
  const issues = (result?.issues ?? []).filter((issue) => issue.locations.some((l) => l.file === path));
  return { marks: marks.filter((m) => m.file === path).length, issues: issues.length, missed: issues.filter((i) => i.status === "MISSED").length };
}

// Kết quả: lỗi nặng trước, cùng mức thì bỏ sót trước (cần đọc nhất), rồi theo thứ tự trong PR.
const SEVERITY_RANK: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
export function orderIssues(issues: GradedIssue[]): GradedIssue[] {
  const statusRank = { MISSED: 0, PARTIAL: 1, FOUND: 2 } as const;
  return issues
    .map((issue, index) => ({ issue, index }))
    .sort((a, b) => SEVERITY_RANK[a.issue.severity] - SEVERITY_RANK[b.issue.severity] || statusRank[a.issue.status] - statusRank[b.issue.status] || a.index - b.index)
    .map(({ issue }) => issue);
}

// Quyết định có đúng không: duyệt một PR có lỗi HIGH là sai (bị trừ điểm); Request changes luôn chấp nhận được.
export type DecisionFeedback = "right" | "approved-blocker" | "either" | "none";
export function decisionFeedback(result: GradedReview): DecisionFeedback {
  if (!result.decision) return "none";
  if (result.decisionPenalty > 0) return "approved-blocker";
  return result.expectedDecision ? "right" : "either";
}

// Unified / Split: nhớ theo trình duyệt (tiện ích, lỗi storage thì về Unified).
const DIFF_MODE_KEY = "sr_review_pr_diff_mode";
export type DiffMode = "unified" | "split";

export function loadDiffMode(): DiffMode {
  try {
    return window.localStorage.getItem(DIFF_MODE_KEY) === "split" ? "split" : "unified";
  } catch {
    return "unified";
  }
}

export function saveDiffMode(mode: DiffMode) {
  try {
    window.localStorage.setItem(DIFF_MODE_KEY, mode);
  } catch {
    // Không lưu được thì lần sau mở lại là Unified.
  }
}
