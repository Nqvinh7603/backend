// Trạng thái nhỏ của màn làm bài, tách khỏi React để test được:
//   - sidebar của site tự thu gọn khi vào màn làm bài (cần bề ngang cho editor). Lựa chọn trong màn làm bài nhớ riêng
//     (WORKSPACE_SIDEBAR_KEY), không đè lựa chọn chung của site ("sidebar"); ra khỏi màn thì trả lại như cũ.
//   - các lần chạy / nộp trong phiên (tab "Bài nộp"): API chỉ lưu bộ đếm, không có danh sách, nên giữ ở sessionStorage.
type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const SITE_SIDEBAR_KEY = "sidebar";
export const WORKSPACE_SIDEBAR_KEY = "sr-ws-sidebar";
// /practice/<slug>/ và /practice/sql/<slug>/ (có /en phía trước ở bản tiếng Anh); /practice/sql/ là danh sách, không tính.
export const WORKSPACE_PATH = /^(?:\/en)?\/practice\/(?:sql\/[^/]+|(?!sql\/?$)[^/]+)\/?$/;

export const isWorkspacePath = (pathname: string) => WORKSPACE_PATH.test(pathname);

// Chạy trong <head> trước khi vẽ (app/[lang]/layout.tsx): sidebar thu gọn đúng ngay khung đầu, không nháy.
export const SIDEBAR_HEAD_SCRIPT = `try{var w=${WORKSPACE_PATH}.test(location.pathname),s=localStorage.getItem(w?"${WORKSPACE_SIDEBAR_KEY}":"${SITE_SIDEBAR_KEY}");if(w?s!=="open":s==="collapsed")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`;

function safeGet(storage: KeyValueStore | null, key: string) {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(storage: KeyValueStore | null, key: string, value: string | null) {
  try {
    if (value === null) storage?.removeItem(key);
    else storage?.setItem(key, value);
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ sống trong trang này.
  }
}

type Root = { dataset: DOMStringMap };

function applyCollapsed(root: Root, collapsed: boolean) {
  if (collapsed) root.dataset.sidebar = "collapsed";
  else delete root.dataset.sidebar;
}

export function enterWorkspaceSidebar(root: Root, storage: KeyValueStore | null) {
  const site = safeGet(storage, SITE_SIDEBAR_KEY);
  applyCollapsed(root, safeGet(storage, WORKSPACE_SIDEBAR_KEY) !== "open");
  return {
    // Nút thu gọn của site vừa được bấm trong màn làm bài: nhớ cho màn làm bài, trả lựa chọn chung về như trước.
    toggled(collapsed: boolean) {
      safeSet(storage, WORKSPACE_SIDEBAR_KEY, collapsed ? "collapsed" : "open");
      safeSet(storage, SITE_SIDEBAR_KEY, site);
    },
    leave() {
      applyCollapsed(root, site === "collapsed");
    },
  };
}

export type RunRecord = {
  at: number;
  mode: "run" | "submit";
  status: "accepted" | "passed" | "failed" | "error";
  passed?: number;
  total?: number;
  ms?: number;
  note?: string;
};

const MAX_RECORDS = 30;
const runsKey = (scope: string) => `sr-runs:${scope}`;

export function readRuns(storage: KeyValueStore | null, scope: string): RunRecord[] {
  try {
    const value = JSON.parse(safeGet(storage, runsKey(scope)) ?? "[]") as unknown;
    return Array.isArray(value) ? (value.filter((item) => item && typeof item === "object" && typeof item.at === "number") as RunRecord[]) : [];
  } catch {
    return [];
  }
}

// Mới nhất lên đầu, giữ tối đa MAX_RECORDS lần.
export function pushRun(storage: KeyValueStore | null, scope: string, record: RunRecord): RunRecord[] {
  const next = [record, ...readRuns(storage, scope)].slice(0, MAX_RECORDS);
  safeSet(storage, runsKey(scope), JSON.stringify(next));
  return next;
}
