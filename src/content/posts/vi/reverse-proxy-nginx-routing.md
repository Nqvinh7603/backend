---
title: "Reverse proxy với Nginx: routing theo path và các header X-Forwarded"
description: "Gọi `/api/orders` mà backend lại nhận `//orders`, chỉ vì thiếu một dấu gạch chéo trong cấu hình Nginx. Đi theo một request qua proxy để hiểu location, proxy_pass, header bị mất ở đâu, và lấy IP khách thế nào cho khỏi bị lừa."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [nginx, reverse-proxy, proxy-pass, x-forwarded-for, path-routing]
---

:::summary
Hầu hết lỗi route của Nginx nằm ở dấu `/` cuối: `location` và `proxy_pass` phải cùng có hoặc cùng không. Thêm một dòng `proxy_set_header` trong location con là mọi header khai ở `server` biến mất. Còn IP khách thì đọc `X-Forwarded-For` từ bên phải, vì phần bên trái ai cũng tự viết được.
:::

::::sheet
### Reverse proxy và forward proxy
**Reverse proxy** đứng phía server. Client chỉ thấy một địa chỉ, proxy đọc path rồi chuyển request tới đúng service. Forward proxy thì đứng phía client.

```mermaid
flowchart TD
  C["Client"] --> P["Nginx :80"]
  P -->|"/api/..."| BE["Backend :8080"]
  P -->|"/blog/, /content/"| BL["Blog :9000"]
  P -->|"còn lại"| FE["Frontend :8000"]
```

### Thứ tự Nginx chọn location
Nginx tìm **prefix dài nhất** khớp với path, nhưng location dạng regex khớp thì thắng prefix đó, trừ khi prefix có `^~`. Dấu `=` khớp đúng path thì dừng ngay.

| Khai báo | Ý nghĩa |
| --- | --- |
| `location = /healthz` | Chỉ khớp đúng `/healthz` |
| `location ^~ /static/` | Prefix, khớp thì bỏ qua regex |
| `location ~* \.(png)$` | Regex, xét theo thứ tự trong file |
| `location /api/` | Prefix thường |

### proxy_pass giữ hay cắt prefix của path
`proxy_pass` chỉ có tên máy thì path đi nguyên vẹn. Có thêm URI, dù chỉ là `/`, thì phần path khớp location bị thay bằng URI đó, nên `/` cuối phải có ở cả hai.

| location → proxy_pass | Backend nhận |
| --- | --- |
| `/api/` → `http://backend` | `/api/orders` |
| `/blog/` → `http://blog:9000/` | `/posts/1` |
| `/api` → `http://be:8080/` | `//orders`, `/apiv2` thành `/v2` |

### Đọc IP client từ X-Forwarded-For
Nginx nối thêm IP nó thấy vào cuối giá trị client gửi. Phần tử đầu do client tự viết, nên phải đọc **từ phải sang trái** và bỏ qua IP proxy của mình.

```text
Client gửi:   X-Forwarded-For: 6.6.6.6
Backend nhận: 6.6.6.6, 172.22.0.1
IP thật:      172.22.0.1 (phải sang trái)
Nginx:        set_real_ip_from + real_ip_recursive
Spring:       forwarded.strategy=web-server
```

### Cấu hình Nginx nên đổi khi proxy cho API
Nhiều giá trị mặc định của Nginx hợp với web tĩnh hơn là với API.

- Nginx trước 1.29.7 muốn keepalive cần đủ `keepalive`, HTTP 1.1 và `Connection ""`.
- SSE cần `proxy_buffering off` để event tới ngay.
- Không retry `POST` và giới hạn số lần retry.
- DNS của upstream chỉ hỏi một lần lúc start nên dễ 502 sau redeploy.

### Ghi nhớ
- `location /api` không có `/` cuối khớp cả `/apiv2`.
- Một `proxy_set_header` ở location con làm mất mọi header của `server`.
- Thiếu header forwarded thì app sau TLS sinh link `http://`.
- API nên giữ prefix, vì cắt đi thì redirect dễ sai địa chỉ.
### Điểm phỏng vấn
- Reverse khác forward proxy thế nào? → Reverse đứng phía server, forward đứng phía client.
- Lấy đúng IP client thế nào? → Đọc `X-Forwarded-For` từ phải, bỏ qua proxy của mình.
- Vì sao SSE tới dồn từng đợt? → `proxy_buffering` mặc định bật, cần tắt ở location đó.
### Lỗi thường gặp
- Lấy phần tử đầu `X-Forwarded-For` nên ai cũng giả được IP để vượt rate limit.
- Để regex `.png` nhận mất request của `location /api/`.
- Bật retry `non_idempotent` nên đơn hàng có thể bị tạo hai lần.
::::

