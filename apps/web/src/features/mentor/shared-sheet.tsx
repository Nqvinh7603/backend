"use client";

import { MessagesSquare } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { MentorStage } from "./stages";
import type { MentorText } from "./strings";

type Props = { stages: Pick<MentorStage, "weeks" | "logos" | "title" | "sheet">[]; t: Pick<MentorText, "week" | "sheet" | "example" | "you" | "mentor"> };

// Tờ giấy hai người cùng xem: mỗi chặng một tab, một đoạn ngắn và hai con trỏ có tên. Sáu trang giấy xếp chồng trong một ô lưới nên đổi tab
// không đổi chiều cao; hai con trỏ nằm ngoài các trang và trượt từ dòng cũ sang dòng mới (mentor.css).
export function SharedSheet({ stages, t }: Props) {
  const [active, setActive] = useState("0");
  // Radix gọi focus() khi bấm chuột nên trình duyệt vẽ khung như đang dùng bàn phím; khung chỉ dành cho bàn phím.
  const [isPointer, setPointer] = useState(false);
  const { code, mentorAt, youAt } = stages[Number(active)].sheet;
  const cursor = (line: number) => ({ "--line": line, "--col": code[line].length }) as CSSProperties;
  return (
    <Tabs value={active} onValueChange={setActive} className="mt-sheet">
      <TabsList aria-label={t.sheet} className="mt-tabs" data-pointer={isPointer || undefined} onPointerDownCapture={() => setPointer(true)} onKeyDownCapture={() => setPointer(false)}>
        {stages.map((stage, index) => (
          <TabsTrigger key={stage.weeks} value={String(index)} aria-label={`${t.week} ${stage.weeks}: ${stage.title}`} className={cn("mt-tab rounded-t-lg rounded-b-none", String(index) === active && "mt-own")}>
            <span className="mt-plate rounded-md">
              {stage.logos[0] ? (
                // eslint-disable-next-line @next/next/no-img-element -- logo SVG tĩnh, không cần next/image
                <img src={`/icons/logos/${stage.logos[0]}.svg`} alt="" width={22} height={22} />
              ) : (
                <MessagesSquare className="size-[22px]" />
              )}
            </span>
            <span className="mt-tab-name">
              <span className="mt-week">{t.week} </span>
              {stage.weeks}
            </span>
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="mt-own mt-paper rounded-b-3xl">
        {stages.map((stage, index) => (
          <TabsContent key={stage.weeks} value={String(index)} forceMount className="mt-page rounded-b-3xl">
            <p className="mt-page-title">{stage.title}</p>
            <pre className="mt-code">
              <code>
                {stage.sheet.code.map((line, at) => (
                  <Line key={at} text={line} mark={at === stage.sheet.mentorAt ? stage.sheet.mark : ""} isOutput={stage.sheet.outAt !== undefined && at >= stage.sheet.outAt} />
                ))}
              </code>
            </pre>
            <dl className="mt-talk">
              <dt data-who="mentor" className="rounded-sm">
                {t.mentor}
              </dt>
              <dd>{stage.sheet.ask}</dd>
              <dt data-who="you" className="rounded-sm">
                {t.you}
              </dt>
              <dd>{stage.sheet.answer}</dd>
            </dl>
          </TabsContent>
        ))}
        <div className="mt-cursors" aria-hidden="true">
          <span className="mt-cursor" data-who="mentor" style={cursor(mentorAt)}>
            <span className="rounded-r-sm">{t.mentor}</span>
          </span>
          <span className="mt-cursor" data-who="you" style={cursor(youAt)}>
            <span className="rounded-r-sm">{t.you}</span>
          </span>
        </div>
        <p className="mt-note">{t.example}</p>
      </div>
    </Tabs>
  );
}

function Line({ text, mark, isOutput }: { text: string; mark: string; isOutput: boolean }) {
  const at = mark ? text.indexOf(mark) : -1;
  return (
    <span className="mt-line" data-output={isOutput || undefined}>
      {at < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, at)}
          <mark className="rounded-sm">{mark}</mark>
          {text.slice(at + mark.length)}
        </>
      )}
      {"\n"}
    </span>
  );
}
