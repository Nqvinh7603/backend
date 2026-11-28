---
title: "Reverse proxy khác forward proxy thế nào? Backend sau proxy lấy đúng IP client và scheme ra sao?"
level: junior
access: free
order: 90
tags: [nginx, reverse-proxy, networking]
posts: [reverse-proxy-nginx-routing]
related: [nginx-location-proxy-pass-rules, nginx-upstream-keepalive-buffering-retry]
---

## Trả lời ngắn

Forward proxy đứng phía client, đi ra Internet thay client (proxy công ty, VPN); server chỉ thấy proxy. Reverse proxy đứng phía server, nhận request thay backend rồi chuyển tiếp: kết thúc TLS, load balancing, route theo path, cache, rate limit; client chỉ thấy proxy. Vì backend chỉ thấy IP của proxy, proxy phải gửi kèm `X-Forwarded-For`, `X-Forwarded-Proto`, `X-Forwarded-Host`.

## Giải thích sâu

### Vì sao cần X-Forwarded-*

Không có các header này, backend ghi log và rate limit theo IP proxy, tạo redirect `http://` dù client dùng HTTPS (gây vòng lặp redirect hoặc cookie `Secure` hỏng), sinh link tuyệt đối sai host. Spring Boot 4.2+: `server.request.header.forwarded.strategy=web-server` (dùng `RemoteIpValve` của Tomcat) hoặc `framework`; trước 4.2 là `server.forward-headers-strategy=native`.

```nginx
proxy_set_header Host              $host;
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

### Lấy đúng IP client qua nhiều lớp proxy

`X-Forwarded-For: client, proxy1, proxy2` — mỗi lớp nối thêm IP nó nhìn thấy. Phần tử đầu tiên do client tự gửi được nên **không tin**. Cách đúng: đọc từ phải sang trái, bỏ qua các IP thuộc dải proxy tin cậy của mình; IP đầu tiên không tin cậy là client. Nginx: `set_real_ip_from` + `real_ip_recursive on`; Tomcat: `internalProxies`/`trustedProxies`.

### Reverse proxy hay API gateway

Nginx đủ khi cần một cửa vào với TLS, route theo path, rate limit theo IP. Chọn API gateway (Spring Cloud Gateway, Kong, Envoy) khi cần logic theo API: xác thực JWT, quota theo client, transform request, cấu hình động, quan sát theo route.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: chỉ tin header forwarded khi request thực sự đến từ proxy của mình; nếu backend mở thẳng ra ngoài, kẻ tấn công giả mạo được IP.
- Hỏi tiếp: "Header chuẩn hơn là gì?" — `Forwarded` (RFC 7239), nhưng `X-Forwarded-*` vẫn phổ biến hơn.
- Load balancer L4 không đọc HTTP; muốn giữ IP client thì dùng PROXY protocol.
- **Hiểu lầm thường gặp:** lấy phần tử đầu của `X-Forwarded-For` là IP client; giá trị đó giả mạo được.
