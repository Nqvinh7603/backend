"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminBanner } from "@/features/api/client";
import { revalidateSiteBanner } from "@/features/banner/actions";
import { BANNER_AUDIENCES, findAudienceConflict, isSafeLink, type BannerAudience, type SiteBanner } from "@/features/banner/banner";
import { BannerStrip } from "@/features/banner/site-banner";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DateField, Field, FormDialog, TextField } from "./pro-dialogs";
import { formatDate } from "./pro-format";
import { ListState } from "./pro-panel";
import { errorMessage, useResource } from "./use-resource";
import { dayEnd, dayStart } from "./voucher-form";

const strings = {
  vi: {
    create: "Tạo banner",
    empty: "Chưa có banner nào.",
    loading: "Đang tải banner…",
    columns: { text: "Nội dung", audiences: "Đối tượng", link: "Link", window: "Thời gian", status: "Trạng thái" },
    audiences: { GUEST: "Khách", FREE: "Thành viên", PRO: "Pro", MAX: "Max" } as Record<BannerAudience, string>,
    audienceHints: { GUEST: "chưa đăng nhập", FREE: "chưa có Pro, hoặc Pro đã hết hạn", PRO: "Pro còn hạn, chưa có Max", MAX: "Pro Max" } as Record<BannerAudience, string>,
    audienceLegend: "Đối tượng",
    allAudiences: "Tất cả",
    filterLabel: "Lọc theo đối tượng",
    filteredEmpty: "Không có banner nào cho đối tượng này.",
    noAudience: "Chọn ít nhất một đối tượng.",
    conflict: (id: number, text: string, audience: string) => `Banner #${id} «${text}» đang bật cho ${audience} trong khoảng thời gian trùng. Tắt banner đó, bỏ đối tượng này, hoặc đổi ngày.`,
    on: "Đang bật",
    off: "Tắt",
    always: "Luôn hiện khi bật",
    from: (date: string) => `từ ${date}`,
    until: (date: string) => `đến ${date}`,
    edit: "Sửa",
    remove: "Xoá",
    confirmRemove: "Xoá banner này?",
    createTitle: "Tạo banner",
    editTitle: "Sửa banner",
    dialogBody: "Hiện trên đầu mọi trang cho các đối tượng đã chọn; người xem đóng thì không thấy lại banner này. Mỗi đối tượng chỉ một banner đang bật trong cùng khoảng thời gian. Thay đổi lên site trong vài giây.",
    textVi: "Nội dung tiếng Việt",
    textEn: "Nội dung tiếng Anh",
    link: "Link (tuỳ chọn, đường dẫn trong site, vd. /me/pro/?voucher=TET20)",
    startsAt: "Bắt đầu (tuỳ chọn)",
    endsAt: "Kết thúc (tuỳ chọn, hết ngày)",
    active: "Bật banner",
    save: "Lưu",
    badLink: "Link phải là đường dẫn trong site, bắt đầu bằng /.",
    badWindow: "Ngày kết thúc phải sau ngày bắt đầu.",
    preview: "Xem trước",
    previewHint: "Khổ hẹp như trên điện thoại. Mã lấy từ ?voucher= trong link; đếm ngược hiện khi còn ≤ 7 ngày.",
    previewEmpty: "Nội dung banner hiện ở đây.",
  },
  en: {
    create: "New banner",
    empty: "No banners yet.",
    loading: "Loading banners…",
    columns: { text: "Text", audiences: "Audience", link: "Link", window: "When", status: "Status" },
    audiences: { GUEST: "Guests", FREE: "Members", PRO: "Pro", MAX: "Max" } as Record<BannerAudience, string>,
    audienceHints: { GUEST: "not signed in", FREE: "no Pro, or Pro expired", PRO: "active Pro, no Max", MAX: "Pro Max" } as Record<BannerAudience, string>,
    audienceLegend: "Audience",
    allAudiences: "All",
    filterLabel: "Filter by audience",
    filteredEmpty: "No banners for this audience.",
    noAudience: "Pick at least one audience.",
    conflict: (id: number, text: string, audience: string) => `Banner #${id} "${text}" is already on for ${audience} in an overlapping period. Turn it off, drop this audience, or change the dates.`,
    on: "On",
    off: "Off",
    always: "Always while on",
    from: (date: string) => `from ${date}`,
    until: (date: string) => `until ${date}`,
    edit: "Edit",
    remove: "Delete",
    confirmRemove: "Delete this banner?",
    createTitle: "New banner",
    editTitle: "Edit banner",
    dialogBody: "Shown at the top of every page to the chosen audiences; once a viewer closes it, they do not see this banner again. Each audience has at most one banner on in any period. Changes reach the site within seconds.",
    textVi: "Vietnamese text",
    textEn: "English text",
    link: "Link (optional, a path on this site, e.g. /me/pro/?voucher=TET20)",
    startsAt: "Starts (optional)",
    endsAt: "Ends (optional, end of day)",
    active: "Banner on",
    save: "Save",
    badLink: "The link must be a path on this site, starting with /.",
    badWindow: "The end date must be after the start date.",
    preview: "Preview",
    previewHint: "Narrow, as on a phone. The code comes from ?voucher= in the link; the countdown shows within 7 days of the end.",
    previewEmpty: "The banner text shows here.",
  },
};

