---
title: "Reverse proxy với Nginx: routing theo path và các header X-Forwarded"
description: "Dựng reverse proxy Nginx route /, /api, /blog tới ba service bằng Docker Compose và chạy thử: location chọn khối thế nào, quy tắc dấu / của proxy_pass, header X-Forwarded và khi nào được tin, cấu hình production như timeout, keepalive, buffering, retry."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [nginx, reverse-proxy, proxy-pass, x-forwarded-for, path-routing]
---

:::summary
```mermaid
flowchart LR
  C["Client"] --> P["Nginx :80"]
  P -- "/" --> FE["Frontend :8000"]
  P -- "/api/..." --> BE["Backend :8080"]
  P -- "/blog/... (cắt prefix)" --> BL["Blog :9000"]
```

- Reverse proxy đứng phía server: client thấy một địa chỉ, proxy route theo path.
- `location`: `=` khớp là dừng; prefix dài nhất được nhớ, nhưng regex thắng nó, trừ khi prefix có `^~`.
- `proxy_pass` không URI: path đi nguyên; có URI (dù chỉ `/`): phần khớp location bị thay.
- `proxy_set_header` ở location con làm mất toàn bộ header khai báo ở `server`.
- Bẫy số 1: lấy phần tử đầu của `X-Forwarded-For` làm IP client; phải đọc từ phải sang.

**Đọc tiếp nếu:** bạn sắp đặt Nginx trước vài service, hoặc backend nhận path `//orders`.
:::

::::sheet
### Reverse proxy là gì
**Reverse proxy** đứng phía server: client chỉ thấy một địa chỉ, proxy đọc path rồi chuyển tới đúng service. Forward proxy thì đứng phía client.

```mermaid
flowchart TD
  C["Client"] --> P["Nginx :80"]
  P -->|"/api/..."| BE["Backend :8080"]
  P -->|"/blog/, /content/"| BL["Blog :9000"]
  P -->|"còn lại"| FE["Frontend :8000"]
```

### Nginx chọn location nào
Nhớ **prefix dài nhất** khớp, nhưng **regex** (xét theo thứ tự file) thắng nó, trừ khi prefix có `^~`. `=` khớp chính xác thì dừng ngay.

| Khai báo | Ý nghĩa |
| --- | --- |
| `location = /healthz` | Chỉ đúng `/healthz` |
| `location ^~ /static/` | Prefix, thắng cả regex |
| `location ~* \.(png)$` | Regex, xét theo thứ tự |
| `location /api/` | Prefix thường |

### proxy_pass giữ hay cắt path
Không có URI thì path đi **nguyên**; có URI (dù chỉ `/`) thì phần khớp location **bị thay**. Location và URI phải cùng có hoặc cùng không có `/` cuối.

| location → proxy_pass | Backend nhận |
| --- | --- |
| `/api/` → `http://backend` | `/api/orders` |
| `/blog/` → `http://blog:9000/` | `/posts/1` |
| `/api` → `http://be:8080/` | `//orders`, `/apiv2` thành `/v2` |

### Tin X-Forwarded-For tới đâu
Proxy **nối thêm** IP nó thấy vào giá trị client gửi. Phần tử đầu là do client tự khai, nên đọc **từ phải sang**, bỏ qua IP proxy của mình.

```text
Client gửi:   X-Forwarded-For: 6.6.6.6
Backend nhận: 6.6.6.6, 172.22.0.1
IP thật:      172.22.0.1 (phải sang trái)
Nginx:        set_real_ip_from + real_ip_recursive
Spring:       forwarded.strategy=web-server
```

### Mặc định cần đổi cho production
Mặc định của Nginx hợp web tĩnh, không hẳn hợp API.

- Keepalive ở nginx trước 1.29.7 cần đủ ba dòng: `keepalive`, HTTP 1.1, `Connection ""`.
- SSE: `proxy_buffering off`, nếu không client nhận cả cục.
- Không retry POST; giới hạn số lần retry.
- DNS upstream phân giải một lần lúc start: 502 sau redeploy.

### Ghi nhớ
- `location /api` không `/` cuối khớp cả `/apiv2`.
- `proxy_set_header` ở location con xoá hết header của `server`.
- Thiếu header forwarded: app sau TLS sinh link `http://`.
- API thường giữ prefix; cắt prefix làm redirect đi lạc.
### Điểm phỏng vấn
- Reverse khác forward proxy? → Reverse đứng phía server, forward đứng phía client.
- Lấy đúng IP client thế nào? → Đọc XFF từ phải, bỏ qua proxy của mình.
- SSE nhận event từng cục? → `proxy_buffering` mặc định bật; tắt cho location đó.
### Lỗi thường gặp
- Lấy phần tử đầu `X-Forwarded-For`: ai cũng giả được IP, vượt rate limit.
- Một regex `.png` cướp request của `location /api/`.
- Bật retry `non_idempotent`: đơn hàng có thể bị tạo hai lần.
::::

## 1. Vấn đề

