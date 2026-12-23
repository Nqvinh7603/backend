import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./page-stage.css";

// Khung trang có sân khấu navy tràn bề ngang: <PageStage> thay cho PageBody + PageHeader, nội dung dưới đặt trong <StageBody>.
// Bề ngang tính theo chính khung (@container), nên sidebar mở hay đóng đều đúng.
export function StagePage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("ps", className)}>{children}</div>;
}

// below: hàng thứ hai chạy hết bề ngang, vẫn trên mảng navy. aside có thì chia hai cột từ 860px; không có thì một cột (trang tự xếp).
export function PageStage({ labelledBy, aside, below, children, className }: { labelledBy: string; aside?: ReactNode; below?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={labelledBy} className={cn("ps-stage", className)}>
      <div className="ps-in" data-split={aside ? true : undefined}>
        <div className="ps-lead">{children}</div>
        {aside}
      </div>
      {below && <div className="ps-wide">{below}</div>}
    </section>
  );
}

export function StageTitle({ id, title, lead }: { id: string; title: string; lead?: string }) {
  return (
    <>
      <h1 id={id} className="ps-title">
        {title}
      </h1>
      {lead && <p className="ps-text">{lead}</p>}
    </>
  );
}

export function StageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("ps-body", className)}>{children}</div>;
}
