---
title: "Reverse proxy với Nginx: định tuyến theo path và các header X-Forwarded"
description: "Dựng một reverse proxy Nginx route /, /api, /blog tới ba service bằng Docker Compose, chạy thử từng request: cách location chọn khối, quy tắc dấu / của proxy_pass, các header X-Forwarded và khi nào được tin chúng, cùng các cấu hình production như timeout, keepalive, buffering, retry."
date: 2026-11-18
area: devops-tooling
level: mid
kind: practice
series: backend-advanced
tags: [nginx, reverse-proxy, proxy-pass, x-forwarded-for, path-routing]
---

Một sản phẩm web thường có nhiều thứ chạy sau một domain: frontend, API backend, blog, có khi thêm trang admin. Nếu mỗi thứ một port hay một subdomain, trình duyệt phải xử lý CORS, chứng chỉ TLS phải cấp cho từng nơi, và mỗi service phải tự lo rate limit, log truy cập, nén gzip. Một **reverse proxy** đứng trước giải quyết hết: client chỉ thấy một địa chỉ, proxy đọc path rồi chuyển request tới đúng service bên trong.

Bài này dựng đúng sơ đồ đó bằng Nginx trong Docker Compose, chạy thử từng request để thấy kết quả thật (Nginx 1.29.8), rồi đi qua những chỗ hay sai: `location` khớp nhầm, dấu `/` trong `proxy_pass` làm đổi path, header `X-Forwarded-*` bị giả mạo, và các cấu hình mặc định không hợp production.

Nên đọc trước: [REST API nâng cao](/posts/thiet-ke-rest-api-nang-cao) (phần quy ước URL khi route qua API gateway).

## 1. Reverse proxy là gì, khác gì forward proxy, load balancer, API gateway

- **Forward proxy** đứng phía client, đại diện cho client đi ra ngoài (proxy công ty, VPN). Server đích thấy IP của proxy.
- **Reverse proxy** đứng phía server, đại diện cho server nhận request vào. Client không biết sau nó có bao nhiêu service.
- **Load balancer** là một reverse proxy có nhiệm vụ chính là chia tải giữa nhiều bản sao của **cùng một** service. Có thể ở tầng 4 (TCP, không đọc HTTP) hoặc tầng 7 (đọc HTTP).
- **API gateway** là reverse proxy tầng 7 cộng thêm logic theo API: xác thực token, rate limit theo client, quota, biến đổi request, gom response, tài liệu API. Kong, APISIX, Spring Cloud Gateway, AWS API Gateway.

Nginx làm được cả ba vai trò sau, mức độ khác nhau. Trong bài này nó là reverse proxy route theo path.

:::tradeoff[Nginx làm reverse proxy hay dùng một API gateway đầy đủ]{level=mid}
- **Nginx (hoặc Caddy, HAProxy)**: nhẹ, nhanh, cấu hình tĩnh dễ đọc, đủ cho TLS, route theo path/host, nén, cache tĩnh, rate limit theo IP. Thiếu: xác thực JWT, quota theo API key, cấu hình động qua API (bản open source phải reload), dashboard.
- **API gateway** (Kong, APISIX, Spring Cloud Gateway): plugin cho auth, quota, canary theo header, đổi route không cần reload. Chi phí: thêm một hệ thống phải vận hành (thường có database hoặc etcd riêng), thêm một chỗ có thể chứa logic nghiệp vụ không nên ở đó.
- Chọn Nginx khi nhu cầu là "một cửa vào, route theo path, TLS". Chọn gateway khi nhiều team, nhiều client bên ngoài cần auth, quota và đổi route thường xuyên. Nhiều hệ thống dùng cả hai: load balancer của cloud → Nginx ingress → service.
:::

## 2. Sơ đồ cần dựng

Bài tập của khoá học vẽ một proxy đứng trước ba service. Mình vẽ lại:

```mermaid
flowchart LR
  C[Client] --> P[Nginx :80]
  P -- "/ (vd /home)" --> FE[Frontend :8000]
  P -- "/api/... (vd /api/orders)" --> BE[Backend :8080]
  P -- "/blog/... và /content/..." --> BL[Blog :9000]
```

Quy ước định tuyến:

| Path client gọi | Đi tới | Path backend nhận |
| --- | --- | --- |
| `/`, `/home` | frontend | giữ nguyên |
| `/api/orders/145` | backend | giữ nguyên `/api/orders/145` |
| `/blog/posts/1` | blog | **bỏ prefix**: `/posts/1` |
| `/content/hot` | blog | giữ nguyên `/content/hot` |

Hai cách khác nhau cho blog là cố ý: một prefix được giữ, một prefix bị cắt, để thấy `proxy_pass` xử lý path thế nào.

## 3. Lab với Docker Compose

