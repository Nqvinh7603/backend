// Bộ lọc của ba bảng quản trị nằm trong URL (gửi link được, Back về đúng bộ lọc), mặc định luôn là Tất cả (06/12/2026,
// chủ dự án: "bảng phải mở ra Tất cả rồi phân trang"). Phần thuần, có test: đọc query, dựng request API, gộp hai danh sách.
import { readEnum } from "@/lib/url-state";
import { DEFAULT_PAGE_SIZE, PAGE_DEFAULTS, pagingQuery, readPageSize, readPaging, readTablePage, type PageSize, type Paging } from "./table-state";

type Params = { get(name: string): string | null };

// --- Người dùng: ?q=&plan=&source=&consent=&role=&activity=&sort=&page=&size=&user=

// Gói (16/12/2026, chủ dự án: "có nhiều gói Pro, Max với cả plan khác nhau"): active = có gói (Pro hoặc Max); max / pro =
// gói đang chạy hôm nay (Pro còn dư nằm chờ sau Max nên người đang dùng Max chỉ ở max); lifetime = gói không hết hạn;
// notebook = có ít nhất một sổ tay (bán riêng, không thuộc Pro/Max, nên người miễn phí cũng có thể có); free = không có gói.
export const PLAN_FILTERS = ["all", "active", "max", "pro", "lifetime", "notebook", "free"] as const;
// Nguồn, khớp token thứ hai của ô Gói: paid = còn một kỳ trả phí; gifted = chưa trả, admin cấp / lời mời / mã tặng;
// earned = chưa trả, chỉ có kỳ thưởng mời bạn / đóng góp. Lọc ở API.
export const SOURCE_FILTERS = ["all", "paid", "gifted", "earned"] as const;
// Giá trị gói gửi API (API giữ PRO = có gói cho link cũ).
const PLAN_PARAM: Record<Exclude<PlanFilter, "all">, string> = { active: "PRO", max: "MAX", pro: "PRO_TIER", lifetime: "LIFETIME", notebook: "NOTEBOOK", free: "FREE" };
export const CONSENT_FILTERS = ["all", "yes", "no"] as const;
// online = chỉ người có nhịp "đang online" trong 2 phút, nhịp mới nhất trước (API sắp xếp).
export const ACTIVITY_FILTERS = ["all", "online"] as const;
export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number];
// Cột bấm được để sắp xếp (22/12/2026). Không có ?sort= thì API theo mặc định: tài khoản mới nhất trước, hoặc vừa hoạt động
// trước khi lọc online.
export const PEOPLE_SORTS = ["joined_desc", "joined_asc", "active_desc", "active_asc", "learned_desc", "learned_asc"] as const;
export type PeopleSort = (typeof PEOPLE_SORTS)[number];
export type PeopleSortColumn = "joined" | "active" | "learned";
export type PlanFilter = (typeof PLAN_FILTERS)[number];
export type SourceFilter = (typeof SOURCE_FILTERS)[number];
export type ConsentFilter = (typeof CONSENT_FILTERS)[number];
// Vai trò "staff" = mọi vai trò khác Thành viên (tab Quản trị viên cũ); còn lại là khoá vai trò (MEMBER, ADMIN, …).
export const STAFF_ROLE = "staff";
export const PEOPLE_PAGE_SIZE = DEFAULT_PAGE_SIZE;
export const PEOPLE_DEFAULTS = { plan: "all", source: "all", consent: "all", role: "all", activity: "all", page: "1" };

export type PeopleView = { query: string; plan: PlanFilter; source: SourceFilter; consent: ConsentFilter; role: string; activity?: ActivityFilter; sort?: PeopleSort | null; size: PageSize; page: number };

export function readPeopleView(params: Params): PeopleView {
  const size = readPageSize(params, PEOPLE_PAGE_SIZE);
  return {
    query: params.get("q") ?? "",
    plan: readEnum(params, "plan", PLAN_FILTERS, "all"),
    // Link cũ ?plan=paid / ?plan=gifted (Gói trước 16/12) giờ là Nguồn.
    source: readEnum(params, "source", SOURCE_FILTERS, legacySource(params.get("plan"))),
    consent: readEnum(params, "consent", CONSENT_FILTERS, "all"),
    role: params.get("role")?.trim() || "all",
    activity: readEnum(params, "activity", ACTIVITY_FILTERS, "all"),
    sort: PEOPLE_SORTS.find((value) => value === params.get("sort")) ?? null,
    size,
    page: readTablePage(params, size),
  };
}

function legacySource(plan: string | null): SourceFilter {
  return plan === "paid" || plan === "gifted" ? plan : "all";
}

// Query của GET /api/admin/people: offset theo trang (‹ 1 2 3 ›).
export function peopleRequest(view: PeopleView): URLSearchParams {
  const request = new URLSearchParams();
  if (view.query.trim()) request.set("query", view.query.trim());
  if (view.plan !== "all") request.set("plan", PLAN_PARAM[view.plan]);
  if (view.source !== "all") request.set("source", view.source.toUpperCase());
  if (view.consent !== "all") request.set("consent", view.consent);
  if (view.role === STAFF_ROLE) request.set("filter", "admins");
  else if (view.role !== "all") request.set("role", view.role);
  if (view.activity === "online") request.set("online", "true");
  if (view.sort) request.set("sort", view.sort);
  const size = view.size === "all" ? 1000 : view.size;
  request.set("size", String(size));
  if (view.size !== "all") request.set("offset", String((view.page - 1) * size));
  return request;
}

