"use client";

import { Ban, Check, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { MemberFallback } from "@/features/avatar/member-fallback";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Row, Section } from "./person-detail-sheet";
import { FormDialog } from "./pro-dialogs";
import { formatDate } from "./pro-format";
import { type Actor } from "./rbac";
import { actDenial, canApprove, canBlock, evidenceMet, nameOf, reasonKey, referralTimeline, type AdminReferral, type ReferralParty, type ReferralPreview } from "./referrals-format";
import { referralStrings, type ReferralStrings } from "./referrals-strings";
import { pageHref } from "./sections";
import { useResource } from "./use-resource";

type Dialog = "approve" | "block" | null;

// Ngăn chi tiết một lời mời (cùng khuôn ngăn Đơn hàng): hai người (mở được ngăn người dùng), lý do giải thích bằng lời,
// bằng chứng học, mốc thời gian, nút Duyệt thưởng / Chặn (luật quyền chép từ API; bị từ chối thì ghi vì sao). Dòng có trong
// bảng thì dùng luôn; mở bằng link ?row= mà dòng không có trong bảng (khác bộ lọc, vừa duyệt) thì đọc GET /api/admin/referrals/{id}.
export function ReferralDetailSheet({ locale, actor, id, listed, onChanged, onClose }: { locale: Locale; actor: Actor; id: number | null; listed?: AdminReferral; onChanged: () => void; onClose: () => void }) {
  const t = referralStrings(locale);
  const fetched = useResource<AdminReferral>(id && !listed ? `/admin/referrals/${id}` : null);
  const referral = listed ?? (fetched.data?.id === id ? fetched.data : undefined);
  const [dialog, setDialog] = useState<Dialog>(null);
  const changed = () => {
    onChanged();
    fetched.reload();
  };

  return (
    <>
      <Sheet open={id !== null} modal={false} onOpenChange={(open) => !open && onClose()}>
        <SheetContent
          className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[25rem]"
          onInteractOutside={(event) => {
            if ((event.target as Element | null)?.closest?.("[data-referral-row], [role=dialog], [role=alertdialog]")) event.preventDefault();
          }}
        >
          <div className="flex flex-col gap-1.5 border-b border-border px-5 pt-5 pb-4 pr-14">
            <SheetTitle className="text-item">{id ? t.sheet.title(id) : ""}</SheetTitle>
            <SheetDescription className="text-meta">{referral ? `${t.status[referral.status]} · ${formatDate(locale, referral.createdAt, true)}` : fetched.error ?? "…"}</SheetDescription>
          </div>
          {referral && <Body locale={locale} t={t} actor={actor} referral={referral} onDialog={setDialog} />}
        </SheetContent>
      </Sheet>
      {referral && dialog === "approve" && <ApproveDialog locale={locale} t={t} referral={referral} onClose={() => setDialog(null)} onDone={changed} />}
      {referral && dialog === "block" && (
        <FormDialog
          locale={locale}
          title={t.blockDialog.title}
          description={t.blockDialog.body}
          submitLabel={t.block}
          isDestructive
          onClose={() => setDialog(null)}
          onSubmit={async () => {
            await api(`/admin/referrals/${referral.id}/block`, { method: "POST" });
            toast.success(t.blockDialog.done);
            changed();
          }}
        >
          <Pair t={t} referral={referral} />
        </FormDialog>
      )}
    </>
  );
}

function Body({ locale, t, actor, referral, onDialog }: { locale: Locale; t: ReferralStrings; actor: Actor; referral: AdminReferral; onDialog: (dialog: Dialog) => void }) {
  const reason = reasonKey(referral.reason);
  const denial = actDenial(actor, referral);
  const canOpenPerson = actor.permissions.includes("users.read");
  const actionable = canApprove(referral) || canBlock(referral);
  return (
    <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-5 py-5">
      {actionable && (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            {canApprove(referral) && (
              <Button size="sm" disabled={Boolean(denial)} onClick={() => onDialog("approve")}>
                <Check aria-hidden />
                {t.approve}
              </Button>
            )}
            {canBlock(referral) && (
              <Button size="sm" variant="outline" disabled={Boolean(denial)} onClick={() => onDialog("block")}>
                <Ban aria-hidden />
                {t.block}
              </Button>
            )}
          </div>
          {denial && <p className="text-meta text-muted-foreground">{t.denial[denial]}</p>}
        </div>
      )}
      {referral.status === "REWARDED" && <p className="text-meta text-muted-foreground">{t.rewardedNoBlock}</p>}

      {reason && (
        <Section title={t.sheet.why}>
          <p className="text-ui text-foreground">
            <span className="font-semibold">{reason === "other" ? referral.reason : t.reasons[reason]}.</span> {t.explain[reason]}
            {reason === "other" && <span className="font-mono text-meta"> {referral.reason}</span>}
          </p>
        </Section>
      )}

      <PersonBlock locale={locale} title={t.sheet.referrer} label={t.sheet.openPerson} party={referral.referrer} canOpen={canOpenPerson} />
      <PersonBlock locale={locale} title={t.sheet.friend} label={t.sheet.openPerson} party={referral.friend} canOpen={canOpenPerson} />

      <Section title={t.sheet.evidence} aside={evidenceMet(referral.evidence) && referral.evidence.emailVerified ? t.sheet.met : t.sheet.notMet}>
        <ul className="flex flex-col gap-1 text-ui text-foreground tabular-nums">
          <li>{t.sheet.items(referral.evidence.items, referral.evidence.minItems)}</li>
          <li>{t.sheet.days(referral.evidence.days, referral.evidence.minDays)}</li>
          <li className={referral.evidence.emailVerified ? "text-success" : "text-warning"}>{referral.evidence.emailVerified ? t.sheet.verified : t.sheet.notVerified}</li>
        </ul>
        <p className="text-meta text-muted-foreground">{t.sheet.evidenceNote}</p>
      </Section>

      <Section title={t.sheet.timeline}>
        <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2.5 text-ui">
          <Row label={t.sheet.status}>
            <ReferralStatusBadge status={referral.status} label={t.status[referral.status]} />
          </Row>
          {referralTimeline(referral).map(({ moment, at }) => (
            <Row key={moment} label={t.sheet.moments[moment]}>
              <span className="tabular-nums">{formatDate(locale, at, true)}</span>
              {moment === "approved" && referral.approvedBy && <span className="block text-meta text-muted-foreground">{t.sheet.approvedBy(referral.approvedBy)}</span>}
            </Row>
          ))}
          {referral.status === "REWARDED" && <Row label={t.sheet.granted}>{t.sheet.grantedDays(referral.referrerDays, referral.referredDays)}</Row>}
        </dl>
      </Section>
    </div>
  );
}

