import { ShieldCheck } from "lucide-react";
import { levelLabel } from "@/features/level-test/scoring";
import type { Locale } from "@/lib/i18n";
import { formatDate } from "@shared/lib/i18n";
import { profileStrings } from "./strings";
import type { VerifiedLevel } from "./types";

// Huy hiệu Pro Max trên /u/<tên>: cấp độ + ngày của bài kiểm tra trình độ gần nhất không bị gắn cờ. API chỉ gửi khi Max còn
// chạy và hồ sơ công khai, nên không có thì không vẽ gì.
export function VerifiedLevelBadge({ locale, verified }: { locale: Locale; verified?: VerifiedLevel | null }) {
  if (!verified) return null;
  const text = profileStrings(locale).profile;
  return (
    <p className="mt-2 inline-flex items-center gap-1.5 border border-primary/40 bg-primary-light px-2.5 py-1 text-meta font-semibold text-primary" title={text.verifiedLevelNote}>
      <ShieldCheck className="size-3.5" aria-hidden="true" />
      <span>
        {text.verifiedLevel}: {levelLabel(verified.level)} · <time dateTime={verified.verifiedAt}>{formatDate(new Date(verified.verifiedAt), locale)}</time>
      </span>
    </p>
  );
}