// Thứ tự bảng đang theo, kể cả khi URL không ghi, để mũi tên ở đầu cột luôn đúng.
export function currentPeopleSort(view: Pick<PeopleView, "sort" | "activity">): PeopleSort {
  return view.sort ?? (view.activity === "online" ? "active_desc" : "joined_desc");
}

// Bấm một cột: lần đầu nhiều nhất / mới nhất trước, bấm lại thì đảo chiều.
export function nextPeopleSort(current: PeopleSort, column: PeopleSortColumn): PeopleSort {
  return current === `${column}_desc` ? `${column}_asc` : `${column}_desc`;
}

// --- Đơn hàng: ?kind=&status=&q=&noise=

export const ORDER_KINDS = ["all", "order", "request"] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];
// "action" = chỉ dòng cần xử lý (đơn báo đã chuyển, yêu cầu chờ duyệt); còn lại là trạng thái của đơn hoặc yêu cầu.
export const ORDER_STATUSES = ["all", "action", "PENDING", "PAID_CLAIMED", "CONFIRMED", "EXPIRED", "CANCELLED", "APPROVED", "REJECTED"] as const;
export type OrderStatusFilter = (typeof ORDER_STATUSES)[number];
// Trạng thái có nghĩa với từng loại (ô Trạng thái chỉ bày những trạng thái này).
const ORDER_ONLY: readonly OrderStatusFilter[] = ["PAID_CLAIMED", "CONFIRMED", "EXPIRED", "CANCELLED"];
const REQUEST_ONLY: readonly OrderStatusFilter[] = ["APPROVED", "REJECTED"];
export const ORDERS_DEFAULTS = { kind: "all", status: "all", ...PAGE_DEFAULTS };

// noise (?noise=1): cũng hiện đơn không cần ai xử lý (bị thay khi đổi gói / nhập mã, hết hạn). Mặc định ẩn (08/12/2026:
// 11/11 đơn "Đã huỷ" trong ngày là đơn bị thay, chủ dự án đọc bảng thấy rối).
// from / to (?from=2026-12-01&to=2026-12-08): ngày tạo theo giờ Việt Nam, tính cả hai đầu; bảng, số đếm và tóm tắt theo khoảng này.
export type OrdersView = { kind: OrderKind; status: OrderStatusFilter; query: string; noise: boolean; from: string; to: string; paging: Paging };

const readDay = (params: Params, key: string) => {
  const value = params.get(key) ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "";
};

export function readOrdersView(params: Params): OrdersView {
  return { kind: readEnum(params, "kind", ORDER_KINDS, "all"), status: readEnum(params, "status", ORDER_STATUSES, "all"), query: params.get("q") ?? "", noise: params.get("noise") === "1", from: readDay(params, "from"), to: readDay(params, "to"), paging: readPaging(params) };
}

// Tab trên bảng Đơn hàng (09/12/2026): mỗi tab là một giá trị của ?status=, ô Trạng thái vẫn chọn được trạng thái khác.
export const ORDER_TABS = ["all", "action", "CONFIRMED", "PENDING"] as const satisfies readonly OrderStatusFilter[];
export type OrderTab = (typeof ORDER_TABS)[number];

export function statusesFor(kind: OrderKind): OrderStatusFilter[] {
  return ORDER_STATUSES.filter((status) => (kind === "order" ? !REQUEST_ONLY.includes(status) : kind === "request" ? !ORDER_ONLY.includes(status) : true));
}

// URL của GET /api/admin/pro/inbox cho trang đang xem (page 0-based ở API).
export function inboxPath(view: OrdersView): string {
  const request = new URLSearchParams({ kind: view.kind.toUpperCase(), status: view.status === "action" ? "ACTION" : view.status === "all" ? "ALL" : view.status, ...pagingQuery(view.paging) });
  if (view.query.trim()) request.set("q", view.query.trim());
  if (view.noise) request.set("noise", "true");
  if (view.from) request.set("from", view.from);
  if (view.to) request.set("to", view.to);
  return `/admin/pro/inbox?${request}`;
}

// --- Nội dung: ?type=&status=

export const CONTENT_TYPES = ["all", "comment", "contribution"] as const;
export const CONTENT_STATUSES = ["all", "action"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export const CONTENT_DEFAULTS = { type: "all", status: "all", ...PAGE_DEFAULTS };

export type ModerationView = { type: ContentType; status: ContentStatus };

export function readModerationView(params: Params): ModerationView {
  return { type: readEnum(params, "type", CONTENT_TYPES, "all"), status: readEnum(params, "status", CONTENT_STATUSES, "all") };
}

// Loại nào được tải: theo bộ lọc và quyền của người xem (thiếu quyền thì không gọi API của loại đó).
export function moderationSources(view: ModerationView, can: { comments: boolean; contributions: boolean }) {
  return { comments: can.comments && view.type !== "contribution", contributions: can.contributions && view.type !== "comment" };
}

// Hai danh sách (mỗi cái đã ghim-trước-rồi-mới-nhất) gộp thành một: dòng ghim trước, rồi mới nhất trước; cùng lúc thì giữ thứ tự vào.
export function mergePinned<T extends { pinned: boolean; createdAt: string }>(...lists: T[][]): T[] {
  return lists
    .flat()
    .map((item, index) => ({ item, index }))
    .sort((a, b) => Number(b.item.pinned) - Number(a.item.pinned) || Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt) || a.index - b.index)
    .map(({ item }) => item);
}