Cấu hình `location /api { proxy_pass http://be:8080/; }`. Backend nhận `//orders` cho `/api/orders`, và `/apiv2` lọt vào backend thành `/v2`. Rate limit theo IP đọc phần tử đầu của `X-Forwarded-For`, nên client gửi kèm `X-Forwarded-For: 6.6.6.6` là vượt giới hạn.

## 2. Ý chính

Reverse proxy như **lễ tân toà nhà**: khách biết một cửa, lễ tân đọc tên phòng (path) rồi dẫn lên đúng tầng, và chỉ tin ghi chú "khách từ đâu tới" do chính lễ tân viết. **Forward proxy** đứng phía client; **load balancer** là reverse proxy chia tải giữa bản sao của cùng một service; **API gateway** thêm auth token, quota theo client.

**`location` chọn khối nào?** Nginx nhớ **prefix dài nhất** khớp (thứ tự viết không quan trọng); `location = /path` khớp chính xác thì dừng ngay; prefix có `^~` thì không xét regex; nếu không, **regex đầu tiên khớp theo thứ tự file** thắng prefix. Prefix so chuỗi ký tự: `location /api` khớp cả `/apiv2`, nên viết `location /api/`.

**`proxy_pass` làm gì với path?**

| location | proxy_pass | Request | Backend nhận |
| --- | --- | --- | --- |
| `/api/` | `http://backend` (không URI) | `/api/orders` | `/api/orders` |
| `/blog/` | `http://blog:9000/` | `/blog/posts/1` | `/posts/1` |
| `/api` | `http://be:8080/` | `/api/orders` | `//orders` |
| `/api` | `http://be:8080/` | `/apiv2` | `/v2` |

Location và URI của `proxy_pass` phải **cùng có** hoặc **cùng không có** `/` cuối.

### 2.1 Header và tin ai

Qua proxy, backend mất IP client, Host và scheme. Nginx đặt `Host $host`, `X-Real-IP $remote_addr`, `X-Forwarded-For $proxy_add_x_forwarded_for` (nối thêm, không thay), `X-Forwarded-Proto $scheme`. Phần tử đầu của `X-Forwarded-For` ai cũng giả được: tin **IP đầu tiên từ bên phải** không thuộc proxy của mình.

| Cấu hình | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Nginx (Caddy, HAProxy) | một cửa vào, route theo path/host, TLS, rate limit theo IP | cần JWT, quota theo API key, đổi route không reload |
| API gateway (Kong, APISIX, Spring Cloud Gateway) | nhiều team, client ngoài cần auth, quota | chỉ cần route tĩnh: thêm một hệ phải vận hành |
| Cắt prefix ở proxy | service không biết prefix | service tự sinh link, redirect: mất prefix |

## 3. Cấu hình mẫu

```nginx
upstream backend { server be:8080; keepalive 32; }

server {
    absolute_redirect off;                         # redirect tự động không mất port sau port mapping
    include /etc/nginx/proxy_headers.conf;         # Host, X-Real-IP, X-Forwarded-For/-Proto, X-Request-Id
    location ^~ /api/ {                            # ^~: không regex nào cướp được
        proxy_pass http://backend;                 # không URI: giữ nguyên /api/...
        proxy_http_version 1.1;
        proxy_set_header Connection "";            # trước nginx 1.29.7 phải đủ ba dòng
        proxy_connect_timeout 2s; proxy_read_timeout 30s;
        include /etc/nginx/proxy_headers.conf;     # location có proxy_set_header riêng: phải include lại
    }
    location /blog/ { proxy_pass http://blog:9000/; }   # cắt prefix; kế thừa header của server
    location / { proxy_pass http://fe:8000; }
}
```

`proxy_set_header` chỉ kế thừa khi cấp hiện tại **không có** dòng nào; thêm một dòng ở location con là mất hết header của `server`.

::::deep[Mặc định nguy hiểm cho production và phía Spring Boot]
| Cấu hình | Mặc định | Vấn đề | Nên làm |
| --- | --- | --- | --- |
| Timeout | connect, read, send 60s | read tính giữa hai lần đọc: nhỏ giọt giữ kết nối mãi | connect 1–2s, read theo SLA |
| Keepalive upstream | tắt ở bản trước 1.29.7 (gọi upstream bằng HTTP/1.0); bật sẵn từ 1.29.7 | mỗi request một TCP mới, cạn port vì `TIME_WAIT` | bản cũ: `keepalive` + HTTP/1.1 + `Connection ""` |
| Buffering | `proxy_buffering on` | phá SSE và streaming | `proxy_buffering off;` cho location đó |
| Retry | không retry `POST`, `PATCH` | bật `non_idempotent` là có thể tạo đơn hai lần | giữ mặc định |
| Body | `client_max_body_size 1m` | upload 3 MB nhận `413`, log backend trống | đặt theo location |
| DNS upstream | phân giải một lần lúc đọc cấu hình | 502 khi container đổi IP | `resolver` + biến trong `proxy_pass` |

