"use client";

import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { handOff } from "@/features/trace/api";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { learnStrings } from "./strings";
import type { TraceStep } from "./types";
import "./learn.css";

type Text = ReturnType<typeof learnStrings>["trace"];

// "Chạy từng dòng": code bên trái, bộ nhớ bên phải, màn hình ở dưới. Mỗi bước là một dòng của lần chạy Java thật (scripts/learn/Trace.java),
// nên người học thấy biến đổi giá trị, ngăn của hàm mở ra rồi mất, hai biến cùng số # là cùng một object. Không tự chạy: bấm mới đi.
// startAt: trang chủ mở sẵn ở một bước có thứ để nhìn. Chiều cao phần bộ nhớ giữ theo bước nhiều nhất, để trang không nhảy khi bấm.
// code: mã nguồn gốc của khối; có thì thêm lối sang /practice/trace/ để người học sửa chính đoạn này rồi chạy lại.
export function TracePlayer({ locale, lines, steps, stdin = "", code: source, startAt = 0, className }: { locale: Locale; lines: string[]; steps: TraceStep[]; stdin?: string; code?: string; startAt?: number; className?: string }) {
  const text = learnStrings(locale).trace;
  const titleId = useId();
  const [index, setIndex] = useState(Math.min(startAt, steps.length - 1));
  const step = steps[index];
  const before = steps[index - 1];
  const isLast = index === steps.length - 1;
  const code = useRef<HTMLDivElement>(null);
  const go = (to: number) => setIndex(Math.max(0, Math.min(steps.length - 1, to)));

  // Đoạn code dài hơn khung: kéo dòng đang chạy vào khung (chỉ cuộn trong khung, không cuộn trang).
  useEffect(() => {
    const box = code.current;
    const line = box?.querySelector<HTMLElement>('[data-current="true"]');
    if (!box || !line) return;
    if (line.offsetTop < box.scrollTop) box.scrollTop = line.offsetTop - 8;
    else if (line.offsetTop + line.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = line.offsetTop + line.offsetHeight - box.clientHeight + 8;
  }, [index]);

  return (
    <section
      aria-labelledby={titleId}
      className={cn("trace", className)}
      onKeyDown={(event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        if ((event.target as HTMLElement).tagName === "INPUT") return;
        event.preventDefault();
        go(index + (event.key === "ArrowRight" ? 1 : -1));
      }}
    >
      <header className="trace-head">
        <p id={titleId} className="trace-title">
          {text.title}
        </p>
        <p className="trace-about">{text.about}</p>
        {source && (
          <Link href={localePath(locale, "/practice/trace/")} prefetch={false} onClick={() => handOff(source, stdin)} className="trace-own">
            {text.own}
          </Link>
        )}
      </header>
      <div className="trace-grid">
        <div ref={code} className="trace-code" tabIndex={0} role="group" aria-label={text.current(step.line)}>
          <pre>
            <code>
              {lines.map((line, at) => (
                <span key={at} className="trace-line" data-current={at + 1 === step.line || undefined}>
                  <span className="trace-number" aria-hidden="true">
                    {at + 1}
                  </span>
                  <span dangerouslySetInnerHTML={{ __html: line || " " }} />
                </span>
              ))}
            </code>
          </pre>
        </div>
        <div className="trace-memory">
          {/* Mọi bước xếp chồng trong cùng một ô lưới, chỉ bước đang xem hiện: ô luôn cao bằng bước cao nhất. */}
          {steps.map((item, at) => (
            <Memory key={at} text={text} step={item} before={at === index ? before : undefined} isShown={at === index} />
          ))}
        </div>
      </div>
      <div className="trace-out" data-empty={!step.out || undefined}>
        <p className="trace-label">{text.output}</p>
        <div className="trace-out-stack">
          <pre aria-live="polite">{step.out ? step.out.trimEnd() : text.empty}</pre>
          <pre aria-hidden="true" className="invisible">
            {steps.at(-1)?.out.trimEnd() || text.empty}
          </pre>
        </div>
      </div>
      {stdin && (
        <p className="trace-in">
          {learnStrings(locale).lesson.input}: <code>{stdin.split("\n").join(" ⏎ ")}</code>
        </p>
      )}
      <footer className="trace-bar">
        <Button type="button" variant="outline" size="icon" onClick={() => go(index - 1)} disabled={index === 0} aria-label={text.prev}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button type="button" onClick={() => (isLast ? go(0) : go(index + 1))} className="trace-next">
          {isLast ? text.restart : text.next}
          {isLast ? <RotateCcw aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
        </Button>
        <input type="range" className="trace-range" min={0} max={steps.length - 1} value={index} onChange={(event) => go(Number(event.target.value))} aria-label={text.slider} aria-valuetext={text.step(index + 1, steps.length)} style={{ "--at": `${steps.length > 1 ? (index / (steps.length - 1)) * 100 : 100}%` } as React.CSSProperties} />
        <p className="trace-step">
          {text.step(index + 1, steps.length)}
          <span>{isLast ? text.end : text.current(step.line)}</span>
        </p>
      </footer>
    </section>
  );
}

// Giá trị vừa đổi so với bước trước được tô nền: mắt nhìn thẳng vào chỗ đổi.
function Memory({ text, step, before, isShown }: { text: Text; step: TraceStep; before?: TraceStep; isShown: boolean }) {
  const oldVar = (frame: number, name: string) => before?.frames[frame]?.name === step.frames[frame]?.name ? before?.frames[frame]?.vars.find(([key]) => key === name)?.[1] : undefined;
  const oldField = (id: number, name: string) => before?.heap.find((item) => item.id === id)?.fields?.find(([key]) => key === name)?.[1];
  return (
    <div className="trace-state" data-shown={isShown || undefined} aria-hidden={!isShown}>
      <div>
        <p className="trace-label">
          {text.stack} <span>{text.stackNote}</span>
        </p>
        <ol className="trace-frames">
          {step.frames.map((frame, at) => (
            <li key={at} className="trace-box" data-active={at === step.frames.length - 1 || undefined}>
              <p className="trace-box-name">{frame.name}</p>
              {frame.vars.length === 0 ? (
                <p className="trace-none">{text.noVars}</p>
              ) : (
                <dl>
                  {frame.vars.map(([name, value]) => (
                    <Row key={name} text={text} name={name} value={value} isChanged={isShown && before !== undefined && oldVar(at, name) !== value} />
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ol>
      </div>
      {step.heap.length > 0 && (
        <div>
          <p className="trace-label">
            {text.heap} <span>{text.heapNote}</span>
          </p>
          <ul className="trace-frames">
            {step.heap.map((item) => (
              <li key={item.id} className="trace-box">
                <p className="trace-box-name">
                  <Ref text={text} value={`#${item.id}`} /> {item.type}
                </p>
                {item.text !== undefined ? (
                  <p className="trace-value" data-changed={(isShown && before !== undefined && before.heap.find((old) => old.id === item.id)?.text !== item.text) || undefined}>
                    {item.text}
                  </p>
                ) : (
                  <dl>
                    {item.fields?.map(([name, value]) => (
                      <Row key={name} text={text} name={name} value={value} isChanged={isShown && before !== undefined && oldField(item.id, name) !== value} />
                    ))}
                  </dl>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Row({ text, name, value, isChanged }: { text: Text; name: string; value: string; isChanged: boolean }) {
  return (
    <div className="trace-row">
      <dt>{name}</dt>
      <dd className="trace-value" data-changed={isChanged || undefined}>
        {/^#\d+$/.test(value) ? <Ref text={text} value={value} /> : value}
      </dd>
    </div>
  );
}

function Ref({ text, value }: { text: Text; value: string }) {
  return (
    <span className="trace-ref" title={text.object(value)}>
      {value}
    </span>
  );
}
