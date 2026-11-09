# blog.vinhnq.com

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

`src/content/posts/vi/mau-bai-viet.md` là bài mẫu cho code, sơ đồ Mermaid và bảng. Tag viết thường, nối bằng dấu gạch ngang.

## Chạy và deploy

```bash
npm run dev
npm run build
npm run deploy
```
