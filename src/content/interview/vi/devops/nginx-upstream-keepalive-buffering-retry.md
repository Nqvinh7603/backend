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

Bật keepalive tới upstream để tái dùng kết nối (cần `keepalive N`, `proxy_http_version 1.1`, xoá header `Connection`). Tắt buffering cho SSE/streaming. Chỉ cho proxy retry khi an toàn: lỗi kết nối trước khi gửi thì retry được, timeout sau khi đã gửi thì chỉ với request idempotent. Và nhớ Nginx open source phân giải tên upstream một lần lúc start/reload, nên backend đổi IP là ra 502.

## Giải thích sâu

### Keepalive

```nginx
upstream backend {
    server app1:8080 max_fails=3 fail_timeout=10s;
    server app2:8080;
    keepalive 32;               # số connection rảnh giữ lại mỗi worker
}
location / {
    proxy_pass http://backend;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
}
```

Mặc định Nginx dùng HTTP/1.0 và `Connection: close` tới upstream, mỗi request một kết nối TCP mới: tốn CPU, tăng latency, cạn port (TIME_WAIT). Idle timeout keepalive của Nginx phải ngắn hơn của backend để không gửi vào kết nối backend vừa đóng.

### Buffering và SSE

`proxy_buffering on` (mặc định) gom response vào buffer rồi mới gửi, giải phóng backend nhanh với client chậm, nhưng làm SSE đến theo cục lớn. Tắt cho location đó (`proxy_buffering off;`) hoặc backend gửi `X-Accel-Buffering: no`; tăng `proxy_read_timeout` cho kết nối dài.

### Retry

`proxy_next_upstream error timeout` thử server khác. Từ 1.9.13 Nginx mặc định không retry POST/PATCH/LOCK đã gửi (`non_idempotent` mới bật), vì backend có thể đã xử lý rồi. Giới hạn `proxy_next_upstream_tries` để tránh khuếch đại tải khi cả cụm đang quá tải.

### DNS và container

Backend trong Docker deploy lại có IP mới, Nginx vẫn giữ IP cũ. Sửa: trỏ tới tên có IP ổn định (Kubernetes Service), hoặc `resolver` + biến trong `proxy_pass`, hoặc tham số `resolve` trong `upstream` (open source từ 1.27.3), hoặc reload Nginx trong quy trình deploy.

## Mẹo trả lời / Câu hỏi nối tiếp

- Thuật toán cân bằng: round robin mặc định, `least_conn` cho request dài không đều, `hash` cho sticky.
- Passive health check (`max_fails`) có sẵn; active health check cần Nginx Plus hoặc HAProxy/Envoy.
- Ý ghi điểm: retry ở proxy cộng retry ở client và service có thể nhân tải lên nhiều lần (retry storm).
- **Hiểu lầm thường gặp:** `keepalive` trong `upstream` là số kết nối tối đa; đó là số kết nối rảnh được giữ trong cache mỗi worker.