Ba service phía sau là ba container Nginx giả lập, trả về JSON cho biết nó là ai và đã nhận được gì. Như vậy nhìn response là biết proxy đã làm gì với path và header.

`echo.conf` (cho fe, be, blog):

```nginx
server {
    listen 8000;
    listen 8080;
    listen 9000;
    default_type application/json;
    location / {
        return 200 '{"service":"$hostname","port":"$server_port","uri":"$request_uri","host":"$http_host","xff":"$http_x_forwarded_for","real_ip":"$http_x_real_ip","proto":"$http_x_forwarded_proto"}\n';
    }
}
```

`gateway.conf` (proxy chính):

```nginx
upstream backend {
    server be:8080;
    keepalive 32;
}

server {
    listen 80;
    server_name _;

    client_max_body_size 10m;

    # Header chung cho mọi location được proxy
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Request-Id      $request_id;

    proxy_connect_timeout 2s;
    proxy_read_timeout    30s;

    location = /healthz {
        access_log off;
        return 200 "ok\n";
    }

    # /api/... -> backend, giữ nguyên path (proxy_pass không có phần URI)
    location /api/ {
        proxy_pass http://backend;
    }

    # /blog/... -> blog, cắt prefix (proxy_pass có phần URI là "/")
    location /blog/ {
        proxy_pass http://blog:9000/;
    }

    # /content/... -> blog, giữ nguyên path
    location /content/ {
        proxy_pass http://blog:9000;
    }

    # còn lại -> frontend
    location / {
        proxy_pass http://fe:8000;
    }
}
```

`compose.yaml`:

```yaml
services:
  gateway:
    image: nginx:1.29-alpine
    ports: ["8088:80"]
    volumes: ["./gateway.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [fe, be, blog]
  fe:
    image: nginx:1.29-alpine
    hostname: fe
    volumes: ["./echo.conf:/etc/nginx/conf.d/default.conf:ro"]
  be:
    image: nginx:1.29-alpine
    hostname: be
    volumes: ["./echo.conf:/etc/nginx/conf.d/default.conf:ro"]
  blog:
    image: nginx:1.29-alpine
    hostname: blog
    volumes: ["./echo.conf:/etc/nginx/conf.d/default.conf:ro"]
```

Chạy và kiểm tra cấu hình:

```bash
docker compose up -d
docker compose exec gateway nginx -t
# nginx: configuration file /etc/nginx/nginx.conf test is successful

curl -s -H 'X-Forwarded-For: 6.6.6.6' http://localhost:8088/api/orders/145
```

Kết quả thật khi chạy (rút gọn):

| Request | Service | `uri` backend nhận | Ghi chú |
| --- | --- | --- | --- |
| `/` | fe | `/` | |
| `/home` | fe | `/home` | |
| `/api/orders/145` | be | `/api/orders/145` | giữ prefix |
| `/apiv2` | fe | `/apiv2` | không khớp `/api/`, rơi về `/` |
| `/blog/posts/1` | blog | `/posts/1` | prefix bị cắt |
| `/blog` | (proxy) | 301 → `/blog/` | xem mục 5 |
| `/content/hot` | blog | `/content/hot` | |
| `/healthz` | (proxy) | `ok` | proxy tự trả |

Và header backend nhận được cho `/api/orders/145`: `host: localhost`, `xff: 6.6.6.6, 172.22.0.1`, `real_ip: 172.22.0.1`, `proto: http`. Dòng `xff` cho thấy một điều quan trọng ở mục 6: proxy **nối thêm** IP nó thấy vào giá trị client gửi lên, chứ không thay thế.

Với Docker Desktop trên Mac, bài tập gốc dùng `network_mode: host` sẽ không chạy như trên Linux (host ở đây là máy ảo của Docker, không phải máy Mac). Dùng network mặc định của Compose và gọi nhau bằng tên service như trên là cách chạy được ở mọi nơi.

## 4. `location` chọn khối nào

Nginx chuẩn hoá URI trước (giải mã `%XX`, xử lý `.` và `..`, gộp `//` thành `/`), rồi chọn `location` theo thứ tự:

1. Duyệt mọi **prefix location**, nhớ lại cái có **prefix dài nhất** khớp. Thứ tự viết trong file không quan trọng.
2. Nếu có `location = /path` khớp **chính xác**, dừng ngay.
3. Nếu prefix dài nhất có `^~`, dừng, không xét regex.
4. Xét các **regex** (`~` phân biệt hoa thường, `~*` không phân biệt) **theo thứ tự trong file**, regex đầu tiên khớp thắng.
5. Không regex nào khớp thì dùng prefix đã nhớ ở bước 1.

