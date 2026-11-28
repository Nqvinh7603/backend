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

Nginx tìm **prefix location khớp dài nhất**; dừng ngay nếu có **`=` khớp chính xác** hoặc prefix dài nhất có **`^~`**; nếu không, thử các **regex** (`~`, `~*`) **theo thứ tự trong file**, regex đầu tiên khớp thắng; không regex nào khớp thì dùng prefix dài nhất. `proxy_pass` **không có URI** thì path giữ nguyên, **có URI** (kể cả chỉ `/`) thì phần khớp location bị thay bằng URI đó.

## 1. Thứ tự chọn location?

1. `location = /health`: khớp chính xác, **dừng ngay**.
2. Prefix khớp **dài nhất** được ghi nhớ; có `^~` thì dừng, không xét regex.
3. **Regex theo thứ tự trong file**; cái đầu tiên khớp thắng (thứ tự quan trọng, không phải độ dài).
4. Không regex nào khớp: dùng prefix ở bước 2.

## 2. `proxy_pass` và dấu `/`

```nginx
location /api/ { proxy_pass http://be:8080;  }  # /api/orders → backend nhận /api/orders
location /api/ { proxy_pass http://be:8080/; }  # /api/orders → backend nhận /orders
```

- Hai vế phải **đi đôi**: `location /api/` với `proxy_pass .../`.
- Viết `location /api` (thiếu `/`) với `proxy_pass .../` thì `/api/orders` thành **`//orders`**, còn `/apiv2` cũng bị khớp ngoài ý muốn.
- Location regex hoặc `proxy_pass` có biến: Nginx **không thay path** được; dùng `rewrite` hoặc truyền nguyên URI.

## 3. Kiểm tra cấu hình thế nào?

- `nginx -t` kiểm cú pháp.
- Header debug (`add_header X-Loc api;`) hoặc log `$uri`, `$upstream_addr` để biết **location nào xử lý**.

## Tóm tắt

- `=` → prefix dài nhất (`^~` dừng) → regex theo thứ tự → prefix.
- `proxy_pass` có URI thì thay phần khớp; không có thì giữ path.
- Dấu `/` ở location và proxy_pass phải đi đôi.
- `nginx -t` và header debug để kiểm.

## Câu hỏi nối tiếp

- **`try_files` dùng khi nào?** Serve SPA: `try_files $uri /index.html;`.
- **`^~` có ích ở đâu?** Thư mục static, để regex (ví dụ `~* \.php$`) không chiếm mất.
- **Bẫy:** "Location dài nhất luôn thắng." Regex khớp trước sẽ thắng prefix không có `^~`.

::::deep[Cắt prefix `/api` có thể làm sai link]
Khi backend tự sinh link tuyệt đối hoặc redirect (`Location: /login`), cắt prefix `/api` ở Nginx làm backend không biết mình đang ở dưới `/api`, nên link trả về thiếu prefix và hỏng. Hai cách: **giữ prefix** và cấu hình context path ở backend (`server.servlet.context-path=/api`), hoặc truyền `X-Forwarded-Prefix` và bật xử lý forwarded headers (`server.forward-headers-strategy=framework`).
::::