- **realip**: `set_real_ip_from 172.16.0.0/12; real_ip_header X-Forwarded-For; real_ip_recursive on;` bỏ qua mọi IP tin cậy từ phải sang.
- **Spring Boot** phải đọc header thì `getRemoteAddr()`, `getScheme()` và redirect mới đúng: `server.forward-headers-strategy=native` (Boot 4.2 đổi tên thành `server.request.header.forwarded.strategy=web-server`), `server.tomcat.remoteip.internal-proxies` khớp dải IP của proxy. Không cấu hình thì sau TLS termination app tạo link `http://`, OAuth2 redirect URI sai.
::::

## 4. Làm việc với AI

**Giao cho AI:** cấu hình Nginx từ bảng route, compose lab để thử, `curl` kiểm từng path.

**Tự kiểm:**

- [ ] Location và `proxy_pass` cùng có hoặc cùng không có `/` cuối; không `location /api` thiếu `/`.
- [ ] Location có `proxy_set_header` riêng đã include lại header chung.
- [ ] IP client lấy qua realip hoặc từ phải sang, không phần tử đầu của `X-Forwarded-For`.
- [ ] Keepalive đủ ba dòng; SSE tắt buffering; không bật retry cho `POST`.
- [ ] `nginx -t` chạy trong CI.

## 5. Bài tập

### Bài 1: Đọc cấu hình, đoán kết quả

```nginx
location /static/ { root /var/www; }
location ~* \.(png|jpg)$ { root /var/cdn; }
location /api { proxy_pass http://be:8080/; }
```

`GET /static/logo.png` và `GET /api/v2/products` đi đâu? AI nói "static đọc từ `/var/www`, API tới `/api/v2/products`". Đúng không?

::::deep[Lời giải Bài 1]
- `/static/logo.png` khớp prefix `/static/`, nhưng regex `\.png$` cũng khớp và **regex thắng**: đọc từ `/var/cdn/static/logo.png`. Sửa bằng `location ^~ /static/`.
- `/api/v2/products` khớp `location /api`, phần `/api` bị thay bằng `/`: backend nhận `//v2/products`. Sửa bằng `location /api/` (giữ `proxy_pass http://be:8080/` nếu muốn cắt prefix, bỏ `/` cuối nếu muốn giữ).
- Test: lab compose với echo server trả lại path nhận được, `curl` từng request.
::::

### Bài 2: Link `http://` sau TLS

TLS kết thúc ở Nginx, Spring Boot chạy HTTP phía sau. Sau đăng nhập, user bị redirect về `http://shop.vn/home` và trình duyệt cảnh báo. Nguyên nhân và cách sửa?

::::deep[Lời giải Bài 2]
- Spring dựng URL redirect từ `request.getScheme()` = `http`, vì nó nhận kết nối HTTP từ Nginx.
- Sửa hai đầu: Nginx gửi `X-Forwarded-Proto $scheme` và `Host $host`; Spring Boot bật forwarded strategy với `internal-proxies` khớp IP của Nginx.
- Kiểm: gọi qua proxy một endpoint trả `getScheme()` + `getServerName()`, phải thấy `https` và `shop.vn`. Thêm HSTS ở Nginx.
::::

## Tóm tắt

- `location`: `=` dừng ngay, prefix dài nhất, regex thắng prefix trừ khi `^~`.
- `proxy_pass` có URI thì thay phần khớp; dấu `/` cuối hai bên phải khớp nhau.
- `proxy_set_header` ở location con xoá header của `server`.
- IP client đọc `X-Forwarded-For` từ phải sang, chỉ tin proxy của mình.
- Production: keepalive đủ ba dòng, tắt buffering cho SSE, không retry POST.

Đọc thêm: [Mạng máy tính cho backend](/posts/mang-may-tinh-cho-backend-tcp-dns-tls).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| reverse proxy | /rɪˈvɜːs ˈprɒksi/ | proxy đứng trước server | "The reverse proxy terminates TLS and routes by path." |
| upstream | /ˌʌpˈstriːm/ | server phía sau mà proxy chuyển tới | "Nginx returned 502 because the upstream had a new IP." |
| path-based routing | /pɑːθ beɪst ˈruːtɪŋ/ | định tuyến theo path | "We use path-based routing: /api goes to the backend, everything else to the frontend." |
| strip the prefix | /strɪp ðə ˈpriːfɪks/ | cắt prefix khỏi path | "The proxy strips the /blog prefix before forwarding." |
| trailing slash | /ˈtreɪlɪŋ slæʃ/ | dấu / ở cuối | "A missing trailing slash in the location turned /api/orders into //orders." |
| TLS termination | /ˌtiː el ˈes ˌtɜːmɪˈneɪʃn/ | giải mã TLS tại proxy | "With TLS termination at Nginx, the app sees plain HTTP." |
| hop | /hɒp/ | một chặng qua proxy | "Each hop appends its peer address to X-Forwarded-For." |
| trusted proxy | /ˈtrʌstɪd ˈprɒksi/ | proxy mình tin header của nó | "We only honour forwarded headers from trusted proxies." |
| spoof | /spuːf/ | giả mạo | "A client can spoof the first X-Forwarded-For entry." |
| keepalive connection | /ˈkiːp əˌlaɪv kəˈnekʃn/ | kết nối được dùng lại | "Keepalive connections to the upstream removed thousands of TIME_WAIT sockets." |
