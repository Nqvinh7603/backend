import { PageBody } from "@/components/page-header";
import type { Locale } from "@/lib/i18n";
import { DuelRoom } from "./duel-room";
import { duelStrings } from "./strings";

export function DuelRoomRoute({ locale, code }: { locale: Locale; code: string }) {
  return (
    <PageBody className="max-w-[44rem]">
      <h1 className="sr-only">{duelStrings(locale).roomTitle}</h1>
      <DuelRoom key={code} locale={locale} code={code} />
    </PageBody>
  );
}
