"use client";

import { useEffect } from "react";
import { landMarkerFromCookie, landingBeaconUrl, shouldReportLanding } from "@/features/acquisition/landing-beacon";
import { LAND_MARKER_COOKIE } from "@/features/acquisition/source";

/** Gửi một beacon lượt vào khi proxy vừa gắn sr_land (sr_src vẫn HttpOnly cho đăng ký). Không render gì. */
export function LandingBeacon() {
  useEffect(() => {
    const marker = landMarkerFromCookie(document.cookie);
    if (!shouldReportLanding(marker)) return;
    const url = landingBeaconUrl("/api");
    const body = JSON.stringify({ source: marker });
    const cleared = `${LAND_MARKER_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
    document.cookie = cleared;
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon?.(url, blob)) return;
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
  }, []);
  return null;
}