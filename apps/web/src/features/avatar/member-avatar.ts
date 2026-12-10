import { STAGE_THEMES } from "@/features/posts/covers";

// Ảnh đại diện mặc định khi thành viên chưa có ảnh (chủ dự án chốt 09/12/2026, phương án "chữ cái đầu"):
// chữ cái đầu của TÊN (tiếng Việt: từ cuối, "Nguyễn Mậu Thành" → "T"), giữ dấu (Đ, Á, Ý), chữ trắng trên một trong
// tám màu chặng lộ trình (DESIGN.md, STAGE_THEMES), chọn cố định theo id người dùng. Mọi màu đạt ≥ 4.5:1 với chữ trắng.

export const AVATAR_COLORS: readonly string[] = Object.values(STAGE_THEMES).map((theme) => theme.bg);

const FIRST_CHAR = /[\p{L}\p{N}]/u;

function firstChar(text: string) {
  // NFC trước: "A" + dấu sắc tách rời (NFD) phải thành một ký tự "Á", không rơi dấu.
  return text.normalize("NFC").match(FIRST_CHAR)?.[0];
}

// Tên → chữ cái đầu của từ cuối (tên gọi). Không có tên thì lấy chữ đầu của phần trước @ trong email; không có gì thì "?".
export function avatarInitial(name?: string | null, email?: string | null) {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const fromName = words.length ? (firstChar(words[words.length - 1]) ?? firstChar(words.join(" "))) : undefined;
  const fromEmail = email ? firstChar(email.split("@")[0]) : undefined;
  const char = fromName ?? fromEmail;
  return char ? char.toLocaleUpperCase("vi") : "?";
}

// FNV-1a 32 bit: cùng id → cùng màu ở mọi máy, mọi lần tải.
function hash(key: string) {
  let h = 0x811c9dc5;
  for (const ch of key) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Khoá: id người dùng; nơi API không trả id (bảng xếp hạng, hồ sơ công khai) thì username / tên.
export function avatarColor(key: string | number | null | undefined) {
  return AVATAR_COLORS[hash(String(key ?? "")) % AVATAR_COLORS.length];
}
