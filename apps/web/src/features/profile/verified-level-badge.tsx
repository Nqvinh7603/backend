import { ShieldCheck } from "lucide-react";
import { levelLabel } from "@/features/level-test/scoring";
import type { Locale } from "@/lib/i18n";
import { formatDate } from "@shared/lib/i18n";
import { profileStrings } from "./strings";
import type { VerifiedLevel } from "./types";

// Dòng "cấp độ đã kiểm chứng" (quyền lợi Pro Max) trên /u/<tên>, chữ thường không viền không nền: cấp độ + ngày của bài kiểm tra trình độ gần nhất không bị gắn cờ. API chỉ gửi khi Max còn
// chạy và hồ sơ công khai, nên không có thì không vẽ gì.
export function VerifiedLevelBadge({ locale, verified }: { locale: Locale; verified?: VerifiedLevel | null }) {
  if (!verified) return null;
  const text = profileStrings(locale).profile;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 text-meta text-muted-foreground" title={text.verifiedLevelNote}>
      <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
        <ShieldCheck className="size-3.5" aria-hidden="true" />
        {text.verifiedLevel}: {levelLabel(verified.level)}
      </span>
      <time dateTime={verified.verifiedAt}>{formatDate(new Date(verified.verifiedAt), locale)}</time>
    </p>
  );
}
