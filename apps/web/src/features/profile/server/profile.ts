import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { usernameError } from "../username";
import type { PublicProfile } from "../types";

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:8080";

// Hồ sơ công khai, đọc từ API trên server và cache một phút (API cũng cache số liệu 10 phút trong profile_stats).
// Riêng tư, bị khoá hay không tồn tại đều là null (trang trả 404). Lỗi mạng / 5xx thì ném ra, không cache kết quả rỗng.
export async function getPublicProfile(username: string): Promise<PublicProfile | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 600 });
  cacheTag(`profile:${username}`);
  if (usernameError(username)) return null;
  const response = await fetch(`${API_ORIGIN}/api/profiles/${encodeURIComponent(username)}`, { headers: { Accept: "application/json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`profile ${username}: HTTP ${response.status}`);
  return (await response.json()) as PublicProfile;
}
