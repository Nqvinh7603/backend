---
title: "Cấu hình Nginx upstream cho production: keepalive, buffering, retry và DNS cần lưu ý gì?"
level: senior
access: pro
order: 220
tags: [nginx, load-balancing, performance]
posts: [reverse-proxy-nginx-routing]
related: [reverse-proxy-vs-forward-proxy, nginx-location-proxy-pass-rules, zero-downtime-rolling-update-graceful-shutdown]
---

## Trả lời ngắn

Bật **keepalive tới upstream** để tái dùng kết nối (cần `keepalive N`, `proxy_http_version 1.1`, xoá header `Connection`). **Tắt buffering** cho SSE/streaming. Chỉ cho proxy **retry khi an toàn**: lỗi kết nối trước khi gửi thì được, timeout sau khi đã gửi thì chỉ với request idempotent. Nhớ: Nginx open source **phân giải tên upstream một lần** lúc start/reload, nên backend đổi IP là ra 502.

## 1. Bật keepalive thế nào?

```nginx
upstream backend {
    server app1:8080 max_fails=3 fail_timeout=10s;
    server app2:8080;
    keepalive 32;                  # số connection RẢNH giữ lại mỗi worker
}
location / {
    proxy_pass http://backend;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
}
```

- Mặc định Nginx dùng **HTTP/1.0 + `Connection: close`** tới upstream: mỗi request một kết nối TCP mới, tốn CPU, tăng latency, **cạn port** (TIME_WAIT).
- Idle timeout keepalive của Nginx phải **ngắn hơn của backend**, để không gửi vào kết nối backend vừa đóng.

## 2. Buffering làm hỏng SSE ra sao?

- `proxy_buffering on` (mặc định) gom response vào buffer rồi mới gửi: giải phóng backend nhanh với client chậm.
- Nhưng làm **SSE đến theo cục lớn**.
- Sửa: `proxy_buffering off;` cho location đó, hoặc backend gửi `X-Accel-Buffering: no`; tăng `proxy_read_timeout` cho kết nối dài.

## 3. Retry ở proxy khi nào an toàn?

- `proxy_next_upstream error timeout` thử server khác.
- Từ **1.9.13**, Nginx mặc định **không retry POST/PATCH/LOCK đã gửi** (phải bật `non_idempotent`), vì backend có thể đã xử lý.
- Giới hạn `proxy_next_upstream_tries` để không khuếch đại tải khi cả cụm quá tải.

## 4. Backend đổi IP thì sao?

Container deploy lại có IP mới, Nginx vẫn giữ IP cũ. Sửa bằng một trong:

- Trỏ tới tên có **IP ổn định** (Kubernetes Service).
- `resolver` + biến trong `proxy_pass`.
- Tham số **`resolve`** trong `upstream` (open source từ **1.27.3**).
- Reload Nginx trong quy trình deploy.

## Tóm tắt

- Keepalive: `keepalive N` + HTTP/1.1 + xoá `Connection`.
- Tắt buffering cho SSE.
- Không retry request không idempotent; giới hạn số lần thử.
- Tên upstream chỉ phân giải lúc start, trừ khi dùng `resolve`.

## Câu hỏi nối tiếp

- **Thuật toán cân bằng nào?** Round robin mặc định, `least_conn` cho request dài không đều, `hash` cho sticky.
- **Health check?** Passive (`max_fails`) có sẵn; active cần Nginx Plus hoặc HAProxy/Envoy.
- **Bẫy:** "`keepalive` trong `upstream` là số kết nối tối đa." Đó là số kết nối **rảnh** được giữ trong cache mỗi worker.

::::deep[Retry ở nhiều tầng nhân tải lên]
Proxy retry 2 lần, client retry 3 lần, service gọi tiếp retry 3 lần: một request lỗi có thể thành 18 lời gọi xuống tầng dưới, đúng lúc tầng đó đang yếu (retry storm). Chọn **một tầng** chịu trách nhiệm retry (thường là gần lỗi nhất), các tầng khác chỉ fail fast, và giới hạn bằng retry budget.
::::
