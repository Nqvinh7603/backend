import Link from "next/link";
import { isTechArt, TechMark, techStyle } from "@/features/interview/tech-logo";
import { TopicArt } from "@/features/interview/topic-art";
import { stageLook } from "@/features/roadmap/stage-look";
import { localePath, type Locale } from "@/lib/i18n";
import { ENTRIES } from "./path";
import { learnStrings } from "./strings";
import { PATH_HOME, type NextStageInfo, type StageInfo } from "./types";
import "./home-path.css";

// Cả lộ trình trên trang chủ là một con đường mười hai trạm (28/12/2026), thay ba tầng mười lăm ô thẻ giống nhau. "Bạn đang ở đâu?" là ba
// biển cắm ngay trên trạm nên bắt đầu; hàng dưới là sáu chặng sau buổi phỏng vấn, chỉ tên và logo.
export function HomePath({ locale, stages, nextStages }: { locale: Locale; stages: StageInfo[]; nextStages: NextStageInfo[] }) {
  const text = learnStrings(locale).home;
  const signOf = (stageId: string) => ENTRIES.find((entry) => entry.stage === stageId)?.key;
  const stop = (stage: { id: string; number: number; title: string }, body?: string) => {
    const { cover, art } = stageLook(stage.id);
    const sign = signOf(stage.id);
    return (
      <li key={stage.id} data-nb-book={cover} style={techStyle(art)} className="hp-stop">
        <Link href={localePath(locale, `${PATH_HOME}#${stage.id}`)} className="hp-link">
          {sign && <span className="hp-sign">{text.signs[sign]}</span>}
          <span className="hp-tile">{isTechArt(art) ? <TechMark art={art} className="hp-mark" /> : <TopicArt art={art} className="hp-art" />}</span>
          <span className="hp-text">
            <span className="hp-title">
              {stage.number}. {stage.title}
            </span>
            {body && <span className="hp-body">{body}</span>}
          </span>
        </Link>
      </li>
    );
  };
  return (
    <section aria-labelledby="home-stages" className="hp mt-16">
      <h2 id="home-stages" className="text-title-sm font-semibold text-balance text-foreground sm:text-title">
        {text.stagesTitle}
      </h2>
      <p className="mt-2 max-w-3xl text-lead text-pretty text-muted-foreground">{text.stagesLead}</p>
      <ol className="hp-road" data-signs>
        {stages.map((stage) => stop(stage, stage.outcome))}
      </ol>
      <h3 className="hp-next">{text.nextTitle}</h3>
      <ol className="hp-road" start={nextStages[0]?.number}>
        {nextStages.map((stage) => stop(stage))}
      </ol>
    </section>
  );
}
