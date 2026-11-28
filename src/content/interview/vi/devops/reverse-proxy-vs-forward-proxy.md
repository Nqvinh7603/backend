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

**Forward proxy** đứng **phía client**, đi ra Internet thay client (proxy công ty, VPN); server chỉ thấy proxy. **Reverse proxy** đứng **phía server**, nhận request thay backend rồi chuyển tiếp: kết thúc TLS, load balancing, route theo path, cache, rate limit; client chỉ thấy proxy. Backend chỉ thấy IP proxy, nên proxy phải gửi **`X-Forwarded-For`, `X-Forwarded-Proto`, `X-Forwarded-Host`**.

## 1. Thiếu X-Forwarded-* thì sao?

- Log và rate limit theo **IP proxy**, không theo client.
- Tạo redirect **`http://`** dù client dùng HTTPS: vòng lặp redirect, cookie `Secure` hỏng.
- Sinh link tuyệt đối **sai host**.

```nginx
proxy_set_header Host              $host;
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

Spring Boot **4.2+**: `server.request.header.forwarded.strategy=web-server` (dùng `RemoteIpValve` của Tomcat) hoặc `framework`; trước 4.2 là `server.forward-headers-strategy=native`.

## 2. Lấy đúng IP client qua nhiều lớp proxy?

```text
X-Forwarded-For: client, proxy1, proxy2   // mỗi lớp nối thêm IP nó thấy
```

- Phần tử đầu **client tự gửi được** → **không tin**.
- Đọc **từ phải sang trái**, bỏ các IP thuộc dải proxy tin cậy; IP đầu tiên không tin cậy là client.
- Nginx: `set_real_ip_from` + `real_ip_recursive on`; Tomcat: `internalProxies`/`trustedProxies`.

## 3. Reverse proxy hay API gateway?

| | Reverse proxy (Nginx) | API gateway (Spring Cloud Gateway, Kong, Envoy) |
|---|---|---|
| Đủ khi | Một cửa vào, TLS, route theo path, rate limit theo IP | Logic theo API |
| Thêm được | | Xác thực JWT, quota theo client, transform request, cấu hình động, quan sát theo route |

## Tóm tắt

- Forward proxy thay client; reverse proxy thay server.
- Reverse proxy gửi X-Forwarded-* để backend biết client thật.
- Đọc X-Forwarded-For từ phải, bỏ proxy tin cậy.
- Cần logic theo API thì lên API gateway.

## Câu hỏi nối tiếp

- **Header chuẩn hơn?** `Forwarded` (RFC 7239), nhưng `X-Forwarded-*` vẫn phổ biến hơn.
- **Load balancer L4 giữ IP client thế nào?** L4 không đọc HTTP; dùng **PROXY protocol**.
- **Bẫy:** "Phần tử đầu của `X-Forwarded-For` là IP client." Giá trị đó giả mạo được.

::::deep[Chỉ tin header forwarded từ proxy của mình]
Bật xử lý forwarded headers khi backend **mở thẳng ra Internet** là mở cửa cho giả mạo: kẻ tấn công gửi `X-Forwarded-For: 1.2.3.4` để né rate limit, hoặc `X-Forwarded-Proto: https` để qua kiểm tra HTTPS. Backend chỉ nên nhận traffic từ proxy (network policy, security group), và cấu hình danh sách proxy tin cậy rõ ràng.
::::

::::deep[Hai loại proxy đặt cạnh nhau]
| Tiêu chí | Forward proxy | Reverse proxy |
|---|---|---|
| Đứng về phía | Client | Server |
| Ai cấu hình | Người dùng, IT công ty | Đội vận hành dịch vụ |
| Client có biết | Có, phải cấu hình proxy | Không, tưởng đang nói chuyện với server |
| Che giấu | IP của client | IP và cấu trúc của backend |
| Dùng để | Lọc web, kiểm soát đi ra, ẩn danh, VPN | TLS termination, cân bằng tải, cache, nén, WAF |
| Ví dụ | Squid, proxy công ty, egress proxy trong cluster | Nginx, HAProxy, Envoy, Cloudflare |

Backend cũng hay cần **forward proxy cho chiều đi ra**: mọi lời gọi tới API bên thứ ba qua một egress proxy để có IP cố định cho đối tác whitelist và để chặn gọi ra domain lạ.
::::
