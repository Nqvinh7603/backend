"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { SCENES, type PartScene, type SceneId } from "./scenes";
import { PART_NAMES, PARTS, TALL, WIDE, type Layout, type Line } from "./topology";
import "./system-map.css";

// Bản đồ hệ thống chạy được. Chỉ HTML và CSS: khối đặt theo % bề ngang nên giãn theo khung, gói tin là ô vuông 6px chạy bằng
// transform (GPU), không SVG động, không requestAnimationFrame. Ra khỏi tầm nhìn hoặc giảm chuyển động thì đứng yên; đổi tình huống
// (key của dây) thì gói tin chạy lại từ đầu.
export function SystemMap({ locale, scene: id, className }: { locale: Locale; scene: SceneId; className?: string }) {
  const scene = SCENES[id];
  const { ref, isVisible } = useIsVisible();
  return (
    <div ref={ref} className={cn("sysmap", className)} data-paused={isVisible ? undefined : ""} role="img" aria-label={`${scene.name[locale]}. ${scene.caption[locale]}`}>
      {[WIDE, TALL].map((layout) => (
        <div key={layout === WIDE ? "wide" : "tall"} className={layout === WIDE ? "sysmap-wide" : "sysmap-tall"} style={{ height: layout.height }} aria-hidden="true">
          {layout.lines.map((line, index) => (
            <Wire key={`${id}-${index}`} line={line} flow={line.edge ? (scene.flows[line.edge] ?? 0) : 0} />
          ))}
          {PARTS.map((part) => {
            const state: PartScene = scene.parts[part] ?? {};
            return (
              <Node key={part} layout={layout} box={layout.boxes[part]} state={state.state} isFocus={scene.focus.includes(part)} name={PART_NAMES[part][locale]}>
                {state.count ? <Counter key={id} locale={locale} template={state.metric?.[locale] ?? "{n}"} count={state.count} isRunning={isVisible} /> : state.metric?.[locale]}
              </Node>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Node({ layout, box, state = "ok", isFocus, name, children }: { layout: Layout; box: { x: number; y: number; w: number }; state?: string; isFocus: boolean; name: string; children: ReactNode }) {
  return (
    <div className="sysmap-node" data-state={state} data-focus={isFocus ? "" : undefined} style={{ left: `${box.x}%`, width: `${box.w}%`, top: box.y - layout.nodeHeight / 2, height: layout.nodeHeight }}>
      <span className="sysmap-name">{name}</span>
      <span className="sysmap-metric">{children}</span>
    </div>
  );
}

function Wire({ line, flow }: { line: Line; flow: number }) {
  const [x1, y1] = line.from;
  const [x2, y2] = line.to;
  const isVertical = x1 === x2;
  const isReversed = isVertical ? y2 < y1 : x2 < x1;
  const style: CSSProperties = isVertical ? { left: `${x1}%`, top: Math.min(y1, y2), height: Math.abs(y2 - y1) } : { top: y1, left: `${Math.min(x1, x2)}%`, width: `${Math.abs(x2 - x1)}%` };
  return (
    <span className="sysmap-wire" data-axis={isVertical ? "y" : "x"} data-cut={line.edge && flow === 0 ? "" : undefined} style={style}>
      {Array.from({ length: flow }, (_, index) => (
        <span key={index} className="sysmap-packet" data-reversed={isReversed ? "" : undefined} style={{ animationDelay: `${(-index / flow) * 1.5}s` }} />
      ))}
    </span>
  );
}

function Counter({ locale, template, count, isRunning }: { locale: Locale; template: string; count: { from: number; perSecond: number; max: number }; isRunning: boolean }) {
  const [value, setValue] = useState(count.from);
  useEffect(() => {
    if (!isRunning || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setValue((current) => Math.min(count.max, current + count.perSecond / 4)), 250);
    return () => window.clearInterval(timer);
  }, [count, isRunning]);
  return template.replace("{n}", value.toLocaleString(locale === "vi" ? "vi-VN" : "en-US"));
}

function useIsVisible() {
  const ref = useRef<HTMLDivElement>(null);
  const [isVisible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, isVisible };
}
