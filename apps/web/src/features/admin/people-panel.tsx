"use client";

import { isMailOn } from "@/features/account/marketing";
import { History, Lock, LockOpen, MailCheck, UserMinus, UserPlus } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminRole, type PeoplePage, type Person, type ProUser, type UserStatus } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { useUrlParams } from "@/lib/url-state";
import { AvatarWithPresence } from "@/features/presence/presence-dot";
import { presenceLabel, presenceStrings } from "@/features/presence/presence-format";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { ACTIVITY_FILTERS, CONSENT_FILTERS, PEOPLE_DEFAULTS, PLAN_FILTERS, SOURCE_FILTERS, STAFF_ROLE, currentPeopleSort, nextPeopleSort, peopleRequest, readPeopleView, type ActivityFilter, type ConsentFilter, type PeopleSortColumn, type PlanFilter, type SourceFilter } from "./admin-filters";
import { EmptyRow, FilterSelect, SkeletonRows, SortableHead, TablePagination, ToolbarSearch } from "./data-table";
import { ImpersonateDialog } from "./impersonate-dialog";
import { LoadError } from "./list-states";
import { formatDay, lastActiveDay, proKind } from "./people-format";
import { peopleStrings, type PeopleStrings } from "./people-strings";
import { isRowOpenClick, readUserParam } from "./person-detail-format";
import { PersonDetailSheet } from "./person-detail-sheet";
import { RevokeDialog, ViewHistoryDialog } from "./pro-dialogs";
import { GrantDialog } from "./pro-panel";
import { assignableRoles, byRankDesc, canChangeUserRole, canChangeUserStatus, canManagePro, canViewPersonDetail, has, type Actor } from "./rbac";
import { adminStrings, roleLabel, type AdminStrings } from "./strings";
import { pageCount } from "./table-state";
import { errorMessage } from "./use-resource";

const COLUMNS = 6;

type Dialog = { kind: "grant"; email: string } | { kind: "views" | "revoke"; user: ProUser } | { kind: "impersonate"; person: { id: number; name?: string | null; email: string } };

