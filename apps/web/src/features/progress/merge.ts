import { isStore, type CardSchedule, type CodeDraft, type DayLog, type Garden, type InterviewScore, type SavedMark, type SimProgress, type Status, type Store } from "./schema";

// Gộp tiến độ của hai nơi (máy này và tài khoản trên server) thành một. Luật gộp:
//   learned    hợp hai bên; bài có ở cả hai thì giữ thời điểm học sớm hơn. lessons (bài học từ số 0) cũng vậy.
//   cards      mỗi thẻ giữ lần trả lời sau cùng: cả hai có `at` thì `at` lớn hơn thắng; thiếu `at` (dữ liệu bản cũ)
//              thì `due` muộn hơn thắng; bằng nhau thì hộp cao hơn thắng.
//   days       mỗi ngày lấy số LỚN hơn cho từng bộ đếm (không cộng), `done` hợp hai bên; `topics` ít nhất bằng số
//              mục "topics:" trong `done`. Lấy max để gộp lại cùng dữ liệu nhiều lần không bị đếm đôi; đổi lại
//              cùng một ngày học trên hai máy thì đếm thiếu (chấp nhận được: chuỗi ngày vẫn đúng).
//   reading    phần trăm lớn hơn, thời điểm muộn hơn.
//   nodes      trạng thái xa hơn thắng (todo < doing < done).
//   labs       hợp các bước đã tick.
//   solved     số lớn hơn.
//   code       bản code sửa sau cùng (`at` lớn hơn).
//   interview  điểm của lần chấm sau cùng (`at` lớn hơn).
//   saved      mỗi mục giữ lần bấm sau cùng (`at` lớn hơn), kể cả lần bỏ lưu (`off`, tombstone); bằng `at` thì bỏ lưu thắng.
//   sims       bước xa hơn, lần xem muộn hơn.
//   garden     got và fed lấy số LỚN hơn từng khoá (như days, gộp lại không đếm đôi); con đang nuôi: lần chọn sau cùng.
//   plan       bên có `planAt` muộn hơn; không bên nào có thì giữ bên thứ nhất (máy đang dùng).
//   trường lạ  giữ nguyên, bên thứ nhất thắng.
// Hàm thuần, không đổi tham số; gộp(x, x) = x và gộp lại kết quả với một bên không đổi gì (idempotent).
// Giới hạn: bỏ đánh dấu "đã học" hay xoá bước lab không truyền qua được khi bên kia còn giữ (không có tombstone).
export function mergeStores(local: Store, remote: unknown): Store {
  if (!isStore(remote)) return local;
  const merged: Store = { ...remote, ...local, version: 1 };
  merged.nodes = mergeMaps(local.nodes, remote.nodes, pickStatus) ?? {};
  merged.reading = mergeMaps(local.reading, remote.reading, (a, b) => ({ percent: Math.max(a.percent, b.percent), at: Math.max(a.at, b.at) })) ?? {};
  assign(merged, "learned", mergeMaps(local.learned, remote.learned, Math.min));
  assign(merged, "lessons", mergeMaps(local.lessons, remote.lessons, Math.min));
  assign(merged, "cards", mergeMaps(local.cards, remote.cards, pickCard));
  assign(merged, "days", mergeMaps(local.days, remote.days, mergeDay));
  assign(merged, "labs", mergeMaps(local.labs, remote.labs, (a, b) => [...new Set([...a, ...b])].sort((x, y) => x - y)));
  assign(merged, "solved", mergeMaps(local.solved, remote.solved, Math.max));
  assign(merged, "interview", mergeMaps(local.interview, remote.interview, (a: InterviewScore, b: InterviewScore) => (b.at > a.at ? b : a)));
  assign(merged, "saved", mergeMaps(local.saved, remote.saved, pickSaved));
  assign(merged, "code", mergeMaps(local.code, remote.code, (a: CodeDraft, b: CodeDraft) => (b.at > a.at ? b : a)));
  assign(merged, "sims", mergeMaps(local.sims, remote.sims, (a: SimProgress, b: SimProgress) => ({ step: Math.max(a.step, b.step), at: Math.max(a.at, b.at) })));
  assign(merged, "garden", mergeGarden(local.garden, remote.garden));
  const remoteWinsPlan = remote.plan && (!local.plan || (remote.planAt ?? 0) > (local.planAt ?? 0));
  assign(merged, "plan", remoteWinsPlan ? remote.plan : local.plan);
  assign(merged, "planAt", remoteWinsPlan ? remote.planAt : local.planAt);
  return merged;
}

function assign<K extends keyof Store>(store: Store, key: K, value: Store[K] | undefined) {
  if (value === undefined) delete store[key];
  else store[key] = value;
}

function mergeMaps<T>(a: Record<string, T> | undefined, b: Record<string, T> | undefined, pick: (a: T, b: T) => T): Record<string, T> | undefined {
  if (!a && !b) return undefined;
  const out: Record<string, T> = { ...b, ...a };
  for (const key of Object.keys(out)) if (a && b && key in a && key in b) out[key] = pick(a[key], b[key]);
  return out;
}

const STATUS_RANK: Record<Status, number> = { todo: 0, doing: 1, done: 2 };

function pickStatus(a: Status, b: Status) {
  return (STATUS_RANK[b] ?? 0) > (STATUS_RANK[a] ?? 0) ? b : a;
}

export function pickCard(a: CardSchedule, b: CardSchedule): CardSchedule {
  if (a.at !== undefined && b.at !== undefined && a.at !== b.at) return b.at > a.at ? b : a;
  if (a.due !== b.due) return b.due > a.due ? b : a;
  return b.box > a.box ? b : a;
}

export function pickSaved(a: SavedMark, b: SavedMark): SavedMark {
  if (a.at !== b.at) return b.at > a.at ? b : a;
  return b.off ? b : a;
}

export function mergeDay(a: DayLog, b: DayLog): DayLog {
  const done = [...new Set([...(a.done ?? []), ...(b.done ?? [])])];
  const topicTags = done.filter((tag) => tag.startsWith("topics:")).length;
  const day: DayLog = {
    cards: Math.max(a.cards ?? 0, b.cards ?? 0),
    topics: Math.max(a.topics ?? 0, b.topics ?? 0, topicTags),
    code: Math.max(a.code ?? 0, b.code ?? 0),
  };
  const interviews = Math.max(a.interviews ?? 0, b.interviews ?? 0);
  if (interviews) day.interviews = interviews;
  if (done.length) day.done = done;
  return day;
}

export function mergeGarden(a: Garden | undefined, b: Garden | undefined): Garden | undefined {
  if (!a || !b) return a ?? b;
  const garden: Garden = { got: mergeMaps(a.got, b.got, Math.max) ?? {}, fed: mergeMaps(a.fed, b.fed, Math.max) ?? {} };
  const pick = b.pick && (!a.pick || b.pick.at > a.pick.at) ? b.pick : a.pick;
  if (pick) garden.pick = pick;
  return garden;
}

// So hai bản tiến độ bất kể thứ tự khoá, để biết sau khi gộp có cần đẩy lên server không.
export function sameStore(a: unknown, b: unknown) {
  return stableJson(a) === stableJson(b);
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, item]) => item !== undefined);
    return `{${entries.sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