function PersonBlock({ locale, title, label, party, canOpen }: { locale: Locale; title: string; label: string; party: ReferralParty; canOpen: boolean }) {
  const name = nameOf(party);
  return (
    <Section title={title}>
      <div className="flex items-center gap-3">
        <Avatar className="size-10">
          {party.avatarUrl && <AvatarImage src={party.avatarUrl} alt="" referrerPolicy="no-referrer" />}
          <MemberFallback id={party.id} name={party.name} email={party.email} />
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-ui font-medium text-foreground" title={name}>{name}</p>
          {party.name && <p className="truncate text-meta text-muted-foreground" title={party.email}>{party.email}</p>}
        </div>
      </div>
      {canOpen && (
        <Link href={pageHref(locale, "people", { user: String(party.id) })} className="inline-flex min-h-8 w-fit items-center gap-1.5 border border-border bg-card px-3 text-meta font-semibold text-foreground transition-colors hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
          <UserRound className="size-3.5" aria-hidden />
          {label}
        </Link>
      )}
    </Section>
  );
}

// Hộp xác nhận Duyệt thưởng: đọc trước số ngày sẽ cộng (GET /preview, cùng phép tính của API); trần cắt bớt ngày của người
// mời thì phải tích ô xác nhận (gửi overrideCaps).
function ApproveDialog({ locale, t, referral, onClose, onDone }: { locale: Locale; t: ReferralStrings; referral: AdminReferral; onClose: () => void; onDone: () => void }) {
  const preview = useResource<ReferralPreview>(`/admin/referrals/${referral.id}/preview`);
  const [override, setOverride] = useState(false);
  const grant = preview.data;
  return (
    <FormDialog
      locale={locale}
      title={t.approveDialog.title}
      description={t.approveDialog.body}
      submitLabel={t.approve}
      onClose={onClose}
      onSubmit={async () => {
        if (!grant?.approvable || (grant.capped && !override)) throw new Error(grant && !grant.approvable ? t.approveDialog.notApprovable : t.approveDialog.override);
        await api(`/admin/referrals/${referral.id}/approve`, { method: "POST", body: { overrideCaps: override } });
        toast.success(t.approveDialog.done);
        onDone();
      }}
    >
      {!grant && !preview.error && <p className="text-ui text-muted-foreground">{t.approveDialog.loading}</p>}
      {preview.error && <p className="text-ui text-destructive">{preview.error}</p>}
      {grant && !grant.approvable && <p className="text-ui text-destructive">{t.approveDialog.notApprovable}</p>}
      {grant?.approvable && (
        <>
          <ul className="flex flex-col gap-1.5 border border-border bg-muted/40 px-4 py-3 text-ui text-foreground tabular-nums">
            <li>{t.approveDialog.friend(nameOf(referral.friend), grant.referredDays)}</li>
            <li className={cn(grant.referrerDays === 0 && "text-muted-foreground")}>{t.approveDialog.referrer(nameOf(referral.referrer), grant.referrerDays)}</li>
          </ul>
          {grant.limit && t.approveDialog.limits[grant.limit] && <p className="text-meta text-warning">{t.approveDialog.limits[grant.limit]}</p>}
          {grant.capped && (
            <div className="flex items-start gap-2">
              <Checkbox id="referral-override" checked={override} onCheckedChange={(value) => setOverride(value === true)} className="mt-0.5" />
              <Label htmlFor="referral-override" className="text-ui font-normal">{t.approveDialog.override}</Label>
            </div>
          )}
        </>
      )}
    </FormDialog>
  );
}

function Pair({ t, referral }: { t: ReferralStrings; referral: AdminReferral }) {
  return (
    <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-ui">
      <Row label={t.sheet.referrer}>{nameOf(referral.referrer)}</Row>
      <Row label={t.sheet.friend}>{nameOf(referral.friend)}</Row>
    </dl>
  );
}

// Nhãn trạng thái: cần xem (hổ phách), đã thưởng (xanh), đang chờ (xanh dương), bị chặn (đỏ nhạt), hết hạn xám.
export function ReferralStatusBadge({ status, label, isAction = false }: { status: AdminReferral["status"]; label: string; isAction?: boolean }) {
  const tone = isAction ? "bg-warning-bg text-warning" : status === "REWARDED" ? "bg-success-bg text-success" : status === "PENDING" ? "bg-primary-light text-primary" : status === "BLOCKED" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground";
  return <span className={cn("inline-flex h-6 items-center px-2 text-meta font-medium whitespace-nowrap", tone)}>{label}</span>;
}
