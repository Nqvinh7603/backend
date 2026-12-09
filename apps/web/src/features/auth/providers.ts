// Nhà cung cấp đăng nhập đang bật (GET /api/auth/providers). GitHub chỉ bật khi API có GITHUB_CLIENT_ID và
// GITHUB_CLIENT_SECRET: trước đó nút GitHub không hiện. Hỏi một lần mỗi trang; lỗi mạng thì coi như tắt và lần sau hỏi lại.

export type AuthProviders = { google: boolean; github: boolean };

const OFF: AuthProviders = { google: true, github: false };

let request: Promise<AuthProviders> | null = null;

export function parseProviders(body: unknown): AuthProviders {
  const value = (body ?? {}) as { github?: unknown };
  return { google: true, github: value.github === true };
}

export function authProviders(fetcher: typeof fetch = fetch): Promise<AuthProviders> {
  request ??= fetcher("/api/auth/providers", { headers: { Accept: "application/json" }, credentials: "same-origin" })
    .then(async (response) => {
      if (!response.ok) throw new Error(String(response.status));
      return parseProviders(await response.json());
    })
    .catch(() => {
      request = null;
      return OFF;
    });
  return request;
}

// Chỉ cho test: quên câu trả lời đã nhớ.
export function forgetAuthProviders() {
  request = null;
}
