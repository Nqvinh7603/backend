---
title: "Nginx chọn location theo thứ tự nào, và proxy_pass có hay không có dấu / cuối khác nhau gì?"
level: mid
access: free
order: 150
tags: [nginx, routing]
posts: [reverse-proxy-nginx-routing]
related: [reverse-proxy-vs-forward-proxy, nginx-upstream-keepalive-buffering-retry]
---

## Trả lời ngắn

Nginx tìm prefix location khớp dài nhất; dừng ngay nếu có `=` khớp chính xác hoặc prefix dài nhất có `^~`; nếu không, thử các regex (`~`, `~*`) theo thứ tự xuất hiện trong file, regex đầu tiên khớp thắng; không regex nào khớp thì dùng prefix dài nhất đã nhớ. Với `proxy_pass`: không có URI thì path giữ nguyên, có URI (kể cả chỉ `/`) thì phần khớp location được thay bằng URI đó.

## Giải thích sâu

### Thứ tự chọn location

1. `location = /health` — khớp chính xác, dừng ngay.
2. Prefix khớp dài nhất được ghi nhớ; nếu nó có `^~` thì dừng, không xét regex.
3. Regex theo thứ tự trong file; cái đầu tiên khớp thắng (thứ tự quan trọng, không phải độ dài).
4. Không regex nào khớp: dùng prefix ở bước 2.

### proxy_pass và dấu /

```nginx
location /api/ {
    proxy_pass http://be:8080;    # /api/orders -> backend nhận /api/orders
}
location /api/ {
    proxy_pass http://be:8080/;   # /api/orders -> backend nhận /orders
}
```

Hai vế phải đi đôi: `location /api/` với `proxy_pass .../`; nếu viết `location /api` (không `/`) với `proxy_pass .../` thì `/api/orders` thành `//orders`, còn `/apiv2` cũng bị khớp ngoài ý muốn. Trong location regex hoặc khi dùng biến trong `proxy_pass`, Nginx không thay path được; dùng `rewrite` hoặc truyền nguyên URI.

### Kiểm tra cấu hình

`nginx -t` để kiểm tra cú pháp; thêm header debug (`add_header X-Loc api;`) hoặc log `$uri`, `$upstream_addr` để biết location nào xử lý.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "`try_files` dùng khi nào?" — serve SPA: `try_files $uri /index.html;`.
- Ý ghi điểm: khi backend sinh link hoặc redirect, cắt prefix `/api` có thể làm sai URL; cân nhắc giữ prefix và cấu hình context path ở backend.
- `^~` hữu ích cho thư mục static để regex không chiếm mất.
- **Hiểu lầm thường gặp:** location dài nhất luôn thắng; regex khớp trước sẽ thắng prefix không có `^~`.
