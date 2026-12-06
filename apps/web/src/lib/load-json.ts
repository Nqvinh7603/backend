// JSON tĩnh tải một lần mỗi phiên trang (bảng tìm, dải Học tiếp của Phỏng vấn): nhiều nơi cùng gọi một URL thì dùng chung
// một lần tải. Lỗi mạng trả mảng rỗng và quên lần tải đó, để lần sau thử lại.
const loaded = new Map<string, Promise<unknown[]>>();

export function loadJsonList<T>(url: string): Promise<T[]> {
  let pending = loaded.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((response) => (response.ok ? (response.json() as Promise<unknown[]>) : []))
      .catch(() => {
        loaded.delete(url);
        return [];
      });
    loaded.set(url, pending);
  }
  return pending as Promise<T[]>;
}