Bạn có ba service, frontend, API và blog, và muốn khách chỉ thấy một địa chỉ. Đặt Nginx phía trước, cho nó đọc path rồi chuyển vào đúng chỗ. Thứ đứng ở vị trí này gọi là reverse proxy.

```mermaid
flowchart LR
  C["Client"] --> P["Nginx :80"]
  P -- "/" --> FE["Frontend :8000"]
  P -- "/api/..." --> BE["Backend :8080"]
  P -- "/blog/... (cắt prefix)" --> BL["Blog :9000"]
```

Bạn viết cho phần API một dòng, `location /api { proxy_pass http://be:8080/; }`, rồi gọi `/api/orders`. Backend trả 404. Mở log ra thì nó nhận được `//orders`. Thử tiếp `/apiv2`, một đường không có trong hệ thống, thì nó cũng lọt vào backend, dưới tên `/v2`.

## Dấu / cuối của location và proxy_pass

Nginx xử lý path theo một luật duy nhất. Nếu địa chỉ trong `proxy_pass` chỉ có tên máy, như `http://backend`, path đi qua nguyên vẹn. Nếu sau tên máy có thêm gì đó, dù chỉ một dấu `/`, thì phần path khớp với `location` bị thay bằng phần đó.

Áp vào dòng trên: `/api` bị thay bằng `/`, phần còn lại là `/orders`, ghép lại thành `//orders`. Với `/apiv2` thì phần còn lại là `v2`, ghép thành `/v2`. Nó lọt vào được vì `location /api` chỉ so các ký tự đầu, và `/apiv2` đúng là bắt đầu bằng `/api`.

Vậy nên viết `location /api/` có dấu gạch cuối, rồi chọn một trong hai. Muốn backend vẫn thấy `/api/orders` thì để `proxy_pass http://backend;`. Muốn cắt tiền tố thì để `proxy_pass http://blog:9000/;`, và `/blog/posts/1` tới nơi thành `/posts/1`. Với API mình giữ nguyên tiền tố. Cắt đi thì service không biết mình đang nằm dưới `/blog`, nên link hay redirect nó tự sinh sẽ thiếu tiền tố và dẫn khách tới sai địa chỉ.

## Thứ tự chọn location: prefix, regex, ^~ và =

Khi có nhiều `location`, Nginx tìm prefix dài nhất khớp với path, bạn viết trước hay sau không quan trọng. Nhưng nó chưa dùng ngay. Nó xem tiếp các location dạng regex theo thứ tự trong file, và regex nào khớp trước thì thắng.

Vì vậy một dòng `location ~* \.png$` thêm vào để cache ảnh có thể nhận luôn request `/api/reports/42.png`. Viết `location ^~ /api/` thì tránh được: đã khớp prefix này là Nginx bỏ qua regex. Còn `location = /healthz` chỉ nhận đúng path ấy và dừng luôn.

## Kế thừa proxy_set_header và bộ header X-Forwarded

Khi đi qua proxy, backend chỉ thấy kết nối từ Nginx. Nó không biết IP khách, tên miền, http hay https, nên Nginx phải gửi kèm các thông tin đó bằng header: `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`. Người ta hay đặt chúng một lần ở cấp `server`. Sau đó bạn thêm đúng một dòng `proxy_set_header` vào `location /api/`, và API bắt đầu sinh link sai tên miền.

Lý do là `proxy_set_header` chỉ được kế thừa khi cấp bên trong không có dòng nào. Có một dòng là cả bộ ở ngoài bị bỏ. Cách tránh là để bộ header trong một file rồi `include` lại ở những chỗ đó:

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

Bên phía Spring Boot còn phải bật đọc các header này, không thì app vẫn nghĩ mình chạy http. Boot 4.2 dùng `server.request.header.forwarded.strategy=web-server`, bản cũ hơn là `server.forward-headers-strategy=native`.

## Lấy IP client từ X-Forwarded-For

