"use client";

import { consentStatus } from "@/features/account/marketing";
import { Check, History, Lock, LockOpen, LogIn, MoreHorizontal, PanelRight, Plus, UserMinus, UserPlus } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminRole, type PeopleCounts, type PeoplePage, type Person, type ProUser, type UserStatus } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { EmptyRow, FilterChips, FilterMenu, SkeletonRows, TablePagination, ToolbarSearch, type ActiveFilter, type FilterSection } from "./data-table";
import { LoadError } from "./list-states";
import { formatDay, lastActiveDay, peopleRequest, type PeopleTab } from "./people-format";
import { peopleStrings, type PeopleStrings } from "./people-strings";
import { isRowOpenClick, readUserParam } from "./person-detail-format";
import { ImpersonateDialog, impersonateLabel } from "./impersonate-dialog";
import { PersonDetailSheet } from "./person-detail-sheet";
import { canImpersonate } from "@/features/access/impersonation";
import { RevokeDialog, ViewHistoryDialog } from "./pro-dialogs";
import { GrantDialog } from "./pro-panel";
import { assignableRoles, byRankDesc, canChangeUserRole, canChangeUserStatus, canManagePro, canViewPersonDetail, has, type Actor } from "./rbac";
import { adminStrings, roleLabel, type AdminStrings } from "./strings";
import { ALL_ROWS, defaultPageSize, fetchAllRows, pageCount, readPageSize, readTablePage } from "./table-state";
import { errorMessage } from "./use-resource";

const DEFAULTS = { role: "all", status: "all", page: "1" };
const COLUMNS = 8;

function loadPeople(request: URLSearchParams, isAll: boolean, isAuto: boolean) {
  if (!isAll) return api<PeoplePage>(`/admin/people?${request}`);
  // Đếm theo tab đi kèm mỗi lô, giữ của lô đầu (cùng bộ lọc nên như nhau).
  let counts: PeopleCounts | undefined;
  return fetchAllRows(async (cursor) => {
    const batch = new URLSearchParams(request);
    if (cursor) batch.set("cursor", cursor);
    const page = await api<PeoplePage>(`/admin/people?${batch}`);
    counts ??= page.counts;
    return page;
  }, isAuto).then((result) => ({ ...result, counts: counts! }));
}

type Dialog = { kind: "grant"; email: string } | { kind: "views" | "revoke"; user: ProUser } | { kind: "impersonate"; person: { id: number; name?: string | null; email: string } };