| Khai báo | Ý nghĩa |
| --- | --- |
| `location = /healthz` | chỉ đúng `/healthz` |
| `location ^~ /static/` | prefix, thắng cả regex |
| `location ~* \.(png\|jpg)$` | regex, xét theo thứ tự |
| `location /api/` | prefix thường |
| `location /` | bắt mọi thứ còn lại |

:::pitfall[`location /api` không có dấu `/` cuối cũng khớp `/apiv2` và `/api-docs`]{level=mid}
Prefix location so khớp chuỗi ký tự, không so theo segment của path. `location /api { ... }` khớp `/api`, `/api/orders`, nhưng cũng khớp `/apiv2`, `/api-internal`, `/apixyz`. Muốn chỉ bắt các path dưới `/api/` thì viết `location /api/`. Trong lab, `/apiv2` không khớp `location /api/` nên rơi về `location /` và đi tới frontend, đúng như mong muốn. Nếu cần cả `/api` trần, thêm `location = /api { return 301 /api/; }` hoặc proxy riêng.
:::

:::pitfall[Một regex location có thể cướp request của prefix location dài hơn]{level=mid}
Regex được xét sau khi đã tìm ra prefix dài nhất, và nếu regex khớp thì regex thắng. Ví dụ có `location /api/ { proxy_pass http://backend; }` và phía dưới có `location ~* \.(png|jpg|css)$ { root /var/www; }` thì request `/api/users/7/avatar.png` sẽ được phục vụ từ đĩa chứ không tới backend. Cách chặn: viết `location ^~ /api/` để prefix này không bị regex xét đè, hoặc đặt regex lồng bên trong location cần nó.
:::

## 5. `proxy_pass`: có hay không có phần URI

Đây là chỗ sai nhiều nhất. Quy tắc trong tài liệu Nginx:

- `proxy_pass` **không có phần URI** (chỉ `http://host:port`): path gửi đi **nguyên như client gửi**.
- `proxy_pass` **có phần URI** (dù chỉ là `/`): phần path **khớp với location bị thay** bằng URI đó.

Mình chạy thêm một server thử nghiệm với các biến thể, đây là kết quả thật:

| location | proxy_pass | Request | Backend nhận |
| --- | --- | --- | --- |
| `/api/` | `http://backend` | `/api/orders` | `/api/orders` |
| `/blog/` | `http://blog:9000/` | `/blog/posts/1` | `/posts/1` |
| `/v1/` | `http://be:8080/internal/` | `/v1/users` | `/internal/users` |
| `/api` | `http://be:8080/` | `/api/orders` | `//orders` |
| `/api` | `http://be:8080/` | `/apiv2` | `/v2` |
| `~ ^/img/(.*)$` | `http://fe:8000/static/$1` | `/img/a.png` | `/static/a.png` |

Hai dòng `/api` với `proxy_pass http://be:8080/` là lỗi kinh điển: location không có `/` cuối nhưng URI có, nên `/api` bị thay bằng `/`, phần còn lại `/orders` nối vào thành `//orders`, còn `/apiv2` thành `/v2` (đi nhầm sang một API khác).

:::pitfall[Location và URI của `proxy_pass` phải cùng có hoặc cùng không có dấu `/` cuối]{level=mid}
`proxy_pass` có phần URI sẽ thay phần path khớp với location bằng URI đó. `location /api { proxy_pass http://be:8080/; }` biến `/api/orders` thành `//orders` và `/apiv2` thành `/v2`. Muốn cắt prefix thì viết cả hai có `/`: `location /api/ { proxy_pass http://be:8080/; }`. Muốn giữ nguyên path thì bỏ hẳn phần URI: `proxy_pass http://be:8080;`. Với regex location, Nginx không biết phần nào để thay, nên chỉ được dùng `proxy_pass` không URI hoặc tự ghép bằng biến như `http://fe:8000/static/$1`.
:::

Còn request `/blog` (không có `/` cuối) nhận về `301 Location: http://localhost/blog/`. Nginx tự làm điều này: khi một prefix location kết thúc bằng `/` và được xử lý bằng `proxy_pass`, request có URI đúng bằng chuỗi đó nhưng thiếu `/` sẽ được redirect sang bản có `/`. Để ý `Location` đã **mất port 8088** mà client dùng: Nginx ghép URL tuyệt đối từ tên server và port nó đang `listen` (80), không biết có port mapping bên ngoài.

:::pitfall[Redirect do Nginx tạo ra dùng port nó listen, không phải port client thấy]{level=mid}
Sau port mapping (`8088:80`) hay sau một load balancer, các redirect tự động của Nginx (thêm `/` cuối, `return 301 /path`) dựng URL tuyệt đối với port và scheme Nginx đang thấy, nên client bị đá sang `http://host/...` sai port hoặc sai scheme. Đặt `absolute_redirect off;` để Nginx trả `Location: /blog/` dạng tương đối (đã thử: kết quả đúng là `Location: /blog/`). Với redirect do backend tạo, dùng `proxy_redirect` hoặc cấu hình backend đọc `X-Forwarded-Host`/`X-Forwarded-Proto` (mục 6).
:::

