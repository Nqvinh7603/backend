import Link from "next/link";
import { StageTitle } from "@/components/page-stage";
import { localePath, type Locale } from "@/lib/i18n";
import { KindTile } from "./kind-tile";
import { HUB_ROWS, type HubCounts, type HubRow } from "./practice-hub-model";
import { practiceHubStrings } from "./practice-hub-strings";
import "./practice-hub.css";

// Luyện tập (/practice/): tám loại bài trong tám ô như trang Phỏng vấn, một nút chính ở đầu trang. Khách thấy link bài mẫu,
// thành viên thấy link danh sách: cả hai có sẵn trong HTML tĩnh và được chọn trước khi vẽ (globals.css .hide-for-guests / .guest-only),
// nên trang không nhảy sau /api/me.
export function PracticeHub({ locale, counts, challengeHref }: { locale: Locale; counts: HubCounts; challengeHref: string }) {
  const text = practiceHubStrings(locale);
  const first = HUB_ROWS[0];
  return (
    <section aria-labelledby="practice-title" className="kinds">
      <div className="kinds-in">
        <StageTitle id="practice-title" title={text.title} lead={text.lead} />
        <div className="mt-5">
          <Link href={localePath(locale, first.samplePath)} prefetch={false} className="ps-action press guest-only">
            {text.startGuest}
          </Link>
          <Link href={localePath(locale, first.listPath)} prefetch={false} className="ps-action press hide-for-guests">
            {text.startMember}
          </Link>
        </div>
        <ul className="hub-tiles kinds-tiles">
          {HUB_ROWS.map((row) => (
            <HubTile key={row.key} locale={locale} row={row} count={counts[row.key]} />
          ))}
        </ul>
        <p className="kinds-note">
          {text.challenge} <Link href={challengeHref}>{text.challengeLink}</Link>
        </p>
      </div>
    </section>
  );
}

// Cả ô bấm được. Loại khách không xem được danh sách thì ô dẫn khách tới bài mẫu, không dẫn vào trang đăng nhập.
function HubTile({ locale, row, count }: { locale: Locale; row: HubRow; count: HubCounts[HubRow["key"]] }) {
  const text = practiceHubStrings(locale);
  const copy = text.rows[row.key];
  const list = localePath(locale, row.listPath);
  return (
    <KindTile kind={row.key} id={`hub-${row.key}`}>
      <h2 className="tt-title">
        {row.isListOpen ? (
          <Link href={list} prefetch={false} className="kind-link">
            {copy.title}
          </Link>
        ) : (
          <>
            <Link href={localePath(locale, row.samplePath)} prefetch={false} className="kind-link guest-only">
              {copy.title}
            </Link>
            <Link href={list} prefetch={false} className="kind-link hide-for-guests">
              {copy.title}
            </Link>
          </>
        )}
      </h2>
      <p className="tt-note">{copy.what}</p>
      <p className="tt-count">
        <span className="tt-number">{count.total}</span>
        <span className="tt-unit">{copy.unit}</span>
      </p>
      {row.isListOpen ? (
        <p className="hub-learned">{copy.free(count.free)}</p>
      ) : (
        <p className="hub-learned">
          <span className="guest-only">{text.sample}</span>
          <span className="hide-for-guests">{copy.free(count.free)}</span>
        </p>
      )}
    </KindTile>
  );
}
