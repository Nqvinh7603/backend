import { describe, expect, it } from "vitest";
import { landMarkerFromCookie, landingBeaconUrl, shouldReportLanding } from "./landing-beacon";
import { LAND_MARKER_COOKIE } from "./source";

describe("landing beacon", () => {
  it("Given sr_land=threads When read Then should report once", () => {
    const marker = landMarkerFromCookie(`${LAND_MARKER_COOKIE}=threads; sr_src=x`);
    expect(marker).toBe("threads");
    expect(shouldReportLanding(marker)).toBe(true);
  });

  it("Given no marker or garbage When read Then do not report", () => {
    expect(shouldReportLanding(landMarkerFromCookie(""))).toBe(false);
    expect(shouldReportLanding(landMarkerFromCookie(`${LAND_MARKER_COOKIE}=---`))).toBe(false);
    expect(shouldReportLanding(null)).toBe(false);
  });

  it("Given api base When building url Then posts to /api/landings", () => {
    expect(landingBeaconUrl("/api")).toBe("/api/landings");
    expect(landingBeaconUrl("https://steelreed.com/api")).toBe("https://steelreed.com/api/landings");
  });
});