:::til[`proxy_redirect default` tự sửa header `Location` của backend]{level=mid}
Mặc định `proxy_redirect default;` đang bật: khi `location /one/ { proxy_pass http://up:8080/two/; }` và backend trả `Location: http://up:8080/two/x`, Nginx sửa thành `/one/x` trước khi gửi cho client. Nó chỉ sửa được khi URL trong `Location` bắt đầu đúng bằng giá trị `proxy_pass`; nếu backend dùng tên host khác (đọc từ `Host` header chẳng hạn), cần thêm `proxy_redirect` riêng. Khi `proxy_pass` có biến, `default` không dùng được.
:::

## 6. Các header X-Forwarded và chuyện tin ai

Khi đi qua proxy, backend mất ba thông tin: client thật là ai (IP), client gọi domain nào (Host), và client dùng HTTP hay HTTPS. Các header sau mang chúng theo:

| Header | Giá trị Nginx đặt | Dùng để |
| --- | --- | --- |
| `Host` | `$host` | backend biết domain gốc (virtual host, dựng URL) |
| `X-Real-IP` | `$remote_addr` | IP của bên kết nối trực tiếp tới proxy |
| `X-Forwarded-For` | `$proxy_add_x_forwarded_for` | chuỗi IP qua từng hop: giá trị cũ + `, ` + `$remote_addr` |
| `X-Forwarded-Proto` | `$scheme` | `https` nếu TLS kết thúc ở proxy |
| `X-Request-Id` | `$request_id` | id ngẫu nhiên để nối log proxy với log backend |

Chuẩn mới hơn là header `Forwarded` (RFC 7239: `Forwarded: for=203.0.113.7;proto=https;host=shop.vn`), nhưng `X-Forwarded-*` vẫn phổ biến hơn trong thực tế.

Nếu không tự đặt, Nginx gửi `Host: $proxy_host` (tên trong `proxy_pass`, ví dụ `be:8080`) và không gửi `X-Forwarded-*` nào. Mình thấy đúng điều này ở server thử nghiệm không có `proxy_set_header`: backend nhận `host: be:8080`, `xff` rỗng.

:::pitfall[`proxy_set_header` ở location con xoá hết header khai báo ở server]{level=mid}
`proxy_set_header` chỉ được kế thừa từ cấp cha khi cấp hiện tại **không có** `proxy_set_header` nào. Nếu ở `server` bạn đặt `Host`, `X-Forwarded-For`, `X-Forwarded-Proto`, rồi trong `location /ws/` chỉ thêm `proxy_set_header Upgrade $http_upgrade;`, thì location đó mất toàn bộ header ở `server`, backend lại nhận `Host: be:8080` và không có IP client. Cách tránh: đưa nhóm header chung vào một file và `include` ở mọi location cần thêm header riêng, hoặc lặp lại đầy đủ.
:::

### Tin `X-Forwarded-For` tới đâu

Header là thứ client tự gửi được. Trong lab mình gửi `X-Forwarded-For: 6.6.6.6` và backend nhận `6.6.6.6, 172.22.0.1`. Nếu backend lấy **phần tử đầu tiên** làm IP client (code rất hay viết vậy), ai cũng giả được IP: vượt rate limit theo IP, giả vị trí, ghi log sai.

Cách đúng: đi **từ phải sang trái**, bỏ qua các IP là proxy của mình, IP đầu tiên không phải proxy của mình chính là client. Nginx có module `realip` làm đúng việc này, mình đã thử:

```nginx
set_real_ip_from  172.16.0.0/12;   # chỉ tin các proxy trong dải này
real_ip_header    X-Forwarded-For;
real_ip_recursive on;              # bỏ qua mọi IP tin cậy từ phải sang
```

| Kết nối tới từ | `X-Forwarded-For` nhận được | `$remote_addr` sau realip |
| --- | --- | --- |
| 127.0.0.1 (không tin) | `6.6.6.6` | `127.0.0.1` (header bị bỏ qua) |
| 172.22.0.2 (tin) | `1.2.3.4, 6.6.6.6` | `6.6.6.6` (bỏ `1.2.3.4` vì nằm bên trái IP không tin đầu tiên) |

