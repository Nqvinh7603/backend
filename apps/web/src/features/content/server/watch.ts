import { duePublishCount, EMPTY_STATUS_MAP, resolveStatus, toStatusMap, type ContentLang, type ContentType, type Resolved, type StatusFields, type StatusMap } from "../status";
import type { SnapshotResult } from "./api";
import type { SourceItem } from "./source";

// Dùng ở proxy.ts, mỗi tiến trình web một bản (chạy nhiều bản sau load balancer thì mỗi bản tự theo dõi):
// 1. Giữ bản đồ trạng thái từ API, hỏi lại sau ttlMs (3 s) kèm If-None-Match (không đổi thì API trả 304).
//    API lỗi thì giữ bản cũ; chưa từng lấy được thì chỉ theo frontmatter (an toàn: bài ẩn trong Markdown vẫn ẩn).
// 2. Khi version đổi (sửa ở trang quản trị, tới giờ đăng, lần đầu thấy API sau khi khởi động hay sau khi API sập),
//    gọi route /internal/content-status/ của CHÍNH tiến trình này: route đó revalidateTag("content-status") và đẩy
//    danh mục Markdown lên API nếu hash khác. Vì vậy không cần API biết có bao nhiêu bản web.
// Trang chi tiết (bài, câu hỏi) được proxy chặn theo bản đồ này ngay; danh sách dựng sẵn đổi ở lần mở kế tiếp.
type Options = {
  fetchSnapshot: (etag?: string) => Promise<SnapshotResult>;
  source: () => Promise<SourceItem[]>;
  revalidate: (catalogHash: string | null | undefined) => Promise<{ catalogHash?: string } | null>;
  now?: () => number;
  ttlMs?: number;
  catalogRetryMs?: number;
};

const DEGRADED = Symbol.for("sob.content-status.degraded");
type Flags = { [DEGRADED]?: boolean };

// status-map.ts bật cờ này khi một lần dựng trang không lấy được bản đồ (API chập chờn đúng lúc đó);
// watcher thấy cờ thì làm mới thêm lần nữa khi API trả lời lại. globalThis vì proxy và route là hai bundle chung tiến trình.
export function markStatusMapDegraded() {
  (globalThis as Flags)[DEGRADED] = true;
}

export function createContentWatcher({ fetchSnapshot, source, revalidate, now = Date.now, ttlMs = 3_000, catalogRetryMs = 60_000 }: Options) {
  let map: StatusMap = EMPTY_STATUS_MAP;
  let etag: string | undefined;
  let checkedAt = Number.NEGATIVE_INFINITY;
  let pending: Promise<void> | null = null;
  let seen: string | undefined;
  let localHash: string | undefined;
  let catalogTriedAt = 0;
  let triggering = false;
  let frontmatter: Map<string, StatusFields> | null = null;

  async function frontmatterIndex() {
    if (!frontmatter) {
      const index = new Map<string, StatusFields>();
      for (const item of await source()) if (Object.keys(item.frontmatter).length) index.set(`${item.type}:${item.slug}:${item.lang}`, item.frontmatter);
      frontmatter = index;
      if (process.env.NODE_ENV !== "production") setTimeout(() => (frontmatter = null), 5_000).unref?.();
    }
    return frontmatter;
  }

  async function refresh() {
    const result = await fetchSnapshot(etag);
    checkedAt = now();
    if (result.kind === "failed") return;
    if (result.kind === "fresh") {
      map = toStatusMap(result.snapshot);
      etag = result.etag;
    }
    const due = duePublishCount(map, (await frontmatterIndex()).values(), now());
    const key = `${map.version}#${due}`;
    const flags = globalThis as Flags;
    const catalogStale = localHash !== undefined && map.catalogHash !== localHash && now() - catalogTriedAt > catalogRetryMs;
    if ((key !== seen || flags[DEGRADED] || catalogStale) && !triggering) {
      triggering = true;
      flags[DEGRADED] = false;
      catalogTriedAt = now();
      // Không chờ: request hiện tại đi tiếp ngay.
      void revalidate(map.catalogHash)
        .then((answer) => {
          if (answer) {
            seen = key;
            localHash = answer.catalogHash ?? localHash;
          }
        })
        .catch(() => undefined)
        .finally(() => (triggering = false));
    }
  }

  // Bản đồ quá ttlMs thì hỏi lại và CHỜ (thường là một 304 vài ms; API không trả lời thì tối đa timeout của fetchSnapshot,
  // rồi dùng bản cũ), để mọi bản web thấy thay đổi trong ≤ ttlMs, không phụ thuộc request nào tới trước.
  async function current(): Promise<StatusMap> {
    if (now() - checkedAt >= ttlMs) {
      pending ??= refresh()
        .catch(() => undefined)
        .finally(() => (pending = null));
      await pending;
    }
    return map;
  }

  return {
    async resolve(type: ContentType, slug: string, lang: ContentLang): Promise<Resolved> {
      const [statusMap, index] = await Promise.all([current(), frontmatterIndex()]);
      return resolveStatus(statusMap, type, slug, lang, index.get(`${type}:${slug}:${lang}`), now());
    },
    // Gọi ở mọi request trang để version mới được để ý cả khi không ai mở trang chi tiết.
    async touch() {
      await current();
    },
  };
}
