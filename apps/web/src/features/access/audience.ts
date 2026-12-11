// Ai thấy một tính năng hay một mục menu: chép từ Audience.java. Từ hẹp tới rộng, mỗi nhóm gồm cả các nhóm trước nó
// (OWNER ⊂ STAFF ⊂ MAX ⊂ PRO ⊂ MEMBER ⊂ EVERYONE); OFF là không ai. API mới là nơi quyết (cổng của trang và endpoint);
// ở web chỉ dùng để thu hẹp menu khi quản trị đang "xem với vai trò", và để vẽ màn quản trị.
export const AUDIENCES = ["OFF", "OWNER", "STAFF", "MAX", "PRO", "MEMBER", "EVERYONE"] as const;
export type Audience = (typeof AUDIENCES)[number];

export type Viewer = { signedIn: boolean; owner: boolean; staff: boolean; max: boolean; pro: boolean };

export const GUEST: Viewer = { signedIn: false, owner: false, staff: false, max: false, pro: false };

export function isAudience(value: unknown): value is Audience {
  return typeof value === "string" && (AUDIENCES as readonly string[]).includes(value);
}

export function includes(audience: Audience, viewer: Viewer): boolean {
  switch (audience) {
    case "OFF":
      return false;
    case "OWNER":
      return viewer.owner;
    case "STAFF":
      return viewer.owner || viewer.staff;
    case "MAX":
      return includes("STAFF", viewer) || viewer.max;
    case "PRO":
      return includes("MAX", viewer) || viewer.pro;
    case "MEMBER":
      return viewer.signedIn;
    case "EVERYONE":
      return true;
  }
}

// Đổi từ `from` sang `to` là cho thêm người thấy.
export function widens(from: Audience, to: Audience) {
  return AUDIENCES.indexOf(to) > AUDIENCES.indexOf(from);
}

// Người dùng giao diện đang vẽ (đã áp "xem với vai trò") thành người xem của Audience. Max chỉ biết qua quyền quản trị:
// /api/me không trả hạng Max, nên chỉ gọi hàm này khi cần thu hẹp (xem với vai trò), không để mở rộng. isMax: quản trị đang
// "xem với vai trò" Pro Max (cookie chỉ có tác dụng với phiên quản trị thật, features/access/view-as.ts).
export function viewerOf(user: { role?: string; permissions: string[]; tier?: string; bypass?: boolean } | null, isMax = false): Viewer {
  if (!user) return GUEST;
  const staff = user.permissions.length > 0;
  return { signedIn: true, owner: user.role === "OWNER", staff, max: staff || isMax, pro: staff || isMax || user.tier === "PRO" || Boolean(user.bypass) };
}