:::pitfall[Lấy phần tử đầu tiên của `X-Forwarded-For` làm IP client là cho client tự khai IP]{level=senior}
Client gửi được bất kỳ `X-Forwarded-For` nào, và proxy chỉ nối thêm vào cuối. Phần tử đầu tiên vì vậy là giá trị do client đặt. IP client đáng tin là phần tử **đầu tiên tính từ bên phải** mà không thuộc danh sách proxy của mình. Ở Nginx dùng `set_real_ip_from` + `real_ip_recursive on`; ở Spring Boot dùng `server.forward-headers-strategy=native` (Tomcat `RemoteIpValve`, mặc định chỉ tin dải IP private) và chỉnh `server.tomcat.remoteip.internal-proxies` cho đúng dải của load balancer. Ở lớp ngoài cùng (proxy nhận kết nối từ Internet), ghi đè hẳn: `proxy_set_header X-Forwarded-For $remote_addr;`.
:::

### Phía Spring Boot

Backend sau proxy cần đọc các header này thì `request.getRemoteAddr()`, `request.getScheme()`, `ServletUriComponentsBuilder` và redirect mới đúng:

```properties
# Tomcat RemoteIpValve đọc X-Forwarded-For / -Proto / -Host / -Port
server.forward-headers-strategy=native
# Chỉ tin IP của proxy/LB thật (regex), mặc định là các dải private
server.tomcat.remoteip.internal-proxies=10\\.0\\.\\d{1,3}\\.\\d{1,3}
```

Giá trị `framework` dùng `ForwardedHeaderFilter` của Spring thay vì của Tomcat, hợp khi chạy trên server không phải Tomcat. Không cấu hình gì (mặc định `none`, trừ khi Spring Boot phát hiện đang chạy trên một cloud platform) thì app sau TLS termination sẽ tạo link `http://`, OAuth2 redirect URI sai, cookie `Secure` không được đặt.

## 7. Cấu hình cho production

Cấu hình mặc định của Nginx hợp cho web tĩnh, không hẳn hợp cho API. Những thứ nên xem lại:

**Timeout.** `proxy_connect_timeout`, `proxy_read_timeout`, `proxy_send_timeout` đều mặc định 60s. `proxy_read_timeout` tính **giữa hai lần đọc**, không phải tổng thời gian response: backend nhỏ giọt một byte mỗi 50 giây sẽ giữ kết nối mãi. Đặt connect ngắn (1–2s, trong cùng data center kết nối mất vài ms), read theo SLA của API, và cho các endpoint chậm có chủ đích (export, báo cáo) một location riêng, hoặc tốt hơn là chuyển chúng sang async job (xem [async job và Idempotency-Key](/posts/rest-api-async-job-va-idempotency-key)).

**Keepalive tới upstream.** Không có keepalive, mỗi request mở một kết nối TCP mới tới backend; ở vài nghìn request/giây sẽ thấy hàng chục nghìn socket `TIME_WAIT` và cạn port. Cần đủ ba thứ: `keepalive N;` trong `upstream`, `proxy_http_version 1.1;`, và `proxy_set_header Connection "";`. Nginx trước 1.29.7 mặc định nói HTTP/1.0 với upstream (kết nối đóng sau mỗi request); từ 1.29.7 mặc định là 1.1, nhưng ghi rõ vẫn tốt cho người đọc cấu hình và cho máy chạy bản cũ.

**Buffering.** `proxy_buffering on` là mặc định: Nginx đọc nhanh response của backend vào buffer (tràn thì ghi file tạm) rồi tự gửi chậm cho client, giải phóng thread của backend sớm. Tốt cho API thường, nhưng **phá** Server-Sent Events và response streaming (client nhận cả cục khi buffer đầy). Tắt cho location đó bằng `proxy_buffering off;` hoặc để backend gửi header `X-Accel-Buffering: no`.

**Retry.** Mặc định `proxy_next_upstream error timeout;`: nếu một backend lỗi kết nối hay timeout, Nginx thử backend tiếp theo, nhưng từ 1.9.13 không thử lại `POST`, `PATCH`, `LOCK` khi request đã gửi đi (trừ khi bật `non_idempotent`).

:::pitfall[Bật `proxy_next_upstream ... non_idempotent` có thể tạo đơn hàng hai lần]{level=senior}
Khi backend đã nhận `POST /orders`, ghi DB xong rồi mới timeout ở bước trả response, Nginx không biết request đã được xử lý. Nếu cho phép retry request không idempotent, nó gửi lại sang backend khác và đơn được tạo lần hai. Chỉ bật khi mọi endpoint ghi đều idempotent bằng `Idempotency-Key` hay unique constraint (xem [Idempotency phần 1](/posts/idempotency-trong-he-thong-phan-tan)). Đồng thời giới hạn `proxy_next_upstream_tries` và `proxy_next_upstream_timeout` (mặc định 0 là không giới hạn) để retry không nhân tải khi cả cụm đang quá tải.
:::

**Kích thước body.** `client_max_body_size` mặc định 1m; upload ảnh 3 MB nhận `413 Request Entity Too Large` từ Nginx trong khi log backend không có gì. Đặt theo từng location (upload riêng một location lớn hơn).

