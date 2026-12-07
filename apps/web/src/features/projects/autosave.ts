// Tự lưu một hồ sơ: gõ xong 800 ms thì lưu cả document (PUT với baseVersion). Một lệnh lưu chạy một lúc; sửa trong lúc
// đang lưu thì lưu tiếp bản mới ngay sau. 409 (tab / máy khác đã lưu) thì dừng hẳn và báo "conflict" để người dùng tải
// bản mới; 403 (chỉ đọc) dừng với "readonly"; lỗi mạng thử lại sau 5 giây. Không phụ thuộc React để test được.

export type SaveState = "saved" | "dirty" | "saving" | "error" | "conflict" | "readonly";

export type AutosaveOptions<T> = {
  version: number;
  save: (baseVersion: number, value: T) => Promise<{ version: number }>;
  onState: (state: SaveState) => void;
  // Mã lỗi của lệnh lưu: 409, 403… (undefined = lỗi mạng).
  statusOf: (error: unknown) => number | undefined;
  delayMs?: number;
  retryMs?: number;
};

export function createAutosave<T>(options: AutosaveOptions<T>) {
  const delay = options.delayMs ?? 800;
  const retry = options.retryMs ?? 5000;
  let version = options.version;
  let latest: T | undefined;
  let edits = 0;
  let savedEdits = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<void> | null = null;
  let stopped = false;

  const set = (state: SaveState) => options.onState(state);

  function schedule(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), ms);
  }

  async function run(): Promise<void> {
    timer = undefined;
    if (stopped || latest === undefined || savedEdits === edits) return;
    if (inFlight) return;
    const sending = edits;
    const value = latest;
    set("saving");
    inFlight = (async () => {
      try {
        const result = await options.save(version, value);
        version = result.version;
        savedEdits = sending;
        if (savedEdits === edits) set("saved");
        else schedule(0);
      } catch (error) {
        const status = options.statusOf(error);
        if (status === 409) {
          stopped = true;
          set("conflict");
        } else if (status === 403) {
          stopped = true;
          set("readonly");
        } else if (status === 400 || status === 413) {
          // Dữ liệu bị từ chối: thử lại không giúp gì; giữ "error" tới lần sửa sau.
          set("error");
        } else {
          set("error");
          schedule(retry);
        }
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  }

  return {
    edit(value: T) {
      if (stopped) return;
      latest = value;
      edits += 1;
      set("dirty");
      schedule(delay);
    },
    // Lưu ngay phần đang chờ (rời trang, đổi tab ẩn). Trả về khi lệnh lưu đang chạy xong.
    async flush() {
      if (timer) {
        clearTimeout(timer);
        await run();
      } else if (inFlight) await inFlight;
    },
    // Sau khi tải lại bản trên server (xử lý 409): bắt đầu lại từ version mới, bỏ phần chưa lưu.
    reset(nextVersion: number) {
      clearTimeout(timer);
      timer = undefined;
      version = nextVersion;
      latest = undefined;
      edits = 0;
      savedEdits = 0;
      stopped = false;
      set("saved");
    },
    get version() {
      return version;
    },
    dispose() {
      clearTimeout(timer);
      stopped = true;
    },
  };
}
