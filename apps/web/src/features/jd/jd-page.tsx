"use client";

import { Check, Link2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { BandPulse } from "@/components/hub-band";
import { PageStage, StageBody, StagePage, StageTitle } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { TweenNumber } from "@/components/ui/tween-number";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { addDays, MAX_DAYS, TARGET_LEVELS } from "@/features/plan/plan";
import { formatVnd } from "@/features/pro/types";
import { offerEnd, usePlanOffer } from "@/features/pro/use-plan-offer";
import { formatDay } from "@/lib/date-picker";
import { localePath, type Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { DayGrid } from "./day-grid";
import { reportJd } from "./events";
import { openAdsWanted } from "./open-ads";
import { OpenAds } from "./open-ads-list";
import { JdPaper } from "./paper";
import { readJd } from "./read-jd";
import { sharePath, signupPath } from "./share-link";
import { SkillPicker, SkillTiles } from "./skill-tiles";
import { skillById } from "./skills";
import { jdStrings } from "./strings";
import { useJdPlan } from "./use-jd-plan";
import { useSavePlan } from "./use-save-plan";
import "./jd-paper.css";
import "./jd.css";

const WHEN = [1, 3, 7, 14];
// Gói mời ở đây: đợt phỏng vấn thường kéo vài tuần, và mọi người mua tới 23/12/2026 đều chọn gói này.
const OFFER_PLAN = "PRO_3M";

// sample: số câu của lịch xếp từ JD mẫu, tính lúc dựng trang để khách thấy ngay một kết quả thật.
type Props = { locale: Locale; counts: Record<string, number>; total: number; sample: { total: number; days: number } };

// "Dán JD, ra lịch ôn" (/jd/, 23/12/2026). Trang tĩnh, công khai; JD chỉ được đọc trong trình duyệt (read-jd.ts). Chưa có gì: ô dán bên
// phải và lưới chọn tay bên dưới. Có lịch: số câu thật lớn, cấp độ, ngày phỏng vấn, tờ JD đã tô, kỹ năng, lịch từng ngày.
export function JdPage({ locale, counts, total, sample }: Props) {
  const t = jdStrings(locale);
  const { user, isLoading } = useCurrentUser();
  const plan = useJdPlan(locale);
  const { link, reading, schedule, today, days } = plan;
  const [isEditing, setEditing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const share = useCopy();
  const saving = useSavePlan({ locale, link, schedule, today, isMember: Boolean(user), stopSaving: plan.stopSaving });
  const active = useMemo(() => new Set(link?.wanted.map((skill) => skill.id)), [link]);
  const canReadPro = isProUser(user);
  const locked = schedule && !canReadPro ? schedule.total - schedule.free : 0;
  const offer = usePlanOffer(locale, OFFER_PLAN, locked > 0);
  const price = offer && formatVnd(offer.price);
  const until = offer && offerEnd(offer);

  // Điện thoại: tờ JD nằm dưới, kết quả nằm trên.
  function showStage() {
    requestAnimationFrame(() => stage.current?.scrollIntoView({ block: "start" }));
  }

  function read(value: string, isSample = false) {
    const result = readJd(value);
    if (result.skills.length === 0) {
      plan.setText(value);
      setProblem(result.others.length > 0 ? t.onlyOthers(result.others.join(", ")) : t.nothing);
      return;
    }
    setProblem(null);
    setEditing(false);
    plan.open(value, result);
    if (!isSample) reportJd("jd_read", Boolean(user), result.level);
    showStage();
  }

  function planOpenAds() {
    reportJd("jd_read", Boolean(user));
    plan.change({ wanted: openAdsWanted() });
    showStage();
  }

  function pick(id: string) {
    if (!link) reportJd("jd_read", Boolean(user));
    plan.change({ wanted: [...(link?.wanted ?? []), { id, strength: "must" }] });
  }

  const paper = (
    <JdPaper
      t={t}
      text={plan.text}
      reading={link && !isEditing ? reading : null}
      active={active}
      chosen={link && !reading ? link.wanted.map((skill) => ({ ...skill, name: skillById(skill.id)?.name[locale] ?? skill.id })) : null}
      problem={problem}
      onChange={(value) => {
        plan.setText(value);
        setProblem(null);
      }}
      onRead={read}
      onEdit={() => setEditing(true)}
      onClear={() => {
        setEditing(false);
        plan.clear();
      }}
    />
  );

  if (!link) {
    return (
      <StagePage>
        <div ref={stage} className="jd-top">
          <PageStage key="start" labelledBy="jd-title" className="jd-stage" aside={paper}>
            <StageTitle id="jd-title" title={t.title} lead={t.lead} />
            <p className="mt-3 max-w-md text-ui text-pretty text-muted-foreground">{t.privacy}</p>
            <div className="jd-start">
              <p className="text-ui font-semibold text-muted-foreground">{t.sampleFrom}</p>
              <p className="jd-total">
                <span className="ps-big">{sample.total}</span>
                <span className="ps-unit">{t.unit(sample.days)}</span>
              </p>
              <Button type="button" variant="outline" size="lg" className="jd-sample bg-transparent" onClick={() => read(t.sampleText, true)}>
                {t.sample}
              </Button>
            </div>
          </PageStage>
        </div>
        <StageBody>
          <OpenAds locale={locale} t={t} onPlan={planOpenAds} />
          <section aria-labelledby="jd-pick" className="mt-12">
            <h2 id="jd-pick" className="text-title-sm text-balance text-foreground sm:text-title">
              {t.pick}
            </h2>
            <SkillPicker locale={locale} t={t} counts={counts} wanted={[]} onPick={pick} />
          </section>
          <section aria-labelledby="jd-faq" className="mt-12">
            <h2 id="jd-faq" className="text-title-sm text-foreground sm:text-title">
              {t.faqTitle}
            </h2>
            <dl className="jd-faq">
              {t.faq(total).map(([question, answer]) => (
                <div key={question}>
                  <dt className="text-subhead text-foreground">{question}</dt>
                  <dd className="mt-2 text-lead text-pretty text-muted-foreground">{answer}</dd>
                </div>
              ))}
            </dl>
          </section>
        </StageBody>
      </StagePage>
    );
  }

  const must = link.wanted.filter((skill) => skill.strength === "must").length;
  const isGuest = !user;
  const signup = signupPath(locale, link);
  const reportSignup = () => reportJd("jd_saved", false);
  const others = reading?.others ?? [];

  return (
    <StagePage>
      <div ref={stage} className="jd-top">
        <PageStage key="plan" labelledBy="jd-title" className="jd-stage" aside={paper}>
          <h1 id="jd-title" className="text-ui font-semibold text-muted-foreground">
            {t.title}
          </h1>
          <p className="jd-total" role="status">
            <span className="ps-big">{schedule ? <TweenNumber value={schedule.total} /> : <BandPulse className="h-[0.8em] w-[1.1em]" />}</span>
            <span className="ps-unit">{t.unit(days)}</span>
          </p>
          <p className="ps-text jd-summary tabular-nums">
            {t.summary(must, link.wanted.length - must)}
            {schedule && !canReadPro && `, ${t.free(schedule.free)}`}.{" "}
            <a href="#jd-skills" className="font-semibold whitespace-nowrap text-foreground underline underline-offset-4">
              {t.editSkills}
            </a>
          </p>

          <fieldset className="jd-field">
            <legend>
              {t.level}
              {reading && <span className="font-normal text-muted-foreground"> ({t.levelFrom(reading.levelFrom, reading.years)})</span>}
            </legend>
            <div className="jd-chips" data-count="3">
              {TARGET_LEVELS.map((level) => (
                <button key={level} type="button" className="jd-chip press" aria-pressed={level === link.level} onClick={() => plan.change({ level })}>
                  {t.levels[level]}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="jd-field">
            <legend>{t.when}</legend>
            <div className="jd-chips" data-count="4">
              {WHEN.map((count) => (
                <button key={count} type="button" className="jd-chip press" aria-pressed={count === days} onClick={() => plan.change({ date: addDays(today, count) })}>
                  {t.chips[count]}
                </button>
              ))}
            </div>
            <DatePicker value={link.date} onChange={(date) => date && plan.change({ date })} locale={locale} min={addDays(today, 1)} max={addDays(today, MAX_DAYS)} isClearable={false} aria-label={t.date} className="mt-2 bg-transparent" />
          </fieldset>

          <div className="jd-actions">
            {isGuest ? (
              <a href={signup} onClick={reportSignup} className="ps-action press">
                {t.save}
              </a>
            ) : (
              <button type="button" className="ps-action press" disabled={saving.state === "saving" || !schedule} onClick={() => void saving.save()}>
                {saving.state === "saving" ? t.saving : t.save}
              </button>
            )}
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-12 bg-transparent"
              onClick={() => {
                void share.copy(`${window.location.origin}${sharePath(locale, { wanted: link.wanted, level: link.level, days, ref: "jd" })}`);
                reportJd("jd_shared", Boolean(user));
              }}
            >
              {share.isCopied ? <Check /> : <Link2 />}
              {share.isCopied ? t.copied : t.copy}
            </Button>
          </div>
          <p className="mt-3 min-h-10 text-ui text-pretty text-muted-foreground" role={saving.state === "error" ? "alert" : undefined}>
            {saving.state === "error" ? t.saveError : !isLoading && isGuest ? t.saveNote : null}
          </p>
        </PageStage>
      </div>

      <StageBody>
        <section aria-labelledby="jd-days">
          <h2 id="jd-days" className="text-title-sm text-foreground sm:text-title">
            {t.schedule}
          </h2>
          {schedule ? <DayGrid locale={locale} t={t} schedule={schedule} isGuest={isGuest} canReadPro={canReadPro} /> : <div className="h-96" aria-busy="true" />}
          {!isGuest && locked > 0 && schedule && (
            <div className="jd-band">
              <div className="min-w-0">
                <h3 className="text-subhead text-foreground">{t.proTitle(locked)}</h3>
                <p className="mt-1 max-w-prose text-lead text-pretty text-foreground">{price ? t.proBody(price, until) : t.proBodyPlain}</p>
              </div>
              <Button asChild size="lg">
                <Link href={localePath(locale, `/me/pro/?plan=${OFFER_PLAN}`)}>
                  {t.proCta(schedule.total)}
                </Link>
              </Button>
            </div>
          )}
          {isGuest && schedule && (
            <div className="jd-band">
              <div className="min-w-0">
                <h3 className="text-subhead text-foreground">{t.guestTitle}</h3>
                <p className="mt-1 max-w-prose text-lead text-pretty text-foreground">
                  {t.guestBody} {locked > 0 && t.guestPro(schedule.free, locked, price, until)}
                </p>
              </div>
              <Button asChild size="lg">
                <a href={signup} onClick={reportSignup}>
                  {t.guestCta}
                </a>
              </Button>
            </div>
          )}
        </section>

        <section aria-labelledby="jd-skills" className="mt-12">
          <h2 id="jd-skills" className="scroll-mt-20 text-title-sm text-foreground sm:text-title">
            {t.skills}
          </h2>
          <p className="mt-1 max-w-prose text-lead text-pretty text-muted-foreground">{t.skillsHint}</p>
          <SkillTiles locale={locale} t={t} wanted={link.wanted} schedule={schedule} reading={reading} onChange={(wanted) => plan.change({ wanted })} />
          <details className="jd-more">
            <summary>{t.add}</summary>
            <SkillPicker locale={locale} t={t} counts={counts} wanted={link.wanted} onPick={pick} />
          </details>
          {(others.length > 0 || reading?.needsEnglish) && (
            <div className="mt-4 grid gap-1 text-lead text-pretty text-foreground">
              {others.length > 0 && <p>{t.others(others.join(", "))}</p>}
              {reading?.needsEnglish && (
                <p>
                  {t.english}{" "}
                  <Link href={localePath(locale, "/vocab/")} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
                    {t.englishLink}
                  </Link>
                  .
                </p>
              )}
            </div>
          )}
        </section>
      </StageBody>

      <Dialog open={saving.existing !== null} onOpenChange={(isOpen) => !isOpen && saving.dismiss()}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>{t.replaceTitle}</DialogTitle>
          <DialogDescription>{saving.existing && t.replaceBody(formatDay(saving.existing.interviewDate, locale), saving.existing.done, saving.existing.total)}</DialogDescription>
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={saving.dismiss}>
              {t.keep}
            </Button>
            <Button type="button" onClick={() => void saving.save(true)}>
              {t.replace}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </StagePage>
  );
}