**WebSocket.** Cần chuyển tiếp header nâng cấp, kèm read timeout dài hơn khoảng ping:

```nginx
location /ws/ {
    proxy_pass http://backend;
    # location này có proxy_set_header riêng nên phải liệt kê lại header chung
    proxy_set_header Host              $host;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade           $http_upgrade;
    proxy_set_header Connection        "upgrade";
    proxy_read_timeout 1h;
}
```

Ở đây không `include` file header chung được nếu file đó có `Connection ""`: hai dòng `Connection` sẽ cùng được gửi. Mình đã thử `include` một file có `proxy_http_version` vào location cũng có `proxy_http_version`: Nginx từ chối khởi động với lỗi `"proxy_http_version" directive is duplicate`. Header thì không báo lỗi trùng như vậy, nên càng phải để ý.

**DNS của upstream.** Nginx open source phân giải tên host trong `proxy_pass`/`upstream` **một lần lúc đọc cấu hình**, và không khởi động được nếu tên không phân giải được (`host not found in upstream`).

:::pitfall[Nginx giữ IP cũ của backend sau khi container hay pod được tạo lại]{level=senior}
Tên trong `upstream { server be:8080; }` được phân giải lúc start/reload. Khi container `be` được tạo lại với IP mới, Nginx vẫn gửi tới IP cũ và trả 502 cho tới lần reload kế tiếp. Cách xử lý: dùng tên ổn định (Kubernetes Service có ClusterIP cố định), hoặc khai báo `resolver 127.0.0.11 valid=10s;` (DNS của Docker) và đặt tên host vào biến (`set $be http://be:8080; proxy_pass $be;`) để Nginx phân giải lại theo TTL, hoặc dùng tham số `resolve` cho `server` trong `upstream` (có trong bản open source từ 1.27.3, cần `zone` trong `upstream` và một `resolver`; mình đã chạy `upstream dyn { zone dyn 64k; server be:8080 resolve; }` trên 1.29.8).
:::

**Quan sát.** Ghi log dạng JSON có `$request_id`, `$upstream_addr`, `$upstream_status`, `$request_time` (tổng thời gian) và `$upstream_response_time` (thời gian backend). Chênh lệch giữa hai con số cuối cho biết chậm nằm ở mạng tới client hay ở backend. Chuyển `X-Request-Id` (hoặc tốt hơn là `traceparent`) vào backend để nối với log ứng dụng, xem [Distributed tracing với OpenTelemetry](/posts/distributed-tracing-opentelemetry).

:::tradeoff[Cắt prefix ở proxy hay để backend tự biết prefix của nó]{level=mid}
- **Cắt prefix ở proxy** (`location /blog/ { proxy_pass http://blog:9000/; }`): service chạy ở `/` như khi dev local, đổi prefix công khai không cần sửa service. Nhược: link tuyệt đối và redirect mà service tự sinh ra (`/posts/1`, `/login`) thiếu prefix, client đi lạc sang frontend. Phải sửa bằng `proxy_redirect`, `sub_filter` (dễ vỡ), hoặc gửi `X-Forwarded-Prefix` và cấu hình service đọc nó (Spring `ForwardedHeaderFilter` hỗ trợ header này).
- **Giữ prefix** (`location /api/ { proxy_pass http://backend; }`, Spring `server.servlet.context-path=/api` hoặc controller map `/api/...`): service tự sinh link đúng, cấu hình proxy đơn giản. Nhược: prefix gắn vào code của service.
- Với API, mình giữ prefix (đường dẫn là một phần của hợp đồng API). Với ứng dụng web có HTML và redirect, cũng giữ prefix, hoặc cho nó một subdomain riêng thay vì một path.
:::

## Bài tập

### Bài 1: Route theo tên service như bài tập URL của khoá

Đề (diễn đạt lại): gateway đứng trước `user-service` và `order-service`. URL công khai có dạng `/user-service/v1/users/34` và `/order-service/v1/orders/145`; mỗi service bên trong chỉ biết path `/v1/...`. Viết cấu hình Nginx.

File `snippets/proxy-headers.conf`, dùng chung:

```nginx
proxy_set_header Connection        "";
proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

Cấu hình gateway:

```nginx
upstream user_service  { server user-service:8080;  keepalive 16; }
upstream order_service { server order-service:8080; keepalive 16; }

