"use client";

import { memo, useEffect, useRef, useState, type RefObject } from "react";
import type { SqlTables } from "@/features/coderun/completion/sql";
import type { Locale } from "@/lib/i18n";
import { SqlRunner } from "./sql-runner";
import "./course.css";

// React ghi lại innerHTML mỗi khi vẽ lại phần tử có dangerouslySetInnerHTML: khối gập đang mở sẽ đóng, khối SQL mất chỗ gắn.
// memo giữ HTML nguyên tới khi chữ thật sự đổi.
const Html = memo(function Html({ html, ref }: { html: string; ref: RefObject<HTMLDivElement | null> }) {
  return <div ref={ref} className="prose" lang="vi" dangerouslySetInnerHTML={{ __html: html }} />;
});

// HTML của một bài, kèm phần chạy được cho các khối :::sql trong đó.
export function ChapterHtml({ html, locale, sqlTables }: { html: string; locale: Locale; sqlTables: SqlTables }) {
  const root = useRef<HTMLDivElement>(null);
  const [blocks, setBlocks] = useState<HTMLElement[]>([]);
  useEffect(() => {
    setBlocks([...(root.current?.querySelectorAll<HTMLElement>("[data-sql-block]") ?? [])]);
  }, [html]);
  return (
    <>
      <Html html={html} ref={root} />
      {blocks.map((block, index) => (
        <SqlRunner key={index} block={block} locale={locale} tables={sqlTables} />
      ))}
    </>
  );
}
