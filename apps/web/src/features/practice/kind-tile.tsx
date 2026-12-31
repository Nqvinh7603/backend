import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { KIND_COVER, PracticeArt } from "./practice-art";
import type { HubRowKey } from "./practice-hub-model";
import "@/components/page-stage.css";
import "@/features/interview/hub.css";
import "./practice-hub.css";

// Ô một loại bài (31/12/2026): đúng ô chủ đề của trang Phỏng vấn (.tt .hub-tile): nền nhạt theo màu logo, tên, số lớn, hình ở góc.
// Trang Luyện tập và hàng chọn loại ở trang Bài tập dùng chung, nên bấm từ trang này sang trang kia vẫn là một ô.
// Tên ô là link phủ cả ô (.kind-link).
export function KindTile({ kind, className, children, ...props }: { kind: HubRowKey } & ComponentProps<"li">) {
  return (
    <li data-nb-book={KIND_COVER[kind]} data-art={kind} className={cn("tt hub-tile kind", className)} {...props}>
      <PracticeArt kind={kind} className="tt-art" />
      {children}
    </li>
  );
}

// Đầu trang của một loại bài: cùng màu và cùng hình với ô vừa bấm.
export function KindHead({ kind, children }: { kind: HubRowKey; children: ReactNode }) {
  return (
    <div data-nb-book={KIND_COVER[kind]} data-art={kind} className="ct kind-head">
      <div className="min-w-0">{children}</div>
      <PracticeArt kind={kind} className="kind-head-art" />
    </div>
  );
}
