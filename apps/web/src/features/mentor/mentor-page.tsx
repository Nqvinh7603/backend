import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { PageStage, StageBody, StagePage } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { profile } from "@/features/about/profile";
import { communityStrings } from "@/features/community/community";
import { CommunityLink } from "@/features/community/community-link";
import { techStyle } from "@/features/interview/tech-logo";
import { TopicArt } from "@/features/interview/topic-art";
import { LEGAL_PATHS } from "@/features/legal/content";
import { quickTestPath } from "@/features/level-test/quick";
import { localePath, type Locale } from "@/lib/i18n";
import { FORM_ID, WEEKS_ID } from "./paths";
import { RequestForm } from "./request-form";
import { SharedSheet } from "./shared-sheet";
import { mentorStages } from "./stages";
import { mentorStrings } from "./strings";
import "@/features/notebook/book-colors.css";
import "@/features/notebook/notebook.css";
import "./mentor.css";

const HEADING = "text-title-sm text-balance text-foreground sm:text-title";

// Mentor 1:1 (/mentor/, 23/12/2026). Trang tĩnh, công khai: sân khấu có tờ giấy hai người cùng xem, sáu chặng của 12 tuần, rồi form với
// cách bắt đầu và bốn câu hỏi nhanh đứng bên cạnh.
export function MentorPage({ locale }: { locale: Locale }) {
  const t = mentorStrings(locale);
  const stages = mentorStages(locale);
  return (
    <StagePage>
      <PageStage labelledBy="mentor-title" className="mt-stage" aside={<SharedSheet stages={stages.map(({ weeks, logos, title, sheet }) => ({ weeks, logos, title, sheet }))} t={{ week: t.week, sheet: t.sheet, example: t.example, you: t.you, mentor: t.mentor }} />}>
        <h1 id="mentor-title">
          <span className="ps-title block">Mentor</span> <span className="ps-big mt-2 block">1:1</span>
        </h1>
        <p className="ps-text mt-lead">{t.lead}</p>
        <div className="mt-actions">
          <a href={`#${FORM_ID}`} className="ps-action press">
            {t.apply}
          </a>
          <Button asChild variant="outline" size="lg" className="h-12 bg-transparent">
            <a href={`#${WEEKS_ID}`}>{t.seeWeeks}</a>
          </Button>
        </div>
      </PageStage>
      <StageBody>
        <section id={WEEKS_ID} aria-labelledby="mentor-weeks-title" className="mt-anchor">
          <h2 id="mentor-weeks-title" className={HEADING}>
            {t.weeksTitle}
          </h2>
          <p className="mt-2 text-lead text-pretty text-muted-foreground">{t.weeksLead}</p>
          <ol className="mt-parts">
            {stages.map((stage) => (
              <li key={stage.weeks} data-nb-book="mentor" className="mt-part rounded-3xl" style={techStyle(stage.art)}>
                <div className="mt-part-head">
                  <p>
                    <span className="mt-part-label">{t.week}</span> <span className="mt-part-weeks">{stage.weeks}</span>
                  </p>
                  <div className="mt-part-logos">
                    {stage.logos.length > 0 ? (
                      stage.logos.map((logo) => (
                        <span key={logo} className="mt-logo rounded-md">
                          {/* eslint-disable-next-line @next/next/no-img-element -- logo SVG tĩnh, không cần next/image */}
                          <img src={`/icons/logos/${logo}.svg`} alt="" width={32} height={32} loading="lazy" />
                        </span>
                      ))
                    ) : (
                      <TopicArt art="talk" className="mt-part-art" />
                    )}
                  </div>
                </div>
                <h3 className="mt-part-title">{stage.title}</h3>
                <ul className="mt-part-points">
                  {stage.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                <p className="mt-part-end">
                  <span className="mt-part-label">{t.end}</span> {stage.end}
                </p>
                <Link href={localePath(locale, stage.free.path)} className="mt-part-free rounded-b-3xl">
                  <span className="mt-part-label">{t.free}</span>{" "}
                  <span className="mt-part-link">
                    {stage.free.label}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
        <div className="mt-start">
          <section aria-labelledby="mentor-start-title">
            <h2 id="mentor-start-title" className={HEADING}>
              {t.startTitle}
            </h2>
            <ol className="mt-steps">
              {t.start.map(([title, body], index) => (
                <li key={title}>
                  <span aria-hidden="true" className="mt-step-number">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-subhead text-foreground">{title}</h3>
                    <p className="mt-1 text-lead text-pretty text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <RequestForm
            locale={locale}
            t={t.form}
            contact={profile.links.email}
            links={{ privacy: localePath(locale, LEGAL_PATHS.privacy), quickTest: quickTestPath(locale) }}
            others={
              <p className="mt-others">
                {t.others}{" "}
                <a href={`mailto:${profile.links.email}`} className="mt-link">
                  {profile.links.email}
                </a>{" "}
                {t.othersOr}{" "}
                <CommunityLink surface="mentor" newTabLabel={communityStrings(locale).newTab} className="mt-link">
                  Discord
                </CommunityLink>
              </p>
            }
          />
          <section aria-labelledby="mentor-faq-title">
            <h2 id="mentor-faq-title" className={HEADING}>
              {t.faqTitle}
            </h2>
            <dl className="mt-faq">
              {t.faq.map(([question, answer]) => (
                <div key={question}>
                  <dt className="text-subhead text-foreground">{question}</dt>
                  <dd className="mt-1 text-lead text-pretty text-muted-foreground">{answer}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </StageBody>
    </StagePage>
  );
}