// Tab Hệ thống › Banner: danh sách banner (mỗi đối tượng một cái bật), lọc theo đối tượng, tạo / sửa trong hộp thoại, xoá.
// Lưu xong thì làm mới bản cache.
export function BannerSection({ locale }: { locale: Locale }) {
  const text = strings[locale];
  const list = useResource<AdminBanner[]>("/admin/banners");
  const [editing, setEditing] = useState<AdminBanner | "new" | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [audience, setAudience] = useState<BannerAudience | null>(null);
  const rows = list.data?.filter((banner) => !audience || audienceList(banner).includes(audience));
  const changed = () => {
    list.reload();
    void revalidateSiteBanner().catch(() => false);
  };

  async function remove(banner: AdminBanner) {
    if (!window.confirm(text.confirmRemove)) return;
    try {
      await api(`/admin/banners/${banner.id}`, { method: "DELETE" });
      setRowError(null);
      changed();
    } catch (cause) {
      setRowError(errorMessage(cause));
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={text.filterLabel} className="flex flex-wrap gap-1">
          {[null, ...BANNER_AUDIENCES].map((option) => (
            <Button key={option ?? "all"} type="button" size="sm" variant={option === audience ? "default" : "outline"} aria-pressed={option === audience} onClick={() => setAudience(option)}>
              {option ? text.audiences[option] : text.allAudiences}
            </Button>
          ))}
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus />
          {text.create}
        </Button>
      </div>
      {rowError && (
        <p role="alert" className="text-ui text-destructive">
          {rowError}
        </p>
      )}
      <ListState locale={locale} onRetry={list.reload} error={list.error ?? null} isLoading={!list.data} isEmpty={list.data?.length === 0} empty={text.empty} loading={text.loading} />
      {list.data && list.data.length > 0 && rows?.length === 0 && <p className="text-ui text-muted-foreground">{text.filteredEmpty}</p>}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{text.columns.text}</TableHead>
                <TableHead>{text.columns.audiences}</TableHead>
                <TableHead>{text.columns.link}</TableHead>
                <TableHead>{text.columns.window}</TableHead>
                <TableHead>{text.columns.status}</TableHead>
                <TableHead className="pr-5" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((banner) => (
                <TableRow key={banner.id}>
                  <TableCell className="max-w-96 pl-5 whitespace-normal">
                    <span className="block text-ui text-foreground">{banner.textVi}</span>
                    <span className="block text-meta text-muted-foreground">{banner.textEn}</span>
                  </TableCell>
                  <TableCell>
                    <AudienceChips locale={locale} audiences={audienceList(banner)} />
                  </TableCell>
                  <TableCell className="max-w-56 truncate font-mono text-meta">{banner.link ?? <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell className="text-meta whitespace-normal tabular-nums">
                    {!banner.startsAt && !banner.endsAt && <span className="text-muted-foreground">{text.always}</span>}
                    {banner.startsAt && <span className="block">{text.from(formatDate(locale, banner.startsAt))}</span>}
                    {banner.endsAt && <span className="block">{text.until(formatDate(locale, banner.endsAt))}</span>}
                  </TableCell>
                  <TableCell className={cn("text-meta font-medium", banner.active ? "text-success" : "text-muted-foreground")}>{banner.active ? text.on : text.off}</TableCell>
                  <TableCell className="pr-5 text-right whitespace-nowrap">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(banner)}>
                      {text.edit}
                    </Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => remove(banner)}>
                      {text.remove}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {editing && <BannerDialog locale={locale} banner={editing === "new" ? null : editing} others={list.data ?? []} onClose={() => setEditing(null)} onSaved={changed} />}
    </>
  );
}

// Banner lưu trước khi có đối tượng (API cũ) là cho mọi người.
function audienceList(banner: AdminBanner): BannerAudience[] {
  return banner.audiences && banner.audiences.length > 0 ? banner.audiences : [...BANNER_AUDIENCES];
}

function AudienceChips({ locale, audiences }: { locale: Locale; audiences: readonly BannerAudience[] }) {
  const text = strings[locale];
  return (
    <span className="flex flex-wrap gap-1">
      {audiences.map((audience) => (
        <span key={audience} title={text.audienceHints[audience]} className="inline-flex h-6 items-center border border-border bg-muted px-1.5 text-meta font-medium whitespace-nowrap text-foreground">
          {text.audiences[audience]}
        </span>
      ))}
    </span>
  );
}

function BannerDialog({ locale, banner, others, onClose, onSaved }: { locale: Locale; banner: AdminBanner | null; others: AdminBanner[]; onClose: () => void; onSaved: () => void }) {
  const text = strings[locale];
  const [textVi, setTextVi] = useState(banner?.textVi ?? "");
  const [textEn, setTextEn] = useState(banner?.textEn ?? "");
  const [link, setLink] = useState(banner?.link ?? "");
  const [startsAt, setStartsAt] = useState(banner?.startsAt?.slice(0, 10) ?? "");
  const [endsAt, setEndsAt] = useState(banner?.endsAt?.slice(0, 10) ?? "");
  const [active, setActive] = useState(banner?.active ?? true);
  const [audiences, setAudiences] = useState<BannerAudience[]>(banner ? audienceList(banner) : [...BANNER_AUDIENCES]);
  const toggleAudience = (audience: BannerAudience, isOn: boolean) => setAudiences((current) => BANNER_AUDIENCES.filter((a) => (a === audience ? isOn : current.includes(a))));

  return (
    <FormDialog
      locale={locale}
      title={banner ? text.editTitle : text.createTitle}
      description={text.dialogBody}
      submitLabel={text.save}
      onClose={onClose}
      onSubmit={async () => {
        const trimmedLink = link.trim();
        if (trimmedLink && !isSafeLink(trimmedLink)) throw new Error(text.badLink);
        if (startsAt && endsAt && endsAt < startsAt) throw new Error(text.badWindow);
        if (audiences.length === 0) throw new Error(text.noAudience);
        const body = { textVi: textVi.trim(), textEn: textEn.trim(), link: trimmedLink || null, startsAt: startsAt ? dayStart(startsAt) : null, endsAt: endsAt ? dayEnd(endsAt) : null, active, audiences };
        const conflict = active ? findAudienceConflict(others.map((other) => ({ ...other, audiences: audienceList(other) })), { ...body, id: banner?.id }) : null;
        if (conflict) throw new Error(text.conflict(conflict.banner.id, locale === "en" ? conflict.banner.textEn : conflict.banner.textVi, text.audiences[conflict.audience]));
        await api(banner ? `/admin/banners/${banner.id}` : "/admin/banners", { method: banner ? "PUT" : "POST", body });
        onSaved();
      }}
    >
      <TextField id="banner-vi" label={text.textVi} value={textVi} onChange={setTextVi} isRequired isMultiline maxLength={200} />
      <TextField id="banner-en" label={text.textEn} value={textEn} onChange={setTextEn} isRequired isMultiline maxLength={200} />
      <Field id="banner-link" label={text.link}>
        <Input id="banner-link" value={link} maxLength={300} spellCheck={false} onChange={(event) => setLink(event.target.value)} className="h-11 font-mono md:h-10" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        {/* Không chặn ngày đã qua: sửa một banner đang chạy giữ nguyên ngày bắt đầu cũ. */}
        <Field id="banner-start" label={text.startsAt}>
          <DatePicker id="banner-start" locale={locale} value={startsAt} max={endsAt || undefined} onChange={setStartsAt} />
        </Field>
        <DateField id="banner-end" locale={locale} label={text.endsAt} value={endsAt} onChange={setEndsAt} />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-ui font-medium text-foreground">{text.audienceLegend}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {BANNER_AUDIENCES.map((audience) => (
            <label key={audience} className="flex items-start gap-2 text-ui text-foreground">
              <Checkbox className="mt-0.5" checked={audiences.includes(audience)} onCheckedChange={(value) => toggleAudience(audience, value === true)} />
              <span>
                {text.audiences[audience]}
                <span className="block text-meta text-muted-foreground">{text.audienceHints[audience]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-ui text-foreground">
        <Checkbox checked={active} onCheckedChange={(value) => setActive(value === true)} />
        {text.active}
      </label>
      <BannerPreview
        label={text.preview}
        hint={text.previewHint}
        banner={{ id: banner?.id ?? 0, textVi: textVi.trim() || strings.vi.previewEmpty, textEn: textEn.trim() || strings.en.previewEmpty, link: link.trim() || null, endsAt: endsAt ? dayEnd(endsAt) : null }}
      />
    </FormDialog>
  );
}

// Dải banner như sẽ hiện, cả hai ngôn ngữ, cập nhật theo từng phím gõ. Nút đóng ở đây không làm gì.
function BannerPreview({ label, hint, banner }: { label: string; hint: string; banner: SiteBanner }) {
  return (
    <section aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-label text-muted-foreground">{label}</span>
      <div className="border border-border">
        <BannerStrip banner={banner} locale="vi" onDismiss={() => undefined} />
        <BannerStrip banner={banner} locale="en" onDismiss={() => undefined} />
      </div>
      <p className="text-meta text-muted-foreground">{hint}</p>
    </section>
  );
}
