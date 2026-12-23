import { mergeStores, sameStore } from "./merge";
import { isEmptyStore, type Store } from "./schema";

// Đồng bộ tiến độ với server, tách khỏi trình duyệt để test được (sync.ts nối vào api() và localStorage).
// Luồng: đăng nhập → GET, gộp vào máy này, nếu bản gộp khác server thì PUT với baseVersion.
// Mỗi lần ghi trên máy → chờ `debounceMs` rồi PUT. 409 (máy khác vừa ghi) → GET bản mới nhất, gộp, PUT lại đúng một lần.
// 401 → coi như chưa đăng nhập, ngừng đồng bộ (tiến độ vẫn nằm trong máy).
export type Remote = { version: number; data: unknown; updatedAt?: string };
export type SyncStatus = "local" | "syncing" | "synced" | "error";

export type SyncDeps = {
  fetchRemote: () => Promise<Remote>;
  putRemote: (body: { baseVersion: number; data: Store }) => Promise<{ version: number }>;
  getLocal: () => Store;
  replaceLocal: (store: Store) => void;
  statusOf: (error: unknown) => number | undefined;
  debounceMs?: number;
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
};

export function createSyncEngine(deps: SyncDeps) {
  const debounceMs = deps.debounceMs ?? 1500;
  const setTimer = deps.setTimer ?? ((callback, ms) => setTimeout(callback, ms));
  const clearTimer = deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  let userId: number | null = null;
  let generation = 0;
  let baseVersion = 0;
  let isPulled = false;
  let timer: unknown = null;
  let inflight: Promise<void> | null = null;
  let isDirty = false;
  let status: SyncStatus = "local";
  const statusListeners = new Set<() => void>();

  function setStatus(next: SyncStatus) {
    if (next === status) return;
    status = next;
    for (const listener of statusListeners) listener();
  }

  function stop() {
    generation++;
    userId = null;
    isPulled = false;
    if (timer !== null) clearTimer(timer);
    timer = null;
    setStatus("local");
  }

  // Lỗi 401 nghĩa là phiên đã hết: dừng hẳn. Lỗi khác (mạng, 5xx): giữ thay đổi để lần ghi sau thử lại.
  function fail(error: unknown) {
    if (deps.statusOf(error) === 401) stop();
    else setStatus("error");
  }

  async function pull(gen: number) {
    setStatus("syncing");
    try {
      const remote = await deps.fetchRemote();
      if (gen !== generation) return;
      baseVersion = remote.version;
      isPulled = true;
      const local = deps.getLocal();
      const merged = mergeStores(local, remote.data);
      if (!sameStore(merged, local)) deps.replaceLocal(merged);
      const serverHasIt = remote.data === null || remote.data === undefined ? isEmptyStore(merged) : sameStore(merged, remote.data);
      if (serverHasIt) {
        isDirty = false;
        setStatus("synced");
      } else await push(gen);
    } catch (error) {
      if (gen === generation) fail(error);
    }
  }

  async function putOnce(gen: number, canRetry: boolean): Promise<void> {
    const data = deps.getLocal();
    isDirty = false;
    try {
      const result = await deps.putRemote({ baseVersion, data });
      if (gen !== generation) return;
      baseVersion = result.version;
      setStatus(isDirty ? "syncing" : "synced");
    } catch (error) {
      if (gen !== generation) return;
      if (deps.statusOf(error) === 409 && canRetry) {
        // Máy khác đã ghi: lấy bản mới nhất, gộp vào máy này rồi gửi lại một lần.
        try {
          const current = await deps.fetchRemote();
          if (gen !== generation) return;
          baseVersion = current.version;
          const merged = mergeStores(deps.getLocal(), current.data);
          if (!sameStore(merged, deps.getLocal())) deps.replaceLocal(merged);
          return await putOnce(gen, false);
        } catch (retryError) {
          if (gen === generation) {
            isDirty = true;
            fail(retryError);
          }
          return;
        }
      }
      isDirty = true;
      fail(error);
    }
  }

  // Một lần đẩy tại một thời điểm; ghi thêm trong lúc đang đẩy thì đẩy tiếp ngay sau.
  async function push(gen: number) {
    if (!isPulled || gen !== generation) return;
    if (inflight) {
      isDirty = true;
      return inflight;
    }
    setStatus("syncing");
    inflight = putOnce(gen, true).finally(() => {
      inflight = null;
    });
    await inflight;
    if (isDirty && gen === generation && status !== "error") await push(gen);
  }

  return {
    // Gọi mỗi khi biết người đang dùng (null = chưa đăng nhập). Gọi lại với cùng id không làm gì.
    setUser(id: number | null) {
      if (id === userId) return;
      stop();
      if (id === null) return;
      userId = id;
      void pull(generation);
    },
    // Máy này vừa ghi: hẹn đẩy lên sau một lúc (gộp nhiều lần bấm thành một request).
    noteLocalWrite() {
      isDirty = true;
      if (userId === null) return;
      if (timer !== null) clearTimer(timer);
      const gen = generation;
      timer = setTimer(() => {
        timer = null;
        void push(gen);
      }, debounceMs);
    },
    // Đẩy ngay phần đang chờ (khi rời trang).
    flush() {
      if (timer === null) return Promise.resolve();
      clearTimer(timer);
      timer = null;
      return push(generation);
    },
    // Đã lấy và gộp bản trên server ít nhất một lần cho người này chưa.
    hasPulled: () => isPulled,
    status: () => status,
    onStatus(listener: () => void) {
      statusListeners.add(listener);
      return () => {
        statusListeners.delete(listener);
      };
    },
    // Chờ mọi việc đang chạy xong (cho test).
    idle: () => inflight ?? Promise.resolve(),
  };
}
