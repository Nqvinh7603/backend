import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { StageTitle } from "@/components/page-stage";
import { localePath, type Locale } from "@/lib/i18n";
import { KIND_COVER, PracticeArt } from "./practice-art";
import { HUB_GROUPS, type HubCounts, type HubRow } from "./practice-hub-model";
import { practiceHubStrings } from "./practice-hub-strings";
import "./practice-hub.css";

// Luyện tập (/practice/, 28/12/2026): bảy loại bài trong bốn nhóm, mỗi loại một hàng kẻ mảnh, một nút chính ở đầu trang. Khách thấy link bài mẫu,
// thành viên thấy link danh sách: cả hai có sẵn trong HTML tĩnh và được chọn trước khi vẽ (globals.css .hide-for-guests / .guest-only),
// nên trang không nhảy sau /api/me.
export function PracticeHub({ locale, counts, challengeHref }: { locale: Locale; counts: HubCounts; challengeHref: string }) {
  const text = practiceHubStrings(locale);
  const first = HUB_GROUPS[0].rows[0];
  return (
    <section aria-labelledby="practice-title" className="kinds">
      <div className="kinds-in">
        <StageTitle id="practice-title" title={text.title} lead={text.lead} />
        <div className="mt-6">
          <Link href={localePath(locale, first.samplePath)} prefetch={false} className="ps-action press guest-only">
            {text.startGuest}
          </Link>
          <Link href={localePath(locale, first.listPath)} prefetch={false} className="ps-action press hide-for-guests">
            {text.startMember}
          </Link>
        </div>
        <div className="kinds-groups">
          {HUB_GROUPS.map((group) => (
            <section key={group.key} aria-labelledby={`practice-${group.key}`} className="kinds-group">
              <h2 id={`practice-${group.key}`} className="kinds-name">
                {text.groups[group.key]}
              </h2>
              <ul className="kinds-list">
                {group.rows.map((row) => (
                  <KindRow key={row.key} locale={locale} row={row} count={counts[row.key]} />
                ))}
              </ul>
            </section>
          ))}
        </div>
        <p className="kinds-note">
          {text.challenge} <Link href={challengeHref}>{text.challengeLink}</Link>
        </p>
      </div>
    </section>
  );
}

// Cả hàng bấm được (link ở tên phủ hết hàng). Loại khách không xem được danh sách thì tên dẫn khách tới bài mẫu, không dẫn vào trang đăng nhập.
function KindRow({ locale, row, count }: { locale: Locale; row: HubRow; count: HubCounts[HubRow["key"]] }) {
  const text = practiceHubStrings(locale);
  const copy = text.rows[row.key];
  const list = localePath(locale, row.listPath);
  const sample = localePath(locale, row.samplePath);
  return (
    <li id={`hub-${row.key}`} data-nb-book={KIND_COVER[row.key]} className="kind">
      <PracticeArt kind={row.key} className="kind-art" />
      <div className="min-w-0">
        <h3 className="kind-title">
          {row.isListOpen ? (
            <Link href={list} prefetch={false} className="kind-link">
              {copy.title}
            </Link>
          ) : (
            <>
              <Link href={sample} prefetch={false} className="kind-link guest-only">
                {copy.title}
              </Link>
              <Link href={list} prefetch={false} className="kind-link hide-for-guests">
                {copy.title}
              </Link>
            </>
          )}
        </h3>
        <p className="kind-what">{copy.what}</p>
        <p className="kind-meta">
          <span>{copy.count(count)}</span>
          <span>{copy.time}</span>
        </p>
      </div>
      <Link href={sample} prefetch={false} aria-label={`${text.sample}: ${copy.title}`} className="kind-sample guest-only">
        {text.sample}
      </Link>
      <ArrowRight className="kind-arrow hide-for-guests" aria-hidden="true" />
    </li>
  );
}