Giả sử API giới hạn 100 request mỗi phút cho một IP, và lấy IP từ phần tử đầu của `X-Forwarded-For`. Một người gửi kèm `X-Forwarded-For: 6.6.6.6`, lần sau đổi số khác, và không bao giờ chạm giới hạn.

Nginx không xoá giá trị khách gửi, nó nối thêm IP nó nhìn thấy vào cuối. Backend nhận `6.6.6.6, 172.22.0.1`: số đầu do khách viết, số sau do proxy của bạn viết. Đọc từ phải sang, bỏ qua các proxy của mình, IP đầu tiên còn lại là của khách. Trong Nginx, `set_real_ip_from` cùng `real_ip_recursive on` làm đúng việc đó. Trong Spring Boot thì khai dải IP proxy ở `server.tomcat.remoteip.internal-proxies`.

::::deep[Vài mặc định nên đổi khi phía sau là API]
| Cấu hình | Mặc định | Gây chuyện gì | Nên đặt |
| --- | --- | --- | --- |
| Timeout | connect, read, send 60s | upstream treo thì khách chờ cả phút; `read` tính giữa hai lần đọc nên upstream trả từng ít một thì kết nối bị giữ mãi | connect 1–2s, read theo SLA |
| Keepalive tới upstream | tắt ở bản trước 1.29.7, bật sẵn từ 1.29.7 | mỗi request mở một TCP mới, cạn port vì `TIME_WAIT` | bản cũ: `keepalive`, HTTP/1.1 và `Connection ""` |
| Buffering | `proxy_buffering on` | event SSE bị gom lại, tới dồn từng đợt | `proxy_buffering off;` ở location đó |
| Retry | không gửi lại `POST`, `PATCH` | bật `non_idempotent` thì có thể tạo đơn hai lần | giữ nguyên |
| Kích thước body | `client_max_body_size 1m` | upload 3 MB nhận `413`, log backend không có gì | đặt theo location |
| DNS của upstream | hỏi một lần lúc đọc cấu hình | 502 khi container đổi IP | `resolver` và biến trong `proxy_pass` |
::::

## Khi nào cần API gateway thay cho Nginx

Một file Nginx là đủ khi bạn chỉ chia path, giữ TLS và giới hạn theo IP. Khi nhiều team cùng đưa service vào, khách bên ngoài cần kiểm token và có hạn mức theo API key, thì những thứ như Kong hay Spring Cloud Gateway mới đáng công vận hành thêm một hệ thống.

## Bài tập

### Bài 1: Đoán location và path mà backend nhận

```nginx
location /static/ { root /var/www; }
location ~* \.(png|jpg)$ { root /var/cdn; }
location /api { proxy_pass http://be:8080/; }
```

`GET /static/logo.png` và `GET /api/v2/products` đi đâu? AI nói "static đọc từ `/var/www`, API tới `/api/v2/products`". Đúng không?

::::deep[Lời giải Bài 1]
Sai cả hai. `/static/logo.png` khớp prefix `/static/`, nhưng cũng khớp regex, và regex thắng: file được đọc từ `/var/cdn/static/logo.png`. Sửa bằng `location ^~ /static/`.

`/api/v2/products` khớp `location /api`, phần `/api` bị thay bằng `/`, nên backend nhận `//v2/products`. Đổi thành `location /api/`, rồi giữ dấu `/` cuối ở `proxy_pass` nếu muốn cắt tiền tố, bỏ đi nếu muốn giữ.

Muốn chắc thì cho một echo server đứng sau Nginx, trả lại đúng path nó nhận, rồi `curl` từng cái.
::::

### Bài 2: Redirect về http khi TLS kết thúc ở Nginx

TLS kết thúc ở Nginx, Spring Boot chạy HTTP phía sau. Đăng nhập xong, khách bị đưa về `http://shop.vn/home` và trình duyệt cảnh báo. Vì sao, và sửa ở đâu?

::::deep[Lời giải Bài 2]
Spring dựng URL redirect từ `request.getScheme()`, và nó thấy `http` vì Nginx nối vào bằng HTTP.

Phải sửa hai đầu. Nginx gửi `X-Forwarded-Proto $scheme` và `Host $host`. Spring Boot bật đọc forwarded header, với `internal-proxies` khớp IP của Nginx. Thiếu một trong hai thì redirect vẫn sai.

Để kiểm, viết tạm một endpoint trả `getScheme()` và `getServerName()`, gọi qua proxy phải thấy `https` và `shop.vn`.
::::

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
