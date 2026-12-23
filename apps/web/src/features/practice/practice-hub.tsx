import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { StageTitle } from "@/components/page-stage";
import { localePath, type Locale } from "@/lib/i18n";
import { HubList } from "./hub-list";
import { HubSpecimen, type SpecimenData } from "./hub-specimens";
import { KIND_COVER, PracticeArt } from "./practice-art";
import type { HubCounts, HubRow } from "./practice-hub-model";
import { practiceHubStrings } from "./practice-hub-strings";
import "./practice-hub.css";

// Luyện tập (/practice/, 23/12/2026): bảy loại bài là bảy bậc thang màu đặc, dễ → khó. Chọn một loại thì thấy ngay một mẩu thật của nó và đúng một nút
// chính. Khách thấy nút mở bài mẫu, thành viên thấy nút mở danh sách: cả hai có sẵn trong HTML tĩnh và được chọn trước khi vẽ
// (globals.css .hide-for-guests / .guest-only), nên trang không nhảy sau /api/me.
export function PracticeHub({ locale, rows, counts, specimens, challengeHref }: { locale: Locale; rows: HubRow[]; counts: HubCounts; specimens: SpecimenData; challengeHref: string }) {
  const text = practiceHubStrings(locale);
  const items = rows.map((row, index) => {
    const copy = text.rows[row.key];
    return {
      key: row.key,
      cover: KIND_COVER[row.key],
      row: (
        <>
          <PracticeArt kind={row.key} className="kind-art" />
          <span className="kind-text">
            <span className="kind-number">{index + 1}</span>
            <span className="kind-title">{copy.title}</span>
            <span className="kind-meta">
              <span>{text.count(counts[row.key].total)}</span>
              <span>{copy.time}</span>
            </span>
          </span>
        </>
      ),
      panel: (
        <>
          <div className="min-w-0">
            <h2 className="kind-name">{copy.title}</h2>
            <p className="kind-what">{copy.what}</p>
            <p className="kind-free">{copy.free(counts[row.key])}</p>
            <div className="kind-actions">
              {/* Khách: bài mẫu. Loại bài khách xem được cả danh sách thì có thêm link chữ tới danh sách. */}
              <Link href={localePath(locale, row.samplePath)} prefetch={false} className="ps-action press guest-only">
                {text.sample}
                <ArrowRight className="size-5" aria-hidden="true" />
              </Link>
              <Link href={localePath(locale, row.listPath)} prefetch={false} className="ps-action press hide-for-guests">
                {text.open}
                <ArrowRight className="size-5" aria-hidden="true" />
              </Link>
              {row.isListOpen && (
                <Link href={localePath(locale, row.listPath)} prefetch={false} className="kind-all guest-only inline-flex">
                  {text.all(counts[row.key].total)}
                </Link>
              )}
            </div>
          </div>
          <div className="min-w-0 text-foreground">
            <HubSpecimen kind={row.key} locale={locale} data={specimens} />
          </div>
        </>
      ),
    };
  });
  return (
    <section aria-labelledby="practice-title" className="kinds">
      <div className="kinds-in">
        <div className="kinds-head">
          <StageTitle id="practice-title" title={text.title} lead={text.lead} />
        </div>
        <HubList items={items} />
        <p className="kinds-note">
          {text.challenge}{" "}
          <Link href={challengeHref}>{text.challengeLink}</Link>
        </p>
      </div>
    </section>
  );
}
