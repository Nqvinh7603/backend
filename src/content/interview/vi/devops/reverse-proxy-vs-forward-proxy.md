---
status: hidden
title: "Reverse proxy khác forward proxy thế nào? Backend sau proxy lấy đúng IP client và scheme ra sao?"
level: junior
access: pro
order: 410
subtopic: proxy
tags: [nginx, reverse-proxy, networking]
posts: [reverse-proxy-nginx-routing]
related: [nginx-in-front-of-spring-boot]
quiz:
  question: "Backend sau nhiều lớp proxy cần IP client thật từ header `X-Forwarded-For`. Đọc thế nào là đúng?"
  options:
    - "Lấy phần tử đầu tiên bên trái, vì đó luôn là IP client"
    - "Đọc từ phải sang, bỏ IP các proxy tin cậy, lấy cái kế tiếp"
    - "Lấy địa chỉ của kết nối TCP, vì header không đáng tin"
    - "Lấy phần tử cuối cùng bên phải, vì nó được ghi mới nhất"
  answer: 1
  why: "Mỗi proxy nối IP vào cuối, nên phần bên phải do proxy của bạn ghi, còn phần tử đầu do client gửi và giả mạo được. Địa chỉ kết nối TCP chỉ là IP của proxy gần nhất."
  wrong:
    - "Phần bên trái do client gửi lên, nên ai cũng tự điền được một IP giả vào đó."
    - "Sau proxy, địa chỉ kết nối TCP chỉ là IP của proxy gần backend nhất, không phải của client."
    - "Phần tử cuối là địa chỉ mà proxy gần backend nhất nhìn thấy; có nhiều lớp thì đó là một proxy khác."
---

## Trả lời ngắn

**Forward proxy** đứng **phía client**, đi ra Internet thay client; server chỉ thấy proxy. **Reverse proxy** đứng **phía server**, nhận request thay backend; client chỉ thấy proxy, nên proxy phải gửi **`X-Forwarded-*`** cho backend.

```mermaid
flowchart TD
  C["Client"] --> F["Forward proxy<br/>proxy công ty, VPN"]
  F --> I["Internet"]
  I --> R["Reverse proxy<br/>Nginx, Envoy"]
  R -->|"X-Forwarded-For, Proto"| B1["Backend 1"]
  R --> B2["Backend 2"]
```



**3 ý phải nói:**

1. Forward thay client, reverse thay server.
2. Thiếu `X-Forwarded-*` thì sai IP, sai HTTPS.
3. Đọc `X-Forwarded-For` từ phải sang.

## 1. Hai loại khác nhau thế nào?

Giống thư ký: thư ký của bạn (forward) gửi thư thay bạn, người nhận không biết bạn là ai; lễ tân công ty (reverse) nhận thư thay mọi phòng ban, người gửi không biết thư tới phòng nào.

| | Forward proxy | Reverse proxy |
|---|---|---|
| Đứng về phía | client | server |
| Che giấu | IP client | backend |
| Dùng để | lọc web, kiểm soát đi ra | TLS, chia tải, cache |
| Ví dụ | Squid, proxy công ty | Nginx, HAProxy, Envoy |

## 2. Thiếu `X-Forwarded-*` thì sao?

- Log và giới hạn tần suất theo **IP proxy**, không theo client.
- App redirect về **`http://`** dù client dùng HTTPS.

```nginx
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

## 3. Lấy đúng IP client qua nhiều lớp proxy?

```text
X-Forwarded-For: client, proxy1, proxy2   // mỗi lớp nối thêm IP nó thấy
```

Phần tử đầu **client tự gửi được** nên không tin. Đọc **từ phải sang**, bỏ các IP của proxy mình tin; IP đầu tiên không tin là client.

## Câu hỏi nối tiếp

- **Reverse proxy hay API gateway?** Cần xác thực JWT, quota theo client, đổi request theo API thì dùng gateway.
- **Backend mở thẳng ra Internet mà đọc header này?** Kẻ tấn công giả `X-Forwarded-For` để né giới hạn tần suất.
- **Rate limit bỗng chặn nhầm mọi người?** Nginx đang đếm theo IP của load balancer phía trước. Khai `set_real_ip_from <dải IP LB>` và `real_ip_header X-Forwarded-For`.
- **Bẫy:** "Phần tử đầu của `X-Forwarded-For` là IP client." Giá trị đó giả mạo được.