server {
    listen 80;
    absolute_redirect off;
    proxy_http_version 1.1;
    include /etc/nginx/snippets/proxy-headers.conf;

    location /user-service/ {
        proxy_pass http://user_service/;            # cắt prefix: /user-service/v1/users/34 -> /v1/users/34
        proxy_set_header X-Forwarded-Prefix /user-service;
        include /etc/nginx/snippets/proxy-headers.conf;   # vì có proxy_set_header riêng ở đây
    }

    location /order-service/ {
        proxy_pass http://order_service/;
        proxy_set_header X-Forwarded-Prefix /order-service;
        include /etc/nginx/snippets/proxy-headers.conf;
    }

    location / { return 404; }
}
```

Chạy thử (`nginx -t` qua, rồi gọi thật): `/user-service/v1/users/34` tới user-service với path `/v1/users/34` và header `X-Forwarded-Prefix: /user-service`; `/order-service/v1/orders/145` tới order-service với `/v1/orders/145`; `/other` nhận 404.

Giải thích: location và URI của `proxy_pass` cùng có `/` cuối nên prefix bị cắt sạch. Vì mỗi location có `proxy_set_header` riêng (`X-Forwarded-Prefix`), nhóm header chung phải `include` lại ở location (quy tắc kế thừa ở mục 6). `location / { return 404; }` chặn mọi path không thuộc service nào, thay vì vô tình route về đâu đó. Một senior sẽ hỏi thêm: URL công khai có nên lộ tên service không (xem trade-off trong [REST API nâng cao](/posts/thiet-ke-rest-api-nang-cao)).

### Bài 2: Link `http://` sau TLS

Đề: TLS kết thúc ở Nginx, Spring Boot phía sau chạy HTTP. Sau khi đăng nhập, user bị redirect về `http://shop.vn/home` và trình duyệt báo cảnh báo. Tìm nguyên nhân và sửa.

Giải: Spring dựng URL redirect từ `request.getScheme()` = `http`, vì nó nhận kết nối HTTP từ Nginx. Sửa ở hai đầu: Nginx gửi `proxy_set_header X-Forwarded-Proto $scheme;` (và `Host $host`), Spring Boot bật `server.forward-headers-strategy=native` với `internal-proxies` khớp IP của Nginx. Kiểm tra: gọi một endpoint trả `request.getScheme()` + `getServerName()` qua proxy, phải thấy `https` và `shop.vn`. Thêm HSTS (`add_header Strict-Transport-Security "max-age=31536000" always;`) ở Nginx để trình duyệt không bao giờ thử `http://` nữa.

### Bài 3: Đọc cấu hình, đoán kết quả

Cho:

```nginx
location /static/ { root /var/www; }
location ~* \.(png|jpg)$ { root /var/cdn; }
location /api { proxy_pass http://be:8080/; }
```

Request `GET /static/logo.png` và `GET /api/v2/products` đi đâu?

Giải (đã chạy thử, đúng như dưới đây): `/static/logo.png` khớp prefix `/static/` nhưng regex `\.png$` cũng khớp và regex thắng, nên file được đọc từ `/var/cdn/static/logo.png`. Sửa bằng `location ^~ /static/`. `/api/v2/products` khớp `location /api`, phần `/api` bị thay bằng `/`, backend nhận `//v2/products`. Sửa bằng `location /api/` (giữ `proxy_pass http://be:8080/` nếu muốn cắt prefix, hoặc bỏ `/` cuối của `proxy_pass` nếu muốn giữ).

## Câu hỏi phỏng vấn

### Junior

:::interview[Reverse proxy khác forward proxy thế nào?]{level=junior}
Forward proxy đứng phía client và đi ra ngoài thay cho client (proxy công ty); server đích chỉ thấy proxy. Reverse proxy đứng phía server và nhận request vào thay cho các service bên trong; client chỉ thấy một địa chỉ. Reverse proxy dùng để kết thúc TLS, route theo path hay host, cân bằng tải, nén, cache, rate limit, và giấu cấu trúc bên trong.
:::

:::interview[Vì sao backend sau proxy cần header `X-Forwarded-For` và `X-Forwarded-Proto`?]{level=junior}
Vì kết nối tới backend đến từ proxy: IP nguồn là IP proxy, scheme là HTTP nếu TLS kết thúc ở proxy. Không có các header này thì log và rate limit thấy toàn IP proxy, còn link và redirect app tạo ra dùng `http://` sai. `X-Forwarded-For` mang chuỗi IP qua từng hop, `X-Forwarded-Proto` mang scheme client dùng.
:::

### Mid

:::interview[`location /api/ { proxy_pass http://be:8080; }` và `proxy_pass http://be:8080/;` khác nhau gì?]{level=mid}
Không có phần URI thì path gửi đi giữ nguyên: `/api/orders` tới backend vẫn là `/api/orders`. Có phần URI (`/`) thì phần path khớp location (`/api/`) được thay bằng URI đó: backend nhận `/orders`. Hai cái phải đi đôi: location có `/` cuối thì URI cũng có, nếu không sẽ ra `//orders` hoặc `/apiv2` thành `/v2`.
:::

