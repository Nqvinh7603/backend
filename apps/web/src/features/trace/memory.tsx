"use client";

import { useState } from "react";
import { plain } from "./parts";
import { objectSlots, show } from "./replay";
import type { TraceStrings } from "./strings";
import type { Snapshot, WireObject, WireValue } from "./types";

// Bộ nhớ của một bước: các ngăn stack (hàm đang chạy ở dưới cùng), biến static, rồi các object. Ô vừa đổi được tô nền.
// Biến trỏ tới object hiện số #id; rê chuột hoặc focus vào số đó thì object tương ứng nổi viền, để thấy hai biến cùng trỏ một chỗ.
// Mọi giá trị đến từ chương trình của người học và chỉ được vẽ thành chữ.
export function Memory({ text, step, changed }: { text: TraceStrings; step: Snapshot; changed: Set<string> }) {
  const [hot, setHot] = useState<number | null>(null);
  const last = step.frames.length - 1;
  const value = (item: WireValue) => <Value text={text} value={item} hot={hot} onHot={setHot} />;
  return (
    <div className="tm">
      <section aria-label={text.stack}>
        <p className="tm-label">
          {text.stack} <span>{step.thread === "main" ? text.stackNote : text.thread(step.thread)}</span>
        </p>
        {step.frames.length === 0 ? (
          <p className="tm-none">{plain(text.say.end)}</p>
        ) : (
          <ol className="tm-list">
            {step.frames.map((frame, at) => (
              <li key={at} className="tm-box" data-active={at === last || undefined}>
                <p className="tm-name">
                  {frame.name}
                  {at !== last && frame.line > 0 && <span>{text.waiting(frame.line)}</span>}
                </p>
                {frame.vars.length === 0 ? (
                  <p className="tm-none">{text.noVars}</p>
                ) : (
                  <dl className="tm-vars">
                    {frame.vars.map(([name, item]) => (
                      <div key={name} className="tm-row">
                        <dt>{name}</dt>
                        <dd data-changed={(at === last && changed.has(`v:${name}`)) || undefined}>{value(item)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
      {step.statics.length > 0 && (
        <section aria-label={text.statics}>
          <p className="tm-label">{text.statics}</p>
          <dl className="tm-box tm-vars">
            {step.statics.map(([name, item]) => (
              <div key={name} className="tm-row">
                <dt>{name}</dt>
                <dd data-changed={changed.has(`s:${name}`) || undefined}>{value(item)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {step.heap.length > 0 && (
        <section aria-label={text.heap}>
          <p className="tm-label">
            {text.heap} <span>{text.heapNote}</span>
          </p>
          <ul className="tm-list tm-heap">
            {step.heap.map((object) => (
              <li key={object.i} className="tm-box" data-hot={hot === object.i || undefined} data-changed={changed.has(`o:${object.i}`) || undefined}>
                <p className="tm-name">
                  <span className="tm-ref">#{object.i}</span> {object.t}
                  {object.n !== undefined && <span>{object.n === 0 ? text.empty : text.size(object.n)}</span>}
                </p>
                <Body text={text} object={object} changed={changed} render={value} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Body({ text, object, changed, render }: { text: TraceStrings; object: WireObject; changed: Set<string>; render: (value: WireValue) => React.ReactNode }) {
  const slots = objectSlots(object);
  const isChanged = (slot: string) => changed.has(`o:${object.i}:${slot}`) || undefined;
  const hidden = (object.n ?? 0) - (object.e?.length ?? 0);
  if (object.k === "x") return slots[0][1] === "" ? null : <p className="tm-text" data-changed={isChanged("")}>{show(slots[0][1])}</p>;
  if (object.k === "a" || object.k === "l" || object.k === "s") {
    if (slots.length === 0) return null;
    return (
      <>
        <ol className="tm-cells">
          {slots.map(([slot, item], index) => (
            <li key={index} data-changed={isChanged(slot)}>
              {object.k !== "s" && <span className="tm-index">{index}</span>}
              {render(item)}
            </li>
          ))}
        </ol>
        {hidden > 0 && <p className="tm-none">{text.more(hidden)}</p>}
      </>
    );
  }
  return (
    <>
      <dl className="tm-vars">
        {slots.map(([slot, item], index) => (
          <div key={index} className="tm-row">
            <dt>{slot}</dt>
            <dd data-changed={isChanged(slot)}>{render(item)}</dd>
          </div>
        ))}
      </dl>
      {hidden > 0 && <p className="tm-none">{text.more(hidden)}</p>}
    </>
  );
}

function Value({ text, value, hot, onHot }: { text: TraceStrings; value: WireValue; hot: number | null; onHot: (id: number | null) => void }) {
  if (typeof value !== "number") return <span className="tm-value">{show(value)}</span>;
  return (
    <span className="tm-ref" tabIndex={0} data-hot={hot === value || undefined} title={text.object(value)} onMouseEnter={() => onHot(value)} onMouseLeave={() => onHot(null)} onFocus={() => onHot(value)} onBlur={() => onHot(null)}>
      #{value}
    </span>
  );
}
