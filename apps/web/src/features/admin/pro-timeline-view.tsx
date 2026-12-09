"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { formatProLastDay } from "@/lib/pro-expiry";
import type { Locale } from "@/lib/i18n";
import { proStrings } from "./pro-strings";
import { timelinePath, timelineSummary, type AccessTimeline, type MaxLaunch } from "./pro-timeline";
import { errorMessage, useResource } from "./use-resource";

// Ngăn chi tiết người dùng: một dòng tóm tắt "Max đến X, sau đó Pro N ngày đến Y" (lỗi hay đang tải thì không hiện gì,
// danh sách kỳ Pro bên dưới vẫn đủ thông tin).
export function ProTimelineLine({ locale, userId }: { locale: Locale; userId: number }) {
  const text = proStrings(locale);
  const { data } = useResource<AccessTimeline>(timelinePath(userId));
  if (!data) return null;
  return <p className="mb-2 text-ui font-semibold text-foreground">{timelineSummary(text, locale, data)}</p>;
}

// Cài đặt › Gói: công tắc ra mắt Pro Max. Ai có members.approve đều xem được; chỉ chủ site bật / tắt (API trả 403 với người khác).
export function MaxLaunchSection({ locale }: { locale: Locale }) {
  const text = proStrings(locale);
  const { data, error, reload } = useResource<MaxLaunch>("/admin/pro/max-launch");
  const [state, setState] = useState<{ isBusy: boolean; error?: string }>({ isBusy: false });
  const day = (iso: string) => formatProLastDay(locale, iso);
  async function toggle(enabled: boolean) {
    setState({ isBusy: true });
    try {
      await api("/admin/pro/max-launch", { method: "PUT", body: { enabled } });
      setState({ isBusy: false });
      reload();
    } catch (cause) {
      setState({ isBusy: false, error: errorMessage(cause) });
    }
  }
  return (
    <section aria-labelledby="max-launch" className="border border-border bg-card p-5">
      <h3 id="max-launch" className="text-item text-foreground">
        {text.maxLaunchTitle}
      </h3>
      {error && <p role="alert" className="mt-1 text-ui text-destructive">{error}</p>}
      {data && (
        <>
          <p className="mt-1 text-ui text-muted-foreground">
            {!data.enabled ? text.maxLaunchOff : data.launchedAt && data.offerEndsAt ? text.maxLaunchOn(day(data.launchedAt), day(data.offerEndsAt)) : text.maxLaunchOnNoOffer}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant={data.enabled ? "outline" : "default"} disabled={state.isBusy} onClick={() => void toggle(!data.enabled)}>
              {data.enabled ? text.maxLaunchToggleOff : text.maxLaunchToggleOn}
            </Button>
            <p className="text-meta text-muted-foreground">{text.maxLaunchOwnerOnly}</p>
          </div>
          {state.error && <p role="alert" className="mt-2 text-ui text-destructive">{state.error}</p>}
        </>
      )}
    </section>
  );
}