:::interview[Nginx chọn location theo thứ tự nào?]{level=mid}
Tìm prefix khớp dài nhất và nhớ lại; nếu có `=` khớp chính xác thì dừng; nếu prefix dài nhất có `^~` thì dừng; sau đó xét regex theo thứ tự viết trong file, cái đầu tiên khớp thắng; không regex nào khớp thì dùng prefix đã nhớ. Hệ quả: một regex bắt đuôi `.png` có thể cướp request của `location /api/`.
:::

:::interview[Bật keepalive tới upstream cần những gì và để làm gì?]{level=mid}
Cần `keepalive N` trong khối `upstream`, `proxy_http_version 1.1` và `proxy_set_header Connection ""` để Nginx không gửi `Connection: close`. Lợi ích: không phải bắt tay TCP (và TLS nếu có) cho mỗi request, giảm latency và tránh hàng chục nghìn socket `TIME_WAIT` làm cạn port ở tải cao.
:::

:::interview[Bạn bật SSE qua Nginx nhưng client nhận event theo từng cục lớn. Vì sao?]{level=mid}
`proxy_buffering` mặc định bật nên Nginx gom response vào buffer rồi mới gửi. Tắt cho location đó (`proxy_buffering off;`) hoặc backend gửi `X-Accel-Buffering: no`, đồng thời tăng `proxy_read_timeout` vượt khoảng heartbeat để kết nối không bị cắt sau 60 giây.
:::

### Senior

:::interview[Làm sao lấy đúng IP client khi có nhiều lớp proxy?]{level=senior}
Đọc `X-Forwarded-For` từ phải sang trái, bỏ qua các IP thuộc proxy của mình, IP đầu tiên không tin cậy là client. Không lấy phần tử đầu vì client tự đặt được. Lớp ngoài cùng nên ghi đè header bằng `$remote_addr`. Ở Nginx dùng `set_real_ip_from` với `real_ip_recursive on`; ở Spring Boot dùng `forward-headers-strategy=native` và `internal-proxies` đúng dải của load balancer. Nếu đi qua L4 load balancer thì dùng PROXY protocol vì không có header HTTP.
:::

:::interview[Proxy có nên tự retry request khi backend lỗi không?]{level=senior}
Với lỗi kết nối trước khi request được gửi thì retry an toàn. Với timeout sau khi gửi, chỉ an toàn cho request idempotent; Nginx mặc định không retry POST/PATCH vì backend có thể đã xử lý. Kể cả với GET, phải giới hạn số lần và tổng thời gian retry, vì khi cả cụm quá tải, retry nhân tải lên và làm sự cố lan rộng. Retry nên ở một tầng duy nhất có backoff, không phải ở cả client, gateway và service.
:::

:::interview[Sau khi deploy lại backend trong Docker, Nginx trả 502 tới khi reload. Giải thích và sửa.]{level=senior}
Nginx open source phân giải tên host của upstream một lần lúc start/reload và giữ IP đó. Container mới có IP khác nên kết nối tới IP cũ thất bại. Sửa: dùng tên có IP ổn định (Service của Kubernetes), hoặc `resolver` + biến trong `proxy_pass` để phân giải lại theo TTL, hoặc tham số `resolve` trong `upstream` (từ 1.27.3); và thêm reload vào quy trình deploy nếu dùng cách tĩnh.
:::

:::interview[Khi nào bạn dùng API gateway thay vì Nginx?]{level=senior}
Khi cần logic theo API mà Nginx tĩnh làm vất vả: xác thực JWT hay API key cho đối tác, quota theo client, canary theo header, đổi route thường xuyên không reload, nhiều team cùng sửa route. Nếu chỉ cần một cửa vào với TLS, route theo path và rate limit theo IP thì Nginx đơn giản hơn và ít thành phần phải vận hành. Cũng cần tránh để gateway chứa logic nghiệp vụ.
:::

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
| buffering | /ˈbʌfərɪŋ/ | gom dữ liệu vào bộ đệm | "Proxy buffering broke our server-sent events." |
| health check | /helθ tʃek/ | kiểm tra sống | "The load balancer polls /healthz every five seconds." |
| sticky session | /ˈstɪki ˈseʃn/ | gắn client vào một server | "We avoid sticky sessions by keeping sessions in Redis." |

## Tham khảo

- [nginx: ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) (`proxy_pass`, `proxy_set_header`, timeout, buffering, `proxy_next_upstream`)
- [nginx: ngx_http_core_module, `location`](https://nginx.org/en/docs/http/ngx_http_core_module.html#location)
- [nginx: ngx_http_realip_module](https://nginx.org/en/docs/http/ngx_http_realip_module.html)
- [nginx: ngx_http_upstream_module](https://nginx.org/en/docs/http/ngx_http_upstream_module.html) (`keepalive`, `resolve`)
- [RFC 7239: Forwarded HTTP Extension](https://www.rfc-editor.org/rfc/rfc7239)

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
