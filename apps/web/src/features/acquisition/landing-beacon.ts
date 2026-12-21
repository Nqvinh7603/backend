import { cleanRef, LAND_MARKER_COOKIE } from "./source";

/** Đọc marker sr_land từ document.cookie (chỉ trên trình duyệt). */
export function landMarkerFromCookie(cookieHeader: string): string | null {
  for (const part of cookieHeader.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === LAND_MARKER_COOKIE) {
      const value = decodeURIComponent(rest.join("="));
      return cleanRef(value);
    }
  }
  return null;
}

/** Một lượt vào được đếm khi còn marker hợp lệ (chưa gửi beacon cho nguồn này). */
export function shouldReportLanding(marker: string | null | undefined): marker is string {
  return marker != null && marker.length > 0;
}

export function landingBeaconUrl(apiBase: string): string {
  const base = apiBase.replace(/\/$/, "");
  return `${base}/landings`;
}