import { Check } from "lucide-react";
import type { CSSProperties } from "react";
import { TopicArt } from "@/features/interview/topic-art";
import type { StudyProgress, StudyStage } from "@/features/interview/study-path";
import { between, ROUTE_LAYOUTS, stopPoint } from "./route";
import { stageLook } from "./stage-look";
import type { roadmapStrings } from "./strings";

// Con đường: tám trạm màu của chặng, đoạn đã đi là vạch xanh đặc (dài đúng phần đã học của chặng), đoạn chưa đi là hàng chấm; cờ "Bạn ở đây"
// đứng trên trạm đang học. Bấm một trạm thì mở chặng đó ở danh sách bên dưới.
export function RouteMap({ text, stages, progress, onOpen }: { text: ReturnType<typeof roadmapStrings>; stages: StudyStage[]; progress: StudyProgress; onOpen: (id: string) => void }) {
  const found = stages.findIndex((stage) => stage.id === progress.currentId);
  const here = found < 0 ? stages.length - 1 : found;
  return (
    <nav aria-label={text.path} className="rm-route">
      {ROUTE_LAYOUTS.map((layout) => (
        <svg key={layout.id} viewBox="0 0 100 100" preserveAspectRatio="none" className={`rm-road rm-road-${layout.id}`} aria-hidden="true">
          {stages.slice(1).map((stage, index) => {
            const from = stopPoint(index, stages.length, layout.columns);
            const to = stopPoint(index + 1, stages.length, layout.columns);
            const tally = progress.stages[index];
            const reached = between(from, to, tally.total ? tally.learned / tally.total : 0);
            return (
              <g key={stage.id}>
                <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="rm-road-ahead" />
                {tally.learned > 0 && <line x1={from.x} y1={from.y} x2={reached.x} y2={reached.y} className="rm-road-done" />}
              </g>
            );
          })}
        </svg>
      ))}
      <ol>
        {stages.map((stage, index) => {
          const look = stageLook(stage.id);
          const tally = progress.stages[index];
          const place = Object.fromEntries(
            ROUTE_LAYOUTS.flatMap(({ id, columns }) => {
              const { x, y } = stopPoint(index, stages.length, columns);
              return [[`--x-${id}`, `${x}%`], [`--y-${id}`, `${y}%`]];
            }),
          ) as CSSProperties;
          return (
            <li key={stage.id} className="rm-stop" data-nb-book={look.cover} data-here={index === here || undefined} style={place}>
              <a href={`#${stage.id}`} onClick={() => onOpen(stage.id)} aria-current={index === here ? "step" : undefined}>
                <span className="rm-stop-box">
                  <TopicArt art={look.art} className="rm-stop-art" />
                  <span className="rm-stop-number">{tally.status === "done" ? <Check className="size-4" strokeWidth={3} aria-label={text.status.done} /> : index + 1}</span>
                </span>
                <span className="rm-stop-name">{stage.title}</span>
                <span className="rm-stop-count">{text.learnedOf(tally.learned, tally.total)}</span>
              </a>
            </li>
          );
        })}
      </ol>
      <span className="rm-here" style={Object.fromEntries(ROUTE_LAYOUTS.flatMap(({ id, columns }) => { const { x, y } = stopPoint(here, stages.length, columns); return [[`--x-${id}`, `${x}%`], [`--y-${id}`, `${y}%`]]; })) as CSSProperties} aria-hidden="true">
        <span className="rm-flag">{text.here}</span>
      </span>
    </nav>
  );
}
