// Giới hạn nhẹ cho khách (chưa đăng nhập) để chép cả site bằng script tốn công, người đọc thật không chạm tới:
// mặc định 120 lượt xem trang / 10 phút / IP, cửa sổ trượt (đếm đúng các lượt trong 10 phút vừa qua).
// Chỉ sống trong bộ nhớ của một tiến trình Next (site chạy một container); khởi động lại thì đếm lại từ đầu.
type Options = { limit?: number; windowMs?: number; maxKeys?: number; now?: () => number };

export type RateDecision = { allowed: boolean; retryAfterSeconds: number };

export function createSlidingWindow({ limit = 120, windowMs = 10 * 60_000, maxKeys = 10_000, now = Date.now }: Options = {}) {
  // Mỗi khoá: các lượt [thời điểm, trọng số] còn trong cửa sổ, cũ nhất trước.
  const hits = new Map<string, { at: number; weight: number }[]>();

  function prune(list: { at: number; weight: number }[], from: number) {
    while (list.length && list[0].at <= from) list.shift();
  }

  return {
    // weight < 1 cho request phụ (prefetch, chuyển trang phía client) để duyệt bình thường không ăn hết hạn mức.
    hit(key: string, weight = 1): RateDecision {
      const t = now();
      const list = hits.get(key) ?? [];
      prune(list, t - windowMs);
      const used = list.reduce((sum, entry) => sum + entry.weight, 0);
      if (used + weight > limit) {
        const retryAfterSeconds = Math.max(1, Math.ceil(((list[0]?.at ?? t) + windowMs - t) / 1000));
        return { allowed: false, retryAfterSeconds };
      }
      list.push({ at: t, weight });
      // Đưa khoá về cuối Map: khi quá maxKeys, xoá khoá lâu không thấy nhất.
      hits.delete(key);
      hits.set(key, list);
      while (hits.size > maxKeys) hits.delete(hits.keys().next().value!);
      return { allowed: true, retryAfterSeconds: 0 };
    },
    // Số khoá đang theo dõi (cho test và để thấy bộ nhớ có giới hạn).
    size: () => hits.size,
  };
}

// IP người xem: site chạy sau Cloudflare Tunnel (container web không mở cổng ra ngoài), nên cf-connecting-ip đáng tin;
// chạy ở máy thì lấy x-forwarded-for / x-real-ip, cuối cùng là một khoá chung.
export function clientIp(headers: Headers) {
  return headers.get("cf-connecting-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip")?.trim() || "unknown";
}
