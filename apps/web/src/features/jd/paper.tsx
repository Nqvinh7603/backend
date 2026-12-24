"use client";

import { Fragment, useEffect, useEffectEvent, useMemo, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { useEarlyInput } from "@/lib/use-early-input";
import { piecesOf } from "./marks";
import { MAX_JD_LENGTH, readJd, type JdReading, type Strength } from "./read-jd";
import { loadJdQuestions } from "./schedule";
import type { JdStrings } from "./strings";

type Props = {
  t: JdStrings;
  text: string;
  // Có kết quả thì tờ giấy hiện JD đã tô; đang sửa hay chưa đọc thì là ô dán.
  reading: JdReading | null;
  // Kỹ năng còn trong lịch: bỏ kỹ năng nào thì nét tô của nó nhạt đi.
  active: ReadonlySet<string>;
  // Lịch mở từ link hay chọn tay (không có JD): tờ giấy liệt kê kỹ năng, bên dưới là ô dán. null: trang mới mở.
  chosen: { id: string; name: string; strength: Strength }[] | null;
  problem: string | null;
  onChange: (value: string) => void;
  onRead: (value: string) => void;
  onEdit: () => void;
  onClear: () => void;
};

// Từ chừng này ký tự trở lên là dán chứ không phải đang gõ tay.
const PASTED_LENGTH = 60;

// Tờ JD: thẻ trắng lớn nhất ở đầu trang. Ô dán và bản đã tô cùng khung, cùng cỡ chữ, nên dán xong chữ đứng yên và nét bút chạy lên.
export function JdPaper({ t, text, reading, active, chosen, problem, onChange, onRead, onEdit, onClear }: Props) {
  // JD dán trước khi trang chạy xong (điện thoại chậm): giữ chữ, rồi đọc luôn như khi dán bình thường. Đọc ở nhịp sau, khi bộ định
  // tuyến của Next đã nhận việc đổi địa chỉ (onRead ghi lịch vào URL).
  const [early, setEarly] = useState("");
  const field = useEarlyInput<HTMLTextAreaElement>({
    value: text,
    onChange: (event) => {
      onChange(event.target.value);
      setEarly(event.target.value);
    },
  });
  const readEarly = useEffectEvent((value: string) => onRead(value.slice(0, MAX_JD_LENGTH)));
  useEffect(() => {
    if (early.trim().length < PASTED_LENGTH) return;
    const timer = setTimeout(() => readEarly(early), 0);
    return () => clearTimeout(timer);
  }, [early]);

  if (reading) {
    return (
      <section className="jd-paper" aria-label={t.paper}>
        <div className="jd-paper-head">
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-ui font-medium">
            <span className="jd-key" data-strength="must">
              {t.must}
            </span>
            <span className="jd-key" data-strength="plus">
              {t.plus}
            </span>
          </p>
          <span className="flex gap-1">
            <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
              {t.edit}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={onClear}>
              {t.clear}
            </Button>
          </span>
        </div>
        <div className="jd-text" tabIndex={0} role="region" aria-label={t.paper}>
          <Marked text={text} reading={reading} active={active} />
        </div>
      </section>
    );
  }
  return (
    <section className="jd-paper" data-chosen={chosen ? true : undefined} aria-label={t.paper}>
      {chosen && (
        <div className="jd-chosen">
          <p className="text-ui font-semibold">{t.chosen}</p>
          <p className="mt-2">
            {chosen.map((skill, index) => (
              <Fragment key={skill.id}>
                <mark className="jd-mark" data-strength={skill.strength} style={{ "--i": index } as CSSProperties}>
                  {skill.name}
                </mark>{" "}
              </Fragment>
            ))}
          </p>
        </div>
      )}
      <div className="jd-paper-head">
        <label htmlFor="jd-text" className="text-ui font-semibold">
          {chosen ? t.pasteOwn : t.paste}
        </label>
      </div>
      <div className="jd-input">
        <textarea
          ref={field}
          id="jd-text"
          className="jd-text"
          value={text}
          maxLength={MAX_JD_LENGTH}
          placeholder={t.placeholder}
          spellCheck={false}
          autoComplete="off"
          aria-describedby={problem ? "jd-problem" : undefined}
          aria-invalid={problem ? true : undefined}
          onFocus={() => void loadJdQuestions()}
          onChange={(event) => onChange(event.target.value)}
          onPaste={(event) => {
            // Dán vào ô trống thì đọc luôn; dán thêm vào giữa JD đang gõ thì chờ bấm nút.
            const pasted = event.clipboardData.getData("text/plain");
            if (text.trim() || !pasted.trim()) return;
            event.preventDefault();
            onRead(pasted.slice(0, MAX_JD_LENGTH));
          }}
        />
        {!chosen && !text && <Ghost t={t} />}
      </div>
      <div className="jd-paper-foot">
        <p id="jd-problem" role="status" className="min-w-0 flex-1 text-ui text-pretty text-foreground">
          {problem}
        </p>
        <Button type="button" size="lg" disabled={!text.trim()} onClick={() => onRead(text)}>
          {t.read}
        </Button>
      </div>
    </section>
  );
}

// Lúc chưa có gì: JD mẫu in mờ với nét bút đã tô, để nhìn là hiểu trang này làm gì. Bấm vào ô dán thì biến mất (jd.css).
function Ghost({ t }: { t: JdStrings }) {
  const reading = useMemo(() => readJd(t.sampleText), [t]);
  const active = useMemo(() => new Set(reading.skills.map((skill) => skill.id)), [reading]);
  return (
    <div className="jd-text jd-ghost" aria-hidden="true">
      <Marked text={t.sampleText} reading={reading} active={active} />
    </div>
  );
}

function Marked({ text, reading, active }: { text: string; reading: JdReading; active: ReadonlySet<string> }) {
  const pieces = useMemo(() => piecesOf(text, reading), [text, reading]);
  // Nét bút chạy lần lượt theo thứ tự đọc.
  const strokes = new Map(pieces.filter((piece) => piece.kind === "mark").map((piece, index) => [piece.start, index]));
  return pieces.map((piece) =>
    piece.kind === "mark" ? (
      <mark key={piece.start} className="jd-mark" data-strength={piece.strength} data-off={!active.has(piece.skill) || undefined} style={{ "--i": Math.min(strokes.get(piece.start) ?? 0, 30) } as CSSProperties}>
        {piece.text}
      </mark>
    ) : piece.kind === "skipped" ? (
      <span key={piece.start} className="jd-skipped">
        {piece.text}
      </span>
    ) : (
      <Fragment key={piece.start}>{piece.text}</Fragment>
    ),
  );
}
