# SteelReed (steelreed.com)

Sổ tay kỹ thuật cá nhân. Astro trên Cloudflare Workers.

## Viết bài mới

```bash
npm run new -- "Tiêu đề bài viết"
```

Lệnh này tạo file trong `src/content/posts/vi/` với `draft: true`. Viết xong thì điền `description`, `tags`, xoá dòng `draft`, rồi chạy `npm run deploy` để đăng lên site.

Bản dịch tiếng Anh phải dùng đúng slug của bài gốc:

```bash
npm run new -- "Post title" en slug-cua-bai-goc
```

`src/content/posts/vi/mau-bai-viet.md` là bài nháp để thử hiển thị; cách viết ở `src/content/posts/README.md`. Tag viết thường, nối bằng dấu gạch ngang.

### Bài trong series ôn tập

Bài thuộc lộ trình backend có thêm frontmatter để hiện đúng chỗ trên roadmap và trang Ôn tập:

```yaml
area: database        # một khu vực trong src/lib/taxonomy.ts
level: mid            # junior | mid | senior
kind: concept         # concept | til | practice
series: backend-fundamentals
tags: [isolation-level, mvcc]   # từ khoá chi tiết
```

Trong bài, đoạn cần ôn lại viết thành khối có loại. Trang `/review/` tự gom các khối này từ mọi bài:

```md
:::tradeoff[Offset vs keyset pagination]{level=senior}
Nội dung Markdown, có thể có code và bảng.
:::
```

Loại khối: `tradeoff`, `pitfall` (edge case), `til` (kiến thức mới), `interview` (bắt buộc có `level`, hiện gập sẵn để tự trả lời). Gắn bài vào chủ đề trên roadmap ở `src/data/roadmap.ts`.

Chạy `npm run check:posts` trước khi deploy: lệnh này kiểm tra khối đóng mở đúng, tiêu đề không trùng, và bản vi với bản en có cùng số khối mỗi loại.

## Chạy và deploy

```bash
npm run dev
npm run build
npm run deploy
```
