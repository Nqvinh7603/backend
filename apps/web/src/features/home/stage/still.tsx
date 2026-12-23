import type { PartId } from "@/features/system-map/topology";
import { floorOf, pathOf, shapesOf } from "./draw";
import { byDepth, project, routesOf, type Plan } from "./plan";
import { errorRate, levelOf, type Alive, type Sim } from "./sim";

// Bản đứng yên của sân khấu: mặt sàn và đường dây (luôn hiện, kể cả khi canvas chạy), rồi các khối.
export function StillScene({ plan, sim, alive, className }: { plan: Plan; sim: Sim; alive: Alive; className: string }) {
  const line = (a: readonly [number, number], b: readonly [number, number]) => `M${a.map((n) => n.toFixed(1)).join(" ")}L${b.map((n) => n.toFixed(1)).join(" ")}`;
  const wires = [...routesOf(plan)].filter(([key]) => key !== "redis>db").map(([, route]) => `M${route.points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`).join("");
  const ci = plan.blocks.ci.at;
  const deploy = (["api1", "api2"] as const).map((part) => line(project(plan, ...ci), project(plan, ...plan.blocks[part].at))).join("");
  const errors = errorRate(sim, alive);
  return (
    <svg viewBox={`0 0 ${plan.w} ${plan.h}`} className={className} aria-hidden="true" focusable="false">
      {/* Mặt sàn: cạnh trái, cạnh phải, mặt trên. Màu ở stage.css, đổi theo nền sáng / tối. */}
      {floorOf(plan).map((shape, index) => (
        <path key={index} d={pathOf(shape.points)} style={{ fill: `var(--st-floor-${index})` }} />
      ))}
      <path d={wires} fill="none" style={{ stroke: "var(--st-wire)" }} strokeWidth={plan.id === "wide" ? 14 : 9} strokeLinejoin="round" />
      <path d={wires} fill="none" style={{ stroke: "var(--st-line)" }} strokeWidth={1.5} />
      <path d={deploy} fill="none" style={{ stroke: "var(--st-deploy)" }} strokeWidth={2} strokeDasharray="4 6" />
      <g className="stage-still-blocks">
        {byDepth(plan).flatMap((part: PartId) =>
          shapesOf(plan, part, { rise: alive[part] ? 1 : 0, level: part === "client" ? errors : levelOf(part, sim) }).map((shape, index) => (
            <path key={`${part}${index}`} d={pathOf(shape.points)} fill={shape.fill ?? "none"} stroke={shape.stroke} strokeDasharray={shape.dash ? "4 4" : undefined} />
          )),
        )}
      </g>
    </svg>
  );
}