// Bảng Người dùng (06/12/2026, phương án A): một bảng, mặc định Tất cả, mới nhất trước (bấm đầu cột để sắp xếp), phân trang ‹ 1 2 3 ›. Lọc bằng ô tìm
// (tên, email) và ba ô chọn Gói / Nhận email / Vai trò; tab Pro, Nhận email, Quản trị viên cũ thành giá trị của các ô này.
// Bấm một dòng mở ngăn chi tiết bên phải (?user=<id>). Bộ lọc, trang và người đang mở nằm trong URL để gửi link được.
// Thao tác (vai trò cần roles.assign, khoá tài khoản users.manage, Pro members.approve; chỉ với người xếp dưới mình) nằm
// trong ngăn; chi tiết hoạt động và đăng nhập hộ chỉ OWNER.
export function PeoplePanel({ locale, actor, roles }: { locale: Locale; actor: Actor; roles: AdminRole[] }) {
  const text = adminStrings(locale);
  const people = peopleStrings(locale);
  const [params, setParams] = useUrlParams();
  const view = readPeopleView(params);
  const { query, plan, source, consent, role, size, page: pageParam } = view;
  const activity = view.activity ?? "all";
  const sort = currentPeopleSort(view);
  const presence = presenceStrings(locale);
  const search = useSearchField(query, (q, mode) => setParams({ q, page: null }, mode));
  const [page, setPage] = useState<{ items: Person[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const request = peopleRequest(view).toString();
  const requestKey = `${request}#${version}`;
  const isLoading = loadedKey !== requestKey;
  // Mỗi lần tải có số thứ tự: câu trả lời về trễ của bộ lọc cũ không đè kết quả của bộ lọc mới.
  const latest = useRef(0);

  useEffect(() => {
    const id = ++latest.current;
    const key = `${request}#${version}`;
    api<PeoplePage>(`/admin/people?${request}`).then(
      (result) => {
        if (id !== latest.current) return;
        setPage(result);
        setError(null);
        setLoadedKey(key);
        if (size !== "all" && result.total > 0 && pageParam > pageCount(result.total, size)) setParams({ page: pageCount(result.total, size) }, "replace", PEOPLE_DEFAULTS);
      },
      (cause: unknown) => {
        if (id !== latest.current) return;
        setError(errorMessage(cause));
        setLoadedKey(key);
      },
    );
  }, [request, version, size, pageParam, setParams]);
  const reload = () => setVersion((value) => value + 1);

  async function update(user: Person, change: { roleId?: number; status?: UserStatus }) {
    setBusy(true);
    try {
      await api(`/admin/users/${user.id}`, { method: "PATCH", body: change });
      toast.success(text.saved);
      reload();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const setFilter = (change: Record<string, string>) => setParams({ ...change, page: null }, "push", PEOPLE_DEFAULTS);
  const sortHead = (column: PeopleSortColumn) => ({
    direction: sort === `${column}_desc` ? ("desc" as const) : sort === `${column}_asc` ? ("asc" as const) : null,
    onSort: () => setFilter({ sort: nextPeopleSort(sort, column) }),
  });
  const roleOptions = [{ value: "all", label: people.allRoles }, { value: STAFF_ROLE, label: people.staff }, ...byRankDesc(roles).map((item) => ({ value: item.key, label: roleLabel(text, item.key, item.name) }))];
  const hasFilters = Boolean(query.trim()) || plan !== "all" || source !== "all" || consent !== "all" || role !== "all" || activity !== "all";
  function clearFilters() {
    search.inputProps.onClear();
    setParams({ q: null, plan: null, source: null, consent: null, role: null, activity: null, page: null }, "push", PEOPLE_DEFAULTS);
  }

  const canDetail = canViewPersonDetail(actor);
  const selectedId = readUserParam(params);
  const selected = page?.items.find((person) => person.id === selectedId);
  const open = (id: number) => setParams({ user: id }, "push");
  const number = new Intl.NumberFormat(intlLocale(locale));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id="admin-people-search" className="sm:max-w-72" {...search.inputProps} placeholder={people.search} aria-label={people.search} clearLabel={text.clearSearch} />
        <FilterSelect label={people.filters.plan} value={plan} onChange={(value) => setFilter({ plan: value })} options={PLAN_FILTERS.map((value) => ({ value, label: people.planOptions[value as PlanFilter] }))} />
        <FilterSelect label={people.filters.source} value={source} onChange={(value) => setFilter({ source: value })} options={SOURCE_FILTERS.map((value) => ({ value, label: people.sourceOptions[value as SourceFilter] }))} />
        <FilterSelect label={people.filters.consent} value={consent} onChange={(value) => setFilter({ consent: value })} options={CONSENT_FILTERS.map((value) => ({ value, label: people.consentOptions[value as ConsentFilter] }))} />
        <FilterSelect label={people.filters.role} value={role} onChange={(value) => setFilter({ role: value })} options={roleOptions} />
        <FilterSelect label={presence.filter} value={activity} onChange={(value) => setFilter({ activity: value })} options={ACTIVITY_FILTERS.map((value) => ({ value, label: presence.filterOptions[value as ActivityFilter] }))} />
        {page && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{activity === "online" ? presence.summaryOnline(number.format(page.total)) : people.summary(number.format(page.total))}</span>}
      </div>

      {error && <LoadError locale={locale} message={error} onRetry={reload} />}

      <div className="border border-border bg-card">
        <Table className="min-w-[52rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{people.columns.user}</TableHead>
              <TableHead>{people.columns.plan}</TableHead>
              <SortableHead label={people.columns2.learned} align="right" {...sortHead("learned")} />
              <TableHead>{people.columns.newsletter}</TableHead>
              <SortableHead label={people.columns.joined} {...sortHead("joined")} />
              <SortableHead label={people.columns.active} className="pr-4" {...sortHead("active")} />
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={isLoading} className={cn("transition-opacity", isLoading && page && "opacity-60")}>
            {!page && !error && <SkeletonRows columns={COLUMNS} />}
            {page?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={people.empty} onClear={hasFilters ? clearFilters : undefined} />}
            {page?.items.map((person) => (
              <PersonRow key={person.id} person={person} locale={locale} actor={actor} people={people} isSelected={person.id === selectedId} onOpen={open} />
            ))}
          </TableBody>
        </Table>
      </div>

      {page && page.total > 0 && <TablePagination locale={locale} page={pageParam} size={size} shown={page.items.length} total={page.total} onPage={(next) => setParams({ page: next }, "push", PEOPLE_DEFAULTS)} onSize={(next) => setParams({ size: next, page: null }, "push", PEOPLE_DEFAULTS)} />}

      <PersonDetailSheet
        locale={locale}
        userId={selectedId}
        person={selected}
        canDetail={canDetail}
        actorId={actor.id}
        actions={selected && <PersonActions actor={actor} person={selected} roles={roles} text={text} people={people} isBusy={isBusy} onUpdate={update} onDialog={setDialog} />}
        onClose={() => setParams({ user: null }, "replace")}
        onImpersonate={(person) => setDialog({ kind: "impersonate", person })}
      />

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
      {dialog?.kind === "impersonate" && <ImpersonateDialog locale={locale} person={dialog.person} onClose={() => setDialog(null)} />}
      {dialog?.kind === "revoke" && <RevokeDialog locale={locale} user={dialog.user} onClose={() => setDialog(null)} onDone={reload} />}
    </div>
  );
}

// Một dòng; memo để gõ tìm không vẽ lại cả trang dòng. Bấm dòng (hay Enter khi dòng có focus) mở ngăn chi tiết.
const PersonRow = memo(function PersonRow({ person, locale, actor, people, isSelected, onOpen }: { person: Person; locale: Locale; actor: Actor; people: PeopleStrings; isSelected: boolean; onOpen: (id: number) => void }) {
  const displayName = person.name || person.email;
  const isSelf = person.id === actor.id;
  const active = lastActiveDay(person);
  const isDisabled = person.status === "DISABLED";
  const learned = person.learned ?? 0;
  const presence = presenceStrings(locale);
  const seen = presenceLabel(locale, person);
  const isOnline = Boolean(person.online);

  return (
    <TableRow
      data-person-row
      tabIndex={0}
      aria-label={people.rowLabel(displayName)}
      aria-selected={isSelected}
      className={cn("cursor-pointer outline-none focus-visible:bg-item-hover", isSelected && "bg-primary-light hover:bg-primary-light", isDisabled && "text-muted-foreground")}
      onClick={(event) => isRowOpenClick(event.currentTarget, event.target as Element) && onOpen(person.id)}
      onKeyDown={(event) => event.key === "Enter" && onOpen(person.id)}
    >
      <TableCell className="max-w-72 py-3 pl-4">
        <div className="flex items-center gap-3">
          {/* Chấm xanh khi đang online; viền theo nền dòng (thẻ, hay nền xanh nhạt khi dòng đang mở). */}
          <AvatarWithPresence id={person.id} name={person.name || ""} email={person.email} src={person.avatarUrl} online={isOnline} onlineLabel={presence.online} className={cn("size-8", isDisabled && "opacity-60")} ringClassName={isSelected ? "ring-primary-light" : "ring-card"} />
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-ui font-medium text-foreground">
              <span className="truncate" title={displayName}>{displayName}</span>
              {isSelf && <span className="shrink-0 text-meta font-normal text-muted-foreground">({adminStrings(locale).users.you})</span>}
              {isDisabled && <span className="shrink-0 border border-border px-1.5 text-meta font-normal text-muted-foreground">{people.disabled}</span>}
            </p>
            <p className="truncate text-meta text-muted-foreground" title={person.email}>{person.email}</p>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <PlanBadge locale={locale} person={person} people={people} />
      </TableCell>
      <TableCell className={cn("text-right text-ui tabular-nums", learned > 0 ? "text-foreground" : "text-muted-foreground")}>{learned}</TableCell>
      <TableCell>{isMailOn(person) ? <MailCheck className="size-4 text-success" aria-label={people.consentYes} /> : <span className="text-muted-foreground" aria-label={people.consentNo}>—</span>}</TableCell>
      <TableCell className="text-ui text-muted-foreground tabular-nums whitespace-nowrap">{formatDay(locale, person.createdAt)}</TableCell>
      {/* Đang online (chữ xanh), hoặc "5 phút trước" từ nhịp cuối; chưa có nhịp hay quá 7 ngày thì ngày hoạt động như cũ. */}
      <TableCell className={cn("pr-4 text-ui tabular-nums whitespace-nowrap", isOnline ? "text-success" : "text-muted-foreground")} title={person.presenceAt ?? undefined}>
        {seen ?? (active ? formatDay(locale, active) : people.never)}
      </TableCell>
    </TableRow>
  );
});

// Ô Gói: nhãn không xuống dòng (Max · tới 14-01 · Trả phí, Pro · tới 14-03 · Tặng, Pro · trọn đời, Miễn phí) và chip Sổ tay N
// khi có sổ tay (bán riêng, người miễn phí cũng có). Ngày là ngày cuối của gói đang chạy (tierExpiresAt - 1s, giờ VN): Max hết
// thì Pro chờ phía sau chạy tiếp, xem trong ngăn chi tiết. Max nền navy đặc, Pro nền nhạt; token nguồn: trả phí màu success.
function PlanBadge({ locale, person, people }: { locale: Locale; person: Person; people: PeopleStrings }) {
  const notebooks = person.notebooks ?? 0;
  const notebookChip = notebooks > 0 && (
    <span title={people.notebooksTitle(notebooks)} className="inline-flex h-6 items-center border border-border px-1.5 text-meta font-medium text-muted-foreground tabular-nums">
      {people.notebooks(notebooks)}
    </span>
  );
  if (!person.pro)
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="inline-flex h-6 items-center rounded-sm bg-muted px-2 text-meta font-medium text-muted-foreground">{people.planOptions.free}</span>
        {notebookChip}
      </span>
    );
  const isMax = person.pro.tier === "MAX";
  const end = person.pro.tier ? person.pro.tierExpiresAt : person.pro.expiresAt;
  const day = end ? formatProLastDay(locale, end, { day: "2-digit", month: "2-digit" }) : null;
  const label = day ? (isMax ? people.maxShort(day) : people.proShort(day)) : `${isMax ? people.planOptions.max : people.pro} · ${people.lifetime.toLowerCase()}`;
  const kind = proKind(person.pro);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title={`${people.proKindTitle[kind]} · ${people.proSource[person.pro.source]}`}>
      <span data-tier={isMax ? "max" : "pro"} className={cn("inline-flex h-6 items-center px-2 text-meta font-medium", isMax ? "bg-primary text-primary-foreground" : "bg-primary-light text-primary")}>{label}</span>
      <span data-pro-kind={kind} className={cn("inline-flex h-6 items-center px-1.5 text-meta font-medium", kind === "paid" ? "bg-success-bg text-success" : "border border-border text-muted-foreground")}>
        {people.proKind[kind]}
      </span>
      {notebookChip}
    </span>
  );
}

// Thao tác trong ngăn chi tiết: đổi vai trò, cấp / thu hồi Pro, lịch sử xem, khoá / mở khoá. Chỉ hiện nút người xem có quyền.
function PersonActions({ actor, person, roles, text, people, isBusy, onUpdate, onDialog }: { actor: Actor; person: Person; roles: AdminRole[]; text: AdminStrings; people: PeopleStrings; isBusy: boolean; onUpdate: (person: Person, change: { roleId?: number; status?: UserStatus }) => void; onDialog: (dialog: Dialog) => void }) {
  const options = assignableRoles(actor, roles);
  const canSetRole = canChangeUserRole(actor, person) && options.length > 0;
  const canSetStatus = canChangeUserStatus(actor, person);
  const proUser: ProUser = { id: person.id, email: person.email, name: person.name ?? undefined, avatarUrl: person.avatarUrl ?? undefined, rank: person.roleRank };
  const canPro = has(actor, "members.approve") && canManagePro(actor, proUser);
  const displayName = person.name || person.email;
  const currentLabel = roleLabel(text, person.role, person.roleName);
  if (!canSetRole && !canSetStatus && !canPro) return null;
  return (
    <>
      {canPro && !person.pro && (
        <Button size="sm" onClick={() => onDialog({ kind: "grant", email: person.email })}>
          <UserPlus aria-hidden />
          {people.grant}
        </Button>
      )}
      {canPro && person.pro && (
        <>
          <Button size="sm" variant="outline" onClick={() => onDialog({ kind: "views", user: proUser })}>
            <History aria-hidden />
            {people.views}
          </Button>
          <Button size="sm" variant="outline" className="text-destructive" onClick={() => onDialog({ kind: "revoke", user: proUser })}>
            <UserMinus aria-hidden />
            {people.revoke}
          </Button>
        </>
      )}
      {canSetStatus && (
        <Button size="sm" variant="outline" disabled={isBusy} className={cn(person.status === "ACTIVE" && "text-destructive")} onClick={() => onUpdate(person, { status: person.status === "ACTIVE" ? "DISABLED" : "ACTIVE" })}>
          {person.status === "ACTIVE" ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
          {person.status === "ACTIVE" ? text.users.disable : text.users.enable}
        </Button>
      )}
      {canSetRole && (
        <Select value={String(person.roleId)} disabled={isBusy} onValueChange={(value) => onUpdate(person, { roleId: Number(value) })}>
          <SelectTrigger aria-label={`${text.users.role}: ${displayName}`} className="h-9 w-full bg-card md:h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {/* Vai trò hiện tại có thể chứa quyền mình không có: vẫn hiện để ô chọn không trống, nhưng không chọn lại được. */}
            {!options.some((item) => item.id === person.roleId) && (
              <SelectItem value={String(person.roleId)} disabled>
                {currentLabel}
              </SelectItem>
            )}
            {options.map((item) => (
              <SelectItem key={item.id} value={String(item.id)}>
                {roleLabel(text, item.key, item.name)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </>
  );
}