// Bảng Người dùng (05/12/2026, chủ dự án: "Pro và người nhận bản tin phải nằm chung với người dùng"): mỗi tài khoản một dòng
// kèm vai trò, gói Pro, bản tin, nguồn đăng ký; tab Tất cả / Pro / Nhận email / Quản trị viên là bộ lọc của cùng bảng.
// Ô tìm, vai trò, trạng thái, trang và số dòng nằm trong URL (?q=&role=&status=&page=&size=). Đổi vai trò cần roles.assign,
// khoá tài khoản users.manage, cấp / thu hồi Pro members.approve, và chỉ với người xếp dưới mình.
export function PeoplePanel({ locale, actor, roles, tab, onCounts }: { locale: Locale; actor: Actor; roles: AdminRole[]; tab: PeopleTab; onCounts: (counts: PeopleCounts) => void }) {
  const text = adminStrings(locale);
  const people = peopleStrings(locale);
  const [params, setParams] = useUrlParams();
  const query = params.get("q") ?? "";
  const role = params.get("role") || "all";
  const status = params.get("status") || "all";
  const [knownTotal, setKnownTotal] = useState<number>();
  const isAutoSize = !params.get("size");
  const size = readPageSize(params, defaultPageSize(knownTotal));
  const pageParam = readTablePage(params, size);
  const search = useSearchField(query, (q, mode) => setParams({ q, page: null }, mode));
  const [page, setPage] = useState<{ items: Person[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const requestKey = JSON.stringify([tab, query, role, status, size, pageParam, version]);
  const isLoading = loadedKey !== requestKey;
  // Mỗi lần tải có số thứ tự: câu trả lời về trễ của bộ lọc cũ không đè kết quả của bộ lọc mới.
  const latest = useRef(0);

  useEffect(() => {
    const request = peopleRequest({ tab, query, role, status, size, page: pageParam });
    const id = ++latest.current;
    const key = JSON.stringify([tab, query, role, status, size, pageParam, version]);
    loadPeople(request, size === ALL_ROWS, isAutoSize).then(
      (result) => {
        if (id !== latest.current) return;
        if (isAutoSize) setKnownTotal(result.total);
        setPage(result);
        onCounts(result.counts);
        setError(null);
        setLoadedKey(key);
        if (size !== ALL_ROWS && result.total > 0 && pageParam > pageCount(result.total, size)) setParams({ page: pageCount(result.total, size) }, "replace", DEFAULTS);
      },
      (cause: unknown) => {
        if (id !== latest.current) return;
        setError(errorMessage(cause));
        setLoadedKey(key);
      },
    );
  }, [tab, query, role, status, size, isAutoSize, pageParam, version, setParams, onCounts]);
  const reload = () => setVersion((value) => value + 1);

  // React Compiler giữ hàm này ổn định giữa các lần render, nên dòng (memo) không vẽ lại khi gõ tìm.
  async function update(user: Person, change: { roleId?: number; status?: UserStatus }) {
    setBusyId(user.id);
    try {
      await api(`/admin/users/${user.id}`, { method: "PATCH", body: change });
      toast.success(text.saved);
      reload();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  const setFilter = (change: Record<string, string>) => setParams({ ...change, page: null }, "push", DEFAULTS);
  const roleName = (key: string) => roleLabel(text, key, roles.find((entry) => entry.key === key)?.name);
  const sections: FilterSection[] = [
    { key: "role", label: text.users.role, value: role, onChange: (value) => setFilter({ role: value }), options: [{ value: "all", label: text.users.allRoles }, ...byRankDesc(roles).map((item) => ({ value: item.key, label: roleLabel(text, item.key, item.name) }))] },
    { key: "status", label: text.users.status, value: status, onChange: (value) => setFilter({ status: value }), options: [{ value: "all", label: text.users.allStatus }, { value: "ACTIVE", label: text.status.ACTIVE }, { value: "DISABLED", label: text.status.DISABLED }] },
  ];
  const chips: ActiveFilter[] = [
    ...(query.trim() ? [{ key: "q", label: `“${query.trim()}”`, onRemove: () => search.inputProps.onClear() }] : []),
    ...(role !== "all" ? [{ key: "role", label: `${text.users.role}: ${roleName(role)}`, onRemove: () => setFilter({ role: "all" }) }] : []),
    ...(status !== "all" ? [{ key: "status", label: `${text.users.status}: ${text.status[status as UserStatus] ?? status}`, onRemove: () => setFilter({ status: "all" }) }] : []),
  ];
  function clearFilters() {
    search.inputProps.onClear();
    setParams({ q: null, role: null, status: null, page: null }, "push", DEFAULTS);
  }

  const canPro = has(actor, "members.approve");
  const options = assignableRoles(actor, roles);
  // Chi tiết người dùng: chỉ OWNER; ?user=<id> để gửi link được, đóng thì bỏ tham số.
  const canDetail = canViewPersonDetail(actor);
  const detailId = canDetail ? readUserParam(params) : null;
  const openDetail = canDetail ? (id: number) => setParams({ user: id }, "push") : undefined;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id="admin-people-search" {...search.inputProps} placeholder={text.users.search} aria-label={text.users.search} clearLabel={text.clearSearch} />
        <FilterMenu locale={locale} sections={sections} active={chips.filter((chip) => chip.key !== "q").length} />
        {canPro && tab === "peoplePro" && (
          <Button size="sm" className="shrink-0" onClick={() => setDialog({ kind: "grant", email: "" })}>
            <Plus aria-hidden />
            {people.grant}
          </Button>
        )}
      </div>
      <FilterChips locale={locale} filters={chips} onClearAll={clearFilters} />

      {error && <LoadError locale={locale} message={error} onRetry={reload} />}

      <div className="border border-border bg-card">
        <Table className="min-w-[60rem]" containerProps={{ className: "max-h-[calc(100dvh-17rem)] min-h-64 overflow-auto" }}>
          <TableHeader className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">{people.columns.user}</TableHead>
              <TableHead>{people.columns.role}</TableHead>
              <TableHead>{people.columns.plan}</TableHead>
              <TableHead>{people.columns.newsletter}</TableHead>
              <TableHead>{people.columns.source}</TableHead>
              <TableHead>{people.columns.joined}</TableHead>
              <TableHead>{people.columns.active}</TableHead>
              <TableHead className="w-12 pr-5" />
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={isLoading} className={cn("transition-opacity", isLoading && page && "opacity-60")}>
            {!page && !error && <SkeletonRows columns={COLUMNS} />}
            {page?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={people.empty} onClear={chips.length ? clearFilters : undefined} />}
            {page?.items.map((person) => (
              <PersonRow key={person.id} person={person} locale={locale} actor={actor} roleOptions={options} text={text} people={people} canPro={canPro} isBusy={busyId === person.id} onUpdate={update} onDialog={setDialog} onOpen={openDetail} />
            ))}
          </TableBody>
        </Table>
      </div>

      {page && <TablePagination locale={locale} page={pageParam} size={size} shown={page.items.length} total={page.total} onPage={(next) => setParams({ page: next }, "push", DEFAULTS)} onSize={(next) => setParams({ size: next, page: null }, "push", DEFAULTS)} />}

      {dialog?.kind === "grant" && (
        <GrantDialog
          locale={locale}
          initialEmail={dialog.email}
          onClose={() => setDialog(null)}
          onDone={(email) => {
            toast.success(people.granted(email));
            reload();
          }}
        />
      )}
      {dialog?.kind === "views" && <ViewHistoryDialog locale={locale} user={dialog.user} onClose={() => setDialog(null)} />}
      {canDetail && <PersonDetailSheet locale={locale} userId={detailId} actorId={actor.id} onClose={() => setParams({ user: null }, "replace")} onImpersonate={(person) => setDialog({ kind: "impersonate", person })} />}
      {dialog?.kind === "impersonate" && <ImpersonateDialog locale={locale} person={dialog.person} onClose={() => setDialog(null)} />}
      {dialog?.kind === "revoke" && <RevokeDialog locale={locale} user={dialog.user} onClose={() => setDialog(null)} onDone={reload} />}
    </div>
  );
}

type RowProps = {
  person: Person;
  locale: Locale;
  actor: Actor;
  roleOptions: AdminRole[];
  text: AdminStrings;
  people: PeopleStrings;
  canPro: boolean;
  isBusy: boolean;
  onUpdate: (person: Person, change: { roleId?: number; status?: UserStatus }) => void;
  onDialog: (dialog: Dialog) => void;
  // Có khi người xem là OWNER: bấm dòng (trừ ô chọn vai trò, nút ⋯) hay "Xem chi tiết" mở ngăn chi tiết.
  onOpen?: (id: number) => void;
};

// Một dòng; memo để gõ tìm hay bấm một dòng không vẽ lại cả nghìn dòng (props còn lại ổn định qua các lần render).
const PersonRow = memo(function PersonRow({ person, locale, actor, roleOptions, text, people, canPro, isBusy, onUpdate, onDialog, onOpen }: RowProps) {
  const displayName = person.name || person.email;
  const isSelf = person.id === actor.id;
  const canSetRole = canChangeUserRole(actor, person) && roleOptions.length > 0;
  const canSetStatus = canChangeUserStatus(actor, person);
  const proUser: ProUser = { id: person.id, email: person.email, name: person.name ?? undefined, avatarUrl: person.avatarUrl ?? undefined, rank: person.roleRank };
  const canManage = canPro && canManagePro(actor, proUser);
  const currentLabel = roleLabel(text, person.role, person.roleName);
  const active = lastActiveDay(person);
  const isDisabled = person.status === "DISABLED";

  return (
    <TableRow className={cn(isDisabled && "text-muted-foreground", onOpen && "cursor-pointer")} onClick={onOpen ? (event) => isRowOpenClick(event.currentTarget, event.target as Element) && onOpen(person.id) : undefined}>
      <TableCell className="max-w-64 pl-5">
        <div className="flex items-center gap-3">
          <Avatar className={cn("size-9", isDisabled && "opacity-60")}>
            {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt="" referrerPolicy="no-referrer" />}
            <AvatarFallback>{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-ui font-medium text-foreground">
              <span className="truncate" title={displayName}>{displayName}</span>
              {isSelf && <span className="shrink-0 text-meta font-normal text-muted-foreground">({text.users.you})</span>}
              {isDisabled && <span className="shrink-0 border border-border px-1.5 text-meta font-normal text-muted-foreground">{people.disabled}</span>}
            </p>
            <p className="truncate text-meta text-muted-foreground" title={person.email}>{person.email}</p>
          </div>
        </div>
      </TableCell>
      <TableCell>
        {canSetRole ? (
          <Select value={String(person.roleId)} disabled={isBusy} onValueChange={(value) => onUpdate(person, { roleId: Number(value) })}>
            <SelectTrigger aria-label={`${text.users.role}: ${displayName}`} className="h-9 w-40 md:h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {/* Vai trò hiện tại có thể chứa quyền mình không có: vẫn hiện để ô chọn không trống, nhưng không chọn lại được. */}
              {!roleOptions.some((item) => item.id === person.roleId) && (
                <SelectItem value={String(person.roleId)} disabled>
                  {currentLabel}
                </SelectItem>
              )}
              {roleOptions.map((item) => (
                <SelectItem key={item.id} value={String(item.id)}>
                  {roleLabel(text, item.key, item.name)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="text-ui text-foreground">{currentLabel}</span>
        )}
      </TableCell>
      <TableCell>
        {person.pro ? (
          <>
            <span className="text-ui font-semibold text-primary">{people.pro}</span>
            <span className="block text-meta text-muted-foreground">
              {person.pro.expiresAt ? people.proUntil(formatDay(locale, person.pro.expiresAt)!) : people.proForever} · {people.proSource[person.pro.source]}
            </span>
          </>
        ) : (
          <span className="text-ui text-muted-foreground">{people.free}</span>
        )}
      </TableCell>
      <TableCell>
        <ConsentCell locale={locale} person={person} />
      </TableCell>
      <TableCell className="text-ui">{person.signupSource ? <span className="font-mono text-meta text-foreground">{person.signupSource}</span> : <span className="text-muted-foreground">—</span>}</TableCell>
      <TableCell className="text-meta text-muted-foreground tabular-nums">{formatDay(locale, person.createdAt)}</TableCell>
      <TableCell className="text-meta text-muted-foreground tabular-nums">{active ? formatDay(locale, active) : people.never}</TableCell>
      <TableCell className="pr-5 text-right">
        {(canSetStatus || canManage || onOpen) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" disabled={isBusy} aria-label={people.actions(displayName)} title={people.actions(displayName)}>
                <MoreHorizontal aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              {onOpen && (
                <DropdownMenuItem onSelect={() => onOpen(person.id)}>
                  <PanelRight aria-hidden />
                  {people.detail}
                </DropdownMenuItem>
              )}
              {onOpen && canImpersonate(actor.id, person) && (
                <DropdownMenuItem onSelect={() => onDialog({ kind: "impersonate", person })}>
                  <LogIn aria-hidden />
                  {impersonateLabel(locale)}
                </DropdownMenuItem>
              )}
              {canManage && !person.pro && (
                <DropdownMenuItem onSelect={() => onDialog({ kind: "grant", email: person.email })}>
                  <UserPlus aria-hidden />
                  {people.grant}
                </DropdownMenuItem>
              )}
              {canManage && person.pro && (
                <>
                  <DropdownMenuItem onSelect={() => onDialog({ kind: "views", user: proUser })}>
                    <History aria-hidden />
                    {people.views}
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => onDialog({ kind: "revoke", user: proUser })}>
                    <UserMinus aria-hidden />
                    {people.revoke}
                  </DropdownMenuItem>
                </>
              )}
              {canSetStatus && (
                <DropdownMenuItem variant={person.status === "ACTIVE" ? "destructive" : "default"} onSelect={() => onUpdate(person, { status: person.status === "ACTIVE" ? "DISABLED" : "ACTIVE" })}>
                  {person.status === "ACTIVE" ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
                  {person.status === "ACTIVE" ? text.users.disable : text.users.enable}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </TableCell>
    </TableRow>
  );
});

// Cột "Email ưu đãi": Đồng ý (ngày + nguồn), Đã huỷ (ngày), Chưa hỏi. API cũ: dựa vào ô bản tin.
function ConsentCell({ locale, person }: { locale: Locale; person: Person }) {
  const people = peopleStrings(locale);
  const status = consentStatus(person);
  if (status === "consented")
    return (
      <>
        <span className="inline-flex items-center gap-1.5 text-ui text-foreground">
          <Check className="size-4 text-success" aria-hidden />
          {people.consent.consented}
        </span>
        {person.marketingConsentAt && (
          <span className="block text-meta text-muted-foreground tabular-nums">
            {formatDay(locale, person.marketingConsentAt)}
            {person.marketingConsentSource && ` · ${people.consentSource[person.marketingConsentSource]}`}
          </span>
        )}
      </>
    );
  if (status === "optedOut")
    return (
      <>
        <span className="text-ui text-foreground">{people.consent.optedOut}</span>
        {person.marketingOptOutAt && <span className="block text-meta text-muted-foreground tabular-nums">{formatDay(locale, person.marketingOptOutAt)}</span>}
      </>
    );
  return <span className="text-ui text-muted-foreground">{people.consent.unasked}</span>;
}
