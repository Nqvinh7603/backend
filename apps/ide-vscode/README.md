# SteelReed – Java Interview Practice

Làm bài tập code Java backend của [steelreed.com](https://steelreed.com) ngay trong VS Code.
Practise the Java backend code exercises from [steelreed.com](https://steelreed.com) inside VS Code.

<!-- Screenshot: exercise list + task panel + results (add before publishing) -->

## Tiếng Việt

**Bắt đầu**
1. Vào [steelreed.com/me/ide](https://steelreed.com/me/ide/), bấm **Tạo token** và chép token (chỉ hiện một lần).
2. Trong VS Code mở thanh **SteelReed** bên trái, bấm **Đăng nhập** rồi dán token.
3. Chọn một bài: file `Main.java` mở bên trái, đề bài bên phải.
4. **Ctrl+Enter** (macOS: **⌘+Enter**) chạy ví dụ, **Ctrl+Shift+Enter** nộp bài để chấm toàn bộ test.

**Có gì**
- Danh sách bài theo chủ đề, đánh dấu bài đã giải.
- Đề, ví dụ và gợi ý hiện cạnh code.
- Lỗi biên dịch gạch đỏ đúng dòng; kết quả từng test kèm đầu vào, kết quả đúng và output của bạn.
- Code nằm trong `~/SteelReed/<bài>/Main.java`, không bao giờ bị ghi đè khi mở lại.

**Quyền dùng:** ai có tài khoản cũng xem được đề. Chạy và nộp giống trên web: bài miễn phí ai cũng chạy được, bài Pro cần gói Pro.

**Bảo mật:** token lưu trong kho bí mật của VS Code, chỉ dùng được cho bài tập code, hết hạn sau 90 ngày và thu hồi được ở trang /me/ide.

## English

**Getting started**
1. Open [steelreed.com/me/ide](https://steelreed.com/me/ide/), click **Create token** and copy it (shown once).
2. In VS Code open the **SteelReed** view, click **Sign in** and paste the token.
3. Pick an exercise: `Main.java` opens on the left, the task on the right.
4. **Ctrl+Enter** (macOS **⌘+Enter**) runs the examples, **Ctrl+Shift+Enter** submits against every test.

**Access:** anyone with an account can read the tasks. Running follows the website: free exercises for every member, Pro exercises need Pro.

**Security:** the token is kept in VS Code's secret storage, works only for code exercises, expires after 90 days and can be revoked on /me/ide.

## Settings

| Setting | Default | |
|---|---|---|
| `steelreed.baseUrl` | `https://steelreed.com` | Server address |
| `steelreed.workspaceFolder` | `~/SteelReed` | Where exercise files are created |

## Development

```bash
npm install
npm run typecheck && npm test   # unit tests: API client (mock HTTP server), formatting, paths
npm run build                   # dist/extension.js (esbuild)
npm run package                 # dist/steelreed.vsix
```

Press **F5** in this folder (with a `launch.json` of type `extensionHost`) to try it in an Extension Development Host. Point `steelreed.baseUrl` at a local API to test against a dev server.

Code layout: `src/api.ts` (HTTP client, no `vscode` import), `src/format.ts` and `src/pages.ts` (result/task HTML, no scripts, strict CSP), `src/paths.ts` (exercise files), `src/tree.ts` (exercise list), `src/extension.ts` (commands and wiring). UI strings: `package.nls*.json` (manifest) and `l10n/bundle.l10n.vi.json` (runtime, English is the source).